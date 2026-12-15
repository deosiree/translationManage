import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getEntriesPort } from "../adapters";
import {
  DEFAULT_VISIBLE_COLUMN_KEYS,
  DEFAULT_VISIBLE_FILTER_KEYS,
  type EntryColumnKey,
  type FilterConditionKey,
} from "../domain/constants";
import {
  type CrossPageSelection,
  createEmptySelection,
  getHeaderCheckState,
  getSelectedCount,
  toggleRowSelection,
  toggleSelectAll,
} from "../domain/selection";
import type {
  ActionScope,
  EntryEditablePatch,
  EntryQueryFilter,
  EntryRecord,
  PreTranslateTabId,
  ProductTreeNode,
} from "../domain/types";

const FILTER_PREF_KEY = "tm_entries_filter_prefs_v1";
const COLUMN_PREF_KEY = "tm_entries_col_prefs_v1";

function readStoredKeys<T extends string>(
  storageKey: string,
  fallback: readonly T[],
  allowed: readonly T[]
): T[] {
  if (typeof window === "undefined") {
    return [...fallback];
  }
  const raw = window.localStorage.getItem(storageKey);
  if (!raw) {
    return [...fallback];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const allowedSet = new Set<string>(allowed);
      const valid = parsed.filter(
        (item): item is T => typeof item === "string" && allowedSet.has(item)
      );
      if (valid.length > 0) {
        return valid;
      }
    }
  } catch {
    // Ignore malformed preference JSON
  }
  return [...fallback];
}

function writeStoredKeys(storageKey: string, keys: readonly string[]): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(storageKey, JSON.stringify(keys));
}

function findProductNode(nodes: readonly ProductTreeNode[], id: string): ProductTreeNode | null {
  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }
    if (node.children) {
      const found = findProductNode(node.children, id);
      if (found) return found;
    }
  }
  return null;
}

export interface EntriesBanner {
  text: string;
  showSyncLink: boolean;
}

export interface EntriesWorkspaceInitialOptions {
  productId?: string;
  entryIds?: readonly string[];
  onlySelected?: boolean;
  fromDashboard?: boolean;
  filterSummary?: string;
}

export type PreTranslateTarget = { mode: "batch" } | { mode: "single"; entry: EntryRecord } | null;

