import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
const require = createRequire(import.meta.url);
const { initializeDatabaseSchema } = require('../../../src/garden/databaseSchema.js');
import { createNodeSqliteAdapter } from '../helpers/node-sqlite-adapter.mjs';
import { withTemporaryDatabase } from '../helpers/database.mjs';
import { createDataSnapshot } from '../helpers/snapshot.mjs';

const fixturesDirectory = join(dirname(fileURLToPath(import.meta.url)), '../fixtures');
const fixtures = ['schema-v4-a.sql', 'schema-v4-b.sql', 'schema-v6.sql', 'schema-v7.sql', 'schema-v8.sql'];

function snapshotExistingRows(database, baseline = null) {
  const tables = baseline
    ? Object.keys(baseline)
    : database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(row => row.name);
  return Object.fromEntries(tables.map(table => {
    const names = baseline
      ? baseline[table].columns
      : database.prepare(`PRAGMA table_info("${table}")`).all().map(column => column.name);
    const primaryKeys = database.prepare(`PRAGMA table_info("${table}")`).all()
      .filter(column => column.pk > 0).sort((a, b) => a.pk - b.pk).map(column => column.name);
    const order = primaryKeys.length ? primaryKeys : names;
    const rows = database.prepare(`SELECT ${names.map(name => `"${name}"`).join(', ')} FROM "${table}" ORDER BY ${order.map(name => `"${name}"`).join(', ')}`).all();
    return [table, { columns: names, rows }];
  }));
}

function seedExistingRows(database) {
  database.exec(`
    INSERT INTO beds (id, name, description) VALUES (101, 'Preserve bed', NULL);
    INSERT INTO crops (id, name, normalized_name) VALUES (201, 'Preserve crop', 'preserve-crop');
    INSERT INTO crop_catalog (id, slug, name, category, sowing_method, harvest_basis, sowing_depth_cm, plant_spacing_cm, row_spacing_cm, sunlight, watering, soil, harvest, care_notes)
    VALUES (301, 'preserve-crop', 'Preserve crop', 'vegetables', 'direct', 'from sowing', '1', '20', '30', 'sun', 'moderate', 'loam', 'harvest', '');
    INSERT INTO plantings (id, bed_id, crop_id, planted_on, quantity, notes, crop_catalog_id)
    VALUES (401, 101, 201, '2027-04-01', '0', '', 301);
    INSERT INTO garden_task_completions (event_id, planting_id, event_date, title)
    VALUES ('preserve-event', 401, '2027-04-02', 'Preserve completion');
    INSERT INTO app_settings (setting_key, setting_value) VALUES ('preserve.key', '0');
  `);
  const tables = new Set(database.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(row => row.name));
  if (tables.has('garden_notes')) database.exec("INSERT INTO garden_notes (id, title, body) VALUES (501, 'Preserve note', 'note body');");
  if (tables.has('diagnostic_logs')) database.exec("INSERT INTO diagnostic_logs (id, area, message) VALUES (601, 'test', 'synthetic diagnostic');");
  if (tables.has('garden_planner_tasks')) database.exec("INSERT INTO garden_planner_tasks (id, source, planting_id, title, task_date) VALUES ('preserve-planner', 'manual', 401, 'Preserve planner task', '2027-04-03');");
}

for (const fixture of fixtures) {
  test(`${fixture}: production initializer upgrades schema and preserves existing rows`, async () => {
    const sql = await readFile(join(fixturesDirectory, fixture), 'utf8');
    await withTemporaryDatabase(async ({ database }) => {
      database.exec('PRAGMA foreign_keys = ON;');
      database.exec(sql);
      seedExistingRows(database);
      const before = createDataSnapshot(database);
      const existingRowsBefore = snapshotExistingRows(database);

      const adapter = createNodeSqliteAdapter(database);
      await initializeDatabaseSchema(adapter);

      const after = createDataSnapshot(database);
      const existingRowsAfter = snapshotExistingRows(database, existingRowsBefore);
      assert.deepEqual(existingRowsAfter, existingRowsBefore, `${fixture}: every pre-existing column and row must be preserved`);
      for (const table of ['beds', 'crops', 'crop_catalog', 'plantings', 'garden_task_completions', 'app_settings']) {
        assert.equal(after[table].rowCount, before[table].rowCount, `${fixture}: row count ${table}`);
      }
      assert.equal(database.prepare('SELECT name FROM beds WHERE id = 101').get().name, 'Preserve bed');
      assert.equal(database.prepare('SELECT quantity FROM plantings WHERE id = 401').get().quantity, '0');
      assert.equal(database.prepare("SELECT setting_value FROM app_settings WHERE setting_key = 'preserve.key'").get().setting_value, '0');
      assert.equal(database.prepare('PRAGMA user_version').get().user_version, 8);
      const catalogColumns = database.prepare('PRAGMA table_info(crop_catalog)').all().map(row => row.name);
      for (const column of ['temperature', 'diseases', 'pests', 'companions', 'rotation']) assert.ok(catalogColumns.includes(column));
      const plantingColumns = database.prepare('PRAGMA table_info(plantings)').all().map(row => row.name);
      assert.ok(plantingColumns.includes('crop_catalog_id'));
      assert.ok(plantingColumns.includes('planting_method'));
      assert.equal(database.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
      assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);

      await initializeDatabaseSchema(adapter);
      assert.deepEqual(createDataSnapshot(database), after, 'second initialization must be idempotent');
    });
  });
}

test('clean database: production initializer creates the current schema', async () => {
  await withTemporaryDatabase(async ({ database }) => {
    database.exec('PRAGMA foreign_keys = ON;');
    await initializeDatabaseSchema(createNodeSqliteAdapter(database));
    assert.equal(database.prepare('PRAGMA user_version').get().user_version, 8);
    assert.equal(database.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
  });
});
