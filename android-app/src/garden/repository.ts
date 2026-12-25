import { getDatabase } from './database';
import { refreshGardenWidgets } from './widgetService';
import { CROP_CATALOG } from './seedCatalog';
import type { Bed, BedInput, CropCatalogItem, Planting, PlantingInput } from './types';

function clean(value?: string) { return value?.trim() ?? ''; }
function validateDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Укажите дату в формате ГГГГ-ММ-ДД.');
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(date.getTime()) || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error('Проверьте дату: такой календарной даты нет.');
  }
}
export async function listBeds(): Promise<Bed[]> { const db=await getDatabase(); return db.getAllAsync<Bed>('SELECT * FROM beds ORDER BY id ASC'); }
export async function saveBed(input: BedInput, id?: number) {
  const name=clean(input.name); if(!name) throw new Error('Введите название грядки.');
  const db=await getDatabase();
  if(id) {
    await db.withTransactionAsync(async()=>{
      await db.runAsync('UPDATE beds SET name=?, description=? WHERE id=?',name,clean(input.description)||null,id);
      await db.runAsync(`UPDATE garden_planner_tasks SET bed_name=? WHERE source='recommendation' AND planting_id IN (SELECT id FROM plantings WHERE bed_id=?)`,name,id);
    });
  } else {
    await db.runAsync('INSERT INTO beds (name,description) VALUES (?,?)',name,clean(input.description)||null);
  }
  void refreshGardenWidgets();
}
export async function removeBed(id:number) {
  const db=await getDatabase();
  await db.withTransactionAsync(async()=>{
    await db.runAsync("DELETE FROM garden_planner_tasks WHERE source='recommendation' AND planting_id IN (SELECT id FROM plantings WHERE bed_id=?)",id);
    await db.runAsync('DELETE FROM beds WHERE id=?',id);
  });
  void refreshGardenWidgets();
}
export async function listPlantings(): Promise<Planting[]> {
  const db=await getDatabase();
  return db.getAllAsync<Planting>(`SELECT p.*, b.name AS bed_name, c.name AS crop_name, cc.name AS catalog_name,
    cc.repeat_sowing_days AS catalog_repeat_sowing_days, cc.days_to_harvest_min AS catalog_harvest_min,
    cc.days_to_harvest_max AS catalog_harvest_max, cc.harvest_basis AS catalog_harvest_basis,
    cc.slug AS catalog_slug, cc.category AS catalog_category
    FROM plantings p JOIN beds b ON b.id=p.bed_id JOIN crops c ON c.id=p.crop_id
    LEFT JOIN crop_catalog cc ON cc.id=p.crop_catalog_id ORDER BY p.planted_on DESC,p.id DESC`);
}
export async function savePlanting(input:PlantingInput,id?:number) {
  if(!input.bedId) throw new Error('Выберите грядку.'); validateDate(input.plantedOn);
  const db=await getDatabase(); let cropName=clean(input.cropName); let catalogId:number|null=null;
  if(input.cropCatalogId) {
    const item=await db.getFirstAsync<{id:number;name:string}>('SELECT id,name FROM crop_catalog WHERE id=?',input.cropCatalogId);
    if(!item) throw new Error('Выбранная культура не найдена в справочнике.'); cropName=item.name; catalogId=item.id;
  }
  if(!cropName) throw new Error('Выберите культуру из справочника.');
  const normalized=cropName.toLocaleLowerCase('ru-RU');
  await db.runAsync('INSERT INTO crops (name,normalized_name) VALUES (?,?) ON CONFLICT(normalized_name) DO NOTHING',cropName,normalized);
  const crop=await db.getFirstAsync<{id:number}>('SELECT id FROM crops WHERE normalized_name=?',normalized);
  if(!crop) throw new Error('Не удалось сохранить культуру.');
  const variety=clean(input.variety)||null, quantity=clean(input.quantity)||null, notes=clean(input.notes)||null;
  if(id) {
    await db.withTransactionAsync(async()=>{
      const previous=await db.getFirstAsync<{bed_id:number;crop_id:number;crop_catalog_id:number|null;planted_on:string;planting_method:string}>(
        'SELECT bed_id,crop_id,crop_catalog_id,planted_on,planting_method FROM plantings WHERE id=?',id);
      if(!previous) throw new Error('Посадка уже не существует. Обновите список и попробуйте ещё раз.');
      const eventInputsChanged=previous.bed_id!==input.bedId || previous.crop_id!==crop.id ||
        previous.crop_catalog_id!==catalogId || previous.planted_on!==input.plantedOn ||
        previous.planting_method!==(input.plantingMethod??'sowing');
      if(eventInputsChanged) {
        await db.runAsync("DELETE FROM garden_planner_tasks WHERE source='recommendation' AND planting_id=?",id);
        await db.runAsync('DELETE FROM garden_task_completions WHERE planting_id=?',id);
      }
      await db.runAsync(`UPDATE plantings SET bed_id=?,crop_id=?,crop_catalog_id=?,variety=?,planted_on=?,planting_method=?,quantity=?,notes=?,updated_at=datetime('now') WHERE id=?`,
        input.bedId,crop.id,catalogId,variety,input.plantedOn,input.plantingMethod??'sowing',quantity,notes,id);
    });
  } else {
    await db.runAsync('INSERT INTO plantings (bed_id,crop_id,crop_catalog_id,variety,planted_on,planting_method,quantity,notes) VALUES (?,?,?,?,?,?,?,?)',
      input.bedId,crop.id,catalogId,variety,input.plantedOn,input.plantingMethod??'sowing',quantity,notes);
  }
  void refreshGardenWidgets();
}
export async function removePlanting(id:number) {
  const db=await getDatabase();
  await db.withTransactionAsync(async()=>{
    const planting=await db.getFirstAsync<{crop_id:number}>('SELECT crop_id FROM plantings WHERE id=?',id);
    await db.runAsync("DELETE FROM garden_planner_tasks WHERE source='recommendation' AND planting_id=?",id);
    await db.runAsync('DELETE FROM plantings WHERE id=?',id);
    if(planting) await db.runAsync('DELETE FROM crops WHERE id=? AND NOT EXISTS (SELECT 1 FROM plantings WHERE crop_id=?)',planting.crop_id,planting.crop_id);
  });
  void refreshGardenWidgets();
}
export async function listCropCatalog():Promise<CropCatalogItem[]> {
  const db=await getDatabase();
  await db.withTransactionAsync(async()=>{ for(const c of CROP_CATALOG) await db.runAsync(`INSERT OR IGNORE INTO crop_catalog
    (slug,name,category,sowing_method,days_to_harvest_min,days_to_harvest_max,harvest_basis,sowing_depth_cm,plant_spacing_cm,row_spacing_cm,sunlight,watering,soil,harvest,repeat_sowing_days,care_notes,temperature,diseases,pests,companions,rotation)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,c.slug,c.name,c.category,c.sowing_method,c.days_to_harvest_min,c.days_to_harvest_max,c.harvest_basis,c.sowing_depth_cm,c.plant_spacing_cm,c.row_spacing_cm,c.sunlight,c.watering,c.soil,c.harvest,c.repeat_sowing_days,c.care_notes,c.temperature??null,c.diseases??null,c.pests??null,c.companions??null,c.rotation??null); });
  return db.getAllAsync<CropCatalogItem>('SELECT * FROM crop_catalog ORDER BY category COLLATE NOCASE,name COLLATE NOCASE');
}
export async function listCompletedGardenTasks():Promise<string[]> {
  const db=await getDatabase(); const rows=await db.getAllAsync<{event_id:string}>('SELECT event_id FROM garden_task_completions'); return rows.map(r=>r.event_id);
}
export async function setGardenTaskCompleted(event:{id:string;plantingId:number;date:string;title:string},completed:boolean) {
  const db=await getDatabase();
  if(completed) {
    await db.withTransactionAsync(async()=>{
      await db.runAsync(`INSERT INTO garden_task_completions (event_id,planting_id,event_date,title) VALUES (?,?,?,?)
        ON CONFLICT(event_id) DO UPDATE SET planting_id=excluded.planting_id,event_date=excluded.event_date,title=excluded.title,completed_at=datetime('now')`,
        event.id,event.plantingId,event.date,event.title);
      await db.runAsync("UPDATE garden_planner_tasks SET status='completed',updated_at=datetime('now') WHERE event_id=?",event.id);
    });
  } else {
    await db.withTransactionAsync(async()=>{
      await db.runAsync('DELETE FROM garden_task_completions WHERE event_id=?',event.id);
      await db.runAsync("UPDATE garden_planner_tasks SET status='planned',updated_at=datetime('now') WHERE event_id=? AND status='completed'",event.id);
    });
  }
  void refreshGardenWidgets();
}
export async function getGardenRemindersEnabled():Promise<boolean> {
  const db=await getDatabase(); const row=await db.getFirstAsync<{setting_value:string}>("SELECT setting_value FROM app_settings WHERE setting_key='garden_reminders_enabled'"); return row?.setting_value==='true';
}
export async function setGardenRemindersEnabled(enabled:boolean) {
  const db=await getDatabase(); await db.runAsync(`INSERT INTO app_settings (setting_key,setting_value) VALUES ('garden_reminders_enabled',?)
    ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value`,enabled?'true':'false');
}
export type GardenNote={id:number;title:string;body:string;created_at:string;updated_at:string};
export async function listGardenNotes():Promise<GardenNote[]> { const db=await getDatabase(); return db.getAllAsync<GardenNote>('SELECT * FROM garden_notes ORDER BY updated_at DESC,id DESC'); }
export async function saveGardenNote(title:string,body:string,id?:number) {
  const cleanTitle=title.trim(); if(!cleanTitle) throw new Error('Добавьте заголовок заметки.');
  const db=await getDatabase();
  if(id) await db.runAsync("UPDATE garden_notes SET title=?,body=?,updated_at=datetime('now') WHERE id=?",cleanTitle,body.trim(),id);
  else await db.runAsync('INSERT INTO garden_notes (title,body) VALUES (?,?)',cleanTitle,body.trim());
  void refreshGardenWidgets();
}
export async function removeGardenNote(id:number) {
  const db=await getDatabase();
  await db.runAsync('DELETE FROM garden_notes WHERE id=?',id);
  void refreshGardenWidgets();
}
export async function saveAppSetting(key:string,value:string) {
  const db=await getDatabase(); await db.runAsync(`INSERT INTO app_settings (setting_key,setting_value) VALUES (?,?)
    ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value`,key,value);
}
export async function readAppSetting(key:string, fallback=''):Promise<string> {
  const db=await getDatabase(); const row=await db.getFirstAsync<{setting_value:string}>('SELECT setting_value FROM app_settings WHERE setting_key=?',key); return row?.setting_value??fallback;
}
function sanitizeDiagnosticText(value: string) {
  return value
    .replace(/Bearer\s+[A-Za-z0-9._~+\/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/((?:access[_-]?token|refresh[_-]?token|password|passwd|secret|api[_-]?key)\s*[:=]\s*)["']?[^\s,;"']+/gi, '$1[REDACTED]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL]')
    .slice(0, 5000);
}

export async function recordDiagnostic(area:string,error:unknown) {
  try {
    const db=await getDatabase();
    let message: string;
    if (error instanceof Error) {
      const details = error as Error & { code?: unknown; status?: unknown; statusCode?: unknown };
      const code = details.code ?? details.statusCode ?? details.status;
      const codeText = code === undefined ? '' : `\nCode: ${String(code).slice(0,120)}`;
      const stack = error.stack ? `\nStack: ${error.stack.slice(0,2500)}` : '';
      message = sanitizeDiagnosticText(`${error.name}: ${error.message}${codeText}${stack}`);
    } else {
      message = sanitizeDiagnosticText(String(error));
    }
    await db.runAsync('INSERT INTO diagnostic_logs (area,message) VALUES (?,?)',area,message);
  } catch { /* diagnostics must never crash the app */ }
}
export async function listDiagnosticLogs() {
  const db=await getDatabase(); return db.getAllAsync<{id:number;area:string;message:string;created_at:string}>('SELECT * FROM diagnostic_logs ORDER BY id DESC LIMIT 100');
}
export async function clearDiagnosticLogs() { const db=await getDatabase(); await db.runAsync('DELETE FROM diagnostic_logs'); }

export type GardenPlannerTask = {
  id:string; source:'recommendation'|'manual'; event_id:string|null; planting_id:number|null;
  title:string; description:string; crop_name:string; bed_name:string; task_date:string;
  status:'planned'|'completed'|'postponed'; created_at:string; updated_at:string;
};
export type GardenBackup = {
  format:'my-ogorod-backup'; schemaVersion:1; createdAt:string;
  data:{beds:any[];crops:any[];crop_catalog:any[];plantings:any[];garden_task_completions:any[];app_settings:any[];garden_notes:any[];garden_planner_tasks?:any[]};
};
export async function createGardenBackup():Promise<GardenBackup> {
  const db=await getDatabase();
  const [beds,crops,catalog,plantings,completions,settings,notes,plannerTasks]=await Promise.all([
    db.getAllAsync('SELECT * FROM beds'),db.getAllAsync('SELECT * FROM crops'),db.getAllAsync('SELECT * FROM crop_catalog'),
    db.getAllAsync('SELECT * FROM plantings'),db.getAllAsync('SELECT * FROM garden_task_completions'),
    db.getAllAsync('SELECT * FROM app_settings'),db.getAllAsync('SELECT * FROM garden_notes'),db.getAllAsync('SELECT * FROM garden_planner_tasks')
  ]);
  return {format:'my-ogorod-backup',schemaVersion:1,createdAt:new Date().toISOString(),
    data:{beds,crops,crop_catalog:catalog,plantings,garden_task_completions:completions,app_settings:settings,garden_notes:notes,garden_planner_tasks:plannerTasks}};
}
function backupObject(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Некорректная запись в резервной копии: ${label}.`);
  }
  return value as Record<string, unknown>;
}

function backupString(row: Record<string, unknown>, key: string, label: string, nullable = false) {
  const value = row[key];
  if (nullable && (value === null || value === undefined)) return;
  if (typeof value !== 'string') throw new Error(`В резервной копии поле «${label}» имеет неверный тип.`);
}

function backupInteger(row: Record<string, unknown>, key: string, label: string, nullable = false) {
  const value = row[key];
  if (nullable && (value === null || value === undefined)) return;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`В резервной копии поле «${label}» имеет неверный тип.`);
  }
}

