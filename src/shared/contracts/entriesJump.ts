export interface EntriesJumpPayload {
  productId: string;
  entryIds: readonly string[];
  from: "sync" | "dashboard";
  filterSummary?: string;
}

export interface EntriesJumpSearch {
  product?: string;
  selectedIds?: string[];
  selectionRef?: string;
  onlySelected?: boolean;
  from?: "sync" | "dashboard";
  filterSummary?: string;
}

const SELECTION_STORAGE_PREFIX = "tm_entries_jump_";
const INLINE_ID_LIMIT = 50;

export function buildEntriesJumpSearch(payload: EntriesJumpPayload): EntriesJumpSearch {
  const uniqueIds = Array.from(new Set(payload.entryIds.filter((id) => id.trim().length > 0)));
  const base: EntriesJumpSearch = {
    product: payload.productId,
    onlySelected: uniqueIds.length > 0 ? true : undefined,
    from: payload.from,
    filterSummary: payload.filterSummary,
  };

  if (uniqueIds.length === 0) {
    return base;
  }

  if (uniqueIds.length <= INLINE_ID_LIMIT) {
    return { ...base, selectedIds: uniqueIds };
  }

  const refKey = `${SELECTION_STORAGE_PREFIX}${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  if (typeof window !== "undefined") {
    window.sessionStorage.setItem(refKey, JSON.stringify(uniqueIds));
  }
  return { ...base, selectionRef: refKey };
}

export function resolveEntriesJumpSearch(search: EntriesJumpSearch): {
  productId?: string;
  entryIds: string[];
  onlySelected: boolean;
  from?: "sync" | "dashboard";
  filterSummary?: string;
} {
  let entryIds: string[] = [];
  if (Array.isArray(search.selectedIds) && search.selectedIds.length > 0) {
    entryIds = Array.from(
      new Set(search.selectedIds.filter((id) => typeof id === "string" && id.length > 0))
    );
  } else if (search.selectionRef && typeof window !== "undefined") {
    const raw = window.sessionStorage.getItem(search.selectionRef);
    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          entryIds = Array.from(
            new Set(parsed.filter((id): id is string => typeof id === "string" && id.length > 0))
          );
        }
      } catch {
        entryIds = [];
      }
    }
  }

  return {
    productId: search.product,
    entryIds,
    onlySelected: Boolean(search.onlySelected && entryIds.length > 0),
    from: search.from,
    filterSummary: search.filterSummary,
  };
}
