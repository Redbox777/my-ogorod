# SQLite — схема данных и миграции

## 1. Общие сведения

- Файл БД: `my-ogorod.db`.
- Движок: SQLite через `expo-sqlite`.
- Текущий `PRAGMA user_version`: 8.
- Режим журнала: WAL.
- Внешние ключи включаются через `PRAGMA foreign_keys = ON`.
- Схема создаётся/обновляется в `src/garden/database.ts`.
- CRUD, резервирование и диагностические запросы находятся в `src/garden/repository.ts`.
- База локальная и не зашифрована — принятое решение для 1.0.

Типы ниже описывают текущую схему по исходному SQL. Для окончательного подтверждения конкретной установки использовать `PRAGMA table_info`, `PRAGMA foreign_key_list`, `PRAGMA index_list` и `PRAGMA user_version`.

## 2. Таблицы

### 2.1. `beds` — грядки

| Поле | SQLite type | NULL | Ограничения/значение |
|---|---|---:|---|
| id | INTEGER | нет | PRIMARY KEY AUTOINCREMENT |
| name | TEXT | нет | Название |
| description | TEXT | да | Описание |
| created_at | TEXT | нет | DEFAULT datetime('now') |

### 2.2. `crops` — используемые культуры

| Поле | SQLite type | NULL | Ограничения/значение |
|---|---|---:|---|
| id | INTEGER | нет | PRIMARY KEY AUTOINCREMENT |
| name | TEXT | нет | Отображаемое название |
| normalized_name | TEXT | нет | UNIQUE; нормализованное имя для устранения дублей |
| created_at | TEXT | нет | DEFAULT datetime('now') |

### 2.3. `crop_catalog` — справочник культур

| Поле | SQLite type | NULL | Ограничения/значение |
|---|---|---:|---|
| id | INTEGER | нет | PRIMARY KEY AUTOINCREMENT |
| slug | TEXT | нет | UNIQUE, стабильный идентификатор культуры |
| name | TEXT | нет | Название |
| category | TEXT | нет | Категория |
| sowing_method | TEXT | нет | Метод посева/посадки |
| days_to_harvest_min | INTEGER | да | Минимальный срок до урожая |
| days_to_harvest_max | INTEGER | да | Максимальный срок до урожая |
| harvest_basis | TEXT | нет | От какой даты считать срок |
| sowing_depth_cm | TEXT | нет | Глубина посева |
| plant_spacing_cm | TEXT | нет | Расстояние между растениями |
| row_spacing_cm | TEXT | нет | Расстояние между рядами |
| sunlight | TEXT | нет | Освещение |
| watering | TEXT | нет | Полив |
| soil | TEXT | нет | Почва |
| harvest | TEXT | нет | Сбор урожая |
| repeat_sowing_days | INTEGER | да | Интервал повторного посева |
| care_notes | TEXT | нет | Уход |
| temperature | TEXT | да | Температурные рекомендации; добавлено миграцией |
| diseases | TEXT | да | Болезни; добавлено миграцией |
| pests | TEXT | да | Вредители; добавлено миграцией |
| companions | TEXT | да | Совместимые культуры; добавлено миграцией |
| rotation | TEXT | да | Севооборот; добавлено миграцией |

Начальные данные справочника находятся в `src/garden/seedCatalog.ts`.

### 2.4. `plantings` — посадки

| Поле | SQLite type | NULL | Ограничения/значение |
|---|---|---:|---|
| id | INTEGER | нет | PRIMARY KEY AUTOINCREMENT |
| bed_id | INTEGER | нет | FK → beds.id, ON DELETE CASCADE |
| crop_id | INTEGER | нет | FK → crops.id, ON DELETE RESTRICT |
| crop_catalog_id | INTEGER | да | FK → crop_catalog.id, ON DELETE SET NULL; добавлено миграцией |
| variety | TEXT | да | Сорт |
| planted_on | TEXT | нет | Дата посадки в формате YYYY-MM-DD |
| planting_method | TEXT | нет | DEFAULT 'sowing'; добавлено миграцией |
| quantity | TEXT | да | Количество/объём в пользовательском формате |
| notes | TEXT | да | Примечание |
| created_at | TEXT | нет | DEFAULT datetime('now') |
| updated_at | TEXT | нет | DEFAULT datetime('now') |

