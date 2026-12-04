import "dotenv/config";
import mysql from "mysql2/promise";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const c = await mysql.createConnection(process.env.DATABASE_URL);
try {
  await c.query(
    "CREATE TABLE IF NOT EXISTS __drizzle_migrations (id INT AUTO_INCREMENT PRIMARY KEY, hash TEXT NOT NULL, created_at BIGINT)"
  );
  const [existing] = await c.query("SELECT hash FROM __drizzle_migrations");
  const done = new Set(existing.map(x => x.hash));
  const files = (await readdir("drizzle"))
    .filter(x => /^\d{4}_.*\.sql$/.test(x))
    .sort();
  const journal = JSON.parse(
    await readFile("drizzle/meta/_journal.json", "utf8")
  );
  for (const file of files) {
    const sql = await readFile("drizzle/" + file, "utf8");
    const hash = createHash("sha256").update(sql).digest("hex");
    if (done.has(hash)) {
      console.log("Already applied", file);
      continue;
    }
    for (const statement of sql
      .split("--> statement-breakpoint")
      .map(x => x.trim())
      .filter(Boolean))
      await c.query(statement);
    const when = journal.entries.find(x => x.tag + ".sql" === file)?.when;
    if (!when) throw new Error("Missing migration journal entry");
    await c.execute(
      "INSERT INTO __drizzle_migrations (hash,created_at) VALUES (?,?)",
      [hash, when]
    );
    console.log("Applied", file);
  }
} finally {
  await c.end();
}
