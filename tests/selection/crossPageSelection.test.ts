import { describe, expect, it } from "vitest";
import {
  createEmptySelection,
  deselectSelectedIds,
  getHeaderCheckState,
  getSelectedCount,
  isRowSelected,
  resolveSelectedIds,
  toggleRowSelection,
  toggleSelectAll,
} from "@/shared/selection/crossPageSelection";

describe("shared/selection/crossPageSelection", () => {
  it("handles include/exclude selection across large totals and resolves concrete IDs", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
    let selection = createEmptySelection();
    expect(getSelectedCount(selection, 3)).toBe(0);
    expect(resolveSelectedIds(selection, items)).toEqual([]);

    selection = toggleSelectAll(selection, 3);
    expect(selection.mode).toBe("exclude");
    expect(getHeaderCheckState(selection, 3)).toBe("checked");
    expect(resolveSelectedIds(selection, items)).toEqual(["a", "b", "c"]);

    selection = toggleRowSelection(selection, "b", 3);
    expect(getHeaderCheckState(selection, 3)).toBe("indeterminate");
    expect(isRowSelected(selection, "b")).toBe(false);
    expect(resolveSelectedIds(selection, items)).toEqual(["a", "c"]);

    selection = toggleRowSelection(selection, "a", 3);
    selection = toggleRowSelection(selection, "c", 3);
    expect(getHeaderCheckState(selection, 3)).toBe("unchecked");
    expect(getSelectedCount(selection, 3)).toBe(0);
  });

  it("deselects a row or the selected-only header scope without using its filtered total", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
    let selection = toggleSelectAll(createEmptySelection(), items.length);
    selection = toggleRowSelection(selection, "a", items.length);
    const selectedOnlyIds = resolveSelectedIds(selection, items);
    expect(selectedOnlyIds).toEqual(["b", "c"]);

    const afterRow = deselectSelectedIds(selection, ["b"]);
    expect(afterRow.mode).toBe("exclude");
    expect(resolveSelectedIds(afterRow, items)).toEqual(["c"]);

    const afterHeader = deselectSelectedIds(selection, selectedOnlyIds);
    expect(afterHeader.mode).toBe("exclude");
    expect(resolveSelectedIds(afterHeader, items)).toEqual([]);
  });
});
