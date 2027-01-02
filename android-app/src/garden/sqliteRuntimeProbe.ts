import * as SQLite from 'expo-sqlite';
import { initializeDatabaseSchema } from './databaseSchema';

const TEST_DATABASE_NAME = 'my-ogorod.integration-test.db';
const TEST_RECORD_NAME = 'android-runtime-probe';

type ProbeResult = {
  status: 'passed';
  databaseName: string;
  journalMode: string;
  foreignKeysEnabled: boolean;
  schemaVersion: number;
  persistenceVerified: boolean;
  integrity: string;
  foreignKeyViolations: number;
};

export async function runSqliteRuntimeProbe(): Promise<ProbeResult> {
  let database: SQLite.SQLiteDatabase | null = null;
  let reopenedDatabase: SQLite.SQLiteDatabase | null = null;

  // This filename is deliberately distinct from the production my-ogorod.db.
  await SQLite.deleteDatabaseAsync(TEST_DATABASE_NAME).catch(() => undefined);

  try {
    database = await SQLite.openDatabaseAsync(TEST_DATABASE_NAME);
    await database.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

    const journal = await database.getFirstAsync<{ journal_mode: string }>('PRAGMA journal_mode;');
    const foreignKeys = await database.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys;');

    if (journal?.journal_mode?.toLowerCase() !== 'wal') {
      throw new Error(`Expected WAL journal mode, received: ${journal?.journal_mode ?? 'null'}`);
    }
    if (foreignKeys?.foreign_keys !== 1) {
      throw new Error(`Expected foreign_keys=1, received: ${foreignKeys?.foreign_keys ?? 'null'}`);
    }

    await initializeDatabaseSchema(database);

    const version = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
    if (version?.user_version !== 8) {
      throw new Error(`Expected schema version 8, received: ${version?.user_version ?? 'null'}`);
    }

    await database.runAsync(
      'INSERT INTO beds (name, description) VALUES (?, ?);',
      TEST_RECORD_NAME,
      'Disposable Android Expo SQLite runtime probe',
    );

    const inserted = await database.getFirstAsync<{ id: number; name: string }>(
      'SELECT id, name FROM beds WHERE name = ?;',
      TEST_RECORD_NAME,
    );
    if (!inserted?.id || inserted.name !== TEST_RECORD_NAME) {
      throw new Error('Could not read the synthetic row after insertion.');
    }

    let foreignKeyRejected = false;
    try {
      await database.runAsync(
        "INSERT INTO plantings (bed_id, crop_id, planted_on, quantity) VALUES (?, ?, ?, ?);",
        -91001,
        -91002,
        '2027-01-02',
        '1',
      );
    } catch {
      foreignKeyRejected = true;
    }
    if (!foreignKeyRejected) {
      throw new Error('SQLite accepted an invalid planting row; foreign-key enforcement is not active.');
    }

    await database.closeAsync();
    database = null;

    reopenedDatabase = await SQLite.openDatabaseAsync(TEST_DATABASE_NAME);
    await reopenedDatabase.execAsync('PRAGMA foreign_keys = ON;');

    const persisted = await reopenedDatabase.getFirstAsync<{ id: number; name: string }>(
      'SELECT id, name FROM beds WHERE name = ?;',
      TEST_RECORD_NAME,
    );
    if (!persisted?.id || persisted.name !== TEST_RECORD_NAME) {
      throw new Error('Synthetic row was not preserved after closing and reopening the database.');
    }

    const integrity = await reopenedDatabase.getFirstAsync<{ integrity_check: string }>(
      'PRAGMA integrity_check;',
    );
    if (integrity?.integrity_check !== 'ok') {
      throw new Error(`SQLite integrity_check failed: ${integrity?.integrity_check ?? 'no result'}`);
    }

    const foreignKeyViolations = await reopenedDatabase.getAllAsync(
      'PRAGMA foreign_key_check;',
    );
    if (foreignKeyViolations.length !== 0) {
      throw new Error(`SQLite reported ${foreignKeyViolations.length} foreign-key violation(s).`);
    }

    return {
      status: 'passed',
      databaseName: TEST_DATABASE_NAME,
      journalMode: journal.journal_mode,
      foreignKeysEnabled: true,
      schemaVersion: version.user_version,
      persistenceVerified: true,
      integrity: integrity.integrity_check,
      foreignKeyViolations: foreignKeyViolations.length,
    };
  } finally {
    if (database) await database.closeAsync().catch(() => undefined);
    if (reopenedDatabase) await reopenedDatabase.closeAsync().catch(() => undefined);
    await SQLite.deleteDatabaseAsync(TEST_DATABASE_NAME).catch(() => undefined);
  }
}
