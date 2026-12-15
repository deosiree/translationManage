import {
  type CrossPageSelection,
  createEmptySelection,
  getSelectedCount,
} from "./crossPageSelection";

export type MultiProductSelection = ReadonlyMap<string, CrossPageSelection>;

export function setProductSelection(
  selection: MultiProductSelection,
  productId: string,
  productSelection: CrossPageSelection
): Map<string, CrossPageSelection> {
  const next = new Map(selection);
  if (productSelection.mode === "include" && productSelection.ids.size === 0) {
    next.delete(productId);
  } else {
    next.set(productId, productSelection);
  }
  return next;
}

export function clearMultiProductSelection(): Map<string, CrossPageSelection> {
  return new Map();
}

export function countSelectedAcrossProducts(
  selection: MultiProductSelection,
  filteredTotals: ReadonlyMap<string, number>
): number {
  let count = 0;
  for (const [productId, productSelection] of selection) {
    count += getSelectedCount(productSelection, filteredTotals.get(productId) ?? 0);
  }
  return count;
}

export function getSelectedProductCount(
  selection: MultiProductSelection,
  filteredTotals: ReadonlyMap<string, number>
): number {
  let count = 0;
  for (const [productId, productSelection] of selection) {
    if (getSelectedCount(productSelection, filteredTotals.get(productId) ?? 0) > 0) {
      count += 1;
    }
  }
  return count;
}

export function getProductSelection(
  selection: MultiProductSelection,
  productId: string
): CrossPageSelection {
  return selection.get(productId) ?? createEmptySelection();
}
