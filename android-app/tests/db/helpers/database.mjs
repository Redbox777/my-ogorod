import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const TEST_DIRECTORY_PREFIX = 'my-ogorod-db-test-';
const TEST_DATABASE_FILENAME = 'harness.sqlite';
const PRODUCTION_DATABASE_FILENAME = 'my-ogorod.db';

/**
 * Reject paths that could point outside the private test directory or reuse
 * the production database filename.
 */
export function assertSafeTestDatabasePath(directory, databasePath) {
  const safeDirectory = resolve(directory);
  const safeDatabasePath = resolve(databasePath);

  if (dirname(safeDatabasePath) !== safeDirectory) {
    throw new Error('Test database must be a direct child of its private test directory.');
  }

  if (basename(safeDatabasePath) === PRODUCTION_DATABASE_FILENAME) {
    throw new Error('Refusing to use the production database filename in DB tests.');
  }

  return safeDatabasePath;
}

/**
 * Run callback with a fresh, isolated SQLite database.
 * The database connection and private directory are always cleaned up.
 */
export async function withTemporaryDatabase(callback) {
  if (typeof callback !== 'function') {
    throw new TypeError('withTemporaryDatabase requires a callback.');
  }

  const directory = await mkdtemp(join(tmpdir(), TEST_DIRECTORY_PREFIX));
  const databasePath = assertSafeTestDatabasePath(
    directory,
    join(directory, TEST_DATABASE_FILENAME),
  );

  let database;

  try {
    database = new DatabaseSync(databasePath);
    return await callback({ database, databasePath, directory });
  } finally {
    try {
      database?.close();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}
