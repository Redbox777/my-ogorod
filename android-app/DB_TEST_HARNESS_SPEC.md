# DB_TEST_HARNESS_SPEC.md
# Спецификация изолированного тестового стенда SQLite

- **Проект:** Android-приложение «Мой огород»
- **Репозиторий:** `Redbox777/my-ogorod`
- **Целевая ветка:** `architecture/android-modularization-plan`
- **Статус:** host-side harness реализован (Cycle 1–5 и failure-recovery follow-up); DB suite подключён к GitHub Actions. Проверка на настоящем Expo SQLite/Android runtime остаётся отдельным следующим уровнем.
- **Дата фиксации:** 2027-01-01
- **Область действия:** только Android-проект в `android-app/`; PWA `my-ogorod-v1/` исключена.

## 1. Назначение

Документ определяет архитектуру отдельного DB Test Harness для проверки SQLite-схемы, исторических состояний, целостности и сценариев сохранности данных.

Стенд должен помогать обнаруживать ошибки в SQL и миграционных сценариях до выпуска APK. Он не заменяет проверки в Android runtime и не является доказательством исправности пользовательской базы данных.

**Главное ограничение:** тестовая реализация не должна незаметно дублировать или подменять production-логику миграции и backup/restore. Пока эта логика связана с Expo SQLite, тесты на Node могут проверять только явно выделенные общие компоненты либо независимо подтверждённые SQL-артефакты. Для проверки реального production-пути требуется отдельный integration test на Expo SQLite.

## 2. Текущая исходная точка

Согласно аудиту в `DB_SAFETY_BASELINE.md`:

- production storage использует `expo-sqlite` и файл `my-ogorod.db`;
- включены WAL и foreign keys;
- текущий маркер схемы — `PRAGMA user_version = 8`;
- инициализация использует `CREATE TABLE IF NOT EXISTS`, проверки `PRAGMA table_info`, additive `ALTER TABLE` и создание индексов;
- `user_version` сейчас не является полноценным диспетчером последовательных миграций;
- backup имеет формат `my-ogorod-backup`, `schemaVersion: 1`;
- restore выполняет транзакционную замену данных и проверки целостности;
- автоматические DB migration/restore regression tests в текущем CI не обнаружены.

Исторический аудит выявил два разных состояния с `user_version = 4`: один snapshot содержит FK у `garden_task_completions`, другой — нет. Поэтому одного значения `user_version` недостаточно для идентификации исторической схемы.

Для отдельного перехода с маркером v5 подтверждённого migration snapshot не найдено. Не создавать фиктивный v5 fixture.

## 3. Цели и границы

### 3.1 Цели

1. Создать воспроизводимые тестовые SQLite-файлы.
2. Зафиксировать исторические схемы с точной привязкой к Git commit.
3. Проверять таблицы, колонки, индексы, foreign keys и PRAGMA.
4. Проверять сохранность синтетических данных при тестируемых upgrade/restore операциях.
5. Проверять откат транзакций при ошибках.
6. Сравнивать содержимое таблиц до и после операций.
7. Подключить независимый DB test step к CI после появления реальных тестов.
8. Не иметь доступа к пользовательской базе и не менять production runtime ради удобства тестов.

### 3.2 Не входит в первый этап

- рефакторинг `src/garden/database.ts`;
- изменение production-схемы или `user_version`;
- изменение backup format или restore;
- создание новой миграционной системы;
- запуск тестов на телефоне пользователя;
- APK build/release;
- изменение старой PWA;
- утверждение, что Node SQLite полностью эквивалентна SQLite внутри Expo.

## 4. Технологический выбор

Первичный выбор:

| Назначение | Инструмент |
|---|---|
| Runtime | Node.js 22.13.x, версия фиксируется в CI |
| SQLite для host-side тестов | встроенный модуль `node:sqlite` |
| Test runner | встроенный `node:test` |
| Assertions | `node:assert/strict` |
| Формат тестов | JavaScript ES modules, `.mjs` |
| Тестовые базы | временные файлы в отдельной директории |
| Дополнительные npm-пакеты | не требуются на начальном этапе |

