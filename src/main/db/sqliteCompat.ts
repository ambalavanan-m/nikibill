import { DatabaseSync } from 'node:sqlite';
import {
  BaseSQLiteDatabase,
  SQLitePreparedQuery,
  SQLiteSession,
  SQLiteSyncDialect,
  SQLiteTransaction
} from 'drizzle-orm/sqlite-core';
import {
  createTableRelationsHelpers,
  extractTablesRelationalConfig,
  type RelationalSchemaConfig,
  type TablesRelationalConfig
} from 'drizzle-orm/relations';
import { NoopLogger } from 'drizzle-orm/logger';
import { fillPlaceholders, sql } from 'drizzle-orm/sql';
import * as drizzleUtils from 'drizzle-orm/utils';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';

/**
 * Lightweight adapter around Node's built-in `node:sqlite` (`DatabaseSync`)
 * with a native Drizzle ORM sync session. Zero native `.node` build needed.
 */
export class NodeSqliteDatabase {
  private db: DatabaseSync;

  constructor(filename: string) {
    this.db = new DatabaseSync(filename);
  }

  pragma(source: string): unknown {
    return this.db.exec(`PRAGMA ${source}`);
  }

  exec(sqlText: string): this {
    this.db.exec(sqlText);
    return this;
  }

  prepare(sqlText: string) {
    const stmt = this.db.prepare(sqlText);
    const normalize = (args: unknown[]) => {
      const flat = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      return flat.map((v) => {
        if (typeof v === 'boolean') return v ? 1 : 0;
        if (v === undefined) return null;
        return v;
      }) as any[];
    };

    let rawMode = false;
    const wrapper = {
      raw(mode = true) {
        rawMode = mode;
        return wrapper;
      },
      run(...args: unknown[]) {
        return stmt.run(...normalize(args));
      },
      get(...args: unknown[]) {
        const row = stmt.get(...normalize(args)) as Record<string, unknown> | undefined;
        if (!row) return undefined;
        return rawMode ? Object.values(row) : row;
      },
      all(...args: unknown[]) {
        const rows = stmt.all(...normalize(args)) as Array<Record<string, unknown>>;
        return rawMode ? rows.map((r) => Object.values(r)) : rows;
      },
      values(...args: unknown[]) {
        const rows = stmt.all(...normalize(args)) as Array<Record<string, unknown>>;
        return rows.map((r) => Object.values(r));
      }
    };
    return wrapper;
  }

  transaction<T extends (...args: any[]) => any>(fn: T): T {
    const self = this;
    return ((...args: Parameters<T>): ReturnType<T> => {
      self.db.exec('BEGIN IMMEDIATE');
      try {
        const result = fn(...args);
        self.db.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          self.db.exec('ROLLBACK');
        } catch {
          // ignore
        }
        throw err;
      }
    }) as T;
  }

  async backup(destPath: string): Promise<void> {
    const escaped = destPath.replace(/'/g, "''");
    this.db.exec(`VACUUM INTO '${escaped}'`);
  }

  close(): void {
    this.db.close();
  }
}

class NodeSqlitePreparedQuery extends SQLitePreparedQuery<any> {
  private stmt: ReturnType<NodeSqliteDatabase['prepare']>;

  constructor(
    stmt: ReturnType<NodeSqliteDatabase['prepare']>,
    query: any,
    private logger: any,
    private fields: any,
    executeMethod: any,
    private _isResponseInArrayMode: boolean,
    private customResultMapper?: (rows: unknown[][]) => unknown
  ) {
    super('sync', executeMethod, query);
    this.stmt = stmt;
  }

  run(placeholderValues?: Record<string, unknown>) {
    const params = fillPlaceholders(this.query.params, placeholderValues ?? {});
    this.logger.logQuery(this.query.sql, params);
    return this.stmt.run(...params);
  }

