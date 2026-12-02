import { describe, expect, it } from "vitest";
import { stockStatus } from "@/lib/inventory";

describe("stockStatus", () => {
  it("zero stock is Out of stock", () => expect(stockStatus(0, 25)).toBe("Out of stock"));
  it("at the reorder level is Low", () => expect(stockStatus(25, 25)).toBe("Low"));
  it("below the reorder level is Low", () => expect(stockStatus(18, 25)).toBe("Low"));
  it("above the reorder level is In stock", () => expect(stockStatus(26, 25)).toBe("In stock"));
});
