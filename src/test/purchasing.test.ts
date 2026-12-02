import { describe, expect, it } from "vitest";
import { addDays, poTotal, suggestedOrderQty } from "@/lib/purchasing";

describe("purchasing rules", () => {
  it("suggested qty is reorder level x2 minus stock on hand", () => {
    expect(suggestedOrderQty(25, 22)).toBe(28);
    expect(suggestedOrderQty(25, 0)).toBe(50);
  });
  it("expected delivery is order date plus lead time", () => {
    expect(addDays("2026-12-02", 45)).toBe("2027-01-16");
  });
  it("PO total sums quantity x unit price", () => {
    expect(poTotal([{ quantity: 200, unit_price: 11.2 }, { quantity: 150, unit_price: 11.2 }])).toBe(3920);
  });
});
