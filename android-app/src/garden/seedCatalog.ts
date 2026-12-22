import type { CropCatalogItem } from './types';

// Ориентировочные справочные диапазоны для открытого грунта умеренной зоны.
// Фактические сроки зависят от сорта, погоды, региона и способа выращивания.
export const CROP_CATALOG: Omit<CropCatalogItem, 'id'>[] = [
  {
    slug: 'tomato', name: 'Томат', category: 'Плодовые',
    sowing_method: 'На рассаду; в открытый грунт обычно высаживают после устойчивого тепла.',
    days_to_harvest_min: 100, days_to_harvest_max: 130, harvest_basis: 'От посева',
    sowing_depth_cm: '0,5–1', plant_spacing_cm: '35–60', row_spacing_cm: '60–80',
    sunlight: 'Солнце, желательно не менее 6–8 часов.',
    watering: 'Регулярно под корень; избегать резких перепадов влажности.',
    soil: 'Плодородная, рыхлая, хорошо дренированная.',
    harvest: 'Сбор по мере созревания плодов; период плодоношения растянут.',
    repeat_sowing_days: null,
    care_notes: 'Срок сильно зависит от сорта и возраста рассады при высадке. Высокорослым сортам нужна опора.'
  },
  {
    slug: 'cucumber', name: 'Огурец', category: 'Плодовые',
    sowing_method: 'Посев в прогретую почву или выращивание рассады.',
    days_to_harvest_min: 45, days_to_harvest_max: 65, harvest_basis: 'От всходов',
    sowing_depth_cm: '2–3', plant_spacing_cm: '30–50', row_spacing_cm: '80–120',
    sunlight: 'Солнце или лёгкая полутень в жарком месте.',
    watering: 'Частый и равномерный полив тёплой водой, особенно во время плодоношения.',
    soil: 'Тёплая, рыхлая, богатая органикой, без застоя воды.',
    harvest: 'Снимать молодые плоды регулярно, не допуская перерастания.',
    repeat_sowing_days: 20,
    care_notes: 'Теплолюбивая культура. Не высевать в холодную почву.'
  },
  {
    slug: 'carrot', name: 'Морковь', category: 'Корнеплоды',
    sowing_method: 'Прямой посев в открытый грунт.',
    days_to_harvest_min: 80, days_to_harvest_max: 120, harvest_basis: 'От всходов',
    sowing_depth_cm: '1–2', plant_spacing_cm: '3–5 после прореживания', row_spacing_cm: '20–30',
    sunlight: 'Открытое солнечное место.',
    watering: 'Равномерная влажность; особенно важна в период прорастания и роста корнеплода.',
    soil: 'Глубоко обработанная, рыхлая, без камней и свежего навоза.',
    harvest: 'Молодую морковь можно выборочно убирать раньше; основной сбор — по сорту.',
    repeat_sowing_days: 14,
    care_notes: 'Всходы могут появляться медленно. Не загущать посевы.'
  },
  {
    slug: 'beetroot', name: 'Свёкла', category: 'Корнеплоды',
    sowing_method: 'Прямой посев в прогретую почву.',
    days_to_harvest_min: 55, days_to_harvest_max: 90, harvest_basis: 'От всходов',
    sowing_depth_cm: '2–3', plant_spacing_cm: '8–10', row_spacing_cm: '25–30',
    sunlight: 'Солнечное место.',
    watering: 'Умеренный регулярный полив; не допускать длительного пересыхания.',
    soil: 'Рыхлая, плодородная, нейтральная или близкая к ней по реакции.',
    harvest: 'Молодые корнеплоды — выборочно; зрелые — по достижении нужного размера.',
    repeat_sowing_days: 14,
    care_notes: 'Из одного соплодия нередко появляется несколько ростков, поэтому может потребоваться прореживание.'
  },
  {
    slug: 'radish', name: 'Редис', category: 'Корнеплоды',
    sowing_method: 'Прямой посев; возможны несколько посевов за сезон.',
    days_to_harvest_min: 20, days_to_harvest_max: 35, harvest_basis: 'От всходов',
    sowing_depth_cm: '1–2', plant_spacing_cm: '3–5', row_spacing_cm: '10–15',
    sunlight: 'Солнце или лёгкая полутень.',
    watering: 'Равномерный полив, чтобы корнеплоды не становились грубыми и горькими.',
    soil: 'Рыхлая, умеренно плодородная.',
    harvest: 'Убирать по мере достижения товарного размера.',
    repeat_sowing_days: 10,
    care_notes: 'В жару и при длинном дне некоторые сорта быстро стрелкуются.'
  },
  {
    slug: 'lettuce', name: 'Салат листовой', category: 'Зелень',
    sowing_method: 'Прямой посев или выращивание через рассаду.',
    days_to_harvest_min: 35, days_to_harvest_max: 60, harvest_basis: 'От всходов',
    sowing_depth_cm: '0,5–1', plant_spacing_cm: '15–25', row_spacing_cm: '20–30',
    sunlight: 'Солнце в прохладную погоду, лёгкая полутень в жару.',
    watering: 'Регулярный полив без пересыхания.',
    soil: 'Рыхлая, плодородная, влагоёмкая.',
    harvest: 'Листья можно срезать постепенно или убрать всё растение.',
    repeat_sowing_days: 14,
    care_notes: 'Для непрерывного сбора лучше сеять небольшими партиями.'
  },
  {
    slug: 'dill', name: 'Укроп', category: 'Зелень',
    sowing_method: 'Прямой посев в открытый грунт.',
    days_to_harvest_min: 30, days_to_harvest_max: 50, harvest_basis: 'От всходов',
    sowing_depth_cm: '1–2', plant_spacing_cm: '5–10', row_spacing_cm: '15–20',
    sunlight: 'Солнце или лёгкая полутень.',
    watering: 'Умеренный полив, особенно в сухую погоду.',
    soil: 'Обычная садовая, рыхлая, без переувлажнения.',
    harvest: 'Зелень срезают постепенно; для зонтиков оставляют часть растений.',
    repeat_sowing_days: 14,
    care_notes: 'Несколько небольших посевов с интервалом дают зелень дольше.'
  },
  {
    slug: 'parsley', name: 'Петрушка листовая', category: 'Зелень',
    sowing_method: 'Прямой посев; всходы могут быть медленными.',
    days_to_harvest_min: 70, days_to_harvest_max: 90, harvest_basis: 'От всходов',
    sowing_depth_cm: '1–1,5', plant_spacing_cm: '5–8', row_spacing_cm: '20–30',
    sunlight: 'Солнце или полутень.',
    watering: 'Умеренный регулярный полив.',
    soil: 'Рыхлая, плодородная, умеренно влажная.',
    harvest: 'Наружные листья срезают по мере отрастания.',
    repeat_sowing_days: null,
    care_notes: 'Может зимовать в грунте в подходящих условиях и давать раннюю зелень.'
  },
  {
    slug: 'spinach', name: 'Шпинат', category: 'Зелень',
    sowing_method: 'Прямой посев в прохладную почву.',
    days_to_harvest_min: 35, days_to_harvest_max: 50, harvest_basis: 'От всходов',
    sowing_depth_cm: '1,5–2', plant_spacing_cm: '8–12', row_spacing_cm: '20–25',
    sunlight: 'Солнце или полутень.',
    watering: 'Поддерживать равномерную влажность.',
    soil: 'Плодородная, рыхлая, влагоёмкая.',
    harvest: 'Срезать наружные листья или убрать розетку целиком.',
    repeat_sowing_days: 14,
    care_notes: 'Лучше растёт в прохладную погоду; жара ускоряет стрелкование.'
  },
  {
    slug: 'onion_green', name: 'Лук на зелень', category: 'Зелень',
    sowing_method: 'Посадка луковиц или посев семян.',
    days_to_harvest_min: 25, days_to_harvest_max: 45, harvest_basis: 'От посадки или всходов',
    sowing_depth_cm: '2–3 для семян', plant_spacing_cm: '3–5', row_spacing_cm: '10–15',
    sunlight: 'Солнце или лёгкая полутень.',
    watering: 'Умеренный полив.',
    soil: 'Рыхлая, плодородная, без застоя воды.',
    harvest: 'Перо срезают по мере отрастания.',
    repeat_sowing_days: 14,
    care_notes: 'Срок зависит от того, выращивается ли лук из севка, луковицы или семян.'
  },
  {
    slug: 'zucchini', name: 'Кабачок', category: 'Плодовые',
    sowing_method: 'Посев в прогретую почву или рассада.',
    days_to_harvest_min: 45, days_to_harvest_max: 65, harvest_basis: 'От всходов',
    sowing_depth_cm: '3–5', plant_spacing_cm: '70–100', row_spacing_cm: '100–150',
    sunlight: 'Солнечное, защищённое от холодного ветра место.',
    watering: 'Обильный полив под корень в период роста и плодоношения.',
    soil: 'Плодородная, рыхлая, хорошо заправленная органикой.',
    harvest: 'Молодые плоды снимать регулярно.',
    repeat_sowing_days: null,
    care_notes: 'Одно-два растения могут дать много плодов; учитывать занимаемую площадь.'
  },
  {
    slug: 'pepper', name: 'Перец сладкий', category: 'Плодовые',
    sowing_method: 'Выращивание через рассаду.',
    days_to_harvest_min: 110, days_to_harvest_max: 150, harvest_basis: 'От посева',
    sowing_depth_cm: '0,5–1', plant_spacing_cm: '30–45', row_spacing_cm: '50–60',
    sunlight: 'Тёплое солнечное место.',
    watering: 'Регулярный умеренный полив тёплой водой.',
    soil: 'Плодородная, рыхлая, тёплая, дренированная.',
    harvest: 'Плоды можно снимать в технической спелости или дождаться окрашивания.',
    repeat_sowing_days: null,
    care_notes: 'Теплолюбив. Сроки особенно зависят от сорта и условий выращивания рассады.'
  },
  {
    slug: 'cabbage', name: 'Капуста белокочанная', category: 'Капустные',
    sowing_method: 'Обычно через рассаду; сроки зависят от группы спелости.',
    days_to_harvest_min: 90, days_to_harvest_max: 150, harvest_basis: 'От посева',
    sowing_depth_cm: '1–1,5', plant_spacing_cm: '35–60', row_spacing_cm: '50–70',
    sunlight: 'Открытое солнечное место.',
    watering: 'Влаголюбива; поливать регулярно, особенно при формировании кочана.',
    soil: 'Плодородная, влагоёмкая, хорошо обработанная.',
    harvest: 'Срезать сформировавшиеся плотные кочаны.',
    repeat_sowing_days: null,
    care_notes: 'Ранние, средние и поздние сорта имеют заметно разные сроки.'
  },
  {
    slug: 'peas', name: 'Горох', category: 'Бобовые',
    sowing_method: 'Прямой посев в прохладную почву.',
    days_to_harvest_min: 60, days_to_harvest_max: 85, harvest_basis: 'От всходов',
    sowing_depth_cm: '3–5', plant_spacing_cm: '5–8', row_spacing_cm: '25–40',
    sunlight: 'Солнце.',
    watering: 'Особенно важен полив во время цветения и налива бобов.',
    soil: 'Рыхлая, умеренно плодородная, без свежего избытка азота.',
    harvest: 'Лопатки или зелёный горошек собирают по мере налива.',
    repeat_sowing_days: 14,
    care_notes: 'Нужна опора высоким сортам. Повторные посевы планируют с учётом жары.'
  },
  {
    slug: 'beans', name: 'Фасоль кустовая', category: 'Бобовые',
    sowing_method: 'Прямой посев после прогревания почвы.',
    days_to_harvest_min: 55, days_to_harvest_max: 75, harvest_basis: 'От всходов',
    sowing_depth_cm: '3–5', plant_spacing_cm: '10–15', row_spacing_cm: '40–50',
    sunlight: 'Солнечное тёплое место.',
    watering: 'Умеренный полив; особенно важен при цветении и образовании стручков.',
    soil: 'Лёгкая или средняя, хорошо дренированная.',
    harvest: 'Молодые стручки собирают регулярно; на зерно оставляют до созревания.',
    repeat_sowing_days: 14,
    care_notes: 'Не высевать в холодную и переувлажнённую почву.'
  },
  {
    slug: 'basil', name: 'Базилик', category: 'Зелень',
    sowing_method: 'Через рассаду или прямой посев в очень тёплую почву.',
    days_to_harvest_min: 45, days_to_harvest_max: 65, harvest_basis: 'От всходов',
    sowing_depth_cm: '0,3–0,5', plant_spacing_cm: '20–30', row_spacing_cm: '25–35',
    sunlight: 'Солнце и тепло.',
    watering: 'Регулярный умеренный полив без заболачивания.',
    soil: 'Лёгкая, плодородная, хорошо дренированная.',
    harvest: 'Прищипывать верхушки и срезать побеги до массового цветения.',
    repeat_sowing_days: null,
    care_notes: 'Чувствителен к холоду; высаживать после окончания угрозы заморозков.'
  }
];
