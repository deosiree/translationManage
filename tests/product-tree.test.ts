import { describe, expect, it } from "vitest";
import { PRODUCT_TREE_SEED as ENTRIES_SEED } from "@/modules/entries/adapters/productTreeSeed";
import {
  DEPARTMENT_READ_ONLY_IDS,
  findFirstProductNode,
  findProductById,
  listDepartments,
  listProductNodes,
  PRODUCT_TREE_SEED,
} from "@/shared/product-tree";

function digest(
  nodes: readonly {
    id: string;
    name: string;
    kind: string;
    path: string;
    entryCount: number;
    children?: readonly unknown[];
  }[]
): string {
  return JSON.stringify(
    nodes.map((n) => [
      n.id,
      n.name,
      n.kind,
      n.path,
      n.entryCount,
      n.children ? digest(n.children as never) : null,
    ])
  );
}

describe("shared/product-tree characterization", () => {
  it("keeps the shared seed identical to the legacy entries seed", () => {
    expect(ENTRIES_SEED).toBe(PRODUCT_TREE_SEED);
    expect(digest(PRODUCT_TREE_SEED)).toBe(digest(ENTRIES_SEED));
  });

  it("locks the tree snapshot: 3 companies, 8 departments including translation and testing", () => {
    const companies = PRODUCT_TREE_SEED.map((c) => c.name);
    expect(companies).toEqual(["思源宏瑞", "清能", "中研院"]);
    const depts = listDepartments();
    expect(depts.map((d) => d.id)).toEqual([
      "dept-platform",
      "dept-translation",
      "dept-testing",
      "dept-monitor",
      "dept-device",
      "dept-ai",
      "dept-flex-trans",
      "dept-frontier",
    ]);
    expect(DEPARTMENT_READ_ONLY_IDS).toEqual(["dept-testing"]);
    expect(depts.find((d) => d.id === "dept-testing")?.readOnly).toBe(true);
    expect(depts.find((d) => d.id === "dept-translation")?.readOnly).toBe(false);
  });

  it("locks product ids and entry counts", () => {
    const products = listProductNodes();
    expect(products.length).toBe(16);
    expect(products.filter((p) => p.entryCount > 0).map((p) => [p.id, p.entryCount])).toEqual([
      ["prod-develop", 1001],
      ["prod-mon-cn-1120", 1001],
      ["prod-mon-620", 1001],
    ]);
    expect(findFirstProductNode(PRODUCT_TREE_SEED)?.id).toBe("prod-develop");
    expect(findProductById(PRODUCT_TREE_SEED, "prod-develop")?.name).toBe("develop");
    expect(findProductById(PRODUCT_TREE_SEED, "missing")).toBeNull();
  });
});
