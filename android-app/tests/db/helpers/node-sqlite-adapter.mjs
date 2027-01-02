/** Test-only adapter that exposes the async interface used by production schema initialization. */
export function createNodeSqliteAdapter(database) {
  return {
    async execAsync(sql) {
      database.exec(sql);
    },
    async getAllAsync(sql) {
      return database.prepare(sql).all();
    },
    async withTransactionAsync(callback) {
      database.exec('BEGIN');
      try {
        await callback();
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
