import { cairoPeriodStarts } from "./periods";
import { z } from "zod";
import { createHash, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import {
  router,
  protectedProcedure,
  managerProcedure,
  adminProcedure,
} from "../_core/trpc";
import {
  productSchema,
  contactSchema,
  repairSchema,
  employeeSchema,
  attendanceSchema,
  expenseSchema,
  checkoutSchema,
  checkoutMath,
  id,
} from "../../shared/operations";
import {
  opsPool,
  rows,
  tx,
  audit,
  active,
  bad,
  type Connection,
} from "./database";
const versionFields = {
  id: id.optional(),
  version: z.number().int().positive().optional(),
};
const isManager = (u: { role: string }) =>
  u.role === "admin" || u.role === "manager";
function requireManager(u: { role: string }) {
  if (!isManager(u))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Manager access required",
    });
}
async function save(c: Connection, table: string, input: any, actorId: number) {
  const { id: recordId, version, ...data } = input;
  const keys = Object.keys(data);
  let entityId = recordId;
  if (recordId) {
    const [old] = await rows(
      c,
      `SELECT * FROM ${table} WHERE id=? AND archived=0 FOR UPDATE`,
      [recordId]
    );
    if (!old) bad("Record not found");
    if (old.version !== version)
      throw new TRPCError({
        code: "CONFLICT",
        message: "Record changed. Refresh and try again.",
      });
    await c.query(
      `UPDATE ${table} SET ${keys.map(k => "`" + k + "`=?").join(",")}, version=version+1 WHERE id=?`,
      [...keys.map(k => data[k]), recordId]
    );
  } else {
    const [r]: any = await c.query(
      `INSERT INTO ${table} (${keys.map(k => "`" + k + "`").join(",")}) VALUES (${keys.map(() => "?").join(",")})`,
      keys.map(k => data[k])
    );
    entityId = r.insertId;
  }
  await audit(
    c,
    actorId,
    recordId ? "update" : "create",
    table,
    entityId,
    data
  );
  return { id: entityId };
}
export const operationsRouter = router({
  state: protectedProcedure.query(async ({ ctx }) => {
    const p = opsPool();
    const manager = isManager(ctx.user);
    const [
      products,
      contacts,
      repairs,
      employees,
      sales,
      lines,
      payments,
      movements,
      expenses,
      attendance,
    ] = await Promise.all([
      rows(
        p,
        manager
          ? "SELECT * FROM ops_products ORDER BY id DESC"
          : "SELECT id,name,sku,brand,category,imei,price,stock,reorderPoint,`condition`,taxBps,archived,version,createdAt FROM ops_products ORDER BY id DESC"
      ),
      rows(
        p,
        manager
          ? "SELECT * FROM ops_contacts ORDER BY id DESC"
          : "SELECT * FROM ops_contacts WHERE kind='customer' ORDER BY id DESC"
      ),
      rows(p, "SELECT * FROM ops_repairs ORDER BY id DESC"),
      manager ? rows(p, "SELECT * FROM ops_employees ORDER BY id DESC") : [],
      rows(
        p,
        manager
          ? "SELECT * FROM ops_sales ORDER BY id DESC LIMIT 10000"
          : "SELECT id,invoiceNumber,actorId,customerId,customerName,subtotal,discount,tax,total,status,method,reference,createdAt FROM ops_sales WHERE actorId=? ORDER BY id DESC LIMIT 10000",
        manager ? [] : [ctx.user.id]
      ),
      rows(
        p,
        manager
          ? "SELECT l.* FROM ops_sale_lines l JOIN ops_sales s ON s.id=l.saleId ORDER BY l.id DESC LIMIT 100000"
          : "SELECT l.id,l.saleId,l.productId,l.name,l.sku,l.quantity,l.price,l.taxBps,l.discount,l.tax FROM ops_sale_lines l JOIN ops_sales s ON s.id=l.saleId WHERE s.actorId=? ORDER BY l.id DESC LIMIT 100000",
        manager ? [] : [ctx.user.id]
      ),
      manager
        ? rows(p, "SELECT * FROM ops_payments ORDER BY id DESC LIMIT 10000")
        : [],
      manager
        ? rows(
            p,
            "SELECT * FROM ops_stock_movements ORDER BY id DESC LIMIT 10000"
          )
        : [],
      manager
        ? rows(
            p,
            "SELECT * FROM ops_expenses ORDER BY date DESC,id DESC LIMIT 10000"
          )
        : [],
      manager
        ? rows(p, "SELECT * FROM ops_attendance ORDER BY date DESC LIMIT 10000")
        : [],
    ]);
    const periods = cairoPeriodStarts();
    const [summary] = await rows(
      p,
      `SELECT COUNT(*) count,COALESCE(SUM(subtotal-discount),0) revenue,COALESCE(SUM(total),0) total,COALESCE(SUM(subtotal-discount-cost),0) profit,
        COALESCE(SUM(CASE WHEN createdAt>=? THEN subtotal-discount ELSE 0 END),0) todaySales,
        COALESCE(SUM(CASE WHEN createdAt>=? THEN subtotal-discount ELSE 0 END),0) monthSales,
        COALESCE(SUM(CASE WHEN createdAt>=? THEN subtotal-discount ELSE 0 END),0) yearSales,
        COALESCE(SUM(CASE WHEN status='unpaid' THEN total ELSE 0 END),0) outstanding,
        COALESCE(SUM(CASE WHEN status='unpaid' THEN 1 ELSE 0 END),0) unpaidCount FROM ops_sales WHERE status IN ('paid','unpaid') ${manager ? "" : "AND actorId=?"}`,
      [
        periods.today,
        periods.month,
        periods.year,
        ...(manager ? [] : [ctx.user.id]),
      ]
    );
    if (!manager) delete summary.profit;
    if (manager) {
      summary.payments = (
        await rows(p, "SELECT COALESCE(SUM(amount),0) total FROM ops_payments")
      )[0].total;
      summary.expenses = (
        await rows(p, "SELECT COALESCE(SUM(amount),0) total FROM ops_expenses")
      )[0].total;
    }
    return {
      products,
      contacts,
      repairs,
      employees,
      sales,
      lines,
      payments,
      movements,
      expenses,
      attendance,
      summary,
      serverTime: new Date().toISOString(),
    };
  }),
  product: managerProcedure
    .input(productSchema.extend(versionFields))
    .mutation(({ input, ctx }) =>
      tx(async c => {
        if (input.supplierId)
          await active(c, "ops_contacts", input.supplierId, "supplier");
        if (input.id && input.imei) {
          const old = await active(c, "ops_products", input.id);
          if (old.stock > 1)
            bad("A serialized product can have at most one unit");
        }
        return save(
          c,
          "ops_products",
          { ...input, imei: input.imei || null },
          ctx.user.id
        );
      })
    ),
  contact: protectedProcedure
    .input(contactSchema.extend(versionFields))
    .mutation(({ input, ctx }) =>
      tx(async c => {
        if (input.kind === "supplier") requireManager(ctx.user);
        if (input.id) {
          const old = await active(c, "ops_contacts", input.id);
          if (old.kind !== input.kind) bad("Contact kind cannot change");
        }
        return save(c, "ops_contacts", input, ctx.user.id);
      })
    ),
  repair: protectedProcedure
    .input(repairSchema.extend(versionFields))
    .mutation(({ input, ctx }) =>
      tx(async c => {
        await active(c, "ops_contacts", input.customerId, "customer");
        return save(c, "ops_repairs", input, ctx.user.id);
      })
    ),
  employee: managerProcedure
    .input(employeeSchema.extend(versionFields))
    .mutation(({ input, ctx }) =>
      tx(c => save(c, "ops_employees", input, ctx.user.id))
    ),
  archive: managerProcedure
    .input(
      z.object({
        entity: z.enum(["products", "contacts", "repairs", "employees"]),
        id,
        version: z.number().int().positive(),
        archived: z.boolean(),
      })
    )
    .mutation(({ input, ctx }) =>
      tx(async c => {
        const table = "ops_" + input.entity;
        const [old] = await rows(
          c,
          `SELECT * FROM ${table} WHERE id=? FOR UPDATE`,
          [input.id]
        );
        if (!old) bad("Record unavailable");
        if (old.version !== input.version)
          throw new TRPCError({
            code: "CONFLICT",
            message: "Record changed. Refresh first.",
          });
        if (input.archived && input.entity === "products" && old.stock !== 0)
          bad("Adjust remaining stock to zero with a reason before archiving");
        await c.query(
          `UPDATE ${table} SET archived=?,version=version+1 WHERE id=?`,
          [input.archived, input.id]
        );
        await audit(
          c,
          ctx.user.id,
          input.archived ? "archive" : "restore",
          table,
          input.id,
          {}
        );
        return { success: true };
      })
    ),
  adjustStock: managerProcedure
    .input(
      z.object({
        productId: id,
        version: z.number().int().positive(),
        delta: z
          .number()
          .int()
          .min(-1000000)
          .max(1000000)
          .refine(x => x !== 0),
        reason: z.string().trim().min(3).max(500),
      })
    )
    .mutation(({ input, ctx }) =>
      tx(async c => {
        const p = await active(c, "ops_products", input.productId);
        if (p.version !== input.version)
          throw new TRPCError({
            code: "CONFLICT",
            message: "Stock changed. Refresh first.",
          });
        const balance = p.stock + input.delta;
        if (p.imei && balance > 1)
          bad("A serialized product can have at most one unit");
        if (balance < 0 || balance > 1000000)
          bad("Stock must be between zero and one million");
        await c.execute(
          "UPDATE ops_products SET stock=?,version=version+1 WHERE id=?",
          [balance, p.id]
        );
        await c.execute(
          "INSERT INTO ops_stock_movements (productId,delta,balance,reason,actorId) VALUES (?,?,?,?,?)",
          [p.id, input.delta, balance, input.reason, ctx.user.id]
        );
        await audit(
          c,
          ctx.user.id,
          "stock_adjustment",
          "ops_products",
          p.id,
          input
        );
        return { balance };
      })
    ),
  checkout: protectedProcedure
    .input(checkoutSchema)
    .mutation(async ({ input, ctx }) => {
      if (!isManager(ctx.user) && input.discount !== 0)
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Discounts require manager access",
        });
      if (
        new Set(input.items.map(x => x.productId)).size !== input.items.length
      )
        bad("Duplicate products in checkout");
      const requestHash = createHash("sha256")
        .update(
          JSON.stringify({
            ...input,
            actorId: ctx.user.id,
            items: [...input.items].sort((a, b) => a.productId - b.productId),
          })
        )
        .digest("hex");
      const replay = async () => {
        const [r] = await rows(
          opsPool(),
          "SELECT * FROM ops_sales WHERE requestKey=?",
          [input.key]
        );
        if (r) {
          if (r.requestHash !== requestHash)
            throw new TRPCError({
              code: "CONFLICT",
              message: "Checkout key reused with different details",
            });
          return {
            id: r.id,
            invoiceNumber: r.invoiceNumber,
            total: r.total,
            status: r.status,
          };
        }
      };
      const existing = await replay();
      if (existing) return existing;
      try {
        return await tx(async c => {
          let customerName = "Walk-in customer";
          if (input.customerId)
            customerName = (
              await active(c, "ops_contacts", input.customerId, "customer")
            ).name;
          const selected = [];
          for (const item of [...input.items].sort(
            (a, b) => a.productId - b.productId
          )) {
            const p = await active(c, "ops_products", item.productId);
            if (p.stock < item.quantity) bad("Insufficient stock: " + p.name);
            if (p.imei && item.quantity !== 1)
              bad("Serialized products must be sold one at a time");
            selected.push({ ...p, quantity: item.quantity });
          }
          const totals = (() => {
            try {
              return checkoutMath(selected, input.discount);
            } catch (e) {
              return bad((e as Error).message);
            }
          })();
          if (totals!.total !== input.expectedTotal)
            throw new TRPCError({
              code: "CONFLICT",
              message:
                "Prices or taxes changed. Refresh and confirm the updated total.",
            });
          if (totals!.total <= 0) bad("A sale must have a positive total");
          const invoiceNumber = "INV-" + randomUUID();
          const status = input.method === "cash" ? "paid" : "unpaid";
          const [result]: any = await c.execute(
            "INSERT INTO ops_sales (requestKey,requestHash,invoiceNumber,actorId,customerId,customerName,subtotal,discount,tax,total,cost,status,method,reference) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            [
              input.key,
              requestHash,
              invoiceNumber,
              ctx.user.id,
              input.customerId,
              customerName,
              totals.subtotal,
              totals.discount,
              totals.tax,
              totals.total,
              totals.cost,
              status,
              input.method,
              input.reference,
            ]
          );
          const saleId = result.insertId;
          for (let i = 0; i < selected.length; i++) {
            const p = selected[i];
            const calc = totals.lines[i];
            await c.execute(
              "UPDATE ops_products SET stock=stock-?,version=version+1 WHERE id=?",
              [p.quantity, p.id]
            );
            await c.execute(
              "INSERT INTO ops_sale_lines (saleId,productId,name,sku,quantity,price,cost,taxBps,discount,tax) VALUES (?,?,?,?,?,?,?,?,?,?)",
              [
                saleId,
                p.id,
                p.name,
                p.sku,
                p.quantity,
                p.price,
                p.cost,
                p.taxBps,
                calc.discount,
                calc.tax,
              ]
            );
            await c.execute(
              "INSERT INTO ops_stock_movements (productId,delta,balance,reason,saleId,actorId) VALUES (?,?,?,?,?,?)",
              [
                p.id,
                -p.quantity,
                p.stock - p.quantity,
                "Sale " + invoiceNumber,
                saleId,
                ctx.user.id,
              ]
            );
          }
          if (status === "paid")
            await c.execute(
              "INSERT INTO ops_payments (saleId,amount,method,reference,actorId) VALUES (?,?,?,?,?)",
              [
                saleId,
                totals.total,
                "cash",
                "Cash received at checkout",
                ctx.user.id,
              ]
            );
          await audit(c, ctx.user.id, "checkout", "ops_sales", saleId, {
            invoiceNumber,
            total: totals.total,
            method: input.method,
            status,
          });
          return { id: saleId, invoiceNumber, total: totals.total, status };
        });
      } catch (e) {
        const found = await replay();
        if (found) return found;
        throw e;
      }
    }),
  settle: managerProcedure
    .input(
      z.object({
        saleId: id,
        method: z.enum(["cash", "card", "wallet", "bank"]),
        reference: z.string().trim().min(3).max(180),
      })
    )
    .mutation(({ input, ctx }) =>
      tx(async c => {
        const [s] = await rows(
          c,
          "SELECT * FROM ops_sales WHERE id=? FOR UPDATE",
          [input.saleId]
        );
        if (!s || s.status !== "unpaid")
          bad("Only unpaid invoices can be settled");
        await c.execute(
          "INSERT INTO ops_payments (saleId,amount,method,reference,actorId) VALUES (?,?,?,?,?)",
          [s.id, s.total, input.method, input.reference, ctx.user.id]
        );
        await c.execute(
          "UPDATE ops_sales SET status='paid',method=?,reference=? WHERE id=?",
          [input.method, input.reference, s.id]
        );
        await audit(
          c,
          ctx.user.id,
          "payment_verified",
          "ops_sales",
          s.id,
          input
        );
        return { success: true };
      })
    ),
  reverse: managerProcedure
    .input(
      z.object({
        saleId: id,
        reason: z.string().trim().min(3).max(500),
        reference: z.string().trim().min(3).max(180),
      })
    )
    .mutation(({ input, ctx }) =>
      tx(async c => {
        const [s] = await rows(
          c,
          "SELECT * FROM ops_sales WHERE id=? FOR UPDATE",
          [input.saleId]
        );
        if (!s || !["paid", "unpaid"].includes(s.status))
          bad("Invoice already reversed or unavailable");
        const lines = await rows(
          c,
          "SELECT * FROM ops_sale_lines WHERE saleId=? ORDER BY productId",
          [s.id]
        );
        for (const l of lines) {
          const [p] = await rows(
            c,
            "SELECT * FROM ops_products WHERE id=? FOR UPDATE",
            [l.productId]
          );
          if (!p) bad("Product unavailable");
          if (p.imei && p.stock + l.quantity > 1)
            bad(
              "A serialized item is already in stock; resolve its stock before returning this sale"
            );
          if (p.stock + l.quantity > 1000000) bad("Return exceeds stock limit");
          await c.execute(
            "UPDATE ops_products SET stock=stock+?,version=version+1 WHERE id=?",
            [l.quantity, p.id]
          );
          await c.execute(
            "INSERT INTO ops_stock_movements (productId,delta,balance,reason,saleId,actorId) VALUES (?,?,?,?,?,?)",
            [
              p.id,
              l.quantity,
              p.stock + l.quantity,
              "Return: " + input.reason,
              s.id,
              ctx.user.id,
            ]
          );
        }
        if (s.status === "paid")
          await c.execute(
            "INSERT INTO ops_payments (saleId,amount,method,reference,actorId) VALUES (?,?,?,?,?)",
            [s.id, -s.total, s.method, input.reference, ctx.user.id]
          );
        await c.execute("UPDATE ops_sales SET status=? WHERE id=?", [
          s.status === "paid" ? "refunded" : "void",
          s.id,
        ]);
        await audit(c, ctx.user.id, "reverse_sale", "ops_sales", s.id, input);
        return { success: true };
      })
    ),
  attendance: managerProcedure
    .input(attendanceSchema)
    .mutation(({ input, ctx }) =>
      tx(async c => {
        await active(c, "ops_employees", input.employeeId);
        if (input.status !== "present" && input.minutes !== 0)
          bad("Absent/leave records must have zero working minutes");
        await c.execute(
          "INSERT INTO ops_attendance (employeeId,date,status,minutes,note) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE status=VALUES(status),minutes=VALUES(minutes),note=VALUES(note)",
          [
            input.employeeId,
            input.date,
            input.status,
            input.minutes,
            input.note,
          ]
        );
        await audit(
          c,
          ctx.user.id,
          "attendance",
          "ops_employees",
          input.employeeId,
          input
        );
        return { success: true };
      })
    ),
  expense: managerProcedure.input(expenseSchema).mutation(({ input, ctx }) =>
    tx(async c => {
      if (input.employeeId) await active(c, "ops_employees", input.employeeId);
      const [r]: any = await c.execute(
        "INSERT INTO ops_expenses (category,description,amount,date,employeeId,actorId) VALUES (?,?,?,?,?,?)",
        [
          input.category,
          input.description,
          input.amount,
          input.date,
          input.employeeId,
          ctx.user.id,
        ]
      );
      await audit(
        c,
        ctx.user.id,
        "expense_paid",
        "ops_expenses",
        r.insertId,
        input
      );
      return { id: r.insertId };
    })
  ),
  audit: adminProcedure.query(() =>
    rows(opsPool(), "SELECT * FROM ops_audit ORDER BY id DESC LIMIT 2000")
  ),
  backup: adminProcedure.query(async () => {
    const c = await opsPool().getConnection();
    try {
      await c.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
      await c.beginTransaction();
      const data: Record<string, unknown> = {};
      for (const table of [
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
      ])
        data[table] = await rows(c, `SELECT * FROM ${table}`);
      await c.commit();
      return {
        format: "nematollah-operations-v1",
        exportedAt: new Date().toISOString(),
        data,
      };
    } catch (e) {
      await c.rollback();
      throw e;
    } finally {
      c.release();
    }
  }),
});
