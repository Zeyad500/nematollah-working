import type { CookieOptions, Request } from "express";

/** All app authentication is same-origin. Lax works for localhost HTTP and production HTTPS. */
export function getSessionCookieOptions(
  req: Request
): Pick<CookieOptions, "httpOnly" | "path" | "sameSite" | "secure"> {
  const forwardedProto = req.headers["x-forwarded-proto"];
  const behindVercel = process.env.VERCEL === "1";
  const httpsFromTrustedHost = behindVercel &&
    (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)?.split(",")[0]?.trim() === "https";
  return {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: req.secure || req.protocol === "https" || Boolean(httpsFromTrustedHost),
  };
}