### 4.1 Ограничение Node SQLite

В Node.js 22.13 `node:sqlite` доступен без отдельного `--experimental-sqlite` флага, но API остаётся экспериментальным / Active Development. Поэтому:

- использовать только в dev/test-контуре;
- зафиксировать Node 22.13.x в CI;
- изолировать импорт и операции с БД за helper-модулем;
- не использовать `node:sqlite` в production-приложении;
- пересматривать статус API при обновлении Node;
- при несовместимых изменениях иметь возможность заменить адаптер на `better-sqlite3` или иной host-side backend.

`node:test` — штатный test runner Node.js. Никаких утверждений о полной изоляции процессов между тестами не делать: каждый тест обязан самостоятельно создавать и закрывать свои ресурсы.

### 4.2 Почему не другие варианты

- **Expo SQLite / Jest:** полезны для прикладных тестов, но Jest сам по себе не предоставляет настоящий Android native runtime. Нужен отдельный Android integration слой.
- **better-sqlite3:** зрелая альтернатива, но добавляет native dependency и сборочную/бинарную совместимость в CI. На старте не требуется.
- **SQLite CLI:** полезен для ручной диагностики и независимых SQL-проверок, но не выбран основным API стенда.
- **sql.js:** не выбран, поскольку WASM SQLite не является production Expo binding и добавит ещё один вариант SQLite-среды.

Host-side тесты не должны трактоваться как доказательство совпадения версии SQLite, compile options или поведения нативного драйвера с Expo SQLite.

## 5. Размещение и структура

Предлагаемая структура:

```text
android-app/
├── tests/
│   └── db/
│       ├── fixtures/
│       │   ├── schema-v1/
│       │   ├── schema-v2/
│       │   ├── schema-v3/
│       │   ├── schema-v4-a/
│       │   ├── schema-v4-b/
│       │   ├── schema-v6/
│       │   ├── schema-v7/
│       │   └── schema-v8/
│       ├── data/
│       │   ├── minimal-garden.sql
│       │   ├── populated-garden.sql
│       │   └── edge-cases.sql
│       ├── helpers/
│       │   ├── database.mjs
│       │   ├── fixture-loader.mjs
│       │   ├── schema-inspector.mjs
│       │   ├── snapshot.mjs
│       │   └── assertions.mjs
│       ├── migrations/
│       ├── integrity/
│       ├── backup/
│       └── manifest.json
└── package.json
```

Структура является целевой. Создавать пустые папки или файлы без тестового содержимого не требуется.

Тестовый код не размещается в `src/`, не импортируется production-приложением и не включается в APK.

## 6. Исторические fixtures и provenance

Каждый fixture должен представлять конкретное историческое состояние схемы, подтверждённое Git snapshot.

Минимальный набор:

| Fixture ID | Состояние | Особенность |
|---|---|---|
| `schema-v1` | v1 | исходные beds, crops, plantings |
| `schema-v2` | v2 | crop_catalog |
| `schema-v3` | v3 | plantings.crop_catalog_id |
| `schema-v4-a` | исторический вариант v4 | completion table без FK на plantings |
| `schema-v4-b` | исторический вариант v4 | completion table с FK на plantings |
| `schema-v6` | v6 | notes и diagnostic logs |
| `schema-v7` | v7 | planner table и indexes |
| `schema-v8` | v8 | дополнительные поля crop_catalog |

v5 отсутствует до обнаружения подтверждённого snapshot.

Для каждого fixture в `manifest.json` указывать:

- стабильный fixture ID;
- исходный Git commit SHA;
- исходный путь/источник DDL;
- ожидаемый `user_version`;
- SHA-256 файла fixture;
- таблицы, колонки, индексы и FK;
- известные особенности и ограничения;
- способ получения: точная копия исходного DDL или документированная реконструкция.

Предпочтительна точная воспроизводимая схема из исходного кода на указанном commit. Если snapshot требует реконструкции, это явно маркируется; реконструированный fixture не выдаётся за оригинальный файл production DB.

