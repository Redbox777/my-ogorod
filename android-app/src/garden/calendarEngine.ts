import type { CropCatalogItem, Planting } from './types';

export type GardenEventKind = 'harvest' | 'repeat_sowing' | 'care' | 'thinning' | 'watering_check';
export type GardenEvent = {
  id: string;
  plantingId: number;
  cropName: string;
  bedName: string;
  date: string;
  endDate?: string;
  kind: GardenEventKind;
  title: string;
  details: string;
  approximate?: boolean;
};

function addDays(isoDate: string, days: number) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

function emergenceBuffer(crop: CropCatalogItem) {
  const slugDays: Record<string, number> = {
    carrot: 14, beetroot: 10, radish: 6, cucumber: 7, lettuce: 7,
    dill: 12, parsley: 18, spinach: 8, peas: 9, beans: 8, basil: 8,
    zucchini: 7, onion_green: 10
  };
  return slugDays[crop.slug] ?? 10;
}

export type CalendarCrop = Pick<CropCatalogItem, 'slug' | 'category' | 'days_to_harvest_min' | 'days_to_harvest_max' | 'harvest_basis' | 'repeat_sowing_days'>;\n\nexport function buildPlantingEvents(planting: Planting, crop: CalendarCrop | null): GardenEvent[] {
  if (!crop) return [];
  const events: GardenEvent[] = [];
  const base = planting.planted_on;
  const prefix = `planting-${planting.id}`;
  const approximate = true;

  if (crop.days_to_harvest_min != null && crop.days_to_harvest_max != null) {
    const fromEmergence = crop.harvest_basis.toLocaleLowerCase('ru-RU').includes('всход');
    const buffer = fromEmergence ? emergenceBuffer(crop) : 0;
    const start = addDays(base, crop.days_to_harvest_min + buffer);
    const end = addDays(base, crop.days_to_harvest_max + buffer);
    events.push({
      id: `${prefix}-harvest`, plantingId: planting.id, cropName: planting.crop_name,
      bedName: planting.bed_name, date: start, endDate: end, kind: 'harvest',
      title: 'Ожидаемое начало сбора', details: fromEmergence
        ? `Ориентир от даты посадки с запасом на появление всходов (${buffer} дн.). Проверяйте готовность растений.`
        : 'Ориентировочный диапазон по справочнику. Реальный срок зависит от сорта и условий.',
      approximate
    });
  }

  if (crop.repeat_sowing_days != null) {
    events.push({
      id: `${prefix}-repeat`, plantingId: planting.id, cropName: planting.crop_name,
      bedName: planting.bed_name, date: addDays(base, crop.repeat_sowing_days),
      kind: 'repeat_sowing', title: 'Можно запланировать повторный посев',
      details: `Интервал из справочника — ${crop.repeat_sowing_days} дней. Повторяйте, если сезон и погода позволяют.`,
      approximate
    });
  }

  events.push({
    id: `${prefix}-emergence-check`, plantingId: planting.id, cropName: planting.crop_name,
    bedName: planting.bed_name, date: addDays(base, 7), kind: 'care',
    title: 'Проверить появление всходов',
    details: 'Осмотрите грядку. Срок появления всходов зависит от температуры, влажности и глубины посева.',
    approximate: true
  });

  if (['Корнеплоды', 'Зелень'].includes(crop.category)) {
    events.push({
      id: `${prefix}-thin`, plantingId: planting.id, cropName: planting.crop_name,
      bedName: planting.bed_name, date: addDays(base, 18), kind: 'thinning',
      title: 'Проверить, нужно ли прореживание',
      details: 'Проверьте густоту всходов и ориентируйтесь на расстояния в карточке культуры. Не прореживайте автоматически, если растениям хватает места.',
      approximate: true
    });
  }

  for (const day of [3, 7, 14, 21, 28]) {
    events.push({
      id: `${prefix}-water-${day}`, plantingId: planting.id, cropName: planting.crop_name,
      bedName: planting.bed_name, date: addDays(base, day), kind: 'watering_check',
      title: 'Проверить влажность почвы',
      details: 'Это напоминание проверить землю, а не команда поливать: поливайте только при необходимости и с учётом погоды.',
      approximate: true
    });
  }
  return events;
}

export function sortGardenEvents(events: GardenEvent[]) {
  return [...events].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

export function formatGardenDate(isoDate: string) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric'
  });
}
