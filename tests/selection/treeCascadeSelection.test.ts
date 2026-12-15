import { describe, expect, it } from "vitest";
import {
  type CascadeTreeNode,
  getCascadeCheckState,
  setCascadeSelection,
} from "@/shared/selection/treeCascadeSelection";

const tree: readonly CascadeTreeNode[] = [
  {
    id: "company",
    children: [
      {
        id: "department",
        children: [
          {
            id: "product",
            children: [{ id: "module-a" }, { id: "module-b" }],
          },
        ],
      },
    ],
  },
];

describe("shared/selection/treeCascadeSelection", () => {
  it("selects descendants and derives complete ancestor state", () => {
    const selected = setCascadeSelection(tree, new Set(), "department", true);

    expect([...selected].sort()).toEqual(
      ["company", "department", "module-a", "module-b", "product"].sort()
    );
    expect(getCascadeCheckState(tree, selected, "company")).toBe("checked");
  });

  it("keeps the ancestor chain indeterminate when one module is unchecked", () => {
    const allSelected = setCascadeSelection(tree, new Set(), "company", true);
    const selected = setCascadeSelection(tree, allSelected, "module-a", false);

    expect(selected.has("module-a")).toBe(false);
    expect(selected.has("module-b")).toBe(true);
    expect(selected.has("product")).toBe(false);
    expect(selected.has("department")).toBe(false);
    expect(selected.has("company")).toBe(false);
    expect(getCascadeCheckState(tree, selected, "company")).toBe("indeterminate");
  });

  it("keeps parent cascade state derivable when selection starts at a leaf", () => {
    const selected = setCascadeSelection(tree, new Set(), "module-b", true);

    expect([...selected]).toEqual(["module-b"]);
    expect(getCascadeCheckState(tree, selected, "product")).toBe("indeterminate");
    expect(getCascadeCheckState(tree, selected, "department")).toBe("indeterminate");
  });
});
