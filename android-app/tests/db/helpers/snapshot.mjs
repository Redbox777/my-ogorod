import { createHash } from 'node:crypto';

/**
 * Build a deterministic, read-only snapshot of every user table in a test DB.
 * Values are serialized with JSON so SQL NULL, empty text, numeric zero and
 * text "0" remain distinct. BLOB values are rejected rather than lossy-coerced.
 */
export function createDataSnapshot(database) {
  const tables = database.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  ).all().map(row => row.name);

  const snapshot = {};
  for (const table of tables) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(table)) {
      throw new Error(`Unsupported SQLite table identifier: ${table}`);
    }

    const columns = database.prepare(`PRAGMA table_info("${table}")`).all();
    const columnNames = columns.map(column => column.name);
    const primaryKeyColumns = columns
      .filter(column => column.pk > 0)
      .sort((left, right) => left.pk - right.pk)
      .map(column => column.name);
    const orderColumns = primaryKeyColumns.length > 0 ? primaryKeyColumns : columnNames;

    const rows = database.prepare(
      `SELECT * FROM "${table}" ORDER BY ${orderColumns.map(name => `"${name}"`).join(', ')}`,
    ).all();

    const normalizedRows = rows.map(row => columnNames.map(name => {
      const value = row[name];
      if (value instanceof Uint8Array) {
        throw new Error(`BLOB value is not supported by the DB snapshot helper (${table}.${name}).`);
      }
      if (typeof value === 'bigint') return { $sqlite: 'integer', value: value.toString() };
      return value;
    }));

    const canonical = JSON.stringify({ columns: columnNames, rows: normalizedRows });
    snapshot[table] = {
      rowCount: rows.length,
      sha256: createHash('sha256').update(canonical, 'utf8').digest('hex'),
    };
  }

  return snapshot;
}
