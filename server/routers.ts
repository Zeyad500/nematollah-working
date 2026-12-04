import { rateLimit, requestIp } from "./auth/rateLimit";
import { tx, rows, audit, bad } from "./operations/database";
import { operationsRouter } from "./operations/router";
import { COOKIE_NAME } from "@shared/const";
import { z } from "zod";
import { desc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { users } from "../drizzle/schema";
import {
  hashPassword,
  PASSWORD_MIN_LENGTH,
  verifyPassword,
} from "./auth/password";
import { requireSessionConfiguration } from "./auth/config";
import { getDb, getUserByEmail } from "./db";
import { getSessionCookieOptions } from "./_core/cookies";
import { sdk } from "./_core/sdk";
import { systemRouter } from "./_core/systemRouter";
import {
  adminProcedure,
  managerProcedure,
  protectedProcedure,
  publicProcedure,
  router,
} from "./_core/trpc";

const localAuthInput = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(PASSWORD_MIN_LENGTH).max(128),
  rememberMe: z.boolean().default(false),
});

const registrationInput = localAuthInput.extend({
  name: z.string().trim().min(2).max(120),
});

async function issueLocalSession(
  ctx: { req: any; res: any },
  user: {
    openId: string;
    name: string | null;
    email: string | null;
    sessionVersion: number;
  },
  rememberMe: boolean
) {
  const sessionDuration = rememberMe
    ? 7 * 24 * 60 * 60 * 1000
    : 8 * 60 * 60 * 1000;
  const token = await sdk.createSessionToken(user.openId, {
    name: user.name || user.email || "Store user",
    sessionVersion: user.sessionVersion,
    expiresInMs: sessionDuration,
  });
  const cookieOptions = getSessionCookieOptions(ctx.req);
  ctx.res.cookie(
    COOKIE_NAME,
    token,
    rememberMe
      ? { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 }
      : cookieOptions
  );
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => {
      const user = opts.ctx.user;
      if (!user) return null;
      return {
        id: user.id,
        openId: user.openId,
        name: user.name,
        email: user.email,
        loginMethod: user.loginMethod,
        role: user.role,
        accountStatus: user.accountStatus,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        lastSignedIn: user.lastSignedIn,
      };
    }),
    register: publicProcedure
      .input(registrationInput)
      .mutation(async ({ input, ctx }) => {
        await rateLimit("register-ip:" + requestIp(ctx.req), 10);
        const db = await getDb();
        if (!db)
          throw new TRPCError({
            code: "SERVICE_UNAVAILABLE",
            message: "Account service is temporarily unavailable.",
          });
        const existing = await getUserByEmail(input.email);
        if (existing)
          throw new TRPCError({
            code: "CONFLICT",
            message: "An account with this email already exists.",
          });
        const passwordHash = await hashPassword(input.password);
        try {
          await db.insert(users).values({
            openId: `local:${randomUUID()}`,
            name: input.name,
            email: input.email,
            passwordHash,
            loginMethod: "password",
            role: "staff",
            accountStatus: "pending",
          });
        } catch (error) {
          const duplicate =
            error instanceof Error &&
            /ER_DUP_ENTRY|Duplicate entry/i.test(error.message);
          if (duplicate)
            throw new TRPCError({
              code: "CONFLICT",
              message: "An account with this email already exists.",
            });
          throw error;
        }
        // Registration requests cannot self-approve or receive a session.
        return { status: "pending" as const };
      }),
    login: publicProcedure
      .input(localAuthInput)
      .mutation(async ({ input, ctx }) => {
        await rateLimit("login-ip:" + requestIp(ctx.req), 100);
        await rateLimit("login-email:" + input.email, 15);
        const database = await getDb();
        if (!database)
          throw new TRPCError({
            code: "SERVICE_UNAVAILABLE",
            message: "Account service is temporarily unavailable.",
          });
        const user = await getUserByEmail(input.email);
        const valid = await verifyPassword(input.password, user?.passwordHash);
        if (!user || !valid)
          throw new TRPCError({
            code: "UNAUTHORIZED",
            message: "Invalid email or password.",
          });
        if (user.accountStatus !== "active") {
          throw new TRPCError({
            code: "FORBIDDEN",
            message:
              user.accountStatus === "pending"
                ? "Your account is awaiting administrator approval."
                : "This account has been disabled. Contact your administrator.",
          });
        }
        const db = await getDb();
        if (!db)
          throw new TRPCError({
            code: "SERVICE_UNAVAILABLE",
            message: "Account service is temporarily unavailable.",
          });
        try {
          requireSessionConfiguration();
        } catch {
          throw new TRPCError({
            code: "SERVICE_UNAVAILABLE",
            message: "Sign-in is not configured. Contact your administrator.",
          });
        }
        await db
          .update(users)
          .set({ lastSignedIn: new Date() })
          .where(eq(users.id, user.id));
        await issueLocalSession(ctx, user, input.rememberMe);
        return {
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
          },
        } as const;
      }),
    changePassword: protectedProcedure
      .input(
        z.object({
          currentPassword: z.string().min(1).max(128),
          newPassword: z.string().min(PASSWORD_MIN_LENGTH).max(128),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await rateLimit("password-change:" + ctx.user.id, 10);
        if (
          !(await verifyPassword(input.currentPassword, ctx.user.passwordHash))
        )
          throw new TRPCError({
            code: "UNAUTHORIZED",
            message: "Current password is incorrect",
          });
        if (input.currentPassword === input.newPassword)
          bad("Choose a different password");
        const hash = await hashPassword(input.newPassword);
        await tx(async c => {
          const [u] = await rows(
            c,
            "SELECT sessionVersion FROM users WHERE id=? FOR UPDATE",
            [ctx.user.id]
          );
          if (!u || u.sessionVersion !== ctx.user.sessionVersion)
            throw new TRPCError({ code: "UNAUTHORIZED" });
          await c.execute(
            "UPDATE users SET passwordHash=?,sessionVersion=sessionVersion+1 WHERE id=?",
            [hash, ctx.user.id]
          );
          await audit(
            c,
            ctx.user.id,
            "password_changed",
            "users",
            ctx.user.id,
            {}
          );
        });
        ctx.res.clearCookie(COOKIE_NAME, getSessionCookieOptions(ctx.req));
        return { success: true };
      }),
    logout: publicProcedure.mutation(async ({ ctx }) => {
      // Logout revokes all existing sessions for this user, not merely the browser cookie.
      try {
        if (ctx.user) {
          const db = await getDb();
          if (!db)
            throw new TRPCError({
              code: "SERVICE_UNAVAILABLE",
              message: "Cannot revoke session while database is unavailable.",
            });
          await db
            .update(users)
            .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
            .where(eq(users.id, ctx.user.id));
        }
        return { success: true } as const;
      } finally {
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.clearCookie(COOKIE_NAME, cookieOptions);
      }
    }),
  }),

  admin: router({
    pendingUsers: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db)
        throw new TRPCError({
          code: "SERVICE_UNAVAILABLE",
          message: "Database is not available.",
        });
      return db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.accountStatus, "pending"))
        .orderBy(desc(users.createdAt));
    }),
    approveUser: adminProcedure
      .input(z.object({ userId: z.number().int().positive() }))
      .mutation(({ input, ctx }) =>
        tx(async c => {
          const [u] = await rows(
            c,
            "SELECT * FROM users WHERE id=? FOR UPDATE",
            [input.userId]
          );
          if (!u || u.accountStatus !== "pending")
            bad("Pending account not found");
          await c.execute(
            "UPDATE users SET accountStatus='active',sessionVersion=sessionVersion+1 WHERE id=?",
            [u.id]
          );
          await audit(c, ctx.user.id, "approve_account", "users", u.id, {});
          return { success: true };
        })
      ),
    users: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db) return [];
      return db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          accountStatus: users.accountStatus,
          lastSignedIn: users.lastSignedIn,
        })
        .from(users)
        .orderBy(desc(users.lastSignedIn));
    }),
    setUserStatus: adminProcedure
      .input(
        z.object({
          userId: z.number().int().positive(),
          status: z.enum(["active", "disabled"]),
        })
      )
      .mutation(({ input, ctx }) =>
        tx(async c => {
          if (input.userId === ctx.user.id)
            bad("You cannot disable your own account");
          const accounts = await rows(
            c,
            "SELECT id,role,accountStatus FROM users ORDER BY id FOR UPDATE"
          );
          const u = accounts.find(x => x.id === input.userId);
          if (!u || u.accountStatus === "pending")
            bad("Approve a pending account before changing its status");
          const actor = accounts.find(x => x.id === ctx.user.id);
          if (actor?.role !== "admin" || actor.accountStatus !== "active")
            throw new TRPCError({ code: "FORBIDDEN" });
          await c.execute(
            "UPDATE users SET accountStatus=?,sessionVersion=sessionVersion+1 WHERE id=?",
            [input.status, u.id]
          );
          await audit(c, ctx.user.id, "account_status", "users", u.id, input);
          return { success: true };
        })
      ),
    updateUserRole: adminProcedure
      .input(
        z.object({
          userId: z.number().int().positive(),
          role: z.enum(["admin", "manager", "staff"]),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (input.userId === ctx.user.id && input.role !== "admin")
          bad("An administrator cannot remove their own admin access");
        return tx(async c => {
          const accounts = await rows(
            c,
            "SELECT id,role,accountStatus FROM users ORDER BY id FOR UPDATE"
          );
          const u = accounts.find(x => x.id === input.userId);
          if (!u) bad("Account not found");
          const actor = accounts.find(x => x.id === ctx.user.id);
          if (actor?.role !== "admin" || actor.accountStatus !== "active")
            throw new TRPCError({ code: "FORBIDDEN" });
          await c.execute(
            "UPDATE users SET role=?,sessionVersion=sessionVersion+1 WHERE id=?",
            [input.role, u.id]
          );
          await audit(c, ctx.user.id, "account_role", "users", u.id, input);
          return { success: true };
        });
      }),
  }),

  ops: operationsRouter,
});

export type AppRouter = typeof appRouter;
