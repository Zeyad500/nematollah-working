import { int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }).unique(),
  /** bcrypt hash for self-registered accounts; never store plaintext passwords. */
  passwordHash: varchar("passwordHash", { length: 255 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["admin", "manager", "staff"]).default("staff").notNull(),
  accountStatus: mysqlEnum("accountStatus", ["pending", "active", "disabled"]).default("active").notNull(),
  sessionVersion: int("sessionVersion").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const products = mysqlTable("products", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 180 }).notNull(),
  sku: varchar("sku", { length: 80 }).notNull().unique(),
  category: varchar("category", { length: 80 }).notNull(),
  supplier: varchar("supplier", { length: 180 }),
  price: int("price").notNull(),
  cost: int("cost").notNull(),
  stock: int("stock").notNull().default(0),
  reorderPoint: int("reorderPoint").notNull().default(5),
  condition: mysqlEnum("condition", ["New", "Used", "Refurbished"]).notNull().default("New"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const sales = mysqlTable("sales", {
  id: int("id").autoincrement().primaryKey(),
  invoiceNumber: varchar("invoiceNumber", { length: 40 }).notNull().unique(),
  customerName: varchar("customerName", { length: 180 }).notNull(),
  subtotal: int("subtotal").notNull(),
  discount: int("discount").notNull().default(0),
  tax: int("tax").notNull().default(0),
  total: int("total").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const invoices = mysqlTable("invoices", {
  id: int("id").autoincrement().primaryKey(),
  invoiceNumber: varchar("invoiceNumber", { length: 40 }).notNull().unique(),
  customerName: varchar("customerName", { length: 180 }).notNull(),
  total: int("total").notNull(),
  status: mysqlEnum("status", ["Pending", "Paid"]).notNull().default("Pending"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Product = typeof products.$inferSelect;
export type Sale = typeof sales.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
