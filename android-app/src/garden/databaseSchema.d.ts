export interface DatabaseSchemaAdapter {
  execAsync(sql: string): Promise<unknown>;
  getAllAsync<T = unknown>(sql: string): Promise<T[]>;
  withTransactionAsync(callback: () => Promise<void>): Promise<void>;
}

export declare function initializeDatabaseSchema(database: DatabaseSchemaAdapter): Promise<void>;
