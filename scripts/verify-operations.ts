import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { createApiApp } from "../server/_core/apiApp";
import { appRouter } from "../server/routers";
import { opsPool, rows } from "../server/operations/database";
import { hashPassword } from "../server/auth/password";
const p = opsPool();
const [{ db }] = await rows(p, "SELECT DATABASE() db");
assert.equal(
  db,
  "nematollah_upgrade_test",
  "Tests must use the isolated test database"
);
const results: string[] = [];
const pass = (s: string) => {
  results.push(s);
  console.log("PASS", s);
};
const password = process.env.TEST_PASSWORD!;
assert(password);
const users: any = {};
for (const role of ["admin", "manager", "staff"]) {
  const openId = "local:verify-" + role;
  await p.execute(
    "INSERT INTO users (openId,name,email,passwordHash,loginMethod,role,accountStatus) VALUES (?,?,?,?,?,?,?)",
    [
      openId,
      "Verification " + role,
      role + "@nematollah.test",
      await hashPassword(password),
      "password",
      role,
      "active",
    ]
  );
  users[role] = (
    await rows(p, "SELECT * FROM users WHERE openId=?", [openId])
  )[0];
}
const ctx = (user: any) =>
  ({
    user,
    req: {
      protocol: "https",
      headers: {},
      socket: { remoteAddress: "127.0.0.1" },
    },
    res: { cookie() {}, clearCookie() {} },
  }) as any;
const admin = appRouter.createCaller(ctx(users.admin));
const manager = appRouter.createCaller(ctx(users.manager));
const staff = appRouter.createCaller(ctx(users.staff));
const guest = appRouter.createCaller(ctx(null));
const customer = (
  await staff.ops.contact({ kind: "customer", name: "Verification customer" })
).id;
const supplier = (
  await manager.ops.contact({ kind: "supplier", name: "Verification supplier" })
).id;
const productId = (
  await manager.ops.product({
    name: "Verification phone",
    sku: "VERIFY-001",
    category: "Phones",
    price: 10000,
    cost: 7000,
    taxBps: 1400,
    reorderPoint: 2,
    condition: "New",
    supplierId: supplier,
  })
).id;
await manager.ops.adjustStock({
  productId,
  version: 1,
  delta: 1,
  reason: "Verification opening stock",
});
await assert.rejects(
  staff.ops.product({
    name: "Bad",
    sku: "BAD",
    category: "Phones",
    price: 1,
    cost: 0,
    taxBps: 0,
    reorderPoint: 0,
    condition: "New",
  }),
  { code: "FORBIDDEN" }
);
await assert.rejects(
  staff.ops.contact({ kind: "supplier", name: "Forbidden" }),
  { code: "FORBIDDEN" }
);
await assert.rejects(staff.ops.audit(), { code: "FORBIDDEN" });
await assert.rejects(guest.ops.state(), { code: "UNAUTHORIZED" });
pass("Guest/staff/manager/admin procedure restrictions");
const checkout = (key = randomUUID(), extra = {}) => ({
  key,
  customerId: customer,
  items: [{ productId, quantity: 1 }],
  discount: 0,
  method: "cash" as const,
  expectedTotal: 11400,
  ...extra,
});
await assert.rejects(
  staff.ops.checkout(checkout(randomUUID(), { discount: 10 })),
  { code: "FORBIDDEN" }
);
await assert.rejects(
  manager.ops.checkout(checkout(randomUUID(), { expectedTotal: 1 })),
  { code: "CONFLICT" }
);
assert.equal((await admin.ops.state()).products[0].stock, 1);
pass("Forged totals and discounts rejected without inventory changes");
const concurrent = await Promise.allSettled([
  staff.ops.checkout(checkout()),
  manager.ops.checkout(checkout()),
]);
assert.equal(concurrent.filter(r => r.status === "fulfilled").length, 1);
assert.equal((await admin.ops.state()).products[0].stock, 0);
pass("Two cashiers, one remaining unit: exactly one sale");
const sale = (
  concurrent.find(r => r.status === "fulfilled") as PromiseFulfilledResult<any>
).value;
await manager.ops.reverse({
  saleId: sale.id,
  reason: "Verification return",
  reference: "Verified cash refund",
});
await assert.rejects(
  manager.ops.reverse({
    saleId: sale.id,
    reason: "Duplicate return",
    reference: "Duplicate refund",
  })
);
assert.equal((await admin.ops.state()).products[0].stock, 1);
pass("Return restores stock and reverses cash exactly once");
const same = checkout();
const replays = await Promise.all([
  manager.ops.checkout(same),
  manager.ops.checkout(same),
]);
assert.equal(replays[0].id, replays[1].id);
assert.equal((await admin.ops.state()).products[0].stock, 0);
await assert.rejects(manager.ops.checkout({ ...same, reference: "changed" }), {
  code: "CONFLICT",
});
pass(
  "Concurrent identical checkout replay returns one invoice; changed payload rejected"
);
await manager.ops.reverse({
  saleId: replays[0].id,
  reason: "Verification return",
  reference: "Cash refund verified",
});
const credit = await manager.ops.checkout(
  checkout(randomUUID(), { method: "card" })
);
assert.equal(credit.status, "unpaid");
let state = await admin.ops.state();
assert.equal(state.summary.payments, 0);
await manager.ops.settle({
  saleId: credit.id,
  method: "card",
  reference: "TEST-CARD-RECEIPT",
});
await assert.rejects(
  manager.ops.settle({
    saleId: credit.id,
    method: "card",
    reference: "DUPLICATE",
  })
);
state = await admin.ops.state();
assert.equal(state.summary.payments, 11400);
assert.equal(state.summary.revenue, 10000);
assert.equal(state.summary.profit, 3000);
pass(
  "Card sale unpaid until verification; duplicate settlement rejected; financial totals reconcile"
);
const visible = await staff.ops.state();
assert(!("cost" in visible.products[0]));
assert.equal(visible.payments.length, 0);
assert.equal(visible.expenses.length, 0);
assert.equal(visible.employees.length, 0);
assert(visible.sales.every(s => s.actorId === users.staff.id));
pass("Staff response redacts financial data and other cashier invoices");
const employeeId = (
  await manager.ops.employee({
    name: "Verification employee",
    jobTitle: "Technician",
  })
).id;
await manager.ops.attendance({
  employeeId,
  date: "2026-11-20",
  status: "present",
  minutes: 480,
});
await manager.ops.expense({
  employeeId,
  category: "Payroll",
  description: "Verification paid wage",
  date: "2026-11-20",
  amount: 5000,
});
await staff.ops.repair({
  customerId: customer,
  device: "Verification repair",
  issue: "Screen",
  status: "received",
  estimate: 2000,
});
assert.equal((await admin.ops.state()).summary.expenses, 5000);
pass("Customer-linked repair, attendance and paid payroll persist");
state = await admin.ops.state();
const pr = state.products[0];
await manager.ops.archive({
  entity: "products",
  id: productId,
  version: pr.version,
  archived: true,
});
await assert.rejects(
  manager.ops.adjustStock({
    productId,
    version: pr.version,
    delta: 1,
    reason: "Archived check",
  })
);
await manager.ops.archive({
  entity: "products",
  id: productId,
  version: pr.version + 1,
  archived: false,
});
await assert.rejects(
  manager.ops.adjustStock({
    productId,
    version: 1,
    delta: 1,
    reason: "Stale check",
  }),
  { code: "CONFLICT" }
);
pass("Archive/restore and optimistic concurrency checks");
const backup = await admin.ops.backup();
assert.equal((backup.data.ops_sales as any[]).length, 3);
assert((backup.data.ops_audit as any[]).length > 10);
pass("Consistent operational backup includes immutable sale and audit history");
const server = createApiApp().listen(0);
await new Promise<void>(r => server.once("listening", r));
const base = "http://127.0.0.1:" + (server.address() as any).port;
const call = async (path: string, input: any, cookie = "", headers: any = {}) =>
  fetch(base + "/api/trpc/" + path, {
    method: "POST",
    headers: { "content-type": "application/json", cookie, ...headers },
    body: JSON.stringify({ json: input }),
  });