function validateGardenBackup(input: unknown): asserts input is GardenBackup {
  const root = backupObject(input, 'корневой объект');
  if (root.format !== 'my-ogorod-backup' || root.schemaVersion !== 1) {
    throw new Error('Это не резервная копия приложения «Мой огород».');
  }
  if (typeof root.createdAt !== 'string' || Number.isNaN(Date.parse(root.createdAt))) {
    throw new Error('В резервной копии указана некорректная дата создания.');
  }
  const data = backupObject(root.data, 'раздел data');
  const rows = (key: string) => {
    const value = data[key];
    if (!Array.isArray(value)) throw new Error(`В копии отсутствует раздел: ${key}`);
    return value.map((item, index) => backupObject(item, `${key}, запись ${index + 1}`));
  };
  const checkStrings = (items: Record<string, unknown>[], fields: string[], table: string) =>
    items.forEach((row, i) => fields.forEach(key => backupString(row, key, `${table}[ ${i + 1} ].${key}`)));
  const checkNullableStrings = (items: Record<string, unknown>[], fields: string[], table: string) =>
    items.forEach((row, i) => fields.forEach(key => backupString(row, key, `${table}[ ${i + 1} ].${key}`, true)));
  const checkIntegers = (items: Record<string, unknown>[], fields: string[], table: string) =>
    items.forEach((row, i) => fields.forEach(key => backupInteger(row, key, `${table}[ ${i + 1} ].${key}`)));
  const checkNullableIntegers = (items: Record<string, unknown>[], fields: string[], table: string) =>
    items.forEach((row, i) => fields.forEach(key => backupInteger(row, key, `${table}[ ${i + 1} ].${key}`, true)));

  const beds = rows('beds');
  checkIntegers(beds, ['id'], 'beds');
  checkStrings(beds, ['name', 'created_at'], 'beds');
  checkNullableStrings(beds, ['description'], 'beds');

  const crops = rows('crops');
  checkIntegers(crops, ['id'], 'crops');
  checkStrings(crops, ['name', 'normalized_name', 'created_at'], 'crops');

  const catalog = rows('crop_catalog');
  checkIntegers(catalog, ['id'], 'crop_catalog');
  checkStrings(catalog, ['slug', 'name', 'category', 'sowing_method', 'harvest_basis', 'sowing_depth_cm', 'plant_spacing_cm', 'row_spacing_cm', 'sunlight', 'watering', 'soil', 'harvest', 'care_notes'], 'crop_catalog');
  checkNullableIntegers(catalog, ['days_to_harvest_min', 'days_to_harvest_max', 'repeat_sowing_days'], 'crop_catalog');
  checkNullableStrings(catalog, ['temperature', 'diseases', 'pests', 'companions', 'rotation'], 'crop_catalog');

  const plantings = rows('plantings');
  checkIntegers(plantings, ['id', 'bed_id', 'crop_id'], 'plantings');
  checkStrings(plantings, ['planted_on', 'created_at', 'updated_at'], 'plantings');
  checkNullableStrings(plantings, ['variety', 'quantity', 'notes'], 'plantings');
  checkNullableIntegers(plantings, ['crop_catalog_id'], 'plantings');
  plantings.forEach((row, i) => {
    if (row.planting_method !== undefined) backupString(row, 'planting_method', `plantings[ ${i + 1} ].planting_method`);
  });

  const completions = rows('garden_task_completions');
  checkStrings(completions, ['event_id', 'event_date', 'title'], 'garden_task_completions');
  checkIntegers(completions, ['planting_id'], 'garden_task_completions');
  checkNullableStrings(completions, ['completed_at'], 'garden_task_completions');

  const settings = rows('app_settings');
  checkStrings(settings, ['setting_key', 'setting_value'], 'app_settings');

  const notes = rows('garden_notes');
  checkIntegers(notes, ['id'], 'garden_notes');
  checkStrings(notes, ['title', 'created_at', 'updated_at'], 'garden_notes');
  checkNullableStrings(notes, ['body'], 'garden_notes');

  if (data.garden_planner_tasks !== undefined) {
    const tasks = rows('garden_planner_tasks');
    checkStrings(tasks, ['id', 'title', 'task_date'], 'garden_planner_tasks');
    checkNullableStrings(tasks, ['event_id'], 'garden_planner_tasks');
    checkNullableIntegers(tasks, ['planting_id'], 'garden_planner_tasks');
    checkNullableStrings(tasks, ['description', 'crop_name', 'bed_name', 'created_at', 'updated_at'], 'garden_planner_tasks');
    tasks.forEach((row, i) => {
      if (row.source !== 'recommendation' && row.source !== 'manual') {
        throw new Error(`В резервной копии запись garden_planner_tasks[ ${i + 1} ] имеет неизвестный источник.`);
      }
      if (row.status !== undefined && row.status !== 'planned' && row.status !== 'completed' && row.status !== 'postponed') {
        throw new Error(`В резервной копии запись garden_planner_tasks[ ${i + 1} ] имеет неизвестный статус.`);
      }
    });
  }
}

