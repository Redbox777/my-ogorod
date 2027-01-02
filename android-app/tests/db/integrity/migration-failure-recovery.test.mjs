import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { createNodeSqliteAdapter } from '../helpers/node-sqlite-adapter.mjs';
import { withTemporaryDatabase } from '../helpers/database.mjs';
import { createDataSnapshot } from '../helpers/snapshot.mjs';

const require = createRequire(import.meta.url);
const { initializeDatabaseSchema } = require('../../../src/garden/databaseSchema.js');
const fixturesDirectory = join(dirname(fileURLToPath(import.meta.url)), '../fixtures');

test('interrupted additive schema update can be retried without losing existing rows', async () => {
  const sql = await readFile(join(fixturesDirectory, 'schema-v4-b.sql'), 'utf8');
  await withTemporaryDatabase(async ({ database }) => {
    database.exec('PRAGMA foreign_keys = ON;');
    database.exec(sql);
    database.exec("INSERT INTO beds (id, name, description) VALUES (901, 'Retry bed', NULL);");
    const baseline = createDataSnapshot(database);
    const stableAdapter = createNodeSqliteAdapter(database);
    let injected = false;

    const interruptedAdapter = {
      async execAsync(statement) {
        if (!injected && statement.includes('ALTER TABLE crop_catalog ADD COLUMN diseases')) {
          injected = true;
          throw new Error('Injected interruption during additive schema update');
        }
        return stableAdapter.execAsync(statement);
      },
      getAllAsync: statement => stableAdapter.getAllAsync(statement),
      withTransactionAsync: callback => stableAdapter.withTransactionAsync(callback),
    };

    await assert.rejects(
      initializeDatabaseSchema(interruptedAdapter),
      /Injected interruption during additive schema update/,
    );
    assert.equal(injected, true);
    assert.equal(database.prepare('PRAGMA user_version').get().user_version, 4);
    const partialColumns = database.prepare('PRAGMA table_info(crop_catalog)').all().map(row => row.name);
    assert.ok(partialColumns.includes('temperature'));
    assert.ok(!partialColumns.includes('diseases'));
    assert.equal(database.prepare('SELECT name FROM beds WHERE id = 901').get().name, 'Retry bed');
    assert.deepEqual(createDataSnapshot(database).beds, baseline.beds);

    await initializeDatabaseSchema(stableAdapter);
    assert.equal(database.prepare('PRAGMA user_version').get().user_version, 8);
    assert.equal(database.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
    assert.equal(database.prepare('SELECT name FROM beds WHERE id = 901').get().name, 'Retry bed');
  });
});

test('planner schema transaction rolls back when the version marker write fails', async () => {
  const sql = await readFile(join(fixturesDirectory, 'schema-v6.sql'), 'utf8');
  await withTemporaryDatabase(async ({ database }) => {
    database.exec('PRAGMA foreign_keys = ON;');
    database.exec(sql);
    database.exec("INSERT INTO beds (id, name, description) VALUES (902, 'Transaction bed', NULL);");
    const stableAdapter = createNodeSqliteAdapter(database);
    let injected = false;

    const failingAdapter = {
      execAsync: async statement => {
        if (!injected && statement.includes('PRAGMA user_version = 8;')) {
          injected = true;
          throw new Error('Injected failure before schema transaction commit');
        }
        return stableAdapter.execAsync(statement);
      },
      getAllAsync: statement => stableAdapter.getAllAsync(statement),
      withTransactionAsync: callback => stableAdapter.withTransactionAsync(callback),
    };

    await assert.rejects(
      initializeDatabaseSchema(failingAdapter),
      /Injected failure before schema transaction commit/,
    );
    assert.equal(injected, true);
    assert.equal(database.prepare('PRAGMA user_version').get().user_version, 6);
    assert.equal(
      database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='garden_planner_tasks'").get(),
      undefined,
    );
    assert.equal(database.prepare('SELECT name FROM beds WHERE id = 902').get().name, 'Transaction bed');

    await initializeDatabaseSchema(stableAdapter);
    assert.equal(database.prepare('PRAGMA user_version').get().user_version, 8);
    assert.ok(database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='garden_planner_tasks'").get());
    assert.equal(database.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
    assert.equal(database.prepare('SELECT name FROM beds WHERE id = 902').get().name, 'Transaction bed');
  });
});
