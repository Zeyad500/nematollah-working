export type CheckoutLine = { price: number; quantity: number; condition: "New" | "Used" | "Refurbished" };

export function calculateCheckoutTotals(lines: CheckoutLine[], discount = 0) {
  const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const tax = lines.reduce((sum, line) => sum + (line.condition === "New" ? line.price * line.quantity * 0.15 : 0), 0);
  return { subtotal, discount, tax, total: Math.max(0, subtotal - discount + tax) };
}

export function isLowStock(stock: number, reorderPoint: number) {
  return stock <= reorderPoint;
}