  all(placeholderValues?: Record<string, unknown>) {
    const { fields, joinsNotNullableMap, query, logger, stmt, customResultMapper } = this as any;
    if (!fields && !customResultMapper) {
      const params = fillPlaceholders(query.params, placeholderValues ?? {});
      logger.logQuery(query.sql, params);
      return stmt.raw(false).all(...params);
    }
    const rows = this.values(placeholderValues) as unknown[][];
    if (customResultMapper) {
      return customResultMapper(rows);
    }
    return rows.map((row) => (drizzleUtils as any).mapResultRow(fields, row, joinsNotNullableMap));
  }

  get(placeholderValues?: Record<string, unknown>) {
    const { fields, joinsNotNullableMap, query, logger, stmt, customResultMapper } = this as any;
    const params = fillPlaceholders(query.params, placeholderValues ?? {});
    logger.logQuery(query.sql, params);
    if (!fields && !customResultMapper) {
      return stmt.raw(false).get(...params);
    }
    const row = stmt.raw(true).get(...params) as unknown[] | undefined;
    if (!row) return undefined;
    if (customResultMapper) {
      return customResultMapper([row]);
    }
    return (drizzleUtils as any).mapResultRow(fields, row, joinsNotNullableMap);
  }

  values(placeholderValues?: Record<string, unknown>) {
    const params = fillPlaceholders(this.query.params, placeholderValues ?? {});
    this.logger.logQuery(this.query.sql, params);
    return this.stmt.raw(true).all(...params);
  }

  isResponseInArrayMode(): boolean {
    return this._isResponseInArrayMode;
  }
}

class NodeSqliteTransaction extends SQLiteTransaction<any, any, any, any> {
  transaction<T>(transaction: (tx: any) => T): T {
    const self = this as any;
    const savepointName = `sp${this.nestedIndex}`;
    const tx = new NodeSqliteTransaction(
      'sync',
      self.dialect,
      self.session,
      this.schema,
      this.nestedIndex + 1
    );
    self.session.run(sql.raw(`savepoint ${savepointName}`));
    try {
      const result = transaction(tx);
      self.session.run(sql.raw(`release savepoint ${savepointName}`));
      return result;
    } catch (err) {
      self.session.run(sql.raw(`rollback to savepoint ${savepointName}`));
      throw err;
    }
  }
}

class NodeSqliteSession extends SQLiteSession<any, any, any, any> {
  private logger = new NoopLogger();

  constructor(
    private client: NodeSqliteDatabase,
    private dialectRef: SQLiteSyncDialect,
    private schema: RelationalSchemaConfig<TablesRelationalConfig> | undefined
  ) {
    super(dialectRef);
  }

  prepareQuery(
    query: any,
    fields: any,
    executeMethod: any,
    isResponseInArrayMode: boolean,
    customResultMapper?: (rows: unknown[][]) => unknown
  ) {
    const stmt = this.client.prepare(query.sql);
    return new NodeSqlitePreparedQuery(
      stmt,
      query,
      this.logger,
      fields,
      executeMethod,
      isResponseInArrayMode,
      customResultMapper
    );
  }

  transaction<T>(transaction: (tx: any) => T): T {
    const tx = new NodeSqliteTransaction('sync', this.dialectRef, this, this.schema);
    return this.client.transaction(() => transaction(tx))();
  }
}

export function createDrizzleNodeSqlite<TSchema extends Record<string, unknown>>(
  client: NodeSqliteDatabase,
  schema: TSchema
): BetterSQLite3Database<TSchema> {
  const dialect = new SQLiteSyncDialect();
  const tablesConfig = extractTablesRelationalConfig(schema, createTableRelationsHelpers);
  const schemaConfig: RelationalSchemaConfig<TablesRelationalConfig> = {
    fullSchema: schema,
    schema: tablesConfig.tables,
    tableNamesMap: tablesConfig.tableNamesMap
  };
  const session = new NodeSqliteSession(client, dialect, schemaConfig);
  const db = new BaseSQLiteDatabase('sync', dialect, session, schemaConfig as any);
  return db as unknown as BetterSQLite3Database<TSchema>;
}