Допустимые значения `planting_method` в TypeScript: `sowing`, `transplant`, `bulb`. В текущем SQL отдельный CHECK для этого поля не задан.

### 2.5. `garden_task_completions` — выполненные рекомендации

| Поле | SQLite type | NULL | Ограничения/значение |
|---|---|---:|---|
| event_id | TEXT | нет | PRIMARY KEY |
| planting_id | INTEGER | нет | FK → plantings.id, ON DELETE CASCADE |
| event_date | TEXT | нет | Дата события |
| title | TEXT | нет | Название события |
| completed_at | TEXT | нет | DEFAULT datetime('now') |

### 2.6. `garden_planner_tasks` — задачи планировщика

| Поле | SQLite type | NULL | Ограничения/значение |
|---|---|---:|---|
| id | TEXT | нет | PRIMARY KEY |
| source | TEXT | нет | CHECK: recommendation или manual |
| event_id | TEXT | да | Идентификатор календарного события |
| planting_id | INTEGER | да | FK → plantings.id, ON DELETE SET NULL |
| title | TEXT | нет | Заголовок |
| description | TEXT | нет | DEFAULT пустая строка |
| crop_name | TEXT | нет | DEFAULT пустая строка |
| bed_name | TEXT | нет | DEFAULT пустая строка |
| task_date | TEXT | нет | Дата задачи |
| status | TEXT | нет | DEFAULT planned; CHECK planned/completed/postponed |
| created_at | TEXT | нет | DEFAULT datetime('now') |
| updated_at | TEXT | нет | DEFAULT datetime('now') |

Частичный UNIQUE-индекс на `event_id` применяется только для ненулевых значений.

### 2.7. `app_settings` — настройки

| Поле | SQLite type | NULL | Ограничения/значение |
|---|---|---:|---|
| setting_key | TEXT | нет | PRIMARY KEY |
| setting_value | TEXT | нет | Значение настройки в строковом формате |

### 2.8. `garden_notes` — дневник

| Поле | SQLite type | NULL | Ограничения/значение |
|---|---|---:|---|
| id | INTEGER | нет | PRIMARY KEY AUTOINCREMENT |
| title | TEXT | нет | Заголовок |
| body | TEXT | нет | DEFAULT пустая строка |
| created_at | TEXT | нет | DEFAULT datetime('now') |
| updated_at | TEXT | нет | DEFAULT datetime('now') |

### 2.9. `diagnostic_logs` — локальный журнал диагностики

| Поле | SQLite type | NULL | Ограничения/значение |
|---|---|---:|---|
| id | INTEGER | нет | PRIMARY KEY AUTOINCREMENT |
| area | TEXT | нет | Подсистема/место ошибки |
| message | TEXT | нет | Текст ошибки |
| created_at | TEXT | нет | DEFAULT datetime('now') |

## 3. Связи (Foreign Keys)

- `beds 1 → N plantings`: удаление грядки удаляет её посадки (`CASCADE`).
- `crops 1 → N plantings`: удаление используемой культуры запрещено (`RESTRICT`).
- `crop_catalog 1 → N plantings`: удаление записи справочника обнуляет `plantings.crop_catalog_id` (`SET NULL`).
- `plantings 1 → N garden_task_completions`: удаление посадки удаляет связанные отметки выполнения (`CASCADE`).
- `plantings 1 → N garden_planner_tasks`: удаление посадки оставляет задачу, но обнуляет ссылку (`SET NULL`).

Схематично:

