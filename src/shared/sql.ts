/**
 * Minimal database surface used by commands, queries and shared helpers.
 * Prisma's interactive-transaction client satisfies SqlDb structurally; tests use a thin adapter over `pg`.
 * Always pass user values as bound parameters ($1, $2, ...) with explicit casts for uuid/jsonb/bytea/timestamptz.
 */
export interface SqlTx {
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number>;
}

export interface SqlDb extends SqlTx {
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
}

/** Runs `fn` in one database transaction: commit on return, roll back on throw. */
export interface TxRunner {
  transaction<T>(fn: (tx: SqlDb) => Promise<T>): Promise<T>;
}
