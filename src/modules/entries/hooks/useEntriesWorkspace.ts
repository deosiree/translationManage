import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { hasPermission, useAuthStore } from "@/modules/auth";
import {
  getProductSelection,
  type MultiProductSelection,
  setProductSelection,
} from "@/shared/selection/multiProductSelection";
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
  type HeaderCheckState,
  isRowSelected,
  resolveSelectedIds,
  toggleRowSelection,
} from "../domain/selection";
import type {
  ActionScope,
  EntryEditablePatch,
  EntryLanguageCode,
  EntryQueryFilter,
  EntryRecord,
  PreTranslateTabId,
  ProductTreeNode,
  TranslateStatus,
} from "../domain/types";

const FILTER_PREF_KEY = "tm_entries_filter_prefs_v1";
const COLUMN_PREF_KEY = "tm_entries_col_prefs_v1";
const PAGE_SIZE_FOR_ACTIONS = 2000;

function readStoredKeys<T extends string>(
  storageKey: string,
  fallback: readonly T[],
  allowed: readonly T[]
): T[] {
  if (typeof window === "undefined") return [...fallback];
  const raw = window.localStorage.getItem(storageKey);
  if (!raw) return [...fallback];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const allowedSet = new Set<string>(allowed);
      const valid = parsed.filter(
        (item): item is T => typeof item === "string" && allowedSet.has(item)
      );
      if (valid.length > 0) return valid;
    }
  } catch {
    // Ignore malformed preference JSON.
  }
  return [...fallback];
}

function writeStoredKeys(storageKey: string, keys: readonly string[]): void {
  if (typeof window !== "undefined") window.localStorage.setItem(storageKey, JSON.stringify(keys));
}

function findProductNode(nodes: readonly ProductTreeNode[], id: string): ProductTreeNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findProductNode(node.children ?? [], id);
    if (found) return found;
  }
  return null;
}

function collectProducts(nodes: readonly ProductTreeNode[]): ProductTreeNode[] {
  return nodes.flatMap((node) =>
    node.kind === "product" ? [node] : collectProducts(node.children ?? [])
  );
}

function mergeFilter(base: EntryQueryFilter, moduleName: string | undefined): EntryQueryFilter {
  return moduleName === undefined ? base : { ...base, moduleNames: [moduleName] };
}

function selectionCount(selection: CrossPageSelection, total: number): number {
  return selection.mode === "include"
    ? selection.ids.size
    : Math.max(0, total - selection.excludedIds.size);
}

export interface EntriesBanner {
  text: string;
  showSyncLink: boolean;
  tone?: "success" | "error";
  conflictIds?: string[];
  conflictProductIds?: string[];
}

export type PreTranslateTarget = { mode: "batch" } | { mode: "single"; entry: EntryRecord } | null;

