import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { tx, rows } from "../operations/database";
/** Shared database counters survive serverless invocations; no process-local bypass. */
export async function rateLimit(
  identity: string,
  limit: number,
  windowMs = 15 * 60 * 1000
) {
  const bucket = createHash("sha256").update(identity).digest("hex");
  const now = Date.now();
  const hits = await tx(async c => {
    await c.execute(
      "INSERT INTO auth_rate_limits (bucket,hits,expiresAt) VALUES (?,1,?) ON DUPLICATE KEY UPDATE hits=IF(expiresAt<?,1,hits+1),expiresAt=IF(expiresAt<?,?,expiresAt)",
      [bucket, now + windowMs, now, now, now + windowMs]
    );
    return (
      await rows(c, "SELECT hits FROM auth_rate_limits WHERE bucket=?", [
        bucket,
      ])
    )[0].hits;
  });
  if (hits > limit)
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many attempts. Try again in 15 minutes.",
    });
}
export function requestIp(req: any) {
  return String(
    req.headers?.["x-vercel-forwarded-for"] ||
      req.socket?.remoteAddress ||
      "unknown"
  )
    .split(",")[0]
    .trim();
}
