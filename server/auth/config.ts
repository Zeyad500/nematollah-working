import { ENV } from "../_core/env";

export const SESSION_APP_ID = ENV.appId || "nematollah-store-suite";

/** Never mint a JWT with a missing or trivially short signing secret. */
export function hasValidSessionSecret(): boolean {
  return new TextEncoder().encode(ENV.cookieSecret).byteLength >= 32;
}

export function requireSessionConfiguration(): void {
  if (!hasValidSessionSecret()) {
    throw new Error("JWT_SECRET must be set to a random value of at least 32 bytes");
  }
}
