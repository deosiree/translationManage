import { describe, expect, it } from "vitest";
import { toggleSelectAll } from "@/shared/selection/crossPageSelection";
import {
  countSelectedAcrossProducts,
  getProductSelection,
  getSelectedProductCount,
  setProductSelection,
} from "@/shared/selection/multiProductSelection";

describe("shared/selection/multiProductSelection", () => {
  it("preserves each product selection and counts selections across products", () => {
    const totals = new Map([
      ["product-a", 1001],
      ["product-b", 1001],
    ]);
    const first = setProductSelection(
      new Map(),
      "product-a",
      toggleSelectAll({ mode: "include", ids: new Set() }, 1001)
    );
    const both = setProductSelection(first, "product-b", {
      mode: "include",
      ids: new Set(["b-1", "b-2", "b-3", "b-4", "b-5"]),
    });

    expect(countSelectedAcrossProducts(both, totals)).toBe(1006);
    expect(getSelectedProductCount(both, totals)).toBe(2);
    expect(getProductSelection(both, "product-a").mode).toBe("exclude");
    expect(getProductSelection(both, "product-b").mode).toBe("include");
  });

  it("clears a single product without affecting other product selections", () => {
    const both = new Map([
      ["product-a", { mode: "include" as const, ids: new Set(["a-1"]) }],
      ["product-b", { mode: "include" as const, ids: new Set(["b-1"]) }],
    ]);
    const next = setProductSelection(both, "product-a", { mode: "include", ids: new Set() });

    expect([...next.keys()]).toEqual(["product-b"]);
  });
});