export interface EntriesWorkspaceInitialOptions {
  productId?: string;
  entryIds?: readonly string[];
  onlySelected?: boolean;
  fromDashboard?: boolean;
  fromSync?: boolean;
  filterSummary?: string;
}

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
  const initFromSync = Boolean(initialOptions.fromSync);
  const initFilterSummary = initialOptions.filterSummary?.trim() || undefined;
  const jumpSignature = JSON.stringify([
    initProductId,
    initOnlySelected,
    initFromDashboard,
    initFromSync,
    initEntryIds,
    initFilterSummary,
  ]);
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const canReview = hasPermission(user, "entries:review");
  const [selectedProductId, setSelectedProductId] = useState(initProductId || "prod-develop");
  const [selectionByProduct, setSelectionByProduct] = useState<MultiProductSelection>(
    () => new Map()
  );
  const [knownTotalsByProduct, setKnownTotalsByProduct] = useState<ReadonlyMap<string, number>>(
    () => new Map()
  );
  const [selectedModuleByProduct, setSelectedModuleByProduct] = useState<
    ReadonlyMap<string, string>
  >(() => new Map());
  const [draftFilter, setDraftFilter] = useState<EntryQueryFilter>({});
  const [appliedFilter, setAppliedFilter] = useState<EntryQueryFilter>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [jumpIncludeIds, setJumpIncludeIds] = useState<string[] | null>(null);
  const [jumpMeta, setJumpMeta] = useState<{
    fromDashboard: boolean;
    fromSync: boolean;
    filterSummary?: string;
  } | null>(null);
  const lastAppliedJumpRef = useRef<string | null>(null);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [preTranslateTarget, setPreTranslateTarget] = useState<PreTranslateTarget>(null);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [commitModalOpen, setCommitModalOpen] = useState(false);
  const [banner, setBanner] = useState<EntriesBanner | null>(null);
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
  const allProducts = useMemo(() => collectProducts(treeQuery.data ?? []), [treeQuery.data]);
  useEffect(() => {
    if (!treeQuery.data || lastAppliedJumpRef.current === jumpSignature) return;
    const [productId, onlySelected, fromDashboard, fromSync, entryIds, filterSummary] = JSON.parse(
      jumpSignature
    ) as [string | undefined, boolean, boolean, boolean, string[], string | undefined];
    const matched = productId ? findProductNode(treeQuery.data, productId) : null;
    if (matched) setSelectedProductId(matched.id);
    if (onlySelected && entryIds.length > 0 && matched) {
      setSelectedModuleByProduct((current) => {
        const next = new Map(current);
        next.delete(matched.id);
        return next;
      });
      setJumpIncludeIds(entryIds);
      setJumpMeta({ fromDashboard, fromSync, filterSummary });
      setSelectionByProduct((current) =>
        setProductSelection(current, matched.id, {
          mode: "include",
          ids: new Set(entryIds),
        })
      );
      setPage(1);
      setEditingEntryId(null);
    } else {
      setJumpIncludeIds(null);
      setJumpMeta(null);
    }
    lastAppliedJumpRef.current = jumpSignature;
  }, [jumpSignature, treeQuery.data]);

  const visibleProductIds = useMemo(
    () =>
      allProducts.some((product) => product.id === selectedProductId) ? [selectedProductId] : [],
    [allProducts, selectedProductId]
  );
  const queryFilters = useMemo(
    () =>
      new Map(
        visibleProductIds.map((productId) => [
          productId,
          {
            ...mergeFilter(appliedFilter, selectedModuleByProduct.get(productId)),
            ...(productId === selectedProductId && jumpIncludeIds?.length
              ? { includeIds: jumpIncludeIds }
              : {}),
          },
        ])
      ),
    [visibleProductIds, selectedProductId, appliedFilter, selectedModuleByProduct, jumpIncludeIds]
  );
  const productQueries = useQueries({
    queries: visibleProductIds.map((productId) => ({
      queryKey: ["entries", "list", productId, queryFilters.get(productId), "all"],
      enabled: true,
      queryFn: () =>
        getEntriesPort().queryEntries({
          productId,
          filter: queryFilters.get(productId) ?? appliedFilter,
          page: 1,
          pageSize: PAGE_SIZE_FOR_ACTIONS,
        }),
    })),
  });
  const itemsByProduct = useMemo(
    () =>
      new Map(
        visibleProductIds.map((productId, index) => [
          productId,
          productQueries[index]?.data?.items ?? [],
        ])
      ),
    [visibleProductIds, productQueries]
  );
  const totalsByProduct = useMemo(
    () =>
      new Map(
        visibleProductIds.map((productId, index) => [
          productId,
          productQueries[index]?.data?.total ?? knownTotalsByProduct.get(productId) ?? 0,
        ])
      ),
    [visibleProductIds, productQueries, knownTotalsByProduct]
  );
  useEffect(() => {
    setKnownTotalsByProduct((current) => {
      let changed = false;
      const next = new Map(current);
      for (const [index, productId] of visibleProductIds.entries()) {
        const count = productQueries[index]?.data?.total;
        if (count !== undefined && current.get(productId) !== count) {
          next.set(productId, count);
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [visibleProductIds, productQueries]);
  const combinedItems = useMemo(
    () => visibleProductIds.flatMap((productId) => itemsByProduct.get(productId) ?? []),
    [visibleProductIds, itemsByProduct]
  );
  const items = useMemo(
    () => combinedItems.slice((page - 1) * pageSize, page * pageSize),
    [combinedItems, page, pageSize]
  );
  const total = combinedItems.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const selection: MultiProductSelection = selectionByProduct;
  const selectedCount = useMemo(
    () =>
      [...selection].reduce(
        (totalCount, [productId, productSelection]) =>
          totalCount + selectionCount(productSelection, totalsByProduct.get(productId) ?? 0),
        0
      ),
    [selection, totalsByProduct]
  );
  const selectedProductCount = useMemo(
    () =>
      [...selection.values()].filter((productSelection) =>
        productSelection.mode === "include"
          ? productSelection.ids.size > 0
          : productSelection.excludedIds.size < 1
      ).length,
    [selection]
  );
  const headerCheckState: HeaderCheckState = useMemo(() => {
    const rows = itemsByProduct.get(selectedProductId) ?? [];
    if (rows.length === 0) return "unchecked";
    const selectionForProduct = getProductSelection(selection, selectedProductId);
    const selected = rows.filter((entry) => isRowSelected(selectionForProduct, entry.id)).length;
    if (selected === 0) return "unchecked";
    return selected === rows.length ? "checked" : "indeterminate";
  }, [selection, selectedProductId, itemsByProduct]);
  const dirtyCount =
    productQueries[visibleProductIds.indexOf(selectedProductId)]?.data?.dirtyCount ?? 0;

  const updateSelection = useCallback((productId: string, next: CrossPageSelection) => {
    setSelectionByProduct((current) => setProductSelection(current, productId, next));
  }, []);
  const setVisibleFilters = useCallback((next: FilterConditionKey[]) => {
    setVisibleFiltersState(next);
    writeStoredKeys(FILTER_PREF_KEY, next);
  }, []);
  const setVisibleColumns = useCallback((next: EntryColumnKey[]) => {
    setVisibleColumnsState(next);
    writeStoredKeys(COLUMN_PREF_KEY, next);
  }, []);
  const materializeProductSelection = useCallback(
    async (productId: string) => {
      const currentSelection = getProductSelection(selectionByProduct, productId);
      if (currentSelection.mode === "include") return;
      const filter = mergeFilter(appliedFilter, selectedModuleByProduct.get(productId));
      const result = await getEntriesPort().queryEntries({
        productId,
        filter,
        page: 1,
        pageSize: PAGE_SIZE_FOR_ACTIONS,
      });
      setSelectionByProduct((current) =>
        setProductSelection(current, productId, {
          mode: "include",
          ids: new Set(resolveSelectedIds(currentSelection, result.items)),
        })
      );
    },
    [selectionByProduct, appliedFilter, selectedModuleByProduct]
  );
  const selectProduct = useCallback(
    async (productId: string) => {
      await materializeProductSelection(productId);
      setSelectedModuleByProduct((current) => {
        const next = new Map(current);
        next.delete(productId);
        return next;
      });
      setSelectedProductId(productId);
      setPage(1);
      setEditingEntryId(null);
      setBanner(null);
      setJumpIncludeIds(null);
      setJumpMeta(null);
    },
    [materializeProductSelection]
  );
  const selectModule = useCallback(
    async (productId: string, moduleName: string) => {
      await materializeProductSelection(productId);
      setSelectedModuleByProduct((current) => new Map(current).set(productId, moduleName));
      setSelectedProductId(productId);
      setPage(1);
      setEditingEntryId(null);
      setBanner(null);
      setJumpIncludeIds(null);
      setJumpMeta(null);
    },
    [materializeProductSelection]
  );
  const exitJumpSelection = useCallback(() => {
    setJumpIncludeIds(null);
    setJumpMeta(null);
    setSelectionByProduct((current) =>
      setProductSelection(current, selectedProductId, createEmptySelection())
    );
    setPage(1);
    setEditingEntryId(null);
  }, [selectedProductId]);
  const materializeAllSelections = useCallback(async () => {
    const selectedProducts = [...selectionByProduct.keys()];
    const selections = await Promise.all(
      selectedProducts.map(async (productId) => {
        const currentSelection = getProductSelection(selectionByProduct, productId);
        if (currentSelection.mode === "include") return [productId, currentSelection] as const;
        const result = await getEntriesPort().queryEntries({
          productId,
          filter: mergeFilter(appliedFilter, selectedModuleByProduct.get(productId)),
          page: 1,
          pageSize: PAGE_SIZE_FOR_ACTIONS,
        });
        return [
          productId,
          { mode: "include", ids: new Set(resolveSelectedIds(currentSelection, result.items)) },
        ] as const;
      })
    );
    setSelectionByProduct((current) => {
      const next = new Map(current);
      for (const [productId, selection] of selections) {
        next.set(productId, selection);
      }
      return next;
    });
  }, [selectionByProduct, appliedFilter, selectedModuleByProduct]);
  const applySearch = useCallback(
    async (overrideFilter?: EntryQueryFilter) => {
      await materializeAllSelections();
      setAppliedFilter({ ...(overrideFilter ?? draftFilter) });
      setPage(1);
      setEditingEntryId(null);
    },
    [draftFilter, materializeAllSelections]
  );
  const resetSearch = useCallback(() => {
    void materializeAllSelections().then(() => {
      setDraftFilter({});
      setAppliedFilter({});
      setPage(1);
      setEditingEntryId(null);
    });
  }, [materializeAllSelections]);
  const changePage = useCallback(
    (nextPage: number) => {
      setPage(Math.min(Math.max(1, nextPage), pageCount));
      setEditingEntryId(null);
    },
    [pageCount]
  );
  const changePageSize = useCallback((nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
    setEditingEntryId(null);
  }, []);
  const handleToggleSelectAll = useCallback(() => {
    setSelectionByProduct((current) => {
      const productSelection = getProductSelection(current, selectedProductId);
      const rows = itemsByProduct.get(selectedProductId) ?? [];
      const unchecking = headerCheckState === "checked";
      const selectedIds =
        productSelection.mode === "include"
          ? new Set(productSelection.ids)
          : new Set(resolveSelectedIds(productSelection, rows));
      for (const row of rows) {
        if (unchecking) selectedIds.delete(row.id);
        else selectedIds.add(row.id);
      }
      return setProductSelection(
        current,
        selectedProductId,
        selectedIds.size > 0 ? { mode: "include", ids: selectedIds } : createEmptySelection()
      );
    });
  }, [selectedProductId, itemsByProduct, headerCheckState]);
  const handleToggleRow = useCallback(
    (entry: EntryRecord) => {
      const current = getProductSelection(selection, entry.productId);
      if (current.mode === "include") {
        const ids = new Set(current.ids);
        if (ids.has(entry.id)) ids.delete(entry.id);
        else ids.add(entry.id);
        updateSelection(
          entry.productId,
          ids.size > 0 ? { mode: "include", ids } : createEmptySelection()
        );
      } else {
        updateSelection(
          entry.productId,
          toggleRowSelection(current, entry.id, totalsByProduct.get(entry.productId) ?? 0)
        );
      }
    },
    [selection, totalsByProduct, updateSelection]
  );
  const clearSelection = useCallback(() => setSelectionByProduct(new Map()), []);

  const getActionEntries = useCallback(
    async (selectedOnly: boolean): Promise<EntryRecord[]> => {
      const productIds =
        selectedOnly && selection.size > 0 ? [...selection.keys()] : [selectedProductId];
      const all = await Promise.all(
        productIds.map(async (productId) => {
          const productSelection = getProductSelection(selection, productId);
          const result = await getEntriesPort().queryEntries({
            productId,
            filter:
              selectedOnly && productSelection.mode === "include"
                ? {}
                : mergeFilter(appliedFilter, selectedModuleByProduct.get(productId)),
            page: 1,
            pageSize: PAGE_SIZE_FOR_ACTIONS,
          });
          if (!selectedOnly) return result.items;
          const chosen = new Set(resolveSelectedIds(productSelection, result.items));
          return result.items.filter((entry) => chosen.has(entry.id));
        })
      );
      return all.flat();
    },
    [selectedProductId, appliedFilter, selectedModuleByProduct, selection]
  );

  const saveInlineMutation = useMutation({
    mutationFn: ({ entry, patch }: { entry: EntryRecord; patch: EntryEditablePatch }) =>
      getEntriesPort().updateEntryPatch(entry.productId, entry.id, patch),
    onSuccess: async () => {
      setEditingEntryId(null);
      await queryClient.invalidateQueries({ queryKey: ["entries", "list"] });
      setBanner({
        text: "词条修改已保存。切换到对应产品点击「提交」冻结修改。",
        showSyncLink: false,
      });
    },
  });
  const preTranslateMutation = useMutation({
    mutationFn: async (payload: {
      tab: PreTranslateTabId;
      summary: string;
      languages: readonly EntryLanguageCode[];
      status: TranslateStatus;
    }) => {
      const chosen = await getActionEntries(
        selectedCount > 0 || preTranslateTarget?.mode === "single"
      );
      const scoped =
        preTranslateTarget?.mode === "single"
          ? [preTranslateTarget.entry]
          : selectedCount > 0
            ? chosen
            : (await getActionEntries(false)).slice(0, 3);
      if (selectedCount > 0 && scoped.length === 0) {
        throw new Error("当前已选词条无法加载，请重新选择后再试。");
      }
      const groups = new Map<string, EntryRecord[]>();
      for (const entry of scoped)
        groups.set(entry.productId, [...(groups.get(entry.productId) ?? []), entry]);
      const results = await Promise.all(
        [...groups].map(([productId, entries]) =>
          getEntriesPort().preTranslateEntries(
            productId,
            entries.map((entry) => entry.id),
            payload.languages,
            canReview ? payload.status : "pending_review"
          )
        )
      );
      return { ...payload, results, updatedCount: scoped.length };
    },
    onSuccess: async (res) => {
      setPreTranslateTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["entries", "list"] });
      const conflicts = res.results.flatMap((result) => result.conflicts);
      setBanner({
        text:
          conflicts.length > 0
            ? `${conflicts.length} 条译文与标准术语冲突，审核未通过并保持「待审核」，请先处理术语质检。`
            : `已执行预翻译（${res.summary}，Mock 预览），共更新 ${res.updatedCount} 条。`,
        showSyncLink: false,
        tone: conflicts.length > 0 ? "error" : "success",
        conflictIds: conflicts.map((conflict) => conflict.conflictId),
        conflictProductIds: [...new Set(conflicts.map((conflict) => conflict.productId))],
      });
    },
    onError: (error) => {
      setBanner({
        text: error instanceof Error ? error.message : "预翻译失败，请重试。",
        showSyncLink: false,
        tone: "error",
      });
    },
  });
  const reviewMutation = useMutation({
    mutationFn: async ({
      language,
      status,
    }: {
      language: EntryLanguageCode;
      status: TranslateStatus;
    }) => {
      const selected = await getActionEntries(true);
      if (selectedCount > 0 && selected.length === 0) {
        throw new Error("当前已选词条无法加载，请重新选择后再试。");
      }
      const candidates = selected.map((entry) => ({
        productId: entry.productId,
        entryId: entry.id,
        term: entry.entry,
        language,
        translation: entry.translations[language],
        comment: entry.comment,
        source: entry.entrySource,
        updater: entry.updater,
        updatedAt: entry.updatedAt,
      }));
      return getEntriesPort().reviewEntryTranslations(candidates, status);
    },
    onSuccess: async (result) => {
      setReviewModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["entries", "list"] });
      setBanner({
        text:
          result.conflicts.length > 0
            ? `${result.conflicts.length} 条词条审核通过失败，状态仍为「待审核」。`
            : `已更新审核状态。`,
        showSyncLink: false,
        tone: result.conflicts.length > 0 ? "error" : "success",
        conflictIds: result.conflicts.map((item) => item.conflictId),
        conflictProductIds: [...new Set(result.conflicts.map((item) => item.productId))],
      });
    },
    onError: (error) => {
      setBanner({
        text: error instanceof Error ? error.message : "词条审核失败，请重试。",
        showSyncLink: false,
        tone: "error",
      });
    },
  });
  const commitMutation = useMutation({
    mutationFn: (message?: string) =>
      getEntriesPort().commitProductChanges(selectedProductId, message),
    onSuccess: async (result) => {
      setCommitModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["entries", "list"] });
      setBanner({
        text: `已提交冻结 ${result.committedCount} 条「${selectedProduct?.name ?? selectedProductId}」的本地修改（快照 ${result.commitHash}）。`,
        showSyncLink: true,
      });
    },
  });
  const selectedProduct = useMemo(
    () => findProductNode(treeQuery.data ?? [], selectedProductId),
    [treeQuery.data, selectedProductId]
  );
  const selectedModuleName = selectedModuleByProduct.get(selectedProductId) ?? null;
  const actionScope: ActionScope = useMemo(
    () =>
      preTranslateTarget?.mode === "single"
        ? {
            kind: "single",
            entryId: preTranslateTarget.entry.id,
            entryText: preTranslateTarget.entry.entry,
          }
        : selectedCount > 0
          ? { kind: "selection", count: selectedCount, mode: "include" }
          : { kind: "filtered_all", count: total },
    [preTranslateTarget, selectedCount, total]
  );

  return {
    tree: treeQuery.data ?? [],
    loadingTree: treeQuery.isLoading,
    selectedProductId,
    jumpIncludeIds,
    isJumpSelectionActive: Boolean(jumpIncludeIds?.length),
    jumpMeta,
    exitJumpSelection,
    selectedProduct,
    selectedProductIds: [...selection.keys()],
    selectedModuleName,
    draftFilter,
    setDraftFilter,
    appliedFilter,
    page,
    pageSize,
    items,
    total,
    dirtyCount,
    loadingEntries: productQueries.some((query) => query.isLoading || query.isPending),
    selection,
    selectedCount,
    selectedProductCount,
    headerCheckState,
    visibleFilters,
    setVisibleFilters,
    visibleColumns,
    setVisibleColumns,
    editingEntryId,
    setEditingEntryId,
    preTranslateTarget,
    setPreTranslateTarget,
    reviewModalOpen,
    setReviewModalOpen,
    canReview,
    exportModalOpen,
    setExportModalOpen,
    commitModalOpen,
    setCommitModalOpen,
    banner,
    setBanner,
    actionScope,
    selectProduct,
    selectModule,
    applySearch,
    resetSearch,
    changePage,
    changePageSize,
    handleToggleSelectAll,
    handleToggleRow,
    clearSelection,
    saveInlineEdit: (entry: EntryRecord, patch: EntryEditablePatch) =>
      saveInlineMutation.mutateAsync({ entry, patch }),
    savingInline: saveInlineMutation.isPending,
    submitPreTranslate: (
      tab: PreTranslateTabId,
      summary: string,
      languages: readonly EntryLanguageCode[],
      status: TranslateStatus
    ) => preTranslateMutation.mutateAsync({ tab, summary, languages, status }),
    submittingPreTranslate: preTranslateMutation.isPending,
    submitReview: (language: EntryLanguageCode, status: TranslateStatus) =>
      reviewMutation.mutateAsync({ language, status }),
    submittingReview: reviewMutation.isPending,
    submitCommit: (message?: string) => commitMutation.mutateAsync(message),
    submittingCommit: commitMutation.isPending,
  };
}