**Запрет:** не придумывать исторические SQL-схемы на основании только названия версии или текущей схемы.

## 7. Синтетические наборы данных

Fixtures схемы и fixtures данных — разные сущности.

Наборы данных должны быть синтетическими и не содержать пользовательских записей, реальных имён, координат или содержимого личного дневника.

Рекомендуемые наборы:

- **minimal:** минимальные корректные записи для каждой сущности;
- **populated:** несколько грядок, культур, посадок, задач, настроек и заметок с взаимными связями;
- **edge-cases:** допустимые NULL, пустые строки, нули, даты на границах, необязательные ссылки и длинные текстовые поля.

Набор должен покрывать все таблицы, входящие в backup, кроме `diagnostic_logs`, которая намеренно не включается в backup.

## 8. Безопасность тестовых баз

Обязательные требования:

1. Каждый тест создаёт уникальную временную директорию и отдельный DB-файл.
2. Имя тестовой базы не должно совпадать с `my-ogorod.db`.
3. Перед открытием файла helper проверяет, что путь находится внутри выделенной временной директории теста.
4. Production database module не импортируется тестовым harness напрямую.
5. Тесты не подключают Android device и не читают app sandbox.
6. Соединения закрываются в `finally` / teardown.
7. Временные файлы удаляются после теста; при аварийном завершении CI очищает только собственную test temp directory.
8. Запрещены команды очистки каталогов, если целевой путь не прошёл проверку принадлежности test temp root.
9. Никакие пользовательские backup-файлы не используются как fixtures.
10. Неудачный тест сохраняет минимальный диагностический вывод, но не копирует личные данные.

## 9. Категории и сценарии тестов

Сценарии ниже — требования к будущей реализации, а не утверждение, что они уже существуют или выполняются.

### 9.1 Структура и целостность

- **DB-01 Clean schema:** открыть чистый fixture и сверить ожидаемые таблицы/колонки.
- **DB-02 Indexes:** проверить наличие, состав и уникальность ожидаемых индексов.
- **DB-03 Foreign keys:** проверить определения FK и их действия CASCADE / RESTRICT / SET NULL.
- **DB-04 Integrity:** выполнить `PRAGMA integrity_check` и ожидать `ok`.
- **DB-05 Foreign key check:** выполнить `PRAGMA foreign_key_check` и ожидать пустой результат.

### 9.2 Инициализация и upgrade

- **DB-06 Repeated initialization:** повторить инициализацию на одной тестовой БД и проверить отсутствие нежелательных изменений.
- **DB-07 Historical fixture compatibility:** проверить каждый подтверждённый исторический fixture отдельно.
- **DB-08 Upgrade preservation:** сравнить синтетические записи до и после перехода на актуальную схему.
- **DB-09 Idempotency:** повторно выполнить поддерживаемую операцию инициализации и сравнить schema/data snapshots.
- **DB-10 Interrupted operation:** искусственно вызвать ошибку на disposable DB и проверить ожидаемое состояние после прерывания.
- **DB-11 Partial schema detection:** обнаружить частично применённые DDL-изменения; не считать успешный повторный запуск доказательством корректного восстановления без явных assertions.

Важно: DB-07/08 не могут считаться тестами production migration path, пока миграционная логика не вынесена в общий исполняемый модуль. До этого они проверяют только зафиксированные схемы и явно реализованные тестовые преобразования.

### 9.3 Backup и restore

- **DB-12 Backup format validation:** проверить формат, schemaVersion и обязательные поля на синтетических данных.
- **DB-13 Backup round trip:** экспортировать, восстановить и сравнить содержимое.
- **DB-14 Older backup compatibility:** проверить backup без необязательного раздела planner tasks.
- **DB-15 Invalid backup:** проверить отклонение некорректных данных.
- **DB-16 Restore rollback:** вызвать ошибку внутри транзакции и проверить, что исходное содержимое восстановлено.

