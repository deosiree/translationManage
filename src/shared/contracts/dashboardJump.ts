export const DASHBOARD_JUMP_URL_LIMIT = 50;
export const DASHBOARD_JUMP_STORAGE_PREFIX = "tm_dashboard_jump_";

export interface DashboardJumpPayload {
  productId: string;
  entryIds: readonly string[];
  source: "git" | "db";
  branch?: string;
  filterSummary?: string;
  createdAt: string;
}

export interface EntriesJumpPayload {
  productId: string;
  entryIds: readonly string[];
  from: "sync" | "dashboard";
  filterSummary?: string;
}

type EntriesJumpInput = DashboardJumpPayload | EntriesJumpPayload;

export interface EntriesJumpSearch {
  product?: string;
  selectedIds?: string[];
  selectionRef?: string;
  onlySelected?: boolean;
  from?: "sync" | "dashboard";
  filterSummary?: string;
  entriesView?: "table" | "conflict" | "history";
}

export interface ResolvedEntriesJumpSearch {
  productId?: string;
  entryIds: string[];
  onlySelected: boolean;
  fromDashboard: boolean;
  fromSync: boolean;
  from?: "sync" | "dashboard";
  filterSummary?: string;
}

function dedupeIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of ids) {
    const trimmed = raw.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

function createSelectionRefKey(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${DASHBOARD_JUMP_STORAGE_PREFIX}${Date.now()}_${rand}`;
}

export function buildEntriesJumpSearch(payload: EntriesJumpInput): EntriesJumpSearch {
  const uniqueIds = dedupeIds(payload.entryIds);
  const from = "from" in payload ? payload.from : "dashboard";
  if (uniqueIds.length === 0) {
    return {
      product: payload.productId,
      from,
      filterSummary: payload.filterSummary,
    };
  }

  if (uniqueIds.length <= DASHBOARD_JUMP_URL_LIMIT) {
    return {
      product: payload.productId,
      selectedIds: uniqueIds,
      onlySelected: true,
      from,
      filterSummary: payload.filterSummary,
    };
  }

  if (typeof window !== "undefined") {
    try {
      const refKey = createSelectionRefKey();
      const storedPayload = {
        ...payload,
        entryIds: uniqueIds,
        from,
      };
      window.sessionStorage.setItem(refKey, JSON.stringify(storedPayload));
      return {
        product: payload.productId,
        selectionRef: refKey,
        onlySelected: true,
        from,
        filterSummary: payload.filterSummary,
      };
    } catch {
      // Fallback to URL ids when sessionStorage is unavailable.
    }
  }

  return {
    product: payload.productId,
    selectedIds: uniqueIds,
    onlySelected: true,
    from,
    filterSummary: payload.filterSummary,
  };
}

export function resolveEntriesJumpSearch(search: EntriesJumpSearch): ResolvedEntriesJumpSearch {
  let entryIds = dedupeIds(search.selectedIds ?? []);
  let productId = search.product;
  let filterSummary = search.filterSummary;
  let from = search.from;

  if (search.selectionRef && typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage.getItem(search.selectionRef);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DashboardJumpPayload & EntriesJumpPayload>;
        if (Array.isArray(parsed.entryIds)) {
          entryIds = dedupeIds(
            parsed.entryIds.filter((item): item is string => typeof item === "string")
          );
        }
        if (!productId && typeof parsed.productId === "string" && parsed.productId) {
          productId = parsed.productId;
        }
        if (!filterSummary && typeof parsed.filterSummary === "string" && parsed.filterSummary) {
          filterSummary = parsed.filterSummary;
        }
        if (!from && (parsed.from === "sync" || parsed.from === "dashboard")) {
          from = parsed.from;
        }
      }
    } catch {
      // Ignore malformed jump storage payload and fallback to URL selectedIds.
    }
  }

  const fromDashboard = from === "dashboard";
  const fromSync = from === "sync";
  const onlySelected = Boolean(search.onlySelected) && entryIds.length > 0;

  return {
    productId,
    entryIds,
    onlySelected,
    from,
    fromDashboard,
    fromSync,
    filterSummary,
  };
}
