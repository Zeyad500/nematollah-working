import { describe, it, expect } from "vitest";
import { cairoPeriodStarts } from "./periods";
describe("Cairo reporting periods", () => {
  it("uses Cairo's day rather than the UTC day", () => {
    expect(cairoPeriodStarts(new Date("2026-11-29T23:00:00Z"))).toEqual({
      today: "2026-11-29 22:00:00",
      month: "2026-10-31 22:00:00",
      year: "2025-12-31 22:00:00",
    });
  });
  it("handles the skipped midnight at the start of daylight saving", () => {
    expect(cairoPeriodStarts(new Date("2026-04-24T12:00:00Z")).today).toBe(
      "2026-04-23 22:00:00"
    );
  });
  it("uses summer offset for the current month and winter for January", () => {
    expect(cairoPeriodStarts(new Date("2026-07-15T12:00:00Z"))).toEqual({
      today: "2026-07-14 21:00:00",
      month: "2026-06-30 21:00:00",
      year: "2025-12-31 22:00:00",
    });
  });
});
