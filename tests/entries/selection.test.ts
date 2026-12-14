import { describe, expect, it } from "vitest";
import {
  createEmptySelection,
  getHeaderCheckState,
  getSelectedCount,
  isRowSelected,
  toggleRowSelection,
  toggleSelectAll,
} from "@/modules/entries/domain/selection";

describe("entries cross-page selection state machine", () => {
  it("selects all 1001 items across pages in O(1) and switches to indeterminate on single uncheck", () => {
    const total = 1001;
    let selection = createEmptySelection();
    expect(getSelectedCount(selection, total)).toBe(0);
    expect(getHeaderCheckState(selection, total)).toBe("unchecked");

    selection = toggleSelectAll(selection, total);
    expect(selection.mode).toBe("exclude");
    expect(getSelectedCount(selection, total)).toBe(1001);
    expect(getHeaderCheckState(selection, total)).toBe("checked");
    expect(isRowSelected(selection, "prod-develop-entry-0025")).toBe(true);
    expect(isRowSelected(selection, "prod-develop-entry-1001")).toBe(true);

    selection = toggleRowSelection(selection, "prod-develop-entry-0025", total);
    expect(getSelectedCount(selection, total)).toBe(1000);
    expect(getHeaderCheckState(selection, total)).toBe("indeterminate");
    expect(isRowSelected(selection, "prod-develop-entry-0025")).toBe(false);
    expect(isRowSelected(selection, "prod-develop-entry-0001")).toBe(true);

    selection = toggleRowSelection(selection, "prod-develop-entry-0025", total);
    expect(getSelectedCount(selection, total)).toBe(1001);
    expect(getHeaderCheckState(selection, total)).toBe("checked");

    selection = toggleSelectAll(selection, total);
    expect(getSelectedCount(selection, total)).toBe(0);
    expect(getHeaderCheckState(selection, total)).toBe("unchecked");
  });

  it("normalizes include selection to checked when all rows are picked individually", () => {
    let selection = createEmptySelection();
    selection = toggleRowSelection(selection, "a", 2);
    expect(getHeaderCheckState(selection, 2)).toBe("indeterminate");

    selection = toggleRowSelection(selection, "b", 2);
    expect(getHeaderCheckState(selection, 2)).toBe("checked");
    expect(getSelectedCount(selection, 2)).toBe(2);
  });
});