```text
beds ───────< plantings >────── crops
                  |
                  +──────────── crop_catalog (optional)
                  |
                  +────< garden_task_completions
                  |
                  +────< garden_planner_tasks (optional)

app_settings       (independent key/value)
garden_notes       (independent notes)
diagnostic_logs    (independent diagnostics)
```

## 4. Индексы

| Индекс | Таблица/поля | Назначение |
|---|---|---|
| `idx_plantings_bed_id` | plantings(bed_id) | Поиск посадок грядки и FK-операции |
| `idx_plantings_planted_on` | plantings(planted_on) | Сортировка/фильтр по дате посадки |
| `idx_crop_catalog_category` | crop_catalog(category) | Фильтр справочника по категории |
| `idx_plantings_crop_catalog_id` | plantings(crop_catalog_id) | Связь со справочником |
| `idx_planner_event_unique` | garden_planner_tasks(event_id), partial WHERE event_id IS NOT NULL | Не допускать дубли календарных событий |
| `idx_planner_date_status` | garden_planner_tasks(task_date, status) | Поиск задач по дате и статусу |

Дополнительно уникальные ограничения создают индексы для `crops.normalized_name`, `crop_catalog.slug`, первичных ключей и `app_settings.setting_key`.

## 5. Идентификаторы и типы

- Для основных сущностей используются целочисленные автоинкрементные ID.
- Для календарных событий и задач планировщика используются строковые ID.
- `crop_catalog.slug` — стабильный строковый ключ начального справочника.
- Даты посадок и задач хранятся строками; дата посадки проверяется в формате YYYY-MM-DD.
- SQLite динамически типизирована; TypeScript-типы не заменяют проверки данных на границе импорта.

## 6. Миграции и версия схемы

Текущий исходный код выставляет `PRAGMA user_version = 8`.

Известные добавочные изменения:
- В таблицу `plantings` добавляется `crop_catalog_id`, если колонки ещё нет.
- В `plantings` добавляется `planting_method` с DEFAULT 'sowing', если колонки ещё нет.
- В `crop_catalog` добавляются поля `temperature`, `diseases`, `pests`, `companions`, `rotation`, если их ещё нет.
- Создаётся таблица `garden_planner_tasks` и её индексы, если они отсутствуют.
- После инициализации устанавливается `user_version = 8`.

Важно: комментарии в исходнике упоминают schema v4/v7/v8, но отдельная централизованная таблица истории миграций не обнаружена. Перед следующей миграцией необходимо сверить реальные старые версии схемы, не полагаться только на комментарии.

## 7. Резервная копия

Формат в коде:
- `format: "my-ogorod-backup"`
- `schemaVersion: 1`
- `createdAt`: ISO timestamp
- `data`: beds, crops, crop_catalog, plantings, garden_task_completions, app_settings, garden_notes, garden_planner_tasks (последняя таблица опциональна для совместимости).

Restore должен:
1. проверить формат и версию;
2. проверить наличие массивов и типы полей;
3. проверить допустимые значения и ссылки;
4. выполнять замену в транзакции;
5. откатывать транзакцию при любой ошибке;
6. после восстановления проверять целостность БД и ссылки.

## 8. Обязательные проверки после изменения схемы

```sql
PRAGMA user_version;
PRAGMA integrity_check;
PRAGMA foreign_key_check;
PRAGMA table_info(beds);
PRAGMA table_info(crops);
PRAGMA table_info(crop_catalog);
PRAGMA table_info(plantings);
PRAGMA table_info(garden_task_completions);
PRAGMA table_info(garden_planner_tasks);
PRAGMA table_info(app_settings);
PRAGMA table_info(garden_notes);
PRAGMA table_info(diagnostic_logs);
PRAGMA index_list(plantings);
PRAGMA index_list(garden_planner_tasks);
```

Также проверять миграцию на копии базы с предыдущей версии, CRUD и round-trip backup → restore. Никогда не тестировать destructive migration на единственной пользовательской базе.
