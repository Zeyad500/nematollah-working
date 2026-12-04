import "dotenv/config";
import express, { type Express } from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { readiness } from "../operations/database";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { verifyAuthenticationDatabase } from "../db";
import { hasValidSessionSecret } from "../auth/config";

/** Shared API middleware used by the local server and Vercel's serverless function. */
export function createApiApp(): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "same-origin");
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const origin = req.headers.origin;
      let valid = true;
      try {
        if (origin) valid = new URL(origin).host === req.headers.host;
      } catch {
        valid = false;
      }
      if (!valid || req.headers["sec-fetch-site"] === "cross-site")
        return res.status(403).json({ error: "Cross-site request rejected" });
      if (!req.is("application/json"))
        return res.status(415).json({ error: "JSON content type required" });
    }
    next();
  });
  app.use(express.json({ limit: "256kb" }));
  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.get("/api/ready", async (_req, res) => {
    const configured = hasValidSessionSecret();
    const database = await verifyAuthenticationDatabase();
    const operations = await readiness();
    res.status(configured && database && operations ? 200 : 503).json({
      ok: configured && database && operations,
      checks: {
        sessionConfiguration: configured,
        authenticationDatabase: database,
        operationsDatabase: operations,
      },
    });
  });
  registerStorageProxy(app);
  // Standalone deployment uses approved local accounts; platform OAuth is disabled.
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // API requests must never fall back to Vite/SPA HTML.
  app.use("/api", (_req, res) =>
    res.status(404).json({ error: "API endpoint not found" })
  );
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const malformed = err instanceof SyntaxError && "body" in err;
      if (malformed)
        return res.status(400).json({ error: "Invalid JSON request body" });
      console.error("[API] Unhandled request error", err);
      return res.status(500).json({ error: "Internal API error" });
    }
  );
  return app;
}
