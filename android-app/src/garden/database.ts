import * as SQLite from 'expo-sqlite';
import { initializeDatabaseSchema } from './databaseSchema';

const DATABASE_NAME = 'my-ogorod.db';
let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function openDatabase() {
  const database = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await database.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  await initializeDatabaseSchema(database);
  return database;
}

export function getDatabase() {
  if (!databasePromise) {
    databasePromise = openDatabase().catch(error => { databasePromise = null; throw error; });
  }
  return databasePromise;
}
