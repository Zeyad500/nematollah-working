import mysql, { type Pool, type PoolConnection } from "mysql2/promise";
import { TRPCError } from "@trpc/server";
let pool: Pool | undefined;
export function opsPool() {
  if (!process.env.DATABASE_URL)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Database unavailable",
    });
  return (pool ??= mysql.createPool({
    uri: process.env.DATABASE_URL,
    connectionLimit: 5,
    decimalNumbers: true,
    dateStrings: true,
  }));
}
export type Connection = PoolConnection;
export async function rows(
  c: Pool | Connection,
  sql: string,
  args: unknown[] = []
): Promise<any[]> {
  const [r] = await c.query(sql, args);
  return r as any[];
}
export async function tx<T>(fn: (c: Connection) => Promise<T>): Promise<T> {
  const c = await opsPool().getConnection();
  try {
    await c.beginTransaction();
    const r = await fn(c);
    await c.commit();
    return r;
  } catch (e) {
    await c.rollback();
    if ((e as any)?.code === "ER_DUP_ENTRY")
      throw new TRPCError({
        code: "CONFLICT",
        message: "This identifier is already in use.",
      });
    throw e;
  } finally {
    c.release();
  }
}
export const bad = (message: string): never => {
  throw new TRPCError({ code: "BAD_REQUEST", message });
};
export async function audit(
  c: Connection,
  actorId: number,
  action: string,
  entity: string,
  entityId: number,
  details: unknown
) {
  await c.execute(
    "INSERT INTO ops_audit (actorId,action,entity,entityId,details) VALUES (?,?,?,?,?)",
    [actorId, action, entity, entityId, JSON.stringify(details)]
  );
}
export async function active(
  c: Connection,
  table: string,
  id: number,
  kind?: string
) {
  const [r] = await rows(
    c,
    `SELECT * FROM ${table} WHERE id=? AND archived=0 FOR UPDATE`,
    [id]
  );
  if (!r || (kind && r.kind !== kind)) bad("Related record is unavailable");
  return r;
}
export async function readiness() {
  try {
    await rows(opsPool(), "SELECT id FROM ops_audit LIMIT 1");
    await rows(opsPool(), "SELECT id FROM ops_sale_lines LIMIT 1");
    return true;
  } catch {
    return false;
  }
}
