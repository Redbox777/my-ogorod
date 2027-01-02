import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { withTemporaryDatabase } from '../helpers/database.mjs';
import { createDataSnapshot } from '../helpers/snapshot.mjs';

const fixturesDirectory = join(dirname(fileURLToPath(import.meta.url)), '../fixtures');
const fixtureFiles = [
  'schema-v4-a.sql',
  'schema-v4-b.sql',
  'schema-v6.sql',
  'schema-v7.sql',
  'schema-v8.sql',
];

function seedSyntheticGarden(database) {
  database.exec(`
    INSERT INTO beds (id, name, description, created_at)
    VALUES (11, 'Synthetic bed', NULL, '2027-01-02T08:00:00Z'),
           (12, 'Edge bed', '', '2027-01-02T08:01:00Z');
    INSERT INTO crops (id, name, normalized_name, created_at)
    VALUES (21, 'Synthetic tomato', 'synthetic-tomato', '2027-01-02T08:00:00Z');
    INSERT INTO crop_catalog (
      id, slug, name, category, sowing_method, days_to_harvest_min,
      days_to_harvest_max, harvest_basis, sowing_depth_cm, plant_spacing_cm,
      row_spacing_cm, sunlight, watering, soil, harvest, repeat_sowing_days, care_notes
    ) VALUES
      (31, 'synthetic-tomato', 'Synthetic tomato', 'vegetables', 'seedling', 0,
       90, 'from planting', '1', '40', '60', 'sun', 'moderate', 'loam',
       'synthetic harvest', NULL, ''),
      (32, 'synthetic-pea', 'Synthetic pea', 'legumes', 'direct', NULL,
       70, 'from sowing', '3', '10', '30', 'sun', 'moderate', 'loam',
       'synthetic harvest', 0, 'edge case');
    INSERT INTO plantings (
      id, bed_id, crop_id, variety, planted_on, quantity, notes,
      created_at, updated_at, crop_catalog_id, planting_method
    ) VALUES
      (41, 11, 21, NULL, '2027-04-15', '3', NULL,
       '2027-01-02T08:00:00Z', '2027-01-02T08:00:00Z', 31, 'sowing'),
      (42, 12, 21, '', '2027-04-16', '0', '',
       '2027-01-02T08:01:00Z', '2027-01-02T08:01:00Z', 32, 'seedling');
    INSERT INTO garden_task_completions
      (event_id, planting_id, event_date, title, completed_at)
    VALUES ('synthetic-event-41', 41, '2027-04-20', 'Water synthetic tomato', '2027-01-02T08:02:00Z');
    INSERT INTO app_settings (setting_key, setting_value)
    VALUES ('synthetic.theme', 'dark'), ('synthetic.counter', '0');
  `);

  const tables = database.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('garden_notes','diagnostic_logs','garden_planner_tasks') ORDER BY name",
  ).all().map(row => row.name);

  if (tables.includes('garden_notes')) {
    database.exec(`
      INSERT INTO garden_notes (id, title, body, created_at, updated_at)
      VALUES (51, 'Synthetic note', '', '2027-01-02T08:03:00Z', '2027-01-02T08:03:00Z');
    `);
  }
  if (tables.includes('diagnostic_logs')) {
    database.exec(`
      INSERT INTO diagnostic_logs (id, area, message, created_at)
      VALUES (61, 'synthetic-test', 'No personal data', '2027-01-02T08:04:00Z');
    `);
  }
  if (tables.includes('garden_planner_tasks')) {
    database.prepare(`
      INSERT INTO garden_planner_tasks
        (id, source, event_id, planting_id, title, description, crop_name, bed_name, task_date, status)
      VALUES (?, 'manual', NULL, 41, ?, '', 'Synthetic tomato', 'Synthetic bed', '2027-04-21', 'planned')
    `).run('synthetic-planner-1', 'Synthetic planner task');
  }
}

