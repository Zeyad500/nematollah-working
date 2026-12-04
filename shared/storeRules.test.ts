import { describe, expect, it } from "vitest";
import { calculateCheckoutTotals, isLowStock } from "./storeRules";

describe("store rules", () => {
  it("applies 15% VAT only to new products and subtracts discounts", () => {
    expect(calculateCheckoutTotals([
      { price: 1000, quantity: 1, condition: "New" },
      { price: 500, quantity: 2, condition: "Used" },
    ], 100)).toEqual({ subtotal: 2000, discount: 100, tax: 150, total: 2050 });
  });

  it("flags stock at or below the reorder point", () => {
    expect(isLowStock(4, 4)).toBe(true);
    expect(isLowStock(5, 4)).toBe(false);
  });
});
