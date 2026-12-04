import { describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";

const dbMock = vi.hoisted(() => ({
  inserted: [] as Array<Record<string, unknown>>,
  updated: [] as Array<Record<string, unknown>>,
  user: undefined as Record<string, unknown> | undefined,
}));

vi.mock("./db", () => ({
  getDb: async () => ({
    insert: () => ({ values: async (value: Record<string, unknown>) => { dbMock.inserted.push(value); } }),
    update: () => ({ set: (values: Record<string, unknown>) => ({
      where: async () => { dbMock.updated.push(values); },
    }) }),
  }),
  getUserByEmail: async () => dbMock.user,
}));
vi.mock("./auth/password", () => ({
  PASSWORD_MIN_LENGTH: 8,
  hashPassword: async (value: string) => `hash:${value}`,
  verifyPassword: async (value: string, hash?: string) => hash === `hash:${value}`,
}));

vi.mock("./auth/rateLimit",()=>({rateLimit:async()=>{},requestIp:()=>"test"}));
import { appRouter } from "./routers";

function context(role: "admin" | "staff" | null = null): { ctx: TrpcContext; cookies: string[] } {
  const cookies: string[] = [];
  const user: TrpcContext["user"] = role ? {
    id: 1, openId: "local:test", email: "admin@example.com", name: "Admin", loginMethod: "password",
    passwordHash: "hash:password123", role, accountStatus: "active", sessionVersion: 0,
    createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date(),
  } : null;
  return { ctx: {
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { cookie: (name: string) => cookies.push(name) } as unknown as TrpcContext["res"],
    user,
  }, cookies };
}

describe("Phase 1 account authorization", () => {
  it("creates a pending staff account without signing them in", async () => {
    dbMock.user = undefined;
    dbMock.inserted = [];
    const { ctx, cookies } = context();
    const result = await appRouter.createCaller(ctx).auth.register({
      name: "New Employee", email: "NEW@EXAMPLE.COM", password: "password123", rememberMe: false,
    });
    expect(result).toEqual({ status: "pending" });
    expect(dbMock.inserted[0]).toMatchObject({ email: "new@example.com", role: "staff", accountStatus: "pending" });
    expect(cookies).toHaveLength(0);
  });
  it("rejects login for an unapproved account", async () => {
    dbMock.user = { id: 5, email: "employee@example.com", passwordHash: "hash:password123", accountStatus: "pending", sessionVersion: 0 };
    const { ctx, cookies } = context();
    await expect(appRouter.createCaller(ctx).auth.login({
      email: "employee@example.com", password: "password123", rememberMe: false,
    })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(cookies).toHaveLength(0);
  });
  it("blocks ordinary staff from accessing approval operations", async () => {
    const { ctx } = context("staff");
    await expect(appRouter.createCaller(ctx).admin.approveUser({ userId: 2 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
