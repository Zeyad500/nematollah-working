import { describe, expect, it } from "vitest";
import { hashPassword, normalizeEmail, verifyPassword } from "./auth/password";

describe("local password authentication", () => {
  it("normalizes email addresses consistently", () => {
    expect(normalizeEmail("  STAFF@Example.COM ")).toBe("staff@example.com");
  });

  it("stores a bcrypt hash and verifies only the correct password", async () => {
    const password = "CorrectHorseBatteryStaple!";
    const hash = await hashPassword(password);

    expect(hash).not.toBe(password);
    expect(hash).toMatch(/^\$2[aby]\$/);
    await expect(verifyPassword(password, hash)).resolves.toBe(true);
    await expect(verifyPassword("wrong-password", hash)).resolves.toBe(false);
    await expect(verifyPassword(password, null)).resolves.toBe(false);
  });
});
