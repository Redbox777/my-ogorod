import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { withTemporaryDatabase } from '../helpers/database.mjs';

const fixturesDirectory = join(dirname(fileURLToPath(import.meta.url)), '../fixtures');

test('fixture files match the SHA-256 values recorded in manifest.json', async () => {
  const manifest = JSON.parse(await readFile(join(fixturesDirectory, 'manifest.json'), 'utf8'));
  for (const fixture of manifest.fixtures) {
    const sql = await readFile(join(fixturesDirectory, fixture.path.split('/').at(-1)), 'utf8');
    const digest = createHash('sha256').update(sql, 'utf8').digest('hex');
    assert.equal(digest, fixture.sha256, fixture.id);
  }
});

const cases = [
  { file: 'schema-v4-a.sql', version: 4, tables: ['app_settings', 'beds', 'crop_catalog', 'crops', 'garden_task_completions', 'plantings'], indexes: ['idx_crop_catalog_category', 'idx_plantings_bed_id', 'idx_plantings_crop_catalog_id', 'idx_plantings_planted_on'], completionForeignKey: false, catalogColumns: 17 },
  { file: 'schema-v4-b.sql', version: 4, tables: ['app_settings', 'beds', 'crop_catalog', 'crops', 'garden_task_completions', 'plantings'], indexes: ['idx_crop_catalog_category', 'idx_plantings_bed_id', 'idx_plantings_crop_catalog_id', 'idx_plantings_planted_on'], completionForeignKey: true, catalogColumns: 17 },
  { file: 'schema-v6.sql', version: 6, tables: ['app_settings', 'beds', 'crop_catalog', 'crops', 'diagnostic_logs', 'garden_notes', 'garden_task_completions', 'plantings'], indexes: ['idx_crop_catalog_category', 'idx_plantings_bed_id', 'idx_plantings_crop_catalog_id', 'idx_plantings_planted_on'], completionForeignKey: true, catalogColumns: 17 },
  { file: 'schema-v7.sql', version: 7, tables: ['app_settings', 'beds', 'crop_catalog', 'crops', 'diagnostic_logs', 'garden_notes', 'garden_planner_tasks', 'garden_task_completions', 'plantings'], indexes: ['idx_crop_catalog_category', 'idx_planner_date_status', 'idx_planner_event_unique', 'idx_plantings_bed_id', 'idx_plantings_crop_catalog_id', 'idx_plantings_planted_on'], completionForeignKey: true, catalogColumns: 17 },
  { file: 'schema-v8.sql', version: 8, tables: ['app_settings', 'beds', 'crop_catalog', 'crops', 'diagnostic_logs', 'garden_notes', 'garden_planner_tasks', 'garden_task_completions', 'plantings'], indexes: ['idx_crop_catalog_category', 'idx_planner_date_status', 'idx_planner_event_unique', 'idx_plantings_bed_id', 'idx_plantings_crop_catalog_id', 'idx_plantings_planted_on'], completionForeignKey: true, catalogColumns: 22 },
];

for (const fixture of cases) {
  test(`${fixture.file}: creates the expected historical schema`, async () => {
    const sql = await readFile(join(fixturesDirectory, fixture.file), 'utf8');
    await withTemporaryDatabase(async ({ database }) => {
      database.exec(sql);
      const version = database.prepare('PRAGMA user_version').get().user_version;
      const tables = database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(row => row.name);
      const indexes = database.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(row => row.name);
      const catalogColumns = database.prepare('PRAGMA table_info(crop_catalog)').all();
      const plantingColumns = database.prepare('PRAGMA table_info(plantings)').all();
      const completionForeignKeys = database.prepare('PRAGMA foreign_key_list(garden_task_completions)').all();
      const plantingForeignKeys = database.prepare('PRAGMA foreign_key_list(plantings)').all();
      assert.equal(version, fixture.version);
      assert.deepEqual(tables, fixture.tables);
      assert.deepEqual(indexes, fixture.indexes);
      assert.equal(catalogColumns.length, fixture.catalogColumns);
      if (fixture.version === 8) {
        assert.deepEqual(catalogColumns.slice(-5).map(column => column.name), ['temperature', 'diseases', 'pests', 'companions', 'rotation']);
      }
      assert.equal(plantingColumns.length, 11);
      assert.deepEqual(Object.fromEntries(plantingForeignKeys.map(row => [row.from, row.on_delete])), { crop_catalog_id: 'SET NULL', crop_id: 'RESTRICT', bed_id: 'CASCADE' });
      assert.equal(completionForeignKeys.length, fixture.completionForeignKey ? 1 : 0);
      if (fixture.version >= 7) {
        const plannerForeignKeys = database.prepare('PRAGMA foreign_key_list(garden_planner_tasks)').all();
        assert.equal(plannerForeignKeys.length, 1);
        assert.equal(plannerForeignKeys[0].from, 'planting_id');
        assert.equal(plannerForeignKeys[0].on_delete, 'SET NULL');
        const plannerIndexes = database.prepare('PRAGMA index_list(garden_planner_tasks)').all();
        assert.equal(plannerIndexes.find(index => index.name === 'idx_planner_event_unique').partial, 1);
      }
      if (fixture.completionForeignKey) {
        assert.equal(completionForeignKeys[0].table, 'plantings');
        assert.equal(completionForeignKeys[0].on_delete, 'CASCADE');
      }
      assert.equal(database.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
      assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
    });
  });
}

test('v4-a and v4-b preserve their distinct completion foreign-key behavior', async () => {
  const noForeignKeySql = await readFile(join(fixturesDirectory, 'schema-v4-a.sql'), 'utf8');
  const withForeignKeySql = await readFile(join(fixturesDirectory, 'schema-v4-b.sql'), 'utf8');
  await withTemporaryDatabase(async ({ database }) => {
    database.exec(noForeignKeySql);
    database.prepare("INSERT INTO garden_task_completions (event_id, planting_id, event_date, title) VALUES ('orphan', 999, '2027-01-01', 'historical')").run();
    assert.equal(database.prepare('SELECT count(*) AS count FROM garden_task_completions').get().count, 1);
  });
  await withTemporaryDatabase(async ({ database }) => {
    database.exec(withForeignKeySql);
    assert.throws(() => database.prepare("INSERT INTO garden_task_completions (event_id, planting_id, event_date, title) VALUES ('orphan', 999, '2027-01-01', 'historical')").run(), /FOREIGN KEY constraint failed/);
  });
});

test('v7/v8 planner index enforces uniqueness only for non-null event IDs', async () => {
  const sql = await readFile(join(fixturesDirectory, 'schema-v8.sql'), 'utf8');
  await withTemporaryDatabase(async ({ database }) => {
    database.exec(sql);
    const insert = database.prepare("INSERT INTO garden_planner_tasks (id, source, event_id, title, task_date) VALUES (?, 'manual', ?, 'task', '2027-01-01')");
    insert.run('task-1', 'event-1');
    assert.throws(() => insert.run('task-2', 'event-1'), /UNIQUE constraint failed/);
    insert.run('task-3', null);
    insert.run('task-4', null);
  });
});