export function useEntriesWorkspace(initial?: string | EntriesWorkspaceInitialOptions) {
  const initialOptions = typeof initial === "string" ? { productId: initial } : (initial ?? {});
  const initProductId = initialOptions.productId?.trim() || undefined;
  const entryIdsSignature = initialOptions.entryIds?.join(",") ?? "";
  const initEntryIds = useMemo(
    () =>
      Array.from(
        new Set(
          entryIdsSignature
            .split(",")
            .map((id) => id.trim())
            .filter(Boolean)
        )
      ),
    [entryIdsSignature]
  );
  const initOnlySelected = Boolean(initialOptions.onlySelected);
  const initFromDashboard = Boolean(initialOptions.fromDashboard);
  const initFilterSummary = initialOptions.filterSummary?.trim() || undefined;
  const jumpSignature = JSON.stringify([
    initProductId,
    initOnlySelected,
    initFromDashboard,
    initEntryIds,
    initFilterSummary,
  ]);
  const queryClient = useQueryClient();

  const [selectedProductId, setSelectedProductId] = useState(initProductId || "prod-develop");
  const [draftFilter, setDraftFilter] = useState<EntryQueryFilter>({});
  const [appliedFilter, setAppliedFilter] = useState<EntryQueryFilter>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [jumpIncludeIds, setJumpIncludeIds] = useState<string[] | null>(() =>
    initOnlySelected && initEntryIds.length > 0 ? initEntryIds : null
  );
  const [jumpMeta, setJumpMeta] = useState<{
    fromDashboard: boolean;
    filterSummary?: string;
  } | null>(() =>
    initOnlySelected && initEntryIds.length > 0
      ? { fromDashboard: initFromDashboard, filterSummary: initFilterSummary }
      : null
  );
  const [selection, setSelection] = useState<CrossPageSelection>(() =>
    initOnlySelected && initEntryIds.length > 0
      ? { mode: "include", ids: new Set(initEntryIds) }
      : createEmptySelection()
  );
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [preTranslateTarget, setPreTranslateTarget] = useState<PreTranslateTarget>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [commitModalOpen, setCommitModalOpen] = useState(false);
  const [banner, setBanner] = useState<EntriesBanner | null>(null);
  const lastAppliedJumpRef = useRef<string | null>(null);

  const [visibleFilters, setVisibleFiltersState] = useState<FilterConditionKey[]>(() =>
    readStoredKeys(FILTER_PREF_KEY, DEFAULT_VISIBLE_FILTER_KEYS, [
      "entry",
      "language",
      "translateStatus",
      "translate",
      "entryStatus",
      "tag",
      "entrySource",
      "maxByteLimit",
      "comment",
      "diFileName",
      "updater",
    ])
  );

  const [visibleColumns, setVisibleColumnsState] = useState<EntryColumnKey[]>(() =>
    readStoredKeys(COLUMN_PREF_KEY, DEFAULT_VISIBLE_COLUMN_KEYS, [
      "index",
      "entry",
      "comment",
      "english",
      "russian",
      "spanish",
      "french",
      "chinese",
      "translateStatus",
      "tag",
      "entrySource",
      "diFileName",
      "updater",
      "updatedAt",
    ])
  );

  const treeQuery = useQuery({
    queryKey: ["entries", "tree"],
    queryFn: () => getEntriesPort().getProductTree(),
  });

  useEffect(() => {
    if (!treeQuery.data || lastAppliedJumpRef.current === jumpSignature) {
      return;
    }
    const [productId, onlySelected, fromDashboard, entryIds, filterSummary] = JSON.parse(
      jumpSignature
    ) as [string | undefined, boolean, boolean, string[], string | undefined];
    const matched = productId ? findProductNode(treeQuery.data, productId) : null;
    if (matched) {
      setSelectedProductId(matched.id);
    }
    if (onlySelected && entryIds.length > 0) {
      setJumpIncludeIds(entryIds);
      setJumpMeta({ fromDashboard, filterSummary });
      setSelection({ mode: "include", ids: new Set(entryIds) });
      setPage(1);
      setEditingEntryId(null);
    } else {
      setJumpIncludeIds(null);
      setJumpMeta(null);
    }
    lastAppliedJumpRef.current = jumpSignature;
  }, [jumpSignature, treeQuery.data]);

  const selectedProduct = useMemo(
    () => findProductNode(treeQuery.data ?? [], selectedProductId),
    [treeQuery.data, selectedProductId]
  );

  const effectiveFilter = useMemo<EntryQueryFilter>(() => {
    if (jumpIncludeIds && jumpIncludeIds.length > 0) {
      return { ...appliedFilter, includeIds: jumpIncludeIds };
    }
    return appliedFilter;
  }, [appliedFilter, jumpIncludeIds]);

  const entriesQuery = useQuery({
    queryKey: ["entries", "list", selectedProductId, effectiveFilter, page, pageSize],
    enabled: Boolean(selectedProductId),
    queryFn: () =>
      getEntriesPort().queryEntries({
        productId: selectedProductId,
        filter: effectiveFilter,
        page,
        pageSize,
      }),
  });

  const total = entriesQuery.data?.total ?? 0;
  const dirtyCount = entriesQuery.data?.dirtyCount ?? 0;
  const items = entriesQuery.data?.items ?? [];

  const selectedCount = useMemo(() => getSelectedCount(selection, total), [selection, total]);
  const headerCheckState = useMemo(() => getHeaderCheckState(selection, total), [selection, total]);

  const setVisibleFilters = useCallback((next: FilterConditionKey[]) => {
    setVisibleFiltersState(next);
    writeStoredKeys(FILTER_PREF_KEY, next);
  }, []);

  const setVisibleColumns = useCallback((next: EntryColumnKey[]) => {
    setVisibleColumnsState(next);
    writeStoredKeys(COLUMN_PREF_KEY, next);
  }, []);

  const selectProduct = useCallback((productId: string) => {
    setSelectedProductId(productId);
    setPage(1);
    setSelection(createEmptySelection());
    setEditingEntryId(null);
    setBanner(null);
    setJumpIncludeIds(null);
    setJumpMeta(null);
  }, []);

  const exitJumpSelection = useCallback(() => {
    setJumpIncludeIds(null);
    setJumpMeta(null);
    setSelection(createEmptySelection());
    setPage(1);
    setEditingEntryId(null);
  }, []);

  const applySearch = useCallback(
    (overrideFilter?: EntryQueryFilter) => {
      setAppliedFilter({ ...(overrideFilter ?? draftFilter) });
      setPage(1);
      setSelection(createEmptySelection());
      setEditingEntryId(null);
    },
    [draftFilter]
  );

  const resetSearch = useCallback(() => {
    setDraftFilter({});
    setAppliedFilter({});
    setPage(1);
    setSelection(createEmptySelection());
    setEditingEntryId(null);
  }, []);

  const changePage = useCallback((nextPage: number) => {
    setPage(nextPage);
    setEditingEntryId(null);
  }, []);

  const changePageSize = useCallback((nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
    setEditingEntryId(null);
  }, []);

  const handleToggleSelectAll = useCallback(() => {
    setSelection((cur) => toggleSelectAll(cur, total));
  }, [total]);

  const handleToggleRow = useCallback(
    (entryId: string) => {
      setSelection((cur) => toggleRowSelection(cur, entryId, total));
    },
    [total]
  );

  const clearSelection = useCallback(() => {
    setSelection(createEmptySelection());
  }, []);

  const saveInlineMutation = useMutation({
    mutationFn: ({ entryId, patch }: { entryId: string; patch: EntryEditablePatch }) =>
      getEntriesPort().updateEntryPatch(selectedProductId, entryId, patch),
    onSuccess: async () => {
      setEditingEntryId(null);
      await queryClient.invalidateQueries({ queryKey: ["entries", "list"] });
      setBanner({
        text: "词条修改已保存。完成维护后请点击右上角「提交」冻结修改，再前往同步管理做 Git Diff。",
        showSyncLink: false,
      });
    },
  });

  const preTranslateMutation = useMutation({
    mutationFn: async (payload: { tab: PreTranslateTabId; summary: string }) => {
      const targetIds =
        preTranslateTarget?.mode === "single"
          ? [preTranslateTarget.entry.id]
          : selection.mode === "include" && selection.ids.size > 0
            ? Array.from(selection.ids)
            : items.slice(0, 3).map((item) => item.id);
      const res = await getEntriesPort().markProductDirty(selectedProductId, targetIds);
      return { ...payload, ...res };
    },
    onSuccess: async (res) => {
      setPreTranslateTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["entries", "list"] });
      setBanner({
        text: `已执行预翻译（${res.summary}，Mock 预览），当前共有 ${res.dirtyCount} 条待提交修改。`,
        showSyncLink: false,
      });
    },
  });

  const commitMutation = useMutation({
    mutationFn: (message?: string) =>
      getEntriesPort().commitProductChanges(selectedProductId, message),
    onSuccess: async (res) => {
      setCommitModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["entries", "list"] });
      setBanner({
        text: `已提交冻结 ${res.committedCount} 条本地修改（快照 ${res.commitHash}），可前往同步管理与对应 Git 远端分支做 Diff 对比。`,
        showSyncLink: true,
      });
    },
  });

  const actionScope: ActionScope = useMemo(() => {
    if (preTranslateTarget?.mode === "single") {
      return {
        kind: "single",
        entryId: preTranslateTarget.entry.id,
        entryText: preTranslateTarget.entry.entry,
      };
    }
    if (selectedCount > 0) {
      return {
        kind: "selection",
        count: selectedCount,
        mode: selection.mode,
      };
    }
    return { kind: "filtered_all", count: total };
  }, [preTranslateTarget, selectedCount, selection.mode, total]);

  return {
    tree: treeQuery.data ?? [],
    loadingTree: treeQuery.isLoading,
    selectedProductId,
    jumpIncludeIds,
    isJumpSelectionActive: Boolean(jumpIncludeIds && jumpIncludeIds.length > 0),
    jumpMeta,
    exitJumpSelection,
    selectedProduct,
    draftFilter,
    setDraftFilter,
    appliedFilter,
    page,
    pageSize,
    items,
    total,
    dirtyCount,
    loadingEntries: entriesQuery.isLoading,
    selection,
    selectedCount,
    headerCheckState,
    visibleFilters,
    setVisibleFilters,
    visibleColumns,
    setVisibleColumns,
    editingEntryId,
    setEditingEntryId,
    preTranslateTarget,
    setPreTranslateTarget,
    exportModalOpen,
    setExportModalOpen,
    commitModalOpen,
    setCommitModalOpen,
    banner,
    setBanner,
    actionScope,
    selectProduct,
    applySearch,
    resetSearch,
    changePage,
    changePageSize,
    handleToggleSelectAll,
    handleToggleRow,
    clearSelection,
    saveInlineEdit: (entryId: string, patch: EntryEditablePatch) =>
      saveInlineMutation.mutateAsync({ entryId, patch }),
    savingInline: saveInlineMutation.isPending,
    submitPreTranslate: (tab: PreTranslateTabId, summary: string) =>
      preTranslateMutation.mutateAsync({ tab, summary }),
    submittingPreTranslate: preTranslateMutation.isPending,
    submitCommit: (message?: string) => commitMutation.mutateAsync(message),
    submittingCommit: commitMutation.isPending,
  };
}
