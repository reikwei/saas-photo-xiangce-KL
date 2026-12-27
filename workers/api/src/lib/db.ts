export async function dbFirst<T>(
  db: D1Database,
  sql: string,
  ...args: unknown[]
): Promise<T | null> {
  return (await db.prepare(sql).bind(...args).first<T>()) ?? null;
}

export async function dbAll<T>(db: D1Database, sql: string, ...args: unknown[]): Promise<T[]> {
  const res = await db.prepare(sql).bind(...args).all<T>();
  return res.results ?? [];
}

export async function dbRun(db: D1Database, sql: string, ...args: unknown[]): Promise<D1Result> {
  return db.prepare(sql).bind(...args).run();
}
