import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { test } from 'node:test';
import {
  assertSafeTestDatabasePath,
  withTemporaryDatabase,
} from '../helpers/database.mjs';

test('temporary database supports create, insert, read, and cleanup', async () => {
  let createdDirectory;
  let createdDatabasePath;

  const result = await withTemporaryDatabase(async ({ database, databasePath, directory }) => {
    createdDirectory = directory;
    createdDatabasePath = databasePath;

    database.exec(`
      CREATE TABLE harness_probe (
        id INTEGER PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
    database.prepare('INSERT INTO harness_probe (value) VALUES (?)').run('isolated');
    return { ...database.prepare('SELECT id, value FROM harness_probe').get() };
  });

  assert.deepEqual(result, { id: 1, value: 'isolated' });
  assert.ok(createdDirectory);
  assert.ok(createdDatabasePath);
  await assert.rejects(access(createdDatabasePath));
  await assert.rejects(access(createdDirectory));
});

test('test database path rejects production filename', () => {
  assert.throws(
    () => assertSafeTestDatabasePath('/tmp/private-test', '/tmp/private-test/my-ogorod.db'),
    /production database filename/,
  );
});

test('test database path rejects paths outside its private directory', () => {
  assert.throws(
    () => assertSafeTestDatabasePath('/tmp/private-test', '/tmp/my-ogorod.db'),
    /direct child/,
  );
});

test('temporary database is cleaned up when the callback fails', async () => {
  let createdDirectory;

  await assert.rejects(
    withTemporaryDatabase(async ({ directory }) => {
      createdDirectory = directory;
      throw new Error('intentional test failure');
    }),
    /intentional test failure/,
  );

  assert.ok(createdDirectory);
  await assert.rejects(access(createdDirectory));
});