Пока backup/restore напрямую зависят от Expo SQLite, эти сценарии выполняются только для логики, которая действительно вынесена в общий модуль, либо на Android integration уровне. Самописная копия алгоритма не считается проверкой production restore.

### 9.4 Snapshot comparison

Для таблиц формировать каноническое представление:

- сортировка по первичному ключу или документированному стабильному ключу;
- фиксированный порядок колонок;
- сохранение различий между SQL NULL, пустой строкой, числом 0 и текстом "0";
- предсказуемое представление чисел и текстовых значений;
- SHA-256 канонического содержимого каждой таблицы;
- row count отдельно от hash;
- schema snapshot отдельно от data snapshot.

Если таблица не имеет стабильного ключа, порядок строк нельзя считать значимым; для неё требуется детерминированная сортировка по всем выбранным полям с обработкой NULL.

## 10. Граница Node ↔ Expo SQLite

Архитектура должна предусматривать два независимых уровня.

### Уровень A — host-side DB tests

Используют `node:sqlite` и временные файлы. Проверяют SQL, fixtures, структурные assertions, snapshots и общую логику, если она выделена в модуль без Expo-зависимостей.

### Уровень B — Android integration tests

Используют реальную Expo SQLite в Android runtime и проверяют:

- открытие тестовой базы;
- фактическую инициализацию production database module;
- миграцию/upgrade на disposable app data;
- PRAGMA и ограничения в используемом runtime;
- backup/restore через production repository;
- сохранность данных при обновлении приложения.

Upgrade test на существующей установке требует того же `applicationId` и совместимой подписи APK. Нельзя удалять приложение или очищать данные на основном устройстве ради такого теста. Использовать отдельный эмулятор или тестовую установку.

Host-side success не заменяет Android integration success.

## 11. CI-интеграция

После появления исполняемых тестов добавить отдельный CI step:

1. Checkout.
2. Setup фиксированной версии Node.js 22.13.x.
3. Установка существующих зависимостей.
4. DB Test Harness.
5. Expo dependency check.
6. TypeScript typecheck.
7. Остальные существующие проверки и APK build.

Предпочтительно использовать штатное обнаружение файлов Node test runner после проверки на целевой версии Node. Команду запуска фиксировать в package script только после появления первого рабочего набора тестов и проверки shell-совместимости CI.

Не объявлять DB test step обязательным до тех пор, пока тесты реально добавлены и проверены на CI. Отдельно проверить, что workflow запускается на целевой архитектурной ветке и pull requests.

## 12. Порядок реализации

Работать небольшими отдельными циклами:

1. **Cycle 1 — Harness skeleton:** создать helpers для безопасной временной БД и проверить запуск одного минимального теста. Без импорта production DB module.
2. **Cycle 2 — Schema fixtures:** добавить manifest и fixtures только с подтверждённым provenance.
3. **Cycle 3 — Integrity assertions:** таблицы, колонки, индексы, FK, integrity_check.
4. **Cycle 4 — Historical compatibility:** тестировать исторические состояния; отделить проверки snapshots от реальных production migrations.
5. **Cycle 5 — Shared migration logic:** только после отдельного архитектурного решения выделить исполняемую миграционную логику.
6. **Cycle 6 — Backup/restore logic:** только после определения безопасной общей границы с Expo SQLite.
7. **Cycle 7 — CI integration:** подключить DB tests и проверить CI на ветке.
8. **Cycle 8 — Android integration:** отдельная проверка production Expo SQLite и upgrade/restore на disposable environment.

Каждый цикл требует собственного плана, критериев приёмки, review diff и фиксации результата. Следующий цикл не начинается до завершения предыдущего.

## 13. Критерии приёмки стенда

Стенд можно считать реализованным на host-side уровне, когда:

- все тесты запускаются одной документированной командой;
- каждый тест использует собственную временную БД;
- production DB и пользовательские данные недоступны тестам;
- fixtures имеют проверяемый provenance;
- schema/data snapshots детерминированы;
- тесты выявляют нарушение FK и integrity;
- ошибки тестов не оставляют ресурсы открытыми;
- CI выполняет DB suite и корректно показывает failure;
- отчёт явно различает host-side и Android runtime результаты.

