import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const ts = require("typescript");
// No imports from project dependencies: this is only a syntax and configuration check.
const root = path.resolve(import.meta.dirname, "..");
const errors = [];
let count = 0;
const walk = dir => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist") continue;
    const name = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(name);
    else if (/\.tsx?$/.test(entry.name)) {
      count++;
      const parsed = ts.createSourceFile(
        name,
        fs.readFileSync(name, "utf8"),
        ts.ScriptTarget.Latest,
        true,
        entry.name.endsWith("tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
      );
      for (const problem of parsed.parseDiagnostics)
        errors.push(
          `${name}:${problem.start}: ${ts.flattenDiagnosticMessageText(problem.messageText, " ")}`
        );
    }
  }
};
walk(root);
const config = JSON.parse(
  fs.readFileSync(path.join(root, "vercel.json"), "utf8")
);
const rewrites = config.rewrites ?? [];
if (
  !rewrites[0]?.source.startsWith("/api/") ||
  rewrites[0].destination !== "/api/index"
)
  errors.push("API rewrite must precede the SPA catch-all");
if (!fs.existsSync(path.join(root, "api/index.ts")))
  errors.push("API entrypoint missing");
if (!fs.existsSync(path.join(root, "drizzle/0004_auth_hardening.sql")))
  errors.push("Authentication migration missing");
console.log(
  `Parsed ${count} TS/TSX files; configuration checks done; failures: ${errors.length}`
);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
}
