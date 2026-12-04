import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { csvCell, checkoutMath } from "../../../shared/operations";
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Wrench,
  Users,
  Truck,
  Receipt,
  ClipboardList,
  ShieldCheck,
  LogOut,
  Search,
  RefreshCw,
  Plus,
  Download,
  ArrowLeft,
  Archive,
  RotateCcw,
  Bell,
  ChevronDown,
  TriangleAlert,
  TrendingUp,
  CircleDollarSign,
} from "lucide-react";
import "./operations.css";
const cash = (n: number) =>
  new Intl.NumberFormat("en-EG", { style: "currency", currency: "EGP" }).format(
    Number(n || 0) / 100
  );
const date = (s: string) => {
  const raw = String(s ?? "").replace(" ", "T");
  const parsed = new Date(/Z$|[+-]\d{2}:\d{2}$/.test(raw) ? raw : raw + "Z");
  return Number.isNaN(parsed.getTime())
    ? String(s ?? "")
    : parsed.toLocaleString("en-GB", { timeZone: "Africa/Cairo" });
};
const day = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
const cairoDateKey = (value: unknown) => {
  const raw = String(value ?? "").replace(" ", "T");
  const parsed = new Date(/Z$|[+-]\d{2}:\d{2}$/.test(raw) ? raw : raw + "Z");
  return Number.isNaN(parsed.getTime())
    ? String(value ?? "").slice(0, 10)
    : new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Cairo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(parsed);
};
const nav = [
  ["dashboard", "Dashboard", LayoutDashboard],
  ["inventory", "Inventory Management", Package],
  ["alerts", "Stock Alerts Panel", TriangleAlert],
  ["pos", "Point-of-Sale (POS) Screen", ShoppingCart],
  ["repairs", "Repair Center Module", Wrench],
  ["employees", "Employee Management", Users],
  ["customers", "Customer Management", Users],
  ["suppliers", "Supplier Management", Truck],
  ["invoices", "Invoice Generation", Receipt],
  ["access", "Access Requests", ShieldCheck],
  ["expenses", "Expenses & Payroll", ClipboardList],
  ["movements", "Stock Ledger", ClipboardList],
  ["account", "My Account", ShieldCheck],
] as const;
type Field = {
  key: string;
  label: string;
  type?: string;
  options?: { value: string; label: string }[];
  required?: boolean;
  min?: number;
  step?: string;
};
type Form = {
  title: string;
  fields: Field[];
  values: Record<string, any>;
  submit: (v: any) => Promise<unknown>;
};
function download(name: string, value: string, type: string) {
  const url = URL.createObjectURL(new Blob([value], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportCSV(name: string, records: any[]) {
  if (!records.length) return toast.info("There are no records to export");
  const keys = Object.keys(records[0]).filter(
    k => !["requestHash", "requestKey"].includes(k)
  );
  download(
    name + ".csv",
    [
      keys.map(csvCell).join(","),
      ...records.map(r =>
        keys
          .map(k =>
            csvCell(typeof r[k] === "object" ? JSON.stringify(r[k]) : r[k])
          )
          .join(",")
      ),
    ].join("\r\n"),
    "text/csv;charset=utf-8"
  );
}
function Table({
  headers,
  children,
}: {
  headers: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="op-table">
      <table>
        <thead>
          <tr>
            {headers.map(h => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
function Empty() {
  return (
    <div className="op-empty">
      No records yet. Add your first record to get started.
    </div>
  );
}
function FormModal({
  form,
  close,
  refresh,
}: {
  form: Form;
  close: () => void;
  refresh: () => Promise<unknown>;
}) {
  const [values, set] = useState(form.values);
  const [saving, setSaving] = useState(false);
  return (
    <div className="op-overlay">
      <section
        className="op-modal"
        role="dialog"
        aria-modal="true"
        aria-label={form.title}
      >
        <h2>{form.title}</h2>
        <form
          onSubmit={async e => {
            e.preventDefault();
            setSaving(true);
            try {
              await form.submit(values);
              await refresh();
              toast.success("Saved to the store database");
              close();
            } catch (e: any) {
              toast.error(e.message);
            } finally {
              setSaving(false);
            }
          }}
        >
          <div className="op-fields">
            {form.fields.map(f => (
              <label key={f.key}>
                {f.label}
                {f.type === "select" ? (
                  <select
                    value={values[f.key] ?? ""}
                    required={f.required}
                    onChange={e => set({ ...values, [f.key]: e.target.value })}
                  >
                    {f.options?.map(o => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : f.type === "textarea" ? (
                  <textarea
                    required={f.required}
                    value={values[f.key] ?? ""}
                    onChange={e => set({ ...values, [f.key]: e.target.value })}
                  />
                ) : (
                  <input
                    type={f.type || "text"}
                    required={f.required}
                    min={f.min}
                    step={f.step}
                    value={values[f.key] ?? ""}
                    onChange={e => set({ ...values, [f.key]: e.target.value })}
                  />
                )}
              </label>
            ))}
          </div>
          <footer>
            <button type="button" disabled={saving} onClick={close}>
              Cancel
            </button>
            <button className="primary" disabled={saving}>
              {saving ? "Saving…" : "Save record"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
const opts = (values: string[]) =>
  values.map(value => ({ value, label: value.replaceAll("_", " ") }));
const minor = (v: any) => Math.round(Number(v) * 100);
export default function Operations({
  user,
  logout,
}: {
  user: any;
  logout: () => void;
}) {
  const [location, setLocation] = useLocation();
  const route = location.split("/")[1] || "dashboard";
  const manager = user.role !== "staff";
  const admin = user.role === "admin";
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [invoiceId, setInvoiceId] = useState<number | null>(null);
  const [customerHistory, setCustomerHistory] = useState<number | null>(null);
  const state = trpc.ops.state.useQuery(undefined, {
    refetchInterval: 15000,
    retry: 1,
  });
  const d = state.data;
  const utils = trpc.useUtils();
  const refresh = () => utils.ops.state.invalidate();
  const product = trpc.ops.product.useMutation(),
    contact = trpc.ops.contact.useMutation(),
    repair = trpc.ops.repair.useMutation(),
    employee = trpc.ops.employee.useMutation(),
    archive = trpc.ops.archive.useMutation(),
    adjust = trpc.ops.adjustStock.useMutation(),
    checkout = trpc.ops.checkout.useMutation(),
    settle = trpc.ops.settle.useMutation(),
    reverse = trpc.ops.reverse.useMutation(),
    attendance = trpc.ops.attendance.useMutation(),
    expense = trpc.ops.expense.useMutation();
  const changePassword = trpc.auth.changePassword.useMutation();
  const pending = trpc.admin.pendingUsers.useQuery(undefined, {
    enabled: admin && route === "access",
  });
  const accounts = trpc.admin.users.useQuery(undefined, {
    enabled: admin && route === "access",
  });
  const audit = trpc.ops.audit.useQuery(undefined, {
    enabled: admin && route === "access",
  });
  const approve = trpc.admin.approveUser.useMutation();
  const roles = trpc.admin.updateUserRole.useMutation();
  const status = trpc.admin.setUserStatus.useMutation();
  const [cart, setCart] = useState<{ productId: number; quantity: number }[]>(
    []
  );
  const [customerId, setCustomerId] = useState("");
  const [method, setMethod] = useState<
    "cash" | "card" | "wallet" | "bank" | "credit"
  >("cash");
  const [discount, setDiscount] = useState("0");
  const [reference, setReference] = useState("");
  const [received, setReceived] = useState(false);
  const [checkoutKey, setCheckoutKey] = useState(() => crypto.randomUUID());
  const [scan, setScan] = useState("");
  const go = (r: string) => {
    setLocation("/" + r);
    setSearch("");
    setInvoiceId(null);
    setCustomerHistory(null);
    setArchived(false);
  };
  const run = async (fn: () => Promise<any>, message = "Saved") => {
    setBusy(true);
    try {
      await fn();
      await refresh();
      toast.success(message);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  if (state.isLoading)
    return <div className="op-loading">Connecting to your store database…</div>;
  if (!d)
    return (
      <div className="op-loading">
        <h1>Store data is unavailable</h1>
        <p>{state.error?.message || "Connection failed"}</p>
        <button onClick={() => state.refetch()}>Retry</button>
        <button onClick={logout}>Sign out</button>
      </div>
    );
  let cartTotals;
  try {
    cartTotals = checkoutMath(
      cart.map(x => ({
        ...d.products.find(p => p.id === x.productId),
        quantity: x.quantity,
        price: d.products.find(p => p.id === x.productId)?.price || 0,
        cost: 0,
        taxBps: d.products.find(p => p.id === x.productId)?.taxBps || 0,
      })),
      manager ? minor(discount) : 0
    );
  } catch {}
  const active = (xs: any[]) =>
    xs.filter(x => Boolean(x.archived) === archived);
  const matches = (r: any) =>
    Object.values(r).some(v =>
      String(v ?? "")
        .toLowerCase()
        .includes(search.toLowerCase())
    );
  const filter = (xs: any[]) => active(xs).filter(matches);
  const supplierOptions = [
    { value: "", label: "No supplier" },
    ...d.contacts
      .filter(x => x.kind === "supplier" && !x.archived)
      .map(x => ({ value: String(x.id), label: x.name })),
  ];
  const customerOptions = [
    { value: "", label: "Select customer" },
    ...d.contacts
      .filter(x => x.kind === "customer" && !x.archived)
      .map(x => ({ value: String(x.id), label: x.name })),
  ];
  const employeeOptions = [
    { value: "", label: "Select employee" },
    ...d.employees
      .filter(x => !x.archived)
      .map(x => ({ value: String(x.id), label: x.name })),
  ];
  const archiveRecord = (
    entity: "products" | "contacts" | "repairs" | "employees",
    r: any
  ) => {
    if (
      confirm(
        `${r.archived ? "Restore" : "Archive"} ${r.name || r.device}? Archived records remain in the history and can be restored.`
      )
    )
      run(
        () =>
          archive.mutateAsync({
            entity,
            id: r.id,
            version: r.version,
            archived: !r.archived,
          }),
        r.archived ? "Record restored" : "Record archived"
      );
  };
  const stockForm = (r: any) =>
    setForm({
      title: "Adjust stock · " + r.name,
      values: { delta: "", reason: "" },
      fields: [
        {
          key: "delta",
          label: "Quantity change (+ received / − removed)",
          type: "number",
          required: true,
          step: "1",
        },
        {
          key: "reason",
          label: "Reason / supplier delivery reference",
          required: true,
        },
      ],
      submit: v =>
        adjust.mutateAsync({
          productId: r.id,
          version: r.version,
          delta: Number(v.delta),
          reason: v.reason,
        }),
    });
  const productForm = (r?: any) =>
    setForm({
      title: r ? "Edit product" : "Add product",
      values: r
        ? {
            ...r,
            price: r.price / 100,
            cost: r.cost / 100,
            taxBps: r.taxBps / 100,
            supplierId: r.supplierId ?? "",
          }
        : {
            condition: "New",
            reorderPoint: 5,
            price: "",
            cost: "",
            taxBps: "",
            supplierId: "",
          },
      fields: [
        { key: "name", label: "Product name", required: true },
        { key: "sku", label: "SKU / barcode", required: true },
        { key: "brand", label: "Brand" },
        { key: "category", label: "Category", required: true },
        { key: "imei", label: "IMEI / serial (optional, unique)" },
        {
          key: "supplierId",
          label: "Supplier",
          type: "select",
          options: supplierOptions,
        },
        {
          key: "price",
          label: "Sale price before tax (EGP)",
          type: "number",
          required: true,
          min: 0,
          step: ".01",
        },
        {
          key: "cost",
          label: "Unit cost (EGP)",
          type: "number",
          required: true,
          min: 0,
          step: ".01",
        },
        {
          key: "taxBps",
          label: "Applicable tax rate (%) — enter 0 if none",
          type: "number",
          required: true,
          min: 0,
          step: ".01",
        },
        {
          key: "reorderPoint",
          label: "Reorder threshold",
          type: "number",
          required: true,
          min: 0,
          step: "1",
        },
        {
          key: "condition",
          label: "Condition",
          type: "select",
          options: opts(["New", "Used", "Refurbished"]),
        },
      ],
      submit: v =>
        product.mutateAsync({
          id: r?.id,
          version: r?.version,
          name: v.name,
          sku: v.sku,
          brand: v.brand || "",
          category: v.category,
          imei: v.imei || "",
          supplierId: v.supplierId ? Number(v.supplierId) : null,
          price: minor(v.price),
          cost: minor(v.cost),
          taxBps: Math.round(Number(v.taxBps) * 100),
          reorderPoint: Number(v.reorderPoint),
          condition: v.condition,
        }),
    });
  const contactForm = (kind: "customer" | "supplier", r?: any) =>
    setForm({
      title: (r ? "Edit " : "Add ") + kind,
      values: r || {},
      fields: [
        { key: "name", label: "Name", required: true },
        { key: "company", label: "Company" },
        { key: "phone", label: "Phone" },
        { key: "email", label: "Email", type: "email" },
      ],
      submit: v =>
        contact.mutateAsync({
          id: r?.id,
          version: r?.version,
          kind,
          name: v.name,
          company: v.company || "",
          phone: v.phone || "",
          email: v.email || "",
        }),
    });
  const repairForm = (r?: any) =>
    setForm({
      title: r ? "Repair details" : "New repair intake",
      values: r
        ? { ...r, estimate: r.estimate / 100 }
        : { status: "received", estimate: "0", customerId: "" },
      fields: [
        {
          key: "customerId",
          label: "Customer",
          type: "select",
          required: true,
          options: customerOptions,
        },
        { key: "device", label: "Device / model", required: true },
        { key: "serial", label: "Serial / IMEI" },
        {
          key: "issue",
          label: "Reported issue",
          type: "textarea",
          required: true,
        },
        {
          key: "status",
          label: "Status",
          type: "select",
          options: opts([
            "received",
            "diagnosing",
            "in_progress",
            "ready",
            "collected",
            "cancelled",
          ]),
        },
        {
          key: "estimate",
          label: "Estimate (EGP, not a received payment)",
          type: "number",
          required: true,
          min: 0,
          step: ".01",
        },
        { key: "notes", label: "Diagnosis / work notes", type: "textarea" },
      ],
      submit: v =>
        repair.mutateAsync({
          id: r?.id,
          version: r?.version,
          customerId: Number(v.customerId),
          device: v.device,
          serial: v.serial || "",
          issue: v.issue,
          status: v.status,
          estimate: minor(v.estimate),
          notes: v.notes || "",
        }),
    });
  const employeeForm = (r?: any) =>
    setForm({
      title: r ? "Edit employee" : "Add employee",
      values: r || {},
      fields: [
        { key: "name", label: "Name", required: true },
        { key: "jobTitle", label: "Job title", required: true },
        { key: "phone", label: "Phone" },
        { key: "email", label: "Email", type: "email" },
      ],
      submit: v =>
        employee.mutateAsync({
          id: r?.id,
          version: r?.version,
          name: v.name,
          jobTitle: v.jobTitle,
          phone: v.phone || "",
          email: v.email || "",
        }),
    });
  const expenseForm = () =>
    setForm({
      title: "Record a paid expense",
      values: { date: day(), employeeId: "", category: "", amount: "" },
      fields: [
        {
          key: "category",
          label: "Category (e.g. Payroll / Rent)",
          required: true,
        },
        {
          key: "description",
          label: "Description / receipt reference",
          required: true,
        },
        {
          key: "amount",
          label: "Amount actually paid (EGP)",
          type: "number",
          min: 0.01,
          step: ".01",
          required: true,
        },
        { key: "date", label: "Payment date", type: "date", required: true },
        {
          key: "employeeId",
          label: "Employee (for payroll)",
          type: "select",
          options: [
            { value: "", label: "Not employee-related" },
            ...employeeOptions.slice(1),
          ],
        },
      ],
      submit: v =>
        expense.mutateAsync({
          ...v,
          amount: minor(v.amount),
          employeeId: v.employeeId ? Number(v.employeeId) : null,
        }),
    });
  const attendanceForm = () =>
    setForm({
      title: "Record attendance",
      values: { date: day(), status: "present", minutes: 480 },
      fields: [
        {
          key: "employeeId",
          label: "Employee",
          type: "select",
          options: employeeOptions,
          required: true,
        },
        { key: "date", label: "Date", type: "date", required: true },
        {
          key: "status",
          label: "Status",
          type: "select",
          options: opts(["present", "absent", "leave"]),
        },
        {
          key: "minutes",
          label: "Working minutes (0 for absence/leave)",
          type: "number",
          min: 0,
          step: "1",
          required: true,
        },
        { key: "note", label: "Note / correction reason" },
      ],
      submit: v =>
        attendance.mutateAsync({
          ...v,
          employeeId: Number(v.employeeId),
          minutes: Number(v.minutes),
        }),
    });
  const settleForm = (s: any) =>
    setForm({
      title: "Verify received payment · " + s.invoiceNumber,
      values: {
        method: s.method === "credit" ? "cash" : s.method,
        reference: "",
      },
      fields: [
        {
          key: "method",
          label: "Method",
          type: "select",
          options: opts(["cash", "card", "wallet", "bank"]),
        },
        {
          key: "reference",
          label:
            "Receipt / bank / provider reference (verify receipt before saving)",
          required: true,
        },
      ],
      submit: v =>
        settle.mutateAsync({
          saleId: s.id,
          method: v.method,
          reference: v.reference,
        }),
    });
  const reverseForm = (s: any) =>
    setForm({
      title:
        s.status === "paid"
          ? "Full return and refund"
          : "Void unpaid sale and return stock",
      values: { reason: "", reference: "" },
      fields: [
        {
          key: "reason",
          label: "Reason — all items must be received back",
          required: true,
        },
        {
          key: "reference",
          label:
            s.status === "paid"
              ? "Refund receipt/reference — money must already be returned"
              : "Cancellation reference",
          required: true,
        },
      ],
      submit: async v => {
        if (
          !confirm(
            s.status === "paid"
              ? "Confirm all goods were returned and the full payment was refunded manually?"
              : "Confirm this unpaid sale is cancelled and all goods are back in stock?"
          )
        )
          throw new Error("Cancelled");
        return reverse.mutateAsync({ saleId: s.id, ...v });
      },
    });
  const addCart = (p: any) => {
    const q = cart.find(x => x.productId === p.id)?.quantity || 0;
    if (q >= p.stock) return toast.error("No more stock is available");
    setCart(
      cart.some(x => x.productId === p.id)
        ? cart.map(x =>
            x.productId === p.id ? { ...x, quantity: x.quantity + 1 } : x
          )
        : [...cart, { productId: p.id, quantity: 1 }]
    );
    setCheckoutKey(crypto.randomUUID());
  };
  const invoice = d.sales.find(s => s.id === invoiceId);
  const selectedSales = d.sales.filter(
    s =>
      (customerHistory === null || s.customerId === customerHistory) &&
      matches(s)
  );
  const liveSales = d.sales.filter(s => ["paid", "unpaid"].includes(s.status));
  const sum = (xs: any[], key: string) =>
    xs.reduce((s, x) => s + Number(x[key] || 0), 0);
  const totalExpenses = sum(d.expenses, "amount");
  const allowed =
    manager ||
    !["suppliers", "employees", "expenses", "movements", "access"].includes(
      route
    );
  const pageTitle = nav.find(n => n[0] === route)?.[1] || "Dashboard";
  const lowStock = d.products.filter(
    p => !p.archived && p.stock <= p.reorderPoint
  );
  // Dashboard analytics use the same sale states and Cairo calendar as the
  // existing executive KPIs. Amounts remain in minor currency units (piastres).
  const validSales = d.sales.filter((s: any) => ["paid", "unpaid"].includes(s.status));
  const saleLines = d.lines || [];
  const currentMonth = day().slice(0, 7);
  const monthKeys = Array.from({ length: 12 }, (_, i) => {
    const dt = new Date(currentMonth + "-01T12:00:00Z");
    dt.setUTCMonth(dt.getUTCMonth() - (11 - i));
    return dt.toISOString().slice(0, 7);
  });
  const dayKeys = Array.from({ length: 30 }, (_, i) => {
    const dt = new Date(day() + "T12:00:00Z");
    dt.setUTCDate(dt.getUTCDate() - (29 - i));
    return dt.toISOString().slice(0, 10);
  });
  const monthlyMap = new Map(monthKeys.map(key => [key, {
    period: monthLabel(key), sales: 0, grossProfit: 0, expenses: 0,
  }]));
  const dailyMap = new Map(dayKeys.map(key => [key, {
    period: dayLabel(key), sales: 0, grossProfit: 0, expenses: 0,
  }]));
  const productMap = new Map<number, {
    name: string; sales: number; grossProfit: number;
  }>();
  const linesBySale = new Map<number, any[]>();
  saleLines.forEach((line: any) => {
    const list = linesBySale.get(Number(line.saleId)) || [];
    list.push(line);
    linesBySale.set(Number(line.saleId), list);
  });
  validSales.forEach((sale: any) => {
    const dateKey = cairoDateKey(sale.createdAt);
    const month = monthlyMap.get(dateKey.slice(0, 7));
    const dayEntry = dailyMap.get(dateKey);
    const lines = linesBySale.get(Number(sale.id)) || [];
    const netSales = Number(sale.subtotal || 0) - Number(sale.discount || 0);
    const grossProfit = lines.reduce((total: number, line: any) =>
      total + Number(line.price || 0) * Number(line.quantity || 0)
        - Number(line.cost || 0) * Number(line.quantity || 0)
        - Number(line.discount || 0), 0);
    if (month) {
      month.sales += netSales;
      month.grossProfit += grossProfit;
    }
    if (dayEntry) {
      dayEntry.sales += netSales;
      dayEntry.grossProfit += grossProfit;
    }
    lines.forEach((line: any) => {
      const key = Number(line.productId);
      const item = productMap.get(key) || {
        name: String(line.name || "Unnamed product"), sales: 0, grossProfit: 0,
      };
      item.sales += Number(line.price || 0) * Number(line.quantity || 0)
        - Number(line.discount || 0);
      item.grossProfit += Number(line.price || 0) * Number(line.quantity || 0)
        - Number(line.cost || 0) * Number(line.quantity || 0)
        - Number(line.discount || 0);
      productMap.set(key, item);
    });
  });
  if (manager) {
    (d.expenses || []).forEach((expense: any) => {
      const key = String(expense.date || "").slice(0, 10);
      const month = monthlyMap.get(key.slice(0, 7));
      const dayEntry = dailyMap.get(key);
      if (month) month.expenses += Number(expense.amount || 0);
      if (dayEntry) dayEntry.expenses += Number(expense.amount || 0);
    });
  }
  const monthlyAnalytics = Array.from(monthlyMap.values()).map(item => ({
    ...item, operatingProfit: item.grossProfit - item.expenses,
  }));
  const dailyAnalytics = Array.from(dailyMap.values()).map(item => ({
    ...item, operatingProfit: item.grossProfit - item.expenses,
  }));
  const productAnalytics = Array.from(productMap.values())
    .sort((a, b) => b.sales - a.sales)
    .slice(0, 10);
  const activeProducts = d.products.filter(p => !p.archived);
  const [cairoYear, cairoMonth, cairoDay] = day().split("-").map(Number);
  const monthPeriods = Array.from({ length: 12 }, (_, index) => {
    const period = new Date(Date.UTC(cairoYear, cairoMonth - 1 - (11 - index), 1));
    const key = period.toISOString().slice(0, 7);
    return {
      key,
      label: period.toLocaleDateString("en", {
        month: "short",
        year: "2-digit",
        timeZone: "UTC",
      }),
      sales: 0,
      grossProfit: 0,
      expenses: 0,
      operatingProfit: 0,
    };
  });
  const dailyPeriods = Array.from({ length: 14 }, (_, index) => {
    const period = new Date(Date.UTC(cairoYear, cairoMonth - 1, cairoDay - 13 + index));
    return {
      key: period.toISOString().slice(0, 10),
      label: period.toLocaleDateString("en", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }),
      sales: 0,
      grossProfit: 0,
      expenses: 0,
      operatingProfit: 0,
    };
  });
  const monthByKey = new Map(monthPeriods.map(period => [period.key, period]));
  const dayByKey = new Map(dailyPeriods.map(period => [period.key, period]));
  const chartSaleById = new Map(liveSales.map(sale => [sale.id, sale]));
  liveSales.forEach(sale => {
    const dateKey = cairoDateKey(sale.createdAt);
    const month = monthByKey.get(dateKey.slice(0, 7));
    const dayPeriod = dayByKey.get(dateKey);
    const revenue = Number(sale.subtotal || 0) - Number(sale.discount || 0);
    const grossProfit = revenue - Number(sale.cost || 0);
    if (month) {
      month.sales += revenue;
      month.grossProfit += grossProfit;
    }
    if (dayPeriod) {
      dayPeriod.sales += revenue;
      dayPeriod.grossProfit += grossProfit;
    }
  });
  if (manager) {
    d.expenses.forEach(expenseRecord => {
      const dateKey = String(expenseRecord.date || "").slice(0, 10);
      const amount = Number(expenseRecord.amount || 0);
      const month = monthByKey.get(dateKey.slice(0, 7));
      const dayPeriod = dayByKey.get(dateKey);
      if (month) month.expenses += amount;
      if (dayPeriod) dayPeriod.expenses += amount;
    });
  }
  monthPeriods.forEach(period => {
    period.operatingProfit = period.grossProfit - period.expenses;
  });
  dailyPeriods.forEach(period => {
    period.operatingProfit = period.grossProfit - period.expenses;
  });
  const productPerformance = new Map<
    number,
    { name: string; sales: number; grossProfit: number }
  >();
  d.lines.forEach(line => {
    if (!chartSaleById.has(line.saleId)) return;
    const current = productPerformance.get(line.productId) || {
      name: line.name,
      sales: 0,
      grossProfit: 0,
    };
    const revenue =
      Number(line.price || 0) * Number(line.quantity || 0) -
      Number(line.discount || 0);
    current.sales += revenue;
    current.grossProfit +=
      revenue - Number(line.cost || 0) * Number(line.quantity || 0);
    productPerformance.set(line.productId, current);
  });
  const productChartData = [...productPerformance.values()]
    .sort((a, b) => b.sales - a.sales)
    .slice(0, 8);
  const roleLabel = admin ? "Administrator" : manager ? "Manager" : "Staff";
  const initials = (user.name || "N")
    .split(/\s+/)
    .map((n: string) => n[0])
    .slice(0, 2)
    .join("");
  return (
    <div className="op-shell">
      <aside className="op-sidebar">
        <button className="op-brand" onClick={() => go("dashboard")}>
          <span>N</span>
          <div>
            Nematollah<small>Store Management</small>
          </div>
        </button>
        <p>WORKSPACE</p>
        <nav>
          {nav
            .filter(
              ([k]) =>
                !["expenses", "movements", "account"].includes(k) &&
                (manager ||
                  ![
                    "suppliers",
                    "employees",
                    "expenses",
                    "movements",
                    "access",
                  ].includes(k)) &&
                (k !== "access" || admin)
            )
            .map(([key, label, Icon]) => (
              <button
                className={route === key ? "selected" : ""}
                key={key}
                onClick={() => go(key)}
              >
                <Icon size={18} />
                <span>{label}</span>
                {key === "alerts" && lowStock.length > 0 && (
                  <b className="op-nav-count">{lowStock.length}</b>
                )}
              </button>
            ))}
        </nav>
        <footer>
          <div className="op-role-card">
            <ShieldCheck size={16} />
            <span>
              {roleLabel} · {user.name}
            </span>
            <small>
              {manager
                ? "Financial reporting and store operations enabled."
                : "Store operations enabled. Financial reporting is restricted."}
            </small>
          </div>
          <button onClick={logout}>
            <LogOut size={16} /> Sign out
          </button>
        </footer>
      </aside>
      <section className="op-main">
        <header className="op-top">
          <div className="op-search">
            <Search size={17} />
            <input
              aria-label="Search current module"
              placeholder={
                route === "dashboard"
                  ? "Search products, IMEI, invoices…"
                  : "Search this module…"
              }
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && route === "dashboard" && search.trim())
                  setLocation("/inventory");
              }}
            />
            {route === "dashboard" && search.trim() && (
              <div className="op-search-results">
                {activeProducts
                  .filter(p =>
                    `${p.name} ${p.sku} ${p.imei}`
                      .toLowerCase()
                      .includes(search.toLowerCase())
                  )
                  .slice(0, 5)
                  .map(p => (
                    <button
                      key={`product-${p.id}`}
                      onClick={() => setLocation("/inventory")}
                    >
                      <Package size={16} />
                      <span>
                        {p.name}
                        <small>{p.sku}</small>
                      </span>
                    </button>
                  ))}
                {d.sales
                  .filter(s =>
                    `${s.invoiceNumber} ${s.customerName}`
                      .toLowerCase()
                      .includes(search.toLowerCase())
                  )
                  .slice(0, 5)
                  .map(s => (
                    <button
                      key={`sale-${s.id}`}
                      onClick={() => {
                        go("invoices");
                        setInvoiceId(s.id);
                      }}
                    >
                      <Receipt size={16} />
                      <span>
                        {s.invoiceNumber}
                        <small>{s.customerName}</small>
                      </span>
                    </button>
                  ))}
                {!activeProducts.some(p =>
                  `${p.name} ${p.sku} ${p.imei}`
                    .toLowerCase()
                    .includes(search.toLowerCase())
                ) &&
                  !d.sales.some(s =>
                    `${s.invoiceNumber} ${s.customerName}`
                      .toLowerCase()
                      .includes(search.toLowerCase())
                  ) && <p>No matching products or invoices.</p>}
              </div>
            )}
          </div>
          <div className="op-top-actions">
            <button
              className="op-icon-button"
              aria-label="Refresh store data"
              onClick={() => state.refetch()}
            >
              <RefreshCw size={17} />
            </button>
            <button
              className="op-icon-button"
              aria-label={`${lowStock.length} stock alerts`}
              onClick={() => go("alerts")}
            >
              <Bell size={18} />
            </button>
            <details className="op-profile-menu">
              <summary className="op-user-pill" aria-label="Account and tools">
                <span className="op-avatar">{initials}</span>
                <span>
                  <b>{user.name}</b>
                  <small>{roleLabel}</small>
                </span>
                <ChevronDown size={14} />
              </summary>
              <div
                className="op-profile-options"
                onClick={e => {
                  e.currentTarget.closest("details")?.removeAttribute("open");
                }}
              >
                <button onClick={() => go("account")}>
                  <ShieldCheck size={16} /> My Account
                </button>
                {manager && (
                  <>
                    <button onClick={() => go("expenses")}>
                      <ClipboardList size={16} /> Expenses & Payroll
                    </button>
                    <button onClick={() => go("movements")}>
                      <ClipboardList size={16} /> Stock Ledger
                    </button>
                  </>
                )}
                <button onClick={logout}>
                  <LogOut size={16} /> Sign out
                </button>
              </div>
            </details>
          </div>
        </header>
        <main>
          {state.error && (
            <p className="op-error" role="alert">
              Connection lost — refresh before continuing
            </p>
          )}
          <div className="op-crumb">
            Home <span>›</span> {pageTitle}
          </div>
          <div
            className={`op-heading ${route === "dashboard" ? "op-dashboard-heading" : ""}`}
          >
            <div>
              <h1>
                {route === "dashboard" ? "Executive Dashboard" : pageTitle}
              </h1>
              <p>
                {route === "dashboard"
                  ? `Welcome back, ${user.name} — a live, single-pane view of trading performance across retail, repairs, and inventory.`
                  : "Manage your store’s shared records."}
              </p>
            </div>
            <div className="op-actions">
              {route === "dashboard" && (
                <>
                  <button onClick={() => go("alerts")}>
                    <TriangleAlert size={16} /> {lowStock.length} alerts
                  </button>
                  <button className="primary" onClick={() => go("pos")}>
                    <ShoppingCart size={16} /> Open POS
                  </button>
                </>
              )}
              {[
                "inventory",
                "customers",
                "suppliers",
                "repairs",
                "employees",
              ].includes(route) &&
                manager && (
                  <label className="op-check">
                    <input
                      type="checkbox"
                      checked={archived}
                      onChange={e => setArchived(e.target.checked)}
                    />{" "}
                    Archived
                  </label>
                )}
              {route === "inventory" && manager && (
                <button className="primary" onClick={() => productForm()}>
                  <Plus size={16} /> Add product
                </button>
              )}
              {["customers", "suppliers"].includes(route) && (
                <button
                  className="primary"
                  onClick={() =>
                    contactForm(route === "customers" ? "customer" : "supplier")
                  }
                >
                  <Plus size={16} /> Add contact
                </button>
              )}
              {route === "repairs" && (
                <button className="primary" onClick={() => repairForm()}>
                  <Plus size={16} /> New repair
                </button>
              )}
              {route === "employees" && manager && (
                <>
                  <button onClick={attendanceForm}>Record attendance</button>
                  <button className="primary" onClick={() => employeeForm()}>
                    Add employee
                  </button>
                </>
              )}
              {route === "expenses" && manager && (
                <button className="primary" onClick={expenseForm}>
                  Record paid expense
                </button>
              )}
            </div>
          </div>
          {!allowed || (route === "access" && !admin) ? (
            <section className="op-card">
              <h2>Access restricted</h2>
              <p>Your account cannot access this module.</p>
            </section>
          ) : (
            <>
              {route === "alerts" && (
                <section className="op-card">
                  <h2>Stock Alerts Panel</h2>
                  <Table
                    headers={[
                      "Product",
                      "SKU",
                      "Available",
                      "Reorder point",
                      "Action",
                    ]}
                  >
                    {lowStock
                      .filter(p =>
                        `${p.name} ${p.sku} ${p.imei}`
                          .toLowerCase()
                          .includes(search.toLowerCase())
                      )
                      .map(p => (
                        <tr key={p.id}>
                          <td>{p.name}</td>
                          <td>{p.sku}</td>
                          <td>
                            <span className="op-warning">{p.stock}</span>
                          </td>
                          <td>{p.reorderPoint}</td>
                          <td>
                            {manager ? (
                              <button onClick={() => stockForm(p)}>
                                Adjust stock
                              </button>
                            ) : (
                              "Ask a manager to replenish"
                            )}
                          </td>
                        </tr>
                      ))}
                  </Table>
                  {!lowStock.length && <p>No low-stock alerts.</p>}
                </section>
              )}
              {["dashboard", ""].includes(route) && (
                <>
                  <div className="op-kpis">
                    {(manager
                      ? [
                          [
                            "Today's sales",
                            cash(d.summary.todaySales),
                            "Completed sales today · before tax",
                            TrendingUp,
                          ],
                          [
                            "Monthly sales",
                            cash(d.summary.monthSales),
                            "Current Cairo month · before tax",
                            CircleDollarSign,
                          ],
                          [
                            "Total revenue (YTD)",
                            cash(d.summary.yearSales),
                            "Year to date · excluding returns and tax",
                            TrendingUp,
                          ],
                          [
                            "Net profit",
                            cash(
                              Number(d.summary.profit) -
                                Number(d.summary.expenses)
                            ),
                            "All-time sales less item cost and expenses",
                            CircleDollarSign,
                          ],
                          [
                            "Total inventory",
                            `${activeProducts.reduce((n, p) => n + p.stock, 0)} units`,
                            `${activeProducts.length} SKUs · available stock`,
                            Package,
                          ],
                          [
                            "Low stock alerts",
                            String(lowStock.length),
                            "At or below reorder point",
                            TriangleAlert,
                          ],
                          [
                            "Outstanding invoices",
                            cash(d.summary.outstanding),
                            `${d.summary.unpaidCount} unpaid invoices`,
                            Receipt,
                          ],
                          [
                            "Recorded balance",
                            cash(
                              Number(d.summary.payments) -
                                Number(d.summary.expenses)
                            ),
                            "Net recorded receipts, all methods, less expenses",
                            CircleDollarSign,
                          ],
                        ]
                      : [
                          [
                            "My sales",
                            String(d.summary.count),
                            "Your recorded sales",
                            ShoppingCart,
                          ],
                          [
                            "My sales total",
                            cash(d.summary.total),
                            "Including tax",
                            CircleDollarSign,
                          ],
                          [
                            "Open repairs",
                            String(
                              d.repairs.filter(
                                r =>
                                  !r.archived &&
                                  !["collected", "cancelled"].includes(r.status)
                              ).length
                            ),
                            "Current repair queue",
                            Wrench,
                          ],
                          [
                            "Low stock alerts",
                            String(lowStock.length),
                            "At or below reorder point",
                            TriangleAlert,
                          ],
                        ]
                    ).map(([label, value, detail, Icon]) => {
                      const KpiIcon = Icon as typeof Package;
                      return (
                        <article key={String(label)}>
                          <div className="op-stat-top">
                            <small>{String(label)}</small>
                            <span className="op-stat-icon">
                              <KpiIcon size={18} />
                            </span>
                          </div>
                          <strong>{String(value)}</strong>
                          <span>{String(detail)}</span>
                        </article>
                      );
                    })}
                  </div>
                  <section className="op-analytics-grid" aria-label="Sales analytics">
                    <article className="op-card op-chart-card">
                      <div className="op-section-head">
                        <div>
                          <h2>{manager ? "Monthly sales & operating profit" : "Monthly sales"}</h2>
                          <p className="op-chart-subtitle">Last 12 months · before tax</p>
                        </div>
                      </div>
                      <div className="op-chart">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={monthPeriods} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                            <CartesianGrid stroke="#edf1ef" vertical={false} />
                            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#7b8792", fontSize: 11 }} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fill: "#7b8792", fontSize: 11 }} tickFormatter={value => cash(Number(value))} width={88} />
                            <Tooltip
                              formatter={(value: number, name: string) => [cash(Number(value)), name]}
                              contentStyle={{ border: "1px solid #e4e8ec", borderRadius: 8, fontSize: 12 }}
                            />
                            <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
                            <Bar dataKey="sales" name="Total sales" fill="#142c2a" radius={[4, 4, 0, 0]} maxBarSize={30} />
                            {manager && <Line type="monotone" dataKey="operatingProfit" name="Operating profit" stroke="#8aa77d" strokeWidth={3} dot={{ r: 3 }} />}
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    </article>
                    <article className="op-card op-chart-card">
                      <div className="op-section-head">
                        <div>
                          <h2>{manager ? "Daily sales & operating profit" : "Daily sales"}</h2>
                          <p className="op-chart-subtitle">Last 14 days · before tax</p>
                        </div>
                      </div>
                      <div className="op-chart">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={dailyPeriods} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                            <CartesianGrid stroke="#edf1ef" vertical={false} />
                            <XAxis dataKey="label" axisLine={false} tickLine={false} interval={1} tick={{ fill: "#7b8792", fontSize: 10 }} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fill: "#7b8792", fontSize: 10 }} tickFormatter={value => cash(Number(value))} width={78} />
                            <Tooltip
                              formatter={(value: number, name: string) => [cash(Number(value)), name]}
                              contentStyle={{ border: "1px solid #e4e8ec", borderRadius: 8, fontSize: 12 }}
                            />
                            <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
                            <Bar dataKey="sales" name="Total sales" fill="#142c2a" radius={[4, 4, 0, 0]} maxBarSize={22} />
                            {manager && <Line type="monotone" dataKey="operatingProfit" name="Operating profit" stroke="#8aa77d" strokeWidth={2.5} dot={false} />}
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    </article>
                    <article className="op-card op-chart-card">
                      <div className="op-section-head">
                        <div>
                          <h2>Sales by product</h2>
                          <p className="op-chart-subtitle">{manager ? "Top 8 products · gross profit before operating expenses" : "Top 8 products · based on your sales"}</p>
                        </div>
                      </div>
                      {productChartData.length ? (
                        <div className="op-chart">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={productChartData} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 4 }}>
                              <CartesianGrid stroke="#edf1ef" horizontal={false} />
                              <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: "#7b8792", fontSize: 10 }} tickFormatter={value => cash(Number(value))} />
                              <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} width={112} tick={{ fill: "#52605c", fontSize: 11 }} />
                              <Tooltip
                                formatter={(value: number, name: string) => [cash(Number(value)), name]}
                                contentStyle={{ border: "1px solid #e4e8ec", borderRadius: 8, fontSize: 12 }}
                              />
                              <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
                              <Bar dataKey="sales" name="Total sales" fill="#142c2a" radius={[0, 4, 4, 0]} maxBarSize={18} />
                              {manager && <Bar dataKey="grossProfit" name="Gross profit" fill="#a8bd92" radius={[0, 4, 4, 0]} maxBarSize={18} />}
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <div className="op-chart-empty">Product sales will appear here once transactions are recorded.</div>
                      )}
                    </article>
                  </section>
                  <div className="op-grid">
                    <section className="op-card">
                      <h2>Stock requiring attention</h2>
                      {d.products
                        .filter(p => !p.archived && p.stock <= p.reorderPoint)
                        .map(p => (
                          <div className="op-list" key={p.id}>
                            <div>
                              <b>{p.name}</b>
                              <small>
                                {p.sku} · Threshold {p.reorderPoint}
                              </small>
                            </div>
                            <strong>{p.stock} left</strong>
                            {manager && (
                              <button onClick={() => stockForm(p)}>
                                Adjust
                              </button>
                            )}
                          </div>
                        ))}
                      {!d.products.some(
                        p => !p.archived && p.stock <= p.reorderPoint
                      ) && <p>No low-stock alerts.</p>}
                    </section>
                    <section className="op-card">
                      <h2>Recent sales</h2>
                      {d.sales.slice(0, 6).map(s => (
                        <button
                          className="op-list wide"
                          key={s.id}
                          onClick={() => {
                            go("invoices");
                            setInvoiceId(s.id);
                          }}
                        >
                          <div>
                            <b>{s.customerName}</b>
                            <small>{date(s.createdAt)}</small>
                          </div>
                          <strong>{cash(s.total)}</strong>
                          <span className="op-badge">{s.status}</span>
                        </button>
                      ))}
                      {!d.sales.length && <Empty />}
                      <button onClick={() => go("pos")}>
                        Open point of sale →
                      </button>
                    </section>
                  </div>
                  <section className="op-note">
                    Tax rates are entered per product. Card, bank and wallet
                    payments remain unpaid until a manager verifies receipt.
                    This system does not process payments or issue tax-authority
                    eReceipts.
                  </section>
                </>
              )}
              {route === "inventory" && (
                <section className="op-card">
                  <div className="op-section-head">
                    <h2>{archived ? "Archived catalog" : "Product catalog"}</h2>
                    <button
                      onClick={() => exportCSV("inventory", filter(d.products))}
                    >
                      <Download size={15} /> Export CSV
                    </button>
                  </div>
                  {!filter(d.products).length ? (
                    <Empty />
                  ) : (
                    <Table
                      headers={[
                        "Product",
                        "SKU / IMEI",
                        "Price",
                        "Stock",
                        "Tax",
                        "Actions",
                      ]}
                    >
                      {filter(d.products).map(p => (
                        <tr key={p.id}>
                          <td>
                            <b>{p.name}</b>
                            <small>
                              {p.brand} · {p.category} · {p.condition}
                            </small>
                            {manager && <small>Cost {cash(p.cost)}</small>}
                          </td>
                          <td>
                            {p.sku}
                            <small>{p.imei}</small>
                          </td>
                          <td>{cash(p.price)}</td>
                          <td>
                            <span
                              className={
                                p.stock <= p.reorderPoint ? "op-warning" : ""
                              }
                            >
                              {p.stock}
                            </span>
                          </td>
                          <td>{p.taxBps / 100}%</td>
                          <td className="op-row-actions">
                            {manager && !p.archived && (
                              <>
                                <button onClick={() => productForm(p)}>
                                  Edit
                                </button>
                                <button onClick={() => stockForm(p)}>
                                  Adjust stock
                                </button>
                              </>
                            )}
                            {manager && (
                              <button
                                disabled={busy}
                                onClick={() => archiveRecord("products", p)}
                              >
                                {p.archived ? "Restore" : "Archive"}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </section>
              )}
              {["customers", "suppliers"].includes(route) && (
                <section className="op-card">
                  <div className="op-section-head">
                    <h2>Contact directory</h2>
                    <button
                      onClick={() =>
                        exportCSV(
                          route,
                          filter(
                            d.contacts.filter(
                              x =>
                                x.kind ===
                                (route === "customers"
                                  ? "customer"
                                  : "supplier")
                            )
                          )
                        )
                      }
                    >
                      Export CSV
                    </button>
                  </div>
                  {!filter(
                    d.contacts.filter(
                      x =>
                        x.kind ===
                        (route === "customers" ? "customer" : "supplier")
                    )
                  ).length ? (
                    <Empty />
                  ) : (
                    <Table headers={["Name", "Company", "Contact", "Actions"]}>
                      {filter(
                        d.contacts.filter(
                          x =>
                            x.kind ===
                            (route === "customers" ? "customer" : "supplier")
                        )
                      ).map(c => (
                        <tr key={c.id}>
                          <td>
                            <b>{c.name}</b>
                          </td>
                          <td>{c.company}</td>
                          <td>
                            {c.phone && (
                              <a href={"tel:" + c.phone}>{c.phone}</a>
                            )}
                            {c.email && (
                              <a href={"mailto:" + c.email}>{c.email}</a>
                            )}
                          </td>
                          <td className="op-row-actions">
                            {!c.archived && (
                              <button onClick={() => contactForm(c.kind, c)}>
                                Edit
                              </button>
                            )}
                            {c.kind === "customer" && (
                              <button
                                onClick={() => {
                                  go("invoices");
                                  setCustomerHistory(c.id);
                                }}
                              >
                                Purchase history
                              </button>
                            )}
                            {manager && (
                              <button
                                onClick={() => archiveRecord("contacts", c)}
                                disabled={busy}
                              >
                                {c.archived ? "Restore" : "Archive"}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </section>
              )}
              {route === "repairs" && (
                <section className="op-card">
                  <div className="op-section-head">
                    <h2>Repair queue</h2>
                    <button
                      onClick={() => exportCSV("repairs", filter(d.repairs))}
                    >
                      Export CSV
                    </button>
                  </div>
                  {!filter(d.repairs).length ? (
                    <Empty />
                  ) : (
                    <Table
                      headers={[
                        "Device",
                        "Customer",
                        "Issue",
                        "Status",
                        "Estimate",
                        "Actions",
                      ]}
                    >
                      {filter(d.repairs).map(r => (
                        <tr key={r.id}>
                          <td>
                            <b>{r.device}</b>
                            <small>{r.serial}</small>
                          </td>
                          <td>
                            {d.contacts.find(c => c.id === r.customerId)
                              ?.name || "Customer #" + r.customerId}
                          </td>
                          <td>
                            {r.issue}
                            <small>{r.notes}</small>
                          </td>
                          <td>
                            <span className="op-badge">
                              {r.status.replaceAll("_", " ")}
                            </span>
                          </td>
                          <td>{cash(r.estimate)}</td>
                          <td>
                            {!r.archived && (
                              <button onClick={() => repairForm(r)}>
                                View / update
                              </button>
                            )}
                            {manager && (
                              <button
                                onClick={() => archiveRecord("repairs", r)}
                              >
                                {r.archived ? "Restore" : "Archive"}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </section>
              )}
              {route === "employees" && manager && (
                <>
                  <section className="op-card">
                    <div className="op-section-head">
                      <h2>Staff records</h2>
                      <button
                        onClick={() =>
                          exportCSV("employees", filter(d.employees))
                        }
                      >
                        Export CSV
                      </button>
                    </div>
                    {!filter(d.employees).length ? (
                      <Empty />
                    ) : (
                      <Table
                        headers={["Employee", "Job", "Contact", "Actions"]}
                      >
                        {filter(d.employees).map(e => (
                          <tr key={e.id}>
                            <td>
                              <b>{e.name}</b>
                            </td>
                            <td>{e.jobTitle}</td>
                            <td>
                              {e.email}
                              <small>{e.phone}</small>
                            </td>
                            <td>
                              {!e.archived && (
                                <button onClick={() => employeeForm(e)}>
                                  Edit
                                </button>
                              )}
                              <button
                                onClick={() => archiveRecord("employees", e)}
                              >
                                {e.archived ? "Restore" : "Archive"}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </Table>
                    )}
                    <p className="op-muted">
                      Employee directory records do not grant login access.
                      Account access is managed separately by an administrator.
                    </p>
                  </section>
                  <section className="op-card">
                    <div className="op-section-head">
                      <h2>Attendance</h2>
                      <button
                        onClick={() => exportCSV("attendance", d.attendance)}
                      >
                        Export CSV
                      </button>
                    </div>
                    {!d.attendance.length ? (
                      <Empty />
                    ) : (
                      <Table
                        headers={[
                          "Employee",
                          "Date",
                          "Status",
                          "Hours",
                          "Note",
                        ]}
                      >
                        {d.attendance.filter(matches).map(a => (
                          <tr key={a.id}>
                            <td>
                              {
                                d.employees.find(e => e.id === a.employeeId)
                                  ?.name
                              }
                            </td>
                            <td>{a.date}</td>
                            <td>{a.status}</td>
                            <td>{(a.minutes / 60).toFixed(2)}</td>
                            <td>{a.note}</td>
                          </tr>
                        ))}
                      </Table>
                    )}
                  </section>
                </>
              )}
              {route === "expenses" && manager && (
                <section className="op-card">
                  <div className="op-section-head">
                    <h2>Paid expenses · {cash(d.summary.expenses)}</h2>
                    <button onClick={() => exportCSV("expenses", d.expenses)}>
                      Export CSV
                    </button>
                  </div>
                  <p className="op-muted">
                    Recorded payments only. Payroll entries record what was
                    actually paid; no salary, performance, or deduction figures
                    are generated.
                  </p>
                  {!d.expenses.length ? (
                    <Empty />
                  ) : (
                    <Table
                      headers={[
                        "Date",
                        "Category",
                        "Description",
                        "Employee",
                        "Amount",
                      ]}
                    >
                      {d.expenses.filter(matches).map(e => (
                        <tr key={e.id}>
                          <td>{e.date}</td>
                          <td>{e.category}</td>
                          <td>{e.description}</td>
                          <td>
                            {d.employees.find(x => x.id === e.employeeId)
                              ?.name || "—"}
                          </td>
                          <td>{cash(e.amount)}</td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </section>
              )}
              {route === "movements" && manager && (
                <section className="op-card">
                  <div className="op-section-head">
                    <h2>Stock movement ledger</h2>
                    <button
                      onClick={() => exportCSV("stock_movements", d.movements)}
                    >
                      Export CSV
                    </button>
                  </div>
                  {!d.movements.length ? (
                    <Empty />
                  ) : (
                    <Table
                      headers={[
                        "Time",
                        "Product",
                        "Change",
                        "Balance",
                        "Reason",
                        "Actor",
                      ]}
                    >
                      {d.movements.filter(matches).map(m => (
                        <tr key={m.id}>
                          <td>{date(m.createdAt)}</td>
                          <td>
                            {d.products.find(p => p.id === m.productId)?.name}
                          </td>
                          <td>
                            {m.delta > 0 ? "+" : ""}
                            {m.delta}
                          </td>
                          <td>{m.balance}</td>
                          <td>{m.reason}</td>
                          <td>#{m.actorId}</td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </section>
              )}
              {route === "pos" && (
                <div className="op-pos">
                  <section className="op-card">
                    <h2>Choose products</h2>
                    <form
                      className="op-scan"
                      onSubmit={e => {
                        e.preventDefault();
                        const p = d.products.find(
                          p =>
                            !p.archived &&
                            (p.sku === scan.trim() || p.imei === scan.trim())
                        );
                        if (p) {
                          addCart(p);
                          setScan("");
                        } else toast.error("No matching SKU or IMEI");
                      }}
                    >
                      <input
                        aria-label="Scan SKU or IMEI"
                        value={scan}
                        onChange={e => setScan(e.target.value)}
                        placeholder="Scan / enter SKU or IMEI"
                      />
                      <button>Add</button>
                    </form>
                    <div className="op-product-grid">
                      {d.products
                        .filter(p => !p.archived && matches(p))
                        .map(p => (
                          <button
                            key={p.id}
                            disabled={!p.stock}
                            className="op-product"
                            onClick={() => addCart(p)}
                          >
                            <Package size={25} />
                            <b>{p.name}</b>
                            <small>
                              {p.sku} · {p.stock} in stock
                            </small>
                            <strong>{cash(p.price)}</strong>
                            <small>+ {p.taxBps / 100}% tax</small>
                          </button>
                        ))}
                    </div>
                    {!d.products.some(p => !p.archived) && <Empty />}
                  </section>
                  <section className="op-card op-cart">
                    <h2>Current sale</h2>
                    {cart.map(item => {
                      const p = d.products.find(p => p.id === item.productId);
                      return (
                        <div className="op-cart-item" key={item.productId}>
                          <b>{p?.name || "Unavailable product"}</b>
                          <div>
                            <input
                              aria-label={"Quantity " + p?.name}
                              type="number"
                              min="1"
                              max={p?.stock || 1}
                              value={item.quantity}
                              onChange={e => {
                                setCart(
                                  cart.map(x =>
                                    x.productId === item.productId
                                      ? {
                                          ...x,
                                          quantity: Number(e.target.value),
                                        }
                                      : x
                                  )
                                );
                                setCheckoutKey(crypto.randomUUID());
                              }}
                            />
                            <span>{cash((p?.price || 0) * item.quantity)}</span>
                            <button
                              onClick={() => {
                                setCart(
                                  cart.filter(
                                    x => x.productId !== item.productId
                                  )
                                );
                                setCheckoutKey(crypto.randomUUID());
                              }}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {!cart.length && <Empty />}
                    <label>
                      Customer
                      <select
                        value={customerId}
                        onChange={e => {
                          setCustomerId(e.target.value);
                          setCheckoutKey(crypto.randomUUID());
                        }}
                      >
                        <option value="">Walk-in customer</option>
                        {customerOptions.slice(1).map(c => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Payment method
                      <select
                        value={method}
                        onChange={e => {
                          setMethod(e.target.value as any);
                          setReceived(false);
                          setCheckoutKey(crypto.randomUUID());
                        }}
                      >
                        {opts(["cash", "card", "wallet", "bank", "credit"]).map(
                          o => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          )
                        )}
                      </select>
                    </label>
                    {manager && (
                      <label>
                        Discount (EGP)
                        <input
                          type="number"
                          min="0"
                          step=".01"
                          value={discount}
                          onChange={e => {
                            setDiscount(e.target.value);
                            setCheckoutKey(crypto.randomUUID());
                          }}
                        />
                      </label>
                    )}
                    {method !== "cash" && (
                      <label>
                        Payment / order reference
                        <input
                          value={reference}
                          onChange={e => {
                            setReference(e.target.value);
                            setCheckoutKey(crypto.randomUUID());
                          }}
                        />
                      </label>
                    )}
                    <div className="op-total">
                      <span>
                        Total including tax ({cash(cartTotals?.tax || 0)})
                      </span>
                      <b>
                        {cartTotals
                          ? cash(cartTotals.total)
                          : "Invalid discount"}
                      </b>
                    </div>
                    <p className="op-muted">
                      The server checks this total and stock before saving.{" "}
                      {method === "cash"
                        ? "Confirm cash collection below."
                        : "This invoice will remain unpaid until a manager verifies the payment."}
                    </p>
                    {method === "cash" && (
                      <label className="op-check">
                        <input
                          type="checkbox"
                          checked={received}
                          onChange={e => setReceived(e.target.checked)}
                        />{" "}
                        Cash received for the displayed total
                      </label>
                    )}
                    <button
                      className="primary wide"
                      disabled={
                        busy ||
                        checkout.isPending ||
                        !cart.length ||
                        (method === "cash" && !received) ||
                        Boolean(state.error) ||
                        !cartTotals ||
                        cartTotals.total <= 0
                      }
                      onClick={() =>
                        run(async () => {
                          const r = await checkout.mutateAsync({
                            key: checkoutKey,
                            customerId: customerId ? Number(customerId) : null,
                            items: cart,
                            discount: manager ? minor(discount) : 0,
                            method,
                            reference,
                            expectedTotal: cartTotals!.total,
                          });
                          setCart([]);
                          setCheckoutKey(crypto.randomUUID());
                          setReceived(false);
                          setDiscount("0");
                          go("invoices");
                          setInvoiceId(r.id);
                        }, "Sale saved; invoice and stock updated")
                      }
                    >
                      {checkout.isPending
                        ? "Saving sale…"
                        : method === "cash"
                          ? "Complete cash sale"
                          : "Create unpaid sale"}
                    </button>
                  </section>
                </div>
              )}
              {route === "invoices" &&
                (invoice ? (
                  <section className="op-card op-invoice">
                    <div className="op-section-head no-print">
                      <button onClick={() => setInvoiceId(null)}>
                        <ArrowLeft size={15} /> All invoices
                      </button>
                      <button onClick={() => window.print()}>
                        Print invoice
                      </button>
                    </div>
                    <div id="invoice-print">
                      <div className="op-invoice-head">
                        <div>
                          <h2>Nematollah</h2>
                          <p>Store invoice · EGP</p>
                        </div>
                        <span className="op-badge">{invoice.status}</span>
                      </div>
                      <h3>{invoice.invoiceNumber}</h3>
                      <p>
                        Billed to <b>{invoice.customerName}</b> ·{" "}
                        {date(invoice.createdAt)}
                      </p>
                      <Table
                        headers={[
                          "Item",
                          "Qty",
                          "Unit price",
                          "Discount",
                          "Tax",
                          "Total",
                        ]}
                      >
                        {d.lines
                          .filter(l => l.saleId === invoice.id)
                          .map(l => (
                            <tr key={l.id}>
                              <td>
                                {l.name}
                                <small>{l.sku}</small>
                              </td>
                              <td>{l.quantity}</td>
                              <td>{cash(l.price)}</td>
                              <td>{cash(l.discount)}</td>
                              <td>{cash(l.tax)}</td>
                              <td>
                                {cash(
                                  l.price * l.quantity - l.discount + l.tax
                                )}
                              </td>
                            </tr>
                          ))}
                      </Table>
                      <div className="op-invoice-totals">
                        <p>
                          Subtotal <b>{cash(invoice.subtotal)}</b>
                        </p>
                        <p>
                          Discount <b>−{cash(invoice.discount)}</b>
                        </p>
                        <p>
                          Tax <b>{cash(invoice.tax)}</b>
                        </p>
                        <h2>
                          Total <b>{cash(invoice.total)}</b>
                        </h2>
                        <p>
                          Method <b>{invoice.method}</b>
                        </p>
                        <p>
                          Reference <b>{invoice.reference || "—"}</b>
                        </p>
                      </div>
                      <p className="op-muted">
                        This is a store invoice, not an Egyptian Tax Authority
                        electronic receipt.
                      </p>
                    </div>
                    {manager && (
                      <div className="op-actions no-print">
                        {invoice.status === "unpaid" && (
                          <button
                            className="primary"
                            onClick={() => settleForm(invoice)}
                          >
                            Verify received payment
                          </button>
                        )}
                        {["paid", "unpaid"].includes(invoice.status) && (
                          <button onClick={() => reverseForm(invoice)}>
                            {invoice.status === "paid"
                              ? "Full return / refund"
                              : "Void unpaid invoice"}
                          </button>
                        )}
                      </div>
                    )}
                  </section>
                ) : (
                  <section className="op-card">
                    <div className="op-section-head">
                      <h2>
                        {customerHistory !== null
                          ? "Customer purchase history"
                          : "Sales invoices"}
                      </h2>
                      <button
                        onClick={() => exportCSV("invoices", selectedSales)}
                      >
                        Export CSV
                      </button>
                    </div>
                    <p className="op-muted">
                      {manager ? "All staff sales." : "Your sales only."} Recent
                      history, up to 10,000 invoices. Returns preserve the
                      original invoice and create reversing stock/payment
                      entries.
                    </p>
                    {!selectedSales.length ? (
                      <Empty />
                    ) : (
                      <Table
                        headers={[
                          "Invoice",
                          "Customer",
                          "Date",
                          "Method",
                          "Status",
                          "Total",
                          "Actions",
                        ]}
                      >
                        {selectedSales.map(s => (
                          <tr key={s.id}>
                            <td>
                              <small>{s.invoiceNumber}</small>
                            </td>
                            <td>{s.customerName}</td>
                            <td>{date(s.createdAt)}</td>
                            <td>{s.method}</td>
                            <td>
                              <span className="op-badge">{s.status}</span>
                            </td>
                            <td>{cash(s.total)}</td>
                            <td>
                              <button onClick={() => setInvoiceId(s.id)}>
                                View invoice
                              </button>
                            </td>
                          </tr>
                        ))}
                      </Table>
                    )}
                  </section>
                ))}
              {route === "account" && (
                <section className="op-card">
                  <h2>Account security</h2>
                  <p>
                    {user.email} · {user.role}
                  </p>
                  <p>Changing your password signs out all existing sessions.</p>
                  <button
                    onClick={() =>
                      setForm({
                        title: "Change password",
                        values: {},
                        fields: [
                          {
                            key: "currentPassword",
                            label: "Current password",
                            type: "password",
                            required: true,
                          },
                          {
                            key: "newPassword",
                            label: "New password (at least 8 characters)",
                            type: "password",
                            required: true,
                          },
                        ],
                        submit: async v => {
                          await changePassword.mutateAsync(v);
                          window.location.assign("/");
                        },
                      })
                    }
                  >
                    Change password
                  </button>
                </section>
              )}
              {route === "access" && admin && (
                <>
                  <section className="op-card">
                    <div className="op-section-head">
                      <h2>Account requests</h2>
                      <button onClick={() => pending.refetch()}>Refresh</button>
                    </div>
                    {pending.error ? (
                      <p role="alert">{pending.error.message}</p>
                    ) : pending.isLoading ? (
                      <p>Loading…</p>
                    ) : !pending.data?.length ? (
                      <p>No pending requests.</p>
                    ) : (
                      pending.data.map(u => (
                        <div className="op-list" key={u.id}>
                          <div>
                            <b>{u.name}</b>
                            <small>{u.email}</small>
                          </div>
                          <button
                            disabled={busy}
                            onClick={() => {
                              if (
                                confirm(
                                  "Approve access for " +
                                    u.email +
                                    "? Verify this person’s identity before approval."
                                )
                              )
                                run(async () => {
                                  await approve.mutateAsync({ userId: u.id });
                                  await pending.refetch();
                                  await accounts.refetch();
                                }, "Account approved");
                            }}
                          >
                            Approve staff access
                          </button>
                        </div>
                      ))
                    )}
                  </section>
                  <section className="op-card">
                    <h2>Users & roles</h2>
                    <Table
                      headers={["Name", "Email", "Role", "Status", "Actions"]}
                    >
                      {accounts.data?.map(u => (
                        <tr key={u.id}>
                          <td>{u.name}</td>
                          <td>{u.email}</td>
                          <td>
                            <select
                              aria-label={"Role for " + u.email}
                              disabled={busy || u.id === user.id}
                              value={u.role}
                              onChange={e => {
                                const role = e.target.value as any;
                                if (
                                  confirm(
                                    "Change role for " +
                                      u.email +
                                      " to " +
                                      role +
                                      "? Existing sessions will be revoked."
                                  )
                                )
                                  run(async () => {
                                    await roles.mutateAsync({
                                      userId: u.id,
                                      role,
                                    });
                                    await accounts.refetch();
                                  }, "Role updated");
                              }}
                            >
                              {opts(["admin", "manager", "staff"]).map(o => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>{u.accountStatus}</td>
                          <td>
                            {u.id !== user.id &&
                              u.accountStatus !== "pending" && (
                                <button
                                  disabled={busy}
                                  onClick={() => {
                                    if (
                                      confirm(
                                        (u.accountStatus === "active"
                                          ? "Disable"
                                          : "Activate") +
                                          " account " +
                                          u.email +
                                          "?"
                                      )
                                    )
                                      run(async () => {
                                        await status.mutateAsync({
                                          userId: u.id,
                                          status:
                                            u.accountStatus === "active"
                                              ? "disabled"
                                              : "active",
                                        });
                                        await accounts.refetch();
                                      }, "Account updated");
                                  }}
                                >
                                  {u.accountStatus === "active"
                                    ? "Disable"
                                    : "Activate"}
                                </button>
                              )}
                          </td>
                        </tr>
                      ))}
                    </Table>
                  </section>
                  <section className="op-card">
                    <div className="op-section-head">
                      <h2>Backups & audit</h2>
                      <button
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            const b = await utils.ops.backup.fetch();
                            download(
                              "nematollah-operations-" + day() + ".json",
                              JSON.stringify(b, null, 2),
                              "application/json"
                            );
                          }, "Operations backup downloaded")
                        }
                      >
                        Download operations backup
                      </button>
                    </div>
                    <p className="op-muted">
                      Contains operational records. Keep it private. Account
                      credentials are not included; full disaster recovery
                      requires a database backup as well. Audit shows the latest
                      2,000 actions.
                    </p>
                    <button onClick={() => audit.refetch()}>
                      Refresh audit
                    </button>
                    {audit.data && (
                      <Table headers={["Time", "Actor", "Action", "Record"]}>
                        {audit.data.filter(matches).map(a => (
                          <tr key={a.id}>
                            <td>{date(a.createdAt)}</td>
                            <td>#{a.actorId}</td>
                            <td>{a.action}</td>
                            <td>
                              {a.entity} #{a.entityId}
                            </td>
                          </tr>
                        ))}
                      </Table>
                    )}
                  </section>
                </>
              )}
            </>
          )}
        </main>
        <footer className="op-bottom">
          Nematollah · Shared store workspace · EGP amounts · Cairo reporting
          time
        </footer>
      </section>
      {form && (
        <FormModal form={form} close={() => setForm(null)} refresh={refresh} />
      )}
    </div>
  );
}