Полная проверка production DB migration/backup требует дополнительно успешного Android integration suite.

## 14. Управление изменениями

- Этот документ задаёт целевую спецификацию, но не разрешает массовый рефакторинг.
- Изменения production DB, миграций, backup format и repository требуют отдельного согласования.
- Любой новый fixture должен иметь provenance и review.
- Изменение исторического fixture после фиксации требует объяснения и обновления manifest/hash.
- При обнаружении расхождения между документацией и исходниками сначала фиксируется факт, затем согласуется изменение.
- Не менять PWA `my-ogorod-v1/`.
- Не понижать Expo SDK 58.
- Не тестировать на основной пользовательской базе.

## 15. Связанные документы

- `ARCHITECTURE_PLAN.md` — архитектурный договор Android-приложения.
- `DB_SAFETY_BASELINE.md` — аудит SQLite, backup/restore и рисков.
- `V1.0_SCREEN_MAP.md` — карта экранов; использовать с учётом актуальной структуры приложения.

## 16. Текущий статус

| Область | Статус |
|---|---|
| Архитектурный план | Зафиксирован |
| DB safety audit | Зафиксирован |
| Выбор host-side test technology | Согласован |
| DB Test Harness specification | Согласована |
| Test harness implementation | Изолированный helper, исторические fixtures, snapshot helper, Node adapter, общий production schema initializer и тесты восстановления после прерывания; зафиксировано в Git |
| Historical fixtures | 5 SQL fixtures созданы и проверены: hash, таблицы, колонки, индексы, FK, integrity_check и foreign_key_check; v1-v3 и v5 не подтверждены и не созданы |
| DB tests | 28/28 успешно в GitHub Actions run 304 на Node.js 22.13; включены 5 исторических upgrade fixtures, чистая БД, сохранность данных, idempotency, частичное прерывание и rollback planner transaction |
| CI DB step | Подключён как `npm run test:db`; GitHub Actions checks job завершился успешно в run 304 |
| Android integration tests | Не выполнялись; host-side тесты используют Node SQLite adapter. Реальный Expo SQLite Android runtime остаётся отдельной проверкой |
| Пользовательская БД | Не читалась и не изменялась; все сценарии выполнялись на изолированных временных БД |

### Cycle 4 — synthetic data and preservation snapshots

Added `tests/db/helpers/snapshot.mjs`, a read-only deterministic snapshot helper. It records each user table's row count and SHA-256 over canonical column/row values, orders rows by primary key (or all columns when no primary key exists), preserves `NULL`, empty text, numeric zero and text zero as distinct JSON values, and rejects BLOB values rather than silently coercing them.

Added `tests/db/integrity/synthetic-preservation.test.mjs` with synthetic garden records against all five verified historical fixtures. The scenarios check repeatable snapshots, representative table row counts, declared foreign-key consistency, `integrity_check`, detection of an edited row, restoration to the exact baseline, distinction between edge-case values, and detection of deleted rows. The data is synthetic and contains no user records.

**Cycle 4 local verification completed:** `node --test tests/db/integrity/*.test.mjs` on Node v22.16.0 — 20 tests passed, 0 failed, 0 skipped. The five locally materialized SQL fixtures matched the SHA-256 digests in the GitHub provenance manifest exactly; all five schemas passed structural, FK and integrity checks, and all eight synthetic/snapshot scenarios passed. The expected `node:sqlite` ExperimentalWarning was emitted. Node v22.13.x, GitHub Actions/CI and Android Expo SQLite runtime remain unverified. No production migration, database, backup/restore code, package.json, CI workflow, Expo runtime, APK, or PWA was changed.

**Итог:** этот документ фиксирует границы и план будущего тестового стенда. Он не подтверждает, что миграции, backup/restore или пользовательская база уже прошли тестирование.


### Cycle 5 — shared production schema initializer

