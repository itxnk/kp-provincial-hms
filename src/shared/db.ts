// Prisma client (pg adapter) and the TxRunner that commands use (D-18, D-28).
// Server-only: never import this from a client component.
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import type { TxRunner } from "./sql";

/** `?schema=` is a Prisma URL option, not a pg one, so it is split out and passed to the adapter. */
function splitUrl(url: string): { connectionString: string; schema: string | undefined } {
  const u = new URL(url);
  const schema = u.searchParams.get("schema") ?? undefined;
  u.searchParams.delete("schema");
  return { connectionString: u.toString(), schema };
}

export function createPrisma(url: string): PrismaClient {
  const { connectionString, schema } = splitUrl(url);
  // The session time zone is pinned to UTC: the pg adapter reads TIMESTAMPTZ values wrongly (hours off) when the SERVER's zone is not UTC,
  // which would shift lock, token and OTP expiry times. Found 2026-11-18 against a Postgres running in Asia/Karachi.
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, options: "-c timezone=UTC" }, schema ? { schema } : undefined) });
}

/**
 * Runs the callback in one Prisma interactive transaction: commit on return, roll back on throw.
 * Prisma's transaction client is passed straight through with no cast, so the typecheck itself proves
 * that it satisfies SqlDb (and therefore SqlTx used by the audit/outbox helper).
 */
export function createTxRunner(prisma: PrismaClient): TxRunner {
  return { transaction: (fn) => prisma.$transaction((tx) => fn(tx)) };
}

// One client per process; cached on globalThis so Next.js hot reload does not open a new pool each time.
const g = globalThis as unknown as { __kpPrisma?: PrismaClient };

export function getPrisma(): PrismaClient {
  if (!g.__kpPrisma) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    g.__kpPrisma = createPrisma(url);
  }
  return g.__kpPrisma;
}

export function getTxRunner(): TxRunner {
  return createTxRunner(getPrisma());
}
