import type { Express } from "express";
/** Platform OAuth is intentionally unavailable in this standalone deployment. */
export function registerOAuthRoutes(app: Express) {
  app.get("/api/oauth/callback", (_req, res) =>
    res.status(404).json({ error: "OAuth is not enabled" })
  );
}
