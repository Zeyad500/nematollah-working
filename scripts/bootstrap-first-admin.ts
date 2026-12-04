/** Run once after applying migrations, only if no admin exists. Never commit credentials. */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { getDb } from "../server/db";
import { users } from "../drizzle/schema";
import { hashPassword } from "../server/auth/password";
import { randomUUID } from "node:crypto";

async function main() {
  const email = (process.env.BOOTSTRAP_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || "";
  if (!email.includes("@") || password.length < 12)
    throw new Error(
      "Set a valid BOOTSTRAP_ADMIN_EMAIL and a password of at least 12 characters using a secure secret mechanism"
    );
  const db = await getDb();
  if (!db) throw new Error("DATABASE_URL not configured");
  const existingAdmin = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, "admin"))
    .limit(1);
  if (existingAdmin.length)
    throw new Error("An administrator already exists; bootstrap is disabled");
  const existingEmail = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existingEmail.length)
    throw new Error(
      "This email already exists; contact an administrator instead"
    );
  await db.insert(users).values({
    openId: `local:${randomUUID()}`,
    email,
    name: "Store Administrator",
    loginMethod: "password",
    passwordHash: await hashPassword(password),
    role: "admin",
    accountStatus: "active",
  });
  console.log(
    "First administrator created. Remove the bootstrap credentials from the environment immediately."
  );
}
main().catch(error => {
  console.error("First-admin bootstrap failed:", error.message);
  process.exitCode = 1;
});
