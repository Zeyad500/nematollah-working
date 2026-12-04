import type { Express } from "express";
export function registerStorageProxy(app: Express) { app.get("/manus-storage/*", (_req,res) => res.status(404).json({error:"File storage is not enabled"})); }
