export type CrossPageSelection =
  | { mode: "include"; ids: ReadonlySet<string> }
  | { mode: "exclude"; excludedIds: ReadonlySet<string> };

export type HeaderCheckState = "unchecked" | "indeterminate" | "checked";

export function createEmptySelection(): CrossPageSelection {
  return { mode: "include", ids: new Set<string>() };
}

export function isRowSelected(selection: CrossPageSelection, id: string): boolean {
  if (selection.mode === "include") {
    return selection.ids.has(id);
  }
  return !selection.excludedIds.has(id);
}

export function getSelectedCount(selection: CrossPageSelection, totalCount: number): number {
  if (totalCount <= 0) {
    return 0;
  }
  if (selection.mode === "include") {
    return Math.min(selection.ids.size, totalCount);
  }
  return Math.max(0, totalCount - selection.excludedIds.size);
}

export function getHeaderCheckState(
  selection: CrossPageSelection,
  totalCount: number
): HeaderCheckState {
  if (totalCount <= 0) {
    return "unchecked";
  }
  const selectedCount = getSelectedCount(selection, totalCount);
  if (selectedCount === 0) {
    return "unchecked";
  }
  if (selectedCount >= totalCount) {
    return "checked";
  }
  return "indeterminate";
}

/** Toggle selection across all filtered records (O(1), independent of page size). */
export function toggleSelectAll(
  selection: CrossPageSelection,
  totalCount: number
): CrossPageSelection {
  if (totalCount <= 0) {
    return createEmptySelection();
  }
  if (getHeaderCheckState(selection, totalCount) === "checked") {
    return createEmptySelection();
  }
  return { mode: "exclude", excludedIds: new Set<string>() };
}

/** Toggle a single row and normalize boundaries when full or empty. */
export function toggleRowSelection(
  selection: CrossPageSelection,
  id: string,
  totalCount: number
): CrossPageSelection {
  if (totalCount <= 0) {
    return createEmptySelection();
  }

  if (selection.mode === "include") {
    const nextIds = new Set(selection.ids);
    if (nextIds.has(id)) {
      nextIds.delete(id);
    } else {
      nextIds.add(id);
    }
    if (nextIds.size >= totalCount) {
      return { mode: "exclude", excludedIds: new Set<string>() };
    }
    return { mode: "include", ids: nextIds };
  }

  const nextExcluded = new Set(selection.excludedIds);
  if (nextExcluded.has(id)) {
    nextExcluded.delete(id);
  } else {
    nextExcluded.add(id);
  }
  if (nextExcluded.size >= totalCount) {
    return createEmptySelection();
  }
  return { mode: "exclude", excludedIds: nextExcluded };
}

/** Deselect concrete IDs without interpreting the current view's total as the selection scope. */
export function deselectSelectedIds(
  selection: CrossPageSelection,
  ids: readonly string[]
): CrossPageSelection {
  if (selection.mode === "include") {
    const nextIds = new Set(selection.ids);
    for (const id of ids) nextIds.delete(id);
    return nextIds.size > 0 ? { mode: "include", ids: nextIds } : createEmptySelection();
  }

  const nextExcluded = new Set(selection.excludedIds);
  for (const id of ids) nextExcluded.add(id);
  return { mode: "exclude", excludedIds: nextExcluded };
}

/** Resolve all selected item IDs from a concrete filtered list under include/exclude mode. */
export function resolveSelectedIds<T extends { id: string }>(
  selection: CrossPageSelection,
  items: readonly T[]
): string[] {
  return items.filter((item) => isRowSelected(selection, item.id)).map((item) => item.id);
}
