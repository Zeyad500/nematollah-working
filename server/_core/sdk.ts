import { COOKIE_NAME } from "@shared/const";
import { ForbiddenError } from "@shared/_core/errors";
import { parse } from "cookie";
import type { Request } from "express";
import { SignJWT, jwtVerify } from "jose";
import type { User } from "../../drizzle/schema";
import { getUserByOpenId } from "../db";
import { SESSION_APP_ID, requireSessionConfiguration } from "../auth/config";
export type AuthenticatedUser = User;
export type SessionPayload = {
  openId: string;
  appId: string;
  name: string;
  sessionVersion?: number;
};
const secret = () => {
  requireSessionConfiguration();
  return new TextEncoder().encode(process.env.JWT_SECRET);
};
export const sdk = {
  async signSession(
    payload: SessionPayload,
    options: { expiresInMs?: number } = {}
  ) {
    return new SignJWT({
      ...payload,
      sessionVersion: payload.sessionVersion ?? 0,
    })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuedAt()
      .setExpirationTime(
        Math.floor((Date.now() + (options.expiresInMs ?? 8 * 3600000)) / 1000)
      )
      .sign(secret());
  },
  async createSessionToken(
    openId: string,
    options: {
      expiresInMs?: number;
      name?: string;
      sessionVersion?: number;
    } = {}
  ) {
    return this.signSession(
      {
        openId,
        appId: SESSION_APP_ID,
        name: options.name || "Store user",
        sessionVersion: options.sessionVersion ?? 0,
      },
      options
    );
  },
  async verifySession(value: string | undefined | null) {
    if (!value) return null;
    try {
      const { payload } = await jwtVerify(value, secret(), {
        algorithms: ["HS256"],
      });
      if (
        typeof payload.openId !== "string" ||
        payload.appId !== SESSION_APP_ID ||
        typeof payload.name !== "string" ||
        !Number.isInteger(payload.sessionVersion) ||
        Number(payload.sessionVersion) < 0
      )
        return null;
      return payload as unknown as SessionPayload;
    } catch {
      return null;
    }
  },
  async authenticateRequest(req: Request): Promise<User> {
    const session = await this.verifySession(
      parse(req.headers.cookie || "")[COOKIE_NAME]
    );
    if (!session) throw ForbiddenError("Invalid session");
    const user = await getUserByOpenId(session.openId);
    if (
      !user ||
      user.accountStatus !== "active" ||
      user.sessionVersion !== session.sessionVersion
    )
      throw ForbiddenError("Account or session is not active");
    return user;
  },
};