for (const fixtureFile of fixtureFiles) {
  test(`${fixtureFile}: synthetic records retain stable table snapshots`, async () => {
    const sql = await readFile(join(fixturesDirectory, fixtureFile), 'utf8');
    await withTemporaryDatabase(async ({ database }) => {
      database.exec(sql);
      seedSyntheticGarden(database);

      const before = createDataSnapshot(database);
      const repeated = createDataSnapshot(database);
      assert.deepEqual(repeated, before, 'a read-only repeat must produce the same snapshot');

      assert.equal(before.beds.rowCount, 2);
      assert.equal(before.crops.rowCount, 1);
      assert.equal(before.crop_catalog.rowCount, 2);
      assert.equal(before.plantings.rowCount, 2);
      assert.equal(before.garden_task_completions.rowCount, 1);
      assert.equal(before.app_settings.rowCount, 2);

      const fkViolations = database.prepare('PRAGMA foreign_key_check').all();
      assert.deepEqual(fkViolations, [], 'synthetic relational data must satisfy declared foreign keys');
      assert.equal(database.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    });
  });
}

test('snapshot detects a changed row and returns to baseline after exact restoration', async () => {
  const sql = await readFile(join(fixturesDirectory, 'schema-v8.sql'), 'utf8');
  await withTemporaryDatabase(async ({ database }) => {
    database.exec(sql);
    seedSyntheticGarden(database);
    const baseline = createDataSnapshot(database);

    database.prepare("UPDATE beds SET name = 'Changed synthetic bed' WHERE id = 11").run();
    const changed = createDataSnapshot(database);
    assert.notEqual(changed.beds.sha256, baseline.beds.sha256);
    assert.equal(changed.beds.rowCount, baseline.beds.rowCount);

    database.prepare("UPDATE beds SET name = 'Synthetic bed' WHERE id = 11").run();
    assert.deepEqual(createDataSnapshot(database), baseline);
  });
});

test('snapshot preserves NULL, empty text, numeric zero and text zero as distinct values', async () => {
  await withTemporaryDatabase(async ({ database }) => {
    database.exec(`
      CREATE TABLE snapshot_edge_cases (
        id INTEGER PRIMARY KEY,
        nullable_value TEXT,
        empty_value TEXT,
        numeric_zero INTEGER,
        text_zero TEXT
      );
      INSERT INTO snapshot_edge_cases VALUES (1, NULL, '', 0, '0');
    `);
    const baseline = createDataSnapshot(database);

    database.exec("UPDATE snapshot_edge_cases SET nullable_value = '', empty_value = NULL WHERE id = 1");
    const changedNullEmpty = createDataSnapshot(database);
    assert.notEqual(changedNullEmpty.snapshot_edge_cases.sha256, baseline.snapshot_edge_cases.sha256);

    database.exec("UPDATE snapshot_edge_cases SET nullable_value = NULL, empty_value = '', numeric_zero = 1 WHERE id = 1");
    const changedZero = createDataSnapshot(database);
    assert.notEqual(changedZero.snapshot_edge_cases.sha256, baseline.snapshot_edge_cases.sha256);
  });
});

test('snapshot detects row deletion through both row count and hash', async () => {
  await withTemporaryDatabase(async ({ database }) => {
    database.exec('CREATE TABLE snapshot_rows (id INTEGER PRIMARY KEY, value TEXT NOT NULL); INSERT INTO snapshot_rows VALUES (1, \'one\'), (2, \'two\');');
    const baseline = createDataSnapshot(database);
    database.exec('DELETE FROM snapshot_rows WHERE id = 2');
    const afterDelete = createDataSnapshot(database);
    assert.equal(baseline.snapshot_rows.rowCount, 2);
    assert.equal(afterDelete.snapshot_rows.rowCount, 1);
    assert.notEqual(afterDelete.snapshot_rows.sha256, baseline.snapshot_rows.sha256);
  });
});
