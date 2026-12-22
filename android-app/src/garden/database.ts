import * as SQLite from 'expo-sqlite';

const DATABASE_NAME = 'my-ogorod.db';

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function openDatabase() {
  const database = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await database.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS beds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS crops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      normalized_name TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS plantings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bed_id INTEGER NOT NULL,
      crop_id INTEGER NOT NULL,
      variety TEXT,
      planted_on TEXT NOT NULL,
      quantity TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (bed_id) REFERENCES beds(id) ON DELETE CASCADE,
      FOREIGN KEY (crop_id) REFERENCES crops(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_plantings_bed_id ON plantings(bed_id);
    CREATE INDEX IF NOT EXISTS idx_plantings_planted_on ON plantings(planted_on);
  `);
  await database.execAsync('PRAGMA user_version = 1;');
  return database;
}

export function getDatabase() {
  if (!databasePromise) {
    databasePromise = openDatabase().catch((error) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}
