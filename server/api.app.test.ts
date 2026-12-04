import { afterEach, describe, expect, it } from "vitest";
import { createApiApp } from "./_core/apiApp";
import type { Server } from "node:http";

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => server.close(() => resolve()))));
});

describe("production API app", () => {
  it("returns JSON for auth queries instead of the SPA fallback", async () => {
    const server = createApiApp().listen(0);
    servers.push(server);
    await new Promise<void>(resolve => server.once("listening", () => resolve()));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Test server did not bind to a port");

    const input = encodeURIComponent(JSON.stringify({ 0: { json: null } }));
    const response = await fetch(`http://127.0.0.1:${address.port}/api/trpc/auth.me?batch=1&input=${input}`);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(body[0]?.result?.data?.json).toBe(null);
  });

  it("exposes a JSON liveness check", async () => {
    const server = createApiApp().listen(0);
    servers.push(server);
    await new Promise<void>(resolve => server.once("listening", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Port unavailable");
    const response = await fetch(`http://127.0.0.1:${address.port}/api/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it("returns JSON 404 for missing API routes instead of SPA HTML", async () => {
    const server = createApiApp().listen(0);
    servers.push(server);
    await new Promise<void>(resolve => server.once("listening", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Port unavailable");
    const response = await fetch(`http://127.0.0.1:${address.port}/api/missing`);
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ error: "API endpoint not found" });
  });

  it("returns JSON 400 for malformed request bodies", async () => {
    const server = createApiApp().listen(0);
    servers.push(server);
    await new Promise<void>(resolve => server.once("listening", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Port unavailable");
    const response = await fetch(`http://127.0.0.1:${address.port}/api/trpc/auth.login`, {
      method: "POST", headers: { "content-type": "application/json" }, body: "{invalid",
    });
    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toContain("application/json");
  });
});
