// Flexible row boundary for legacy SQL projections; new APIs validate structured input.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
export type SqlCommand = { sql: string; params?: unknown[] };
export type BoundCommand = { sql: string; params: unknown[] };
export type MutationResult = { meta: { changes: number } };

/** Persistence contract for application services. SQL values are always bound parameters. */
export interface DataRepository {
  one<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T | null>;
  all<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  run(sql: string, params?: unknown[]): Promise<MutationResult>;
  batch(items: SqlCommand[]): Promise<MutationResult[]>;
  readBatch<T extends Row = Row>(items: SqlCommand[]): Promise<T[][]>;
  log(actor: string, action: string, target: string): BoundCommand;
  notify(user: string, message: string): BoundCommand;
}

/** D1/SQLite implementation. Transactional batches remain inside the persistence layer. */
export class Repository implements DataRepository {
  constructor(private db: D1Database) {
    if (!db) throw new Error('DB binding missing');
  }

  private stmt(sql: string, params: unknown[] = []) {
    return this.db.prepare(sql).bind(...params);
  }

  async one<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T | null> {
    return this.stmt(sql, params).first<T>();
  }

  async all<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
    return (await this.stmt(sql, params).all<T>()).results;
  }

  async run(sql: string, params: unknown[] = []) {
    return this.stmt(sql, params).run();
  }

  async batch(items: SqlCommand[]) {
    return this.db.batch(items.map(item => this.stmt(item.sql, item.params)));
  }

  async readBatch<T extends Row = Row>(items: SqlCommand[]): Promise<T[][]> {
    const results = await this.db.batch<T>(items.map(item => this.stmt(item.sql,item.params)));
    if (results.some(result => !result.success)) throw new Error('Database read batch failed');
    return results.map(result => result.results);
  }

  log(actor: string, action: string, target: string): BoundCommand {
    return { sql: 'INSERT INTO audit(id,actor_id,action,target) VALUES(?,?,?,?)', params: [crypto.randomUUID(),actor,action,target] };
  }

  notify(user: string, message: string): BoundCommand {
    return { sql: 'INSERT INTO notifications(id,user_id,message) VALUES(?,?,?)', params: [crypto.randomUUID(),user,message] };
  }
}

export const safeUser = (u: Row): Row => ({
  ...Object.fromEntries(Object.entries(u).filter(([key]) => key !== 'password' && key !== 'avatar' && key !== 'search_text')),
  avatar_url: u.avatar_version ? '/api/avatar?id=' + encodeURIComponent(u.id) + '&v=' + encodeURIComponent(u.avatar_version) : null,
});