export async function restoreGardenBackup(input:unknown) {
  validateGardenBackup(input);
  const backup = input;
  const db=await getDatabase();
  await db.withTransactionAsync(async()=>{
    await db.execAsync('DELETE FROM garden_planner_tasks; DELETE FROM garden_task_completions; DELETE FROM plantings; DELETE FROM beds; DELETE FROM crops; DELETE FROM crop_catalog; DELETE FROM garden_notes; DELETE FROM app_settings;');
    for(const row of backup.data.beds) await db.runAsync('INSERT INTO beds (id,name,description,created_at) VALUES (?,?,?,?)',row.id,row.name,row.description??null,row.created_at);
    for(const row of backup.data.crops) await db.runAsync('INSERT INTO crops (id,name,normalized_name,created_at) VALUES (?,?,?,?)',row.id,row.name,row.normalized_name,row.created_at);
    for(const row of backup.data.crop_catalog) await db.runAsync(`INSERT INTO crop_catalog (id,slug,name,category,sowing_method,days_to_harvest_min,days_to_harvest_max,harvest_basis,sowing_depth_cm,plant_spacing_cm,row_spacing_cm,sunlight,watering,soil,harvest,repeat_sowing_days,care_notes,temperature,diseases,pests,companions,rotation) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      row.id,row.slug,row.name,row.category,row.sowing_method,row.days_to_harvest_min,row.days_to_harvest_max,row.harvest_basis,row.sowing_depth_cm,row.plant_spacing_cm,row.row_spacing_cm,row.sunlight,row.watering,row.soil,row.harvest,row.repeat_sowing_days,row.care_notes,row.temperature??null,row.diseases??null,row.pests??null,row.companions??null,row.rotation??null);
    for(const row of backup.data.plantings) await db.runAsync(`INSERT INTO plantings (id,bed_id,crop_id,variety,planted_on,quantity,notes,created_at,updated_at,crop_catalog_id,planting_method) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      row.id,row.bed_id,row.crop_id,row.variety??null,row.planted_on,row.quantity??null,row.notes??null,row.created_at,row.updated_at,row.crop_catalog_id??null,row.planting_method??'sowing');
    for(const row of backup.data.garden_task_completions) await db.runAsync('INSERT INTO garden_task_completions (event_id,planting_id,event_date,title,completed_at) VALUES (?,?,?,?,?)',row.event_id,row.planting_id,row.event_date,row.title,row.completed_at??new Date().toISOString());
    for(const row of backup.data.garden_notes) await db.runAsync('INSERT INTO garden_notes (id,title,body,created_at,updated_at) VALUES (?,?,?,?,?)',row.id,row.title,row.body??'',row.created_at,row.updated_at);
    for(const row of backup.data.app_settings) await db.runAsync('INSERT INTO app_settings (setting_key,setting_value) VALUES (?,?)',row.setting_key,row.setting_value);
    // Previous schemaVersion 1 backups have no planner section; they remain restorable.
    for(const row of (backup.data.garden_planner_tasks ?? [])) {
      await db.runAsync(`INSERT INTO garden_planner_tasks
        (id,source,event_id,planting_id,title,description,crop_name,bed_name,task_date,status,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        row.id,row.source,row.event_id??null,row.planting_id??null,row.title,row.description??'',
        row.crop_name??'',row.bed_name??'',row.task_date,row.status??'planned',
        row.created_at??new Date().toISOString(),row.updated_at??new Date().toISOString());
    }
  });
  void refreshGardenWidgets();
}

export async function listGardenPlannerTasks():Promise<GardenPlannerTask[]> {
  const db=await getDatabase();
  return db.getAllAsync<GardenPlannerTask>(`SELECT * FROM garden_planner_tasks
    ORDER BY task_date ASC, CASE status WHEN 'planned' THEN 0 WHEN 'postponed' THEN 1 ELSE 2 END, created_at ASC`);
}
export async function addRecommendationToPlanner(event:{id:string;plantingId:number;title:string;details:string;cropName:string;bedName:string},date:string) {
  validateDate(date);
  const db=await getDatabase();
  const id='recommendation-'+event.id;
  await db.runAsync(`INSERT OR IGNORE INTO garden_planner_tasks
    (id,source,event_id,planting_id,title,description,crop_name,bed_name,task_date,status)
    VALUES (?,'recommendation',?,?,?,?,?,?,?,'planned')`,
    id,event.id,event.plantingId,event.title,event.details,event.cropName,event.bedName,date);
  void refreshGardenWidgets();
}
export async function addManualPlannerTask(title:string,date:string,description='') {
  const cleanTitle=title.trim();
  if(!cleanTitle) throw new Error('Введите название задачи.');
  validateDate(date);
  const db=await getDatabase();
  const id='manual-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
  await db.runAsync(`INSERT INTO garden_planner_tasks
    (id,source,title,description,task_date,status) VALUES (?,'manual',?,?,?,'planned')`,
    id,cleanTitle,description.trim(),date);
  void refreshGardenWidgets();
}
export async function updateGardenPlannerTaskStatus(id:string,status:GardenPlannerTask['status'],date?:string) {
  if(date) validateDate(date);
  const db=await getDatabase();
  await db.withTransactionAsync(async()=>{
    const task=await db.getFirstAsync<{event_id:string|null;planting_id:number|null;task_date:string;title:string}>(
      'SELECT event_id,planting_id,task_date,title FROM garden_planner_tasks WHERE id=?',id);
    if(date) await db.runAsync(`UPDATE garden_planner_tasks SET status=?,task_date=?,updated_at=datetime('now') WHERE id=?`,status,date,id);
    else await db.runAsync(`UPDATE garden_planner_tasks SET status=?,updated_at=datetime('now') WHERE id=?`,status,id);
    if(task?.event_id) {
      if(status==='completed' && task.planting_id!=null) {
        await db.runAsync(`INSERT INTO garden_task_completions (event_id,planting_id,event_date,title) VALUES (?,?,?,?)
          ON CONFLICT(event_id) DO UPDATE SET planting_id=excluded.planting_id,event_date=excluded.event_date,title=excluded.title,completed_at=datetime('now')`,
          task.event_id,task.planting_id,date??task.task_date,task.title);
      } else if(status!=='completed') {
        await db.runAsync('DELETE FROM garden_task_completions WHERE event_id=?',task.event_id);
      }
    }
  });
  void refreshGardenWidgets();
}
export async function removeGardenPlannerTask(id:string) {
  const db=await getDatabase();
  await db.runAsync('DELETE FROM garden_planner_tasks WHERE id=?',id);
  void refreshGardenWidgets();
}