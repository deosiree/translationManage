import { beforeEach, describe, expect, it } from "vitest";
import {
  buildEntriesJumpSearch,
  type DashboardJumpPayload,
  resolveEntriesJumpSearch,
} from "@/shared/contracts/dashboardJump";

function payload(entryIds: readonly string[]): DashboardJumpPayload {
  return {
    productId: "prod-develop",
    entryIds,
    source: "db",
    filterSummary: "DB 审核问题",
    createdAt: "2026-12-15T00:00:00.000Z",
  };
}

describe("dashboard entries jump contract", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("keeps up to 50 unique nonempty ids in URL search", () => {
    const search = buildEntriesJumpSearch(
      payload([" a ", "a", "", ...Array.from({ length: 49 }, (_, i) => `id-${i}`)])
    );
    expect(search.selectedIds).toHaveLength(50);
    expect(search.onlySelected).toBe(true);
    expect(search.from).toBe("dashboard");
    expect(search.selectionRef).toBeUndefined();
  });

  it("stores large selections and resolves their full context", () => {
    const ids = Array.from({ length: 55 }, (_, i) => `entry-${i}`);
    const search = buildEntriesJumpSearch(payload(ids));
    expect(search.selectionRef).toMatch(/^tm_dashboard_jump_/);
    const resolved = resolveEntriesJumpSearch(search);
    expect(resolved.entryIds).toEqual(ids);
    expect(resolved.productId).toBe("prod-develop");
    expect(resolved.filterSummary).toBe("DB 审核问题");
  });

  it("gracefully degrades missing, malformed, and empty selections", () => {
    expect(resolveEntriesJumpSearch({ selectionRef: "missing", onlySelected: true })).toMatchObject(
      { entryIds: [], onlySelected: false }
    );
    window.sessionStorage.setItem("broken", "{");
    expect(resolveEntriesJumpSearch({ selectionRef: "broken", onlySelected: true })).toMatchObject({
      entryIds: [],
      onlySelected: false,
    });
    const empty = buildEntriesJumpSearch(payload([" ", ""]));
    expect(empty).not.toHaveProperty("onlySelected");
    expect(empty).not.toHaveProperty("selectedIds");
  });
});