**Цель:** host-side тесты должны исполнять ту же функцию инициализации схемы, которую вызывает Android-приложение, а не независимую копию SQL.

Изменения:
- Добавлен `src/garden/databaseSchema.js` — общий production-модуль создания таблиц, проверки колонок, additive `ALTER TABLE`, индексов, planner schema и `user_version=8`.
- Добавлен `src/garden/databaseSchema.d.ts` — TypeScript-контракт минимального интерфейса БД.
- `src/garden/database.ts` оставлен владельцем Expo SQLite lifecycle: открывает `my-ogorod.db`, включает WAL и foreign keys, вызывает общий schema initializer и сохраняет прежний cached-promise/error-reset behavior.
- Добавлен `tests/db/helpers/node-sqlite-adapter.mjs` — test-only адаптер Node `node:sqlite` к async-интерфейсу общего модуля.
- Добавлен `tests/db/integrity/production-schema-initialization.test.mjs` — пять исторических upgrade-сценариев (v4-a, v4-b, v6, v7, v8) и чистая база. Тесты сравнивают все существовавшие до обновления колонки и строки, проверяют текущие schema markers, integrity/FK checks и повторную инициализацию.

**Локальная проверка Cycle 5:** Node v22.16.0 — `node --test tests/db/integrity/*.test.mjs`: 26 tests passed, 0 failed, 0 skipped. TypeScript boundary проверен отдельным строгим compile-check с локальным минимальным Expo SQLite declaration stub; это не является полным проектным typecheck и не заменяет Expo build.

**Границы результата:** Node tests импортируют общий исполняемый production schema initializer, используемый `database.ts`, поэтому это не копия миграционного SQL. Тесты используют Node SQLite через адаптер, а не настоящий Expo SQLite driver. Node.js 22.13, GitHub Actions DB suite и полный TypeScript typecheck подтверждены отдельным CI run. Expo Android bundling/runtime проверяется Release APK build job; результат сборки на момент этого обновления ещё ожидается. Реальная установка и проверка на Android-устройстве не выполнялись. Пользовательская БД не открывалась и не изменялась. Backup/restore и PWA не менялись.

**Review caveat:** исторические v4-a и v4-b сохраняют различие в FK completion table: initializer не перестраивает существующую таблицу. Это соответствует текущей additive-логике и зафиксировано тестами; Cycle 5 не вводит нормализацию исторических схем.

**Итог Cycle 5:** общий production initializer выделен и покрыт host-side тестами. Для следующего уровня остаются отдельные задачи: проверка Node 22.13 и CI; затем Android integration на настоящем Expo SQLite в disposable environment.


### Cycle 5 follow-up — failure recovery tests

Добавлен `tests/db/integrity/migration-failure-recovery.test.mjs` (commit `245a80874b59787dbf47b09fa84192659dbc7f9f`).

Новые сценарии:
- искусственный сбой во время последовательного additive ALTER TABLE; проверяется сохранность исходных строк, обнаружение частичной схемы и успешное завершение повторным запуском;
- искусственный сбой внутри planner schema transaction перед записью `user_version=8`; проверяется rollback planner table/indexes, сохранение прежнего version marker и успешный повторный запуск.

**CI run 304:** Node.js 22.13; DB tests — 28 passed, 0 failed, 0 skipped; `npx expo install --check` — success; `npm run typecheck` — success. Build standalone Release APK на момент фиксации этого дополнения ещё выполняется.

**Dependency audit:** 3 moderate advisories остаются в цепочке Expo → `@expo/fingerprint@0.22.0` → `minimatch@10.2.6`; high/critical vulnerabilities — 0. Автоматическое предложение npm требует downgrade Expo до SDK 52, что запрещено архитектурными ограничениями проекта; major override minimatch без совместимого regression test не применялся.

**Следующая граница:** после успешного APK build host-side Cycle 5 можно считать проверенным. Реальный Expo SQLite Android integration, backup/restore и upgrade на disposable Android environment остаются отдельными этапами; это не подтверждается Node tests.
