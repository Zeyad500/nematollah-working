import "dotenv/config";
import mysql from "mysql2/promise";
import { writeFile, readFile } from "node:fs/promises";
export const tables = [
  "users",
  "products",
  "sales",
  "invoices",
  "__drizzle_migrations",
  "ops_products",
  "ops_contacts",
  "ops_repairs",
  "ops_employees",
  "ops_attendance",
  "ops_expenses",
  "ops_sales",
  "ops_sale_lines",
  "ops_payments",
  "ops_stock_movements",
  "ops_audit",
];
const [mode, file] = process.argv.slice(2);
if (!file || !["export", "restore"].includes(mode))
  throw new Error("Usage: node scripts/backup.mjs export|restore FILE");
const c = await mysql.createConnection({
  uri: process.env.DATABASE_URL,
  dateStrings: true,
});
try {
  const [[{ db }]] = await c.query("SELECT DATABASE() db");
  if (mode === "export") {
    await c.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await c.beginTransaction();
    const data = {};
    for (const t of tables) {
      const [exists] = await c.query("SHOW TABLES LIKE ?", [t]);
      if (exists.length)
        [data[t]] = await c.query("SELECT * FROM `" + t + "` ORDER BY id");
    }
    await c.commit();
    await writeFile(
      file,
      JSON.stringify(
        {
          format: "nematollah-full-v1",
          exportedAt: new Date().toISOString(),
          data,
        },
        null,
        2
      ),
      { mode: 0o600 }
    );
    console.log("Backup written", Object.keys(data).length, "tables");
  } else {
    if (db === "nematollah" || process.env.RESTORE_DATABASE !== db)
      throw new Error(
        "Restore requires a separate database and RESTORE_DATABASE matching its name"
      );
    const b = JSON.parse(await readFile(file, "utf8"));
    if (!["nematollah-full-v1", "nematollah-operations-v1"].includes(b.format))
      throw new Error("Unsupported backup");
    if (Object.keys(b.data).some(t => !tables.includes(t)))
      throw new Error("Unknown backup table");
    await c.beginTransaction();
    for (const t of tables.filter(t => b.data[t])) {
      if (t === "__drizzle_migrations") continue; // Target was migrated using the current source.
      const [[{ n }]] = await c.query("SELECT COUNT(*) n FROM `" + t + "`");
      if (n) throw new Error("Target table must be empty: " + t);
      const [cols] = await c.query("SHOW COLUMNS FROM `" + t + "`");
      const allowed = new Set(cols.map(x => x.Field));
      for (const row of b.data[t]) {
        const keys = Object.keys(row);
        if (keys.some(k => !allowed.has(k))) throw new Error("Unknown column");
        await c.query(
          "INSERT INTO `" +
            t +
            "` (" +
            keys.map(k => "`" + k + "`").join(",") +
            ") VALUES (" +
            keys.map(() => "?").join(",") +
            ")",
          keys.map(k =>
            typeof row[k] === "object" && row[k] !== null
              ? JSON.stringify(row[k])
              : row[k]
          )
        );
      }
    }
    await c.commit();
    console.log("Restore completed into", db);
  }
} catch (e) {
  await c.rollback();
  throw e;
} finally {
  await c.end();
}
