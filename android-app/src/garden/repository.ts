import { getDatabase } from './database';
import { CROP_CATALOG } from './seedCatalog';
import type { Bed, BedInput, CropCatalogItem, Planting, PlantingInput } from './types';

function clean(value?: string) {
  return value?.trim() ?? '';
}

function validateDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('Укажите дату в формате ГГГГ-ММ-ДД.');
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error('Проверьте дату: такой календарной даты нет.');
  }
}

export async function listBeds(): Promise<Bed[]> {
  const db = await getDatabase();
  return db.getAllAsync<Bed>('SELECT * FROM beds ORDER BY id ASC');
}

export async function saveBed(input: BedInput, id?: number) {
  const name = clean(input.name);
  if (!name) throw new Error('Введите название грядки.');
  const db = await getDatabase();
  if (id) {
    await db.runAsync(
      'UPDATE beds SET name = ?, description = ? WHERE id = ?',
      name, clean(input.description) || null, id
    );
  } else {
    await db.runAsync(
      'INSERT INTO beds (name, description) VALUES (?, ?)',
      name, clean(input.description) || null
    );
  }
}

export async function removeBed(id: number) {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM beds WHERE id = ?', id);
}

export async function listPlantings(): Promise<Planting[]> {
  const db = await getDatabase();
  return db.getAllAsync<Planting>(`
    SELECT p.*, b.name AS bed_name, c.name AS crop_name, cc.name AS catalog_name,\n           cc.repeat_sowing_days AS catalog_repeat_sowing_days,\n           cc.days_to_harvest_min AS catalog_harvest_min,\n           cc.days_to_harvest_max AS catalog_harvest_max,\n           cc.harvest_basis AS catalog_harvest_basis,\n           cc.slug AS catalog_slug, cc.category AS catalog_category
    FROM plantings p
    JOIN beds b ON b.id = p.bed_id
    JOIN crops c ON c.id = p.crop_id
    LEFT JOIN crop_catalog cc ON cc.id = p.crop_catalog_id
    ORDER BY p.planted_on DESC, p.id DESC
  `);
}

export async function savePlanting(input: PlantingInput, id?: number) {
  if (!input.bedId) throw new Error('Выберите грядку.');
  validateDate(input.plantedOn);

  const db = await getDatabase();
  let cropName = clean(input.cropName);
  let catalogId: number | null = null;

  if (input.cropCatalogId) {
    const catalogItem = await db.getFirstAsync<{ id: number; name: string }>(
      'SELECT id, name FROM crop_catalog WHERE id = ?',
      input.cropCatalogId
    );
    if (!catalogItem) throw new Error('Выбранная культура не найдена в справочнике.');
    cropName = catalogItem.name;
    catalogId = catalogItem.id;
  }
  if (!cropName) throw new Error('Выберите культуру из справочника.');

  const normalizedName = cropName.toLocaleLowerCase('ru-RU');
  await db.runAsync(
    'INSERT INTO crops (name, normalized_name) VALUES (?, ?) ON CONFLICT(normalized_name) DO NOTHING',
    cropName, normalizedName
  );
  const crop = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM crops WHERE normalized_name = ?',
    normalizedName
  );
  if (!crop) throw new Error('Не удалось сохранить культуру.');

  const variety = clean(input.variety) || null;
  const quantity = clean(input.quantity) || null;
  const notes = clean(input.notes) || null;

  if (id) {
    await db.runAsync(
      `UPDATE plantings
       SET bed_id = ?, crop_id = ?, crop_catalog_id = ?, variety = ?, planted_on = ?, planting_method = ?, quantity = ?, notes = ?, updated_at = datetime('now')
       WHERE id = ?`,
      input.bedId, crop.id, catalogId, variety, input.plantedOn, input.plantingMethod ?? 'sowing', quantity, notes, id
    );
  } else {
    await db.runAsync(
      'INSERT INTO plantings (bed_id, crop_id, crop_catalog_id, variety, planted_on, planting_method, quantity, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      input.bedId, crop.id, catalogId, variety, input.plantedOn, input.plantingMethod ?? 'sowing', quantity, notes
    );
  }
}

export async function removePlanting(id: number) {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM plantings WHERE id = ?', id);
}

export async function listCropCatalog(): Promise<CropCatalogItem[]> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    for (const crop of CROP_CATALOG) {
      await db.runAsync(
        `INSERT OR IGNORE INTO crop_catalog (
          slug, name, category, sowing_method, days_to_harvest_min, days_to_harvest_max,
          harvest_basis, sowing_depth_cm, plant_spacing_cm, row_spacing_cm,
          sunlight, watering, soil, harvest, repeat_sowing_days, care_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        crop.slug, crop.name, crop.category, crop.sowing_method,
        crop.days_to_harvest_min, crop.days_to_harvest_max, crop.harvest_basis,
        crop.sowing_depth_cm, crop.plant_spacing_cm, crop.row_spacing_cm,
        crop.sunlight, crop.watering, crop.soil, crop.harvest,
        crop.repeat_sowing_days, crop.care_notes
      );
    }
  });
  return db.getAllAsync<CropCatalogItem>(
    'SELECT * FROM crop_catalog ORDER BY category COLLATE NOCASE, name COLLATE NOCASE'
  );
}


export async function listCompletedGardenTasks(): Promise<string[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ event_id: string }>(
    'SELECT event_id FROM garden_task_completions'
  );
  return rows.map(row => row.event_id);
}

export async function setGardenTaskCompleted(
  event: { id: string; plantingId: number; date: string; title: string },
  completed: boolean
) {
  const db = await getDatabase();
  if (completed) {
    await db.runAsync(
      `INSERT INTO garden_task_completions (event_id, planting_id, event_date, title)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(event_id) DO UPDATE SET
         planting_id = excluded.planting_id,
         event_date = excluded.event_date,
         title = excluded.title,
         completed_at = datetime('now')`,
      event.id, event.plantingId, event.date, event.title
    );
  } else {
    await db.runAsync('DELETE FROM garden_task_completions WHERE event_id = ?', event.id);
  }
}

export async function getGardenRemindersEnabled(): Promise<boolean> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ setting_value: string }>(
    "SELECT setting_value FROM app_settings WHERE setting_key = 'garden_reminders_enabled'"
  );
  return row?.setting_value === 'true';
}

export async function setGardenRemindersEnabled(enabled: boolean) {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO app_settings (setting_key, setting_value)
     VALUES ('garden_reminders_enabled', ?)
     ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value`,
    enabled ? 'true' : 'false'
  );
}
