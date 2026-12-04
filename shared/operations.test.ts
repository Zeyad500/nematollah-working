import { describe, it, expect } from "vitest";
import { checkoutMath, checkoutSchema, csvCell } from "./operations";
describe("Checkout accounting", () => {
  it("allocates discount, rounds tax per line, and preserves exact minor units", () => {
    const t = checkoutMath(
      [
        { price: 10001, cost: 7000, quantity: 2, taxBps: 1400 },
        { price: 999, cost: 500, quantity: 1, taxBps: 0 },
      ],
      1000
    );
    expect(t.subtotal).toBe(21001);
    expect(t.lines.reduce((s, l) => s + l.discount, 0)).toBe(1000);
    expect(t.tax).toBe(2667);
    expect(t.total).toBe(22668);
    expect(t.cost).toBe(14500);
  });
  it("rejects invalid discounts and fractional quantities", () => {
    expect(() =>
      checkoutMath([{ price: 10, cost: 2, quantity: 1, taxBps: 0 }], 11)
    ).toThrow();
    expect(
      checkoutSchema.safeParse({
        key: crypto.randomUUID(),
        items: [{ productId: 1, quantity: 1.5 }],
        method: "cash",
        expectedTotal: 10,
      }).success
    ).toBe(false);
  });
  it("does not lose precision when allocating large discounts", () => {
    const t = checkoutMath(
      [
        { price: 999999999, cost: 0, quantity: 500, taxBps: 10000 },
        { price: 888888888, cost: 0, quantity: 500, taxBps: 10000 },
      ],
      999999999
    );
    expect(t.total).toBe((t.subtotal - 999999999) * 2);
  });
  it("escapes CSV formulas and quotes", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
  });
});

describe("Discount allocation invariants", () => {
  it("keeps a 100-line basket nonnegative with a nearly full discount", () => {
    const lines = Array.from({ length: 100 }, (_, id) => ({
      id,
      price: 1,
      cost: 0,
      quantity: 1,
      taxBps: 10000,
    }));
    const result = checkoutMath(lines, 99);
    expect(
      result.lines.every(l => l.discount <= l.price * l.quantity && l.tax >= 0)
    ).toBe(true);
    expect(result.lines.reduce((sum, l) => sum + l.discount, 0)).toBe(99);
    expect(result.total).toBe(2);
  });
  it("keeps free items at zero and never assigns them a discount", () => {
    const result = checkoutMath(
      [
        { id: 1, price: 3, cost: 0, quantity: 1, taxBps: 0 },
        { id: 2, price: 3, cost: 0, quantity: 1, taxBps: 0 },
        { id: 3, price: 0, cost: 0, quantity: 1, taxBps: 10000 },
      ],
      1
    );
    expect(result.lines[2]).toMatchObject({ discount: 0, tax: 0 });
    expect(result.total).toBe(5);
  });
  it("produces the same per-product tax and discount regardless of cart order", () => {
    const lines = [
      { id: 11, price: 1, cost: 0, quantity: 1, taxBps: 0 },
      { id: 22, price: 1, cost: 0, quantity: 1, taxBps: 10000 },
    ];
    const forward = checkoutMath(lines, 1);
    const reverse = checkoutMath([...lines].reverse(), 1);
    expect(reverse.total).toBe(forward.total);
    expect([...reverse.lines].sort((a, b) => a.id! - b.id!)).toEqual(
      forward.lines
    );
  });
  it("reconciles line totals across deterministic mixed-price baskets", () => {
    for (let n = 1; n <= 100; n++) {
      const lines = Array.from({ length: n }, (_, id) => ({
        id,
        price: (id * 17 + n) % 103,
        cost: 0,
        quantity: 1 + (id % 3),
        taxBps: (id % 4) * 2500,
      }));
      const subtotal = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
      for (const discount of [
        0,
        Math.floor(subtotal / 3),
        Math.max(0, subtotal - 1),
        subtotal,
      ]) {
        const result = checkoutMath(lines, discount);
        expect(
          result.lines.every(
            l =>
              l.discount >= 0 &&
              l.discount <= l.price * l.quantity &&
              l.tax >= 0
          )
        ).toBe(true);
        expect(result.lines.reduce((sum, l) => sum + l.discount, 0)).toBe(
          discount
        );
        expect(
          result.lines.reduce(
            (sum, l) => sum + l.price * l.quantity - l.discount + l.tax,
            0
          )
        ).toBe(result.total);
      }
    }
  });
});