const login = await call("auth.login", {
  email: "staff@nematollah.test",
  password,
  rememberMe: false,
});
assert.equal(login.status, 200);
const cookie = login.headers.get("set-cookie")!.split(";")[0];
const me = () =>
  fetch(
    base +
      "/api/trpc/auth.me?input=" +
      encodeURIComponent(JSON.stringify({ json: null })),
    { headers: { cookie } }
  ).then(r => r.json());
assert((await me()).result.data.json.id === users.staff.id);
assert.equal(
  (
    await call("auth.logout", null, cookie, {
      origin: "https://attacker.invalid",
    })
  ).status,
  403
);
assert.equal(
  (await call("auth.logout", null, cookie, { "sec-fetch-site": "cross-site" }))
    .status,
  403
);
pass("HTTP sign-in and cross-site mutation rejection");
await admin.admin.updateUserRole({ userId: users.staff.id, role: "manager" });
assert.equal((await me()).result.data.json, null);
pass("Role change immediately revokes existing sessions");
const login2 = await call("auth.login", {
  email: "staff@nematollah.test",
  password,
  rememberMe: false,
});
const cookie2 = login2.headers.get("set-cookie")!.split(";")[0];
await call("auth.logout", null, cookie2);
const out = await fetch(
  base +
    "/api/trpc/auth.me?input=" +
    encodeURIComponent(JSON.stringify({ json: null })),
  { headers: { cookie: cookie2 } }
).then(r => r.json());
assert.equal(out.result.data.json, null);
pass("Logout revocation blocks replayed cookie");
let last;
for (let i = 0; i < 16; i++)
  last = await call("auth.login", {
    email: "ratelimit@nematollah.test",
    password: "InvalidPassword-123",
    rememberMe: false,
  });
assert.equal(last!.status, 429);
pass("Persistent brute-force limit returns HTTP 429");
assert.equal((await fetch(base + "/api/ready")).status, 200);
assert.equal((await fetch(base + "/manus-storage/secret")).status, 404);
pass(
  "Readiness includes operational schema and unconfigured storage stays closed"
);
await new Promise<void>(r => server.close(() => r()));
console.log(JSON.stringify({ passed: results.length, results }));
await p.end();
process.exit(0);
