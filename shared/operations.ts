import { z } from "zod";
export const money = z.number().int().min(0).max(1_000_000_000);
export const id = z.number().int().positive();
const text = z.string().trim().min(1).max(180);
export const productSchema = z.object({
  name: text,
  sku: text.max(80),
  brand: z.string().trim().max(80).default(""),
  category: text.max(80),
  imei: z.string().trim().max(40).default(""),
  supplierId: id.nullable().default(null),
  price: money,
  cost: money,
  reorderPoint: z.number().int().min(0).max(1_000_000),
  condition: z.enum(["New", "Used", "Refurbished"]),
  taxBps: z.number().int().min(0).max(10000),
});
export const contactSchema = z.object({
  kind: z.enum(["customer", "supplier"]),
  name: text,
  company: z.string().trim().max(180).default(""),
  phone: z.string().trim().max(40).default(""),
  email: z.union([z.literal(""), z.email()]).default(""),
});
export const repairSchema = z.object({
  customerId: id,
  device: text,
  serial: z.string().trim().max(80).default(""),
  issue: z.string().trim().min(1).max(2000),
  status: z.enum([
    "received",
    "diagnosing",
    "in_progress",
    "ready",
    "collected",
    "cancelled",
  ]),
  estimate: money,
  notes: z.string().trim().max(2000).default(""),
});
export const employeeSchema = z.object({
  name: text,
  jobTitle: text,
  phone: z.string().trim().max(40).default(""),
  email: z.union([z.literal(""), z.email()]).default(""),
});
export const attendanceSchema = z.object({
  employeeId: id,
  date: z.iso.date(),
  status: z.enum(["present", "absent", "leave"]),
  minutes: z.number().int().min(0).max(1440),
  note: z.string().trim().max(500).default(""),
});
export const expenseSchema = z.object({
  category: text,
  description: text,
  amount: money.refine(v => v > 0),
  date: z.iso.date(),
  employeeId: id.nullable().default(null),
});
export const checkoutSchema = z.object({
  key: z.uuid(),
  customerId: id.nullable().default(null),
  items: z
    .array(
      z.object({ productId: id, quantity: z.number().int().min(1).max(10000) })
    )
    .min(1)
    .max(100),
  discount: money.default(0),
  method: z.enum(["cash", "card", "wallet", "bank", "credit"]),
  reference: z.string().trim().max(180).default(""),
  expectedTotal: z.number().int().min(1).max(2_000_000_000_000),
});
export function checkoutMath(
  lines: {
    id?: number;
    price: number;
    cost: number;
    quantity: number;
    taxBps: number;
  }[],
  discount: number
) {
  const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
  if (!Number.isSafeInteger(subtotal) || subtotal > 1_000_000_000_000)
    throw new Error("Sale exceeds supported amount");
  if (!Number.isSafeInteger(discount) || discount < 0 || discount > subtotal)
    throw new Error("Discount must be between zero and subtotal");
  // Allocate whole piastres proportionally, then distribute the remainder.
  // Product IDs break ties so scanning the same cart in a different order
  // cannot change tax or the server's expected-total comparison.
  const allocations = lines.map((line, index) => {
    const numerator = BigInt(discount) * BigInt(line.price * line.quantity);
    return {
      index,
      amount: subtotal ? Number(numerator / BigInt(subtotal)) : 0,
      remainder: subtotal ? numerator % BigInt(subtotal) : 0n,
    };
  });
  let remaining = discount - allocations.reduce((sum, a) => sum + a.amount, 0);
  const ranked = [...allocations].sort((a, b) => {
    if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1;
    return (lines[a.index].id ?? a.index) - (lines[b.index].id ?? b.index);
  });
  for (const allocation of ranked) {
    if (remaining === 0) break;
    allocation.amount += 1;
    remaining -= 1;
  }
  const computed = lines.map((line, index) => {
    const gross = line.price * line.quantity;
    const allocated = allocations[index].amount;
    return {
      ...line,
      discount: allocated,
      tax: Number(
        (BigInt(gross - allocated) * BigInt(line.taxBps) + 5000n) / 10000n
      ),
    };
  });
  const tax = computed.reduce((s, l) => s + l.tax, 0);
  const cost = lines.reduce((s, l) => s + l.cost * l.quantity, 0);
  return {
    subtotal,
    discount,
    tax,
    total: subtotal - discount + tax,
    cost,
    lines: computed,
  };
}
export function csvCell(v: unknown) {
  const s = String(v ?? "");
  return (
    '"' + (/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""') + '"'
  );
}
