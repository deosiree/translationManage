import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { hasPermission, useAuthStore } from "@/modules/auth";
import type { AggregateGroup } from "@/shared/aggregate";
import { readAggregateSwitchDelayMs } from "@/shared/config/mockLatency";
import type { ConflictResolution as SharedConflictResolution } from "@/shared/contracts/workspace";
import { getEntriesPort } from "../adapters";
import type { LocalTranslateConflictItem } from "../components/LocalTranslateModal";
import type { TreeNodeModalState } from "../components/ProductTreeNodeModal";
import { aggregateEntriesByFixedRule, FIXED_AGGREGATE_FIELDS } from "../domain/aggregation";
import { getEntriesConfigView, isMissingTranslationBlocking } from "../domain/configConsume";
import {
  DEFAULT_VISIBLE_COLUMN_KEYS,
  DEFAULT_VISIBLE_FILTER_KEYS,
  type EntryColumnKey,
  type FilterConditionKey,
} from "../domain/constants";
import type { EntryBatchPatch, ImportPreviewRow } from "../domain/port";
import type { ConflictResolution } from "../domain/pretranslate";
import {
  type CrossPageSelection,
  createEmptySelection,
  type HeaderCheckState,
  isRowSelected,
  toggleRowSelection,
} from "../domain/selection";
import { querySimilarity, type SimilarityQueryOutcome } from "../domain/similarity";
import type {
  ActionScope,
  EntryBatchEditOperation,
  EntryEditablePatch,
  EntryLanguageCode,
  EntryQueryFilter,
  EntryRecord,
  PreTranslateConfig,
  ProductTreeNode,
  ReviewStatus,
} from "../domain/types";

const FILTER_PREF_KEY = "tm_entries_filter_prefs_v5";
const COLUMN_PREF_KEY = "tm_entries_col_prefs_v6";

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
    node.kind === "product" || node.type === "product"
      ? [node]
      : collectProducts(node.children ?? [])
  );
}

function selectionCount(selection: CrossPageSelection, total: number): number {
  if (selection.mode === "include") return selection.ids.size;
  return Math.max(0, total - selection.excludedIds.size);
}

const ALL_FILTER_KEYS: readonly FilterConditionKey[] = [
  "entry",
  "language",
  "issueRules",
  "reviewStatus",
  "diffStatus",
  "translate",
  "entryStatus",
  "tag",
  "entrySource",
  "maxByteLimit",
  "comment",
  "diFileName",
  "updater",
];

const ALL_COLUMN_KEYS: readonly EntryColumnKey[] = [
  "index",
  "comment",
  "entry",
  "english",
  "russian",
  "spanish",
  "french",
  "chinese",
  "issueItems",
  "review:english",
  "diff:english",
  "review:russian",
  "diff:russian",
  "review:spanish",
  "diff:spanish",
  "review:french",
  "diff:french",
  "review:chinese",
  "diff:chinese",
  "tag",
  "entrySource",
  "diFileName",
  "updater",
  "updatedAt",
];

export interface EntriesBanner {
  text: string;
  showSyncLink: boolean;
  tone?: "success" | "error";
  conflictIds?: string[];
  conflictProductIds?: string[];
}

export type PreTranslateTarget = { mode: "batch" } | { mode: "single"; entry: EntryRecord } | null;

export type EntriesWorkspaceViewMode = "table" | "conflict" | "history";

export interface EntriesWorkspaceInitialOptions {
  productId?: string;
  entryIds?: readonly string[];
  onlySelected?: boolean;
  fromDashboard?: boolean;
  fromSync?: boolean;
  filterSummary?: string;
  view?: EntriesWorkspaceViewMode;
}

export interface GroupDetailState {
  group: AggregateGroup<EntryRecord>;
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
  const canRead = hasPermission(user, "entries:read");
  const canEdit = hasPermission(user, "entries:edit");
  const canReview = hasPermission(user, "entries:review");

  const configView = getEntriesConfigView();
  const blankPolicyDisabled = isMissingTranslationBlocking(configView.qualityRules);

  const [selectedProductId, setSelectedProductId] = useState(initProductId || "prod-develop");
  /** 产品树多选（查询范围）；空数组时使用 selectedProductId 单选视图。 */
  const [treeSelectedIds, setTreeSelectedIds] = useState<string[]>([]);
  const [selectionByProduct, setSelectionByProduct] = useState<Map<string, CrossPageSelection>>(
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
  const [selectedGroupKeys, setSelectedGroupKeys] = useState<Set<string>>(() => new Set());
  const [viewMode, setViewMode] = useState<EntriesWorkspaceViewMode>(
    initialOptions.view ?? "table"
  );
  const [treeModalState, setTreeModalState] = useState<TreeNodeModalState>(null);
  const [commitModalOpen, setCommitModalOpen] = useState(false);
  const [baseCommitHash, setBaseCommitHash] = useState<string | undefined>(undefined);
  const [targetCommitHash, setTargetCommitHash] = useState<string | undefined>(undefined);
  const [preTranslateTarget, setPreTranslateTarget] = useState<PreTranslateTarget>(null);
  const [preTranslateStage, setPreTranslateStage] = useState<"form" | "preview">("form");
  const [preTranslateConflicts, setPreTranslateConflicts] = useState<LocalTranslateConflictItem[]>(
    []
  );
  const [preTranslateKeptBlank, setPreTranslateKeptBlank] = useState(0);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [similarityOpen, setSimilarityOpen] = useState(false);
  const [similarityQuery, setSimilarityQuery] = useState("");
  const [similarityOutcome, setSimilarityOutcome] = useState<SimilarityQueryOutcome | null>(null);
  const [isAggregated, setIsAggregated] = useState(false);
  /** 聚合切换的感知延迟窗口（骨架屏 + Impact Frame）。 */
  const [aggregateBusy, setAggregateBusy] = useState(false);
  /** 每次切换自增，用于重放 Impact Frame 动画。 */
  const [aggregateImpactKey, setAggregateImpactKey] = useState(0);
  const aggregateTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (aggregateTimerRef.current !== null) window.clearTimeout(aggregateTimerRef.current);
    };
  }, []);
  const [groupDetail, setGroupDetail] = useState<GroupDetailState | null>(null);
  const [banner, setBanner] = useState<EntriesBanner | null>(null);
  const [snapshotMissing, setSnapshotMissing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [visibleFilters, setVisibleFiltersState] = useState<FilterConditionKey[]>(() =>
    readStoredKeys(FILTER_PREF_KEY, DEFAULT_VISIBLE_FILTER_KEYS, ALL_FILTER_KEYS)
  );
  const [visibleColumns, setVisibleColumnsState] = useState<EntryColumnKey[]>(() =>
    readStoredKeys(COLUMN_PREF_KEY, DEFAULT_VISIBLE_COLUMN_KEYS, ALL_COLUMN_KEYS)
  );

  const treeQuery = useQuery({
    queryKey: ["entries", "tree"],
    queryFn: () => getEntriesPort().getProductTree(),
    enabled: canRead,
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
      setSelectionByProduct((current) => {
        const next = new Map(current);
        next.set(matched.id, { mode: "include", ids: new Set(entryIds) });
        return next;
      });
      setPage(1);
      setEditingEntryId(null);
    } else {
      setJumpIncludeIds(null);
      setJumpMeta(null);
    }
    lastAppliedJumpRef.current = jumpSignature;
  }, [jumpSignature, treeQuery.data]);

  /** 查询范围产品：树多选优先，否则聚焦的单产品。 */
  const queryProductIds = useMemo(() => {
    const known = new Set(allProducts.map((item) => item.id));
    if (treeSelectedIds.length > 0) {
      return treeSelectedIds.filter((id) => known.has(id));
    }
    return known.has(selectedProductId) ? [selectedProductId] : [];
  }, [allProducts, selectedProductId, treeSelectedIds]);

  const effectiveModuleNames = useMemo(() => {
    if (queryProductIds.length !== 1) return undefined;
    const moduleName = selectedModuleByProduct.get(queryProductIds[0] ?? "");
    return moduleName ? [moduleName] : undefined;
  }, [queryProductIds, selectedModuleByProduct]);

  const effectiveFilter = useMemo<EntryQueryFilter>(() => {
    const filter: EntryQueryFilter = { ...appliedFilter };
    if (effectiveModuleNames) filter.moduleNames = effectiveModuleNames;
    if (jumpIncludeIds?.length && queryProductIds.includes(selectedProductId)) {
      filter.includeIds = jumpIncludeIds;
    }
    return filter;
  }, [appliedFilter, effectiveModuleNames, jumpIncludeIds, queryProductIds, selectedProductId]);

  const listQuery = useQuery({
    queryKey: ["entries", "merged", queryProductIds, effectiveFilter],
    enabled: canRead && queryProductIds.length > 0,
    queryFn: () => getEntriesPort().queryMergedEntries(queryProductIds, effectiveFilter, 1, 100000),
  });

  const allFilteredItems = useMemo(() => listQuery.data?.items ?? [], [listQuery.data]);
  const dirtyCount = listQuery.data?.dirtyCount ?? 0;

  const aggregationQuery = useQuery({
    queryKey: ["entries", "aggregation", selectedProductId],
    enabled: canRead && Boolean(selectedProductId),
    queryFn: () => getEntriesPort().getProductAggregation(selectedProductId),
  });

  useEffect(() => {
    setIsAggregated(Boolean(aggregationQuery.data?.isAggregated));
  }, [aggregationQuery.data]);

  const snapshotQuery = useQuery({
    queryKey: ["entries", "snapshot", selectedProductId],
    enabled: canRead,
    queryFn: () => getEntriesPort().getSnapshot(selectedProductId),
  });

  // 首次进入产品时拉取并创建快照（FR-08）；此前建过快照但当前缺失 ⇒ 进入缺快照门禁（M-6）。
  const ensuredProductsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!canRead || snapshotQuery.isLoading) return;
    if (snapshotQuery.data) {
      ensuredProductsRef.current.add(selectedProductId);
      setSnapshotMissing(false);
      return;
    }
    const seenBefore = getEntriesPort().hasSeenSnapshot?.(selectedProductId) ?? false;
    if (seenBefore || ensuredProductsRef.current.has(selectedProductId)) {
      setSnapshotMissing(true);
      return;
    }
    ensuredProductsRef.current.add(selectedProductId);
    let cancelled = false;
    void getEntriesPort()
      .ensureSnapshot(selectedProductId)
      .then(() => {
        if (!cancelled) {
          setSnapshotMissing(false);
          void queryClient.invalidateQueries({
            queryKey: ["entries", "snapshot", selectedProductId],
          });
        }
      })
      .catch(() => {
        if (!cancelled) setSnapshotMissing(true);
      });
    return () => {
      cancelled = true;
    };
  }, [canRead, queryClient, selectedProductId, snapshotQuery.data, snapshotQuery.isLoading]);

  const items = useMemo(
    () => allFilteredItems.slice((page - 1) * pageSize, page * pageSize),
    [allFilteredItems, page, pageSize]
  );
  const total = allFilteredItems.length;
  const aggregateFields = isAggregated ? FIXED_AGGREGATE_FIELDS : null;
  const allGroups = useMemo(
    () => (isAggregated ? aggregateEntriesByFixedRule(allFilteredItems) : null),
    [isAggregated, allFilteredItems]
  );
  const aggregateGroupCount = allGroups ? allGroups.length : null;
  /** 聚合时视图行数 = 组数；分页按组切。 */
  const pageGroups = useMemo(
    () => (allGroups ? allGroups.slice((page - 1) * pageSize, page * pageSize) : null),
    [allGroups, page, pageSize]
  );
  const displayTotal = allGroups ? allGroups.length : total;
  const pageCount = Math.max(1, Math.ceil(displayTotal / pageSize));

  const selectedEntries = useMemo(() => {
    if (selectionByProduct.size === 0) return [];
    const chosen: EntryRecord[] = [];
    for (const [productId, productSelection] of selectionByProduct) {
      const rows = allFilteredItems.filter((item) => item.productId === productId);
      for (const row of rows) {
        if (isRowSelected(productSelection, row.id)) chosen.push(row);
      }
    }
    return chosen;
  }, [allFilteredItems, selectionByProduct]);

  const selectedGroupCount = useMemo(() => {
    if (!allGroups) return 0;
    let count = 0;
    for (const group of allGroups) {
      if (selectedGroupKeys.has(group.groupKey)) count += 1;
    }
    return count;
  }, [allGroups, selectedGroupKeys]);

  const groupHeaderCheckState: HeaderCheckState = useMemo(() => {
    if (!allGroups || allGroups.length === 0) return "unchecked";
    if (selectedGroupCount === 0) return "unchecked";
    return selectedGroupCount >= allGroups.length ? "checked" : "indeterminate";
  }, [allGroups, selectedGroupCount]);

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const totalsByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of allFilteredItems) {
      map.set(item.productId, (map.get(item.productId) ?? 0) + 1);
    }
    return map;
  }, [allFilteredItems]);

  const selectedCount = useMemo(() => {
    let count = 0;
    for (const [productId, productSelection] of selectionByProduct) {
      count += selectionCount(productSelection, totalsByProduct.get(productId) ?? 0);
    }
    return count;
  }, [selectionByProduct, totalsByProduct]);

  const selectedProductCount = useMemo(
    () =>
      [...selectionByProduct].filter(([productId, productSelection]) => {
        const total = totalsByProduct.get(productId) ?? 0;
        return selectionCount(productSelection, total) > 0;
      }).length,
    [selectionByProduct, totalsByProduct]
  );

  const headerCheckState = useMemo(() => {
    const scoped = queryProductIds.length > 0 ? queryProductIds : [selectedProductId];
    let rowsTotal = 0;
    let rowsSelected = 0;
    for (const productId of scoped) {
      const productSelection = getProductSelectionLocal(selectionByProduct, productId);
      const rows = allFilteredItems.filter((item) => item.productId === productId);
      rowsTotal += rows.length;
      rowsSelected += rows.filter((entry) => isRowSelected(productSelection, entry.id)).length;
    }
    if (rowsTotal === 0) return "unchecked" as const;
    if (rowsSelected === 0) return "unchecked" as const;
    return rowsSelected >= rowsTotal ? ("checked" as const) : ("indeterminate" as const);
  }, [allFilteredItems, queryProductIds, selectedProductId, selectionByProduct]);

  const updateSelection = useCallback((productId: string, next: CrossPageSelection) => {
    setSelectionByProduct((current) => {
      const map = new Map(current);
      if (next.mode === "include" && next.ids.size === 0) {
        map.delete(productId);
      } else {
        map.set(productId, next);
      }
      return map;
    });
  }, []);

  const setVisibleFilters = useCallback((next: FilterConditionKey[]) => {
    setVisibleFiltersState(next);
    writeStoredKeys(FILTER_PREF_KEY, next);
  }, []);
  const setVisibleColumns = useCallback((next: EntryColumnKey[]) => {
    setVisibleColumnsState(next);
    writeStoredKeys(COLUMN_PREF_KEY, next);
  }, []);

  const applyProductScopeReset = useCallback(() => {
    setPage(1);
    setEditingEntryId(null);
    setSelectedGroupKeys(new Set());
    setBanner(null);
    setJumpIncludeIds(null);
    setJumpMeta(null);
  }, []);

  const selectProduct = useCallback(
    (productId: string) => {
      setSelectedProductId(productId);
      setBaseCommitHash(undefined);
      setTargetCommitHash(undefined);
      setTreeSelectedIds([]);
      setSelectedModuleByProduct((current) => {
        const next = new Map(current);
        next.delete(productId);
        return next;
      });
      applyProductScopeReset();
    },
    [applyProductScopeReset]
  );

  const selectModule = useCallback(
    (productId: string, moduleName: string) => {
      setSelectedProductId(productId);
      setBaseCommitHash(undefined);
      setTargetCommitHash(undefined);
      setTreeSelectedIds([]);
      setSelectedModuleByProduct((current) => new Map(current).set(productId, moduleName));
      applyProductScopeReset();
    },
    [applyProductScopeReset]
  );

  /** 产品树多选：只改查询范围，不清空表格行选择（INV-07）。 */
  const toggleTreeProduct = useCallback((productId: string) => {
    setTreeSelectedIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
    setPage(1);
    setEditingEntryId(null);
  }, []);

  const clearTreeProducts = useCallback(() => {
    setTreeSelectedIds([]);
    setPage(1);
  }, []);

  const exitJumpSelection = useCallback(() => {
    setJumpIncludeIds(null);
    setJumpMeta(null);
    updateSelection(selectedProductId, createEmptySelection());
    setPage(1);
    setEditingEntryId(null);
  }, [selectedProductId, updateSelection]);

  const selectAllInScope = useCallback(
    async (checked: boolean) => {
      const byProduct = new Map<string, EntryRecord[]>();
      for (const item of allFilteredItems) {
        byProduct.set(item.productId, [...(byProduct.get(item.productId) ?? []), item]);
      }
      const next = new Map(selectionByProduct);
      for (const [productId, rows] of byProduct) {
        const scopeTotal = rows.length;
        if (checked) {
          next.set(productId, {
            mode: "include",
            ids: new Set(rows.map((row) => row.id)),
          });
        } else if (scopeTotal > 0) {
          next.delete(productId);
        }
      }
      setSelectionByProduct(next);
    },
    [allFilteredItems, selectionByProduct]
  );

  const handleToggleSelectAll = useCallback(() => {
    void selectAllInScope(headerCheckState !== "checked");
  }, [headerCheckState, selectAllInScope]);

  const handleToggleRow = useCallback(
    (entry: EntryRecord) => {
      const current = getProductSelectionLocal(selectionByProduct, entry.productId);
      const totalCount = totalsByProduct.get(entry.productId) ?? 0;
      updateSelection(entry.productId, toggleRowSelection(current, entry.id, totalCount));
    },
    [selectionByProduct, totalsByProduct, updateSelection]
  );

  const handleToggleGroup = useCallback((groupKey: string) => {
    setSelectedGroupKeys((current) => {
      const next = new Set(current);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  }, []);

  const handleToggleSelectAllGroups = useCallback(() => {
    if (!allGroups || allGroups.length === 0) return;
    setSelectedGroupKeys((current) => {
      const allSelected = allGroups.every((group) => current.has(group.groupKey));
      if (allSelected) return new Set();
      return new Set(allGroups.map((group) => group.groupKey));
    });
  }, [allGroups]);

  const clearSelection = useCallback(() => {
    setSelectionByProduct(new Map());
    setSelectedGroupKeys(new Set());
  }, []);

  const computeActionEntries = useCallback(
    (selectedOnly: boolean): EntryRecord[] =>
      selectedOnly ? selectedEntries : [...allFilteredItems],
    [selectedEntries, allFilteredItems]
  );

  const getActionEntries = useCallback(
    async (selectedOnly: boolean): Promise<EntryRecord[]> => computeActionEntries(selectedOnly),
    [computeActionEntries]
  );

  useEffect(() => {
    if (initialOptions.view) {
      setViewMode(initialOptions.view);
    }
  }, [initialOptions.view]);

  const invalidate = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["entries"] });
  }, [queryClient]);

  const saveInlineMutation = useMutation({
    mutationFn: ({ entry, patch }: { entry: EntryRecord; patch: EntryEditablePatch }) =>
      getEntriesPort().updateEntryPatch(entry.productId, entry.id, patch),
    onSuccess: async () => {
      setEditingEntryId(null);
      await invalidate();
      setBanner({ text: "翻译修改已保存（已高亮标记，可在 Git 组提交）。", showSyncLink: false });
    },
    onError: (error) => {
      setBanner({
        text: error instanceof Error ? error.message : "保存失败，请重试。",
        showSyncLink: false,
        tone: "error",
      });
    },
  });

  const saveGroupEditMutation = useMutation({
    mutationFn: async ({
      entries,
      patch,
    }: {
      entries: readonly EntryRecord[];
      patch: EntryEditablePatch;
    }) => {
      const byProduct = new Map<string, EntryBatchPatch[]>();
      for (const entry of entries) {
        const updates = byProduct.get(entry.productId) ?? [];
        updates.push({ entryId: entry.id, patch });
        byProduct.set(entry.productId, updates);
      }
      let count = 0;
      for (const [productId, updates] of byProduct) {
        const updated = await getEntriesPort().updateEntryPatches(productId, updates);
        count += updated.length;
      }
      return count;
    },
    onSuccess: async (count) => {
      await invalidate();
      setBanner({
        text: `聚合组内 ${count} 条词条的翻译已应用（各产品未提交改动已更新）。`,
        showSyncLink: true,
      });
    },
    onError: (error) => {
      setBanner({
        text: error instanceof Error ? error.message : "组内编辑失败，请重试。",
        showSyncLink: false,
        tone: "error",
      });
    },
  });

  const saveBatchEditsMutation = useMutation({
    mutationFn: async (operations: readonly EntryBatchEditOperation[]) => {
      const byProduct = new Map<string, EntryBatchPatch[]>();
      for (const operation of operations) {
        for (const entry of operation.entries) {
          const updates = byProduct.get(entry.productId) ?? [];
          updates.push({
            entryId: entry.id,
            patch: { translations: operation.translations },
          });
          byProduct.set(entry.productId, updates);
        }
      }
      let count = 0;
      for (const [productId, updates] of byProduct) {
        const updated = await getEntriesPort().updateEntryPatches(productId, updates);
        count += updated.length;
      }
      return count;
    },
    onSuccess: async (count) => {
      await invalidate();
      setBanner({
        text: `批量编辑已保存，共更新 ${count} 条词条（各产品未提交改动已更新）。`,
        showSyncLink: true,
      });
    },
    onError: (error) => {
      setBanner({
        text: error instanceof Error ? error.message : "批量保存失败，请重试。",
        showSyncLink: false,
        tone: "error",
      });
    },
  });

  const preTranslatePreviewMutation = useMutation({
    mutationFn: async (config: PreTranslateConfig) => {
      if (!canEdit) {
        throw new Error("无 entries:edit 权限，不能执行预翻译写入。");
      }
      const targetEntries =
        preTranslateTarget?.mode === "single"
          ? [preTranslateTarget.entry]
          : selectedCount > 0
            ? await getActionEntries(true)
            : await getActionEntries(false);
      const productIds = [...new Set(targetEntries.map((entry) => entry.productId))];
      const entryIds = targetEntries.map((entry) => entry.id);
      if (productIds.length === 0) {
        throw new Error("当前范围内没有可预翻译的词条。");
      }
      const outcome = await getEntriesPort().preTranslate({
        productIds,
        entryIds: selectedCount > 0 || preTranslateTarget?.mode === "single" ? entryIds : [],
        languages: config.languages,
        config,
        strategy: config.strategy,
        status: canReview ? config.status : "pending_review",
        dryRun: true,
      });
      return { config, outcome, scopeCount: targetEntries.length };
    },
    onSuccess: async (result) => {
      await invalidate();
      setPreTranslateConflicts(result.outcome.conflictItems ?? []);
      setPreTranslateKeptBlank(result.outcome.keptBlankCount ?? 0);
      setPreTranslateStage("preview");
    },
    onError: (error) => {
      setBanner({
        text: error instanceof Error ? error.message : "预翻译预览失败，请重试。",
        showSyncLink: false,
        tone: "error",
      });
    },
  });

  const preTranslateApplyMutation = useMutation({
    mutationFn: async ({
      config,
      resolutions,
    }: {
      config: PreTranslateConfig;
      resolutions: readonly ConflictResolution[];
    }) => {
      if (!canEdit) {
        throw new Error("无 entries:edit 权限，不能执行预翻译写入。");
      }
      const targetEntries =
        preTranslateTarget?.mode === "single"
          ? [preTranslateTarget.entry]
          : selectedCount > 0
            ? await getActionEntries(true)
            : await getActionEntries(false);
      const productIds = [...new Set(targetEntries.map((entry) => entry.productId))];
      const entryIds =
        selectedCount > 0 || preTranslateTarget?.mode === "single"
          ? targetEntries.map((entry) => entry.id)
          : [];
      const outcome = await getEntriesPort().preTranslate({
        productIds,
        entryIds,
        languages: config.languages,
        config,
        strategy: config.strategy,
        status: canReview ? config.status : "pending_review",
      });
      if (resolutions.length > 0) {
        for (const resolution of resolutions) {
          const value =
            resolution.choice === "self"
              ? preTranslateConflicts.find(
                  (item) =>
                    item.productId === resolution.productId &&
                    item.entryId === resolution.entryId &&
                    item.language === resolution.language
                )?.selfTranslation
              : preTranslateConflicts.find(
                  (item) =>
                    item.productId === resolution.productId &&
                    item.entryId === resolution.entryId &&
                    item.language === resolution.language
                )?.sourceTranslation;
          if (value?.trim()) {
            await getEntriesPort().updateEntryPatch(resolution.productId, resolution.entryId, {
              translations: { [resolution.language]: value },
            });
          }
        }
      }
      return { outcome, resolved: resolutions.length };
    },
    onSuccess: async (result) => {
      setPreTranslateTarget(null);
      setPreTranslateStage("form");
      setPreTranslateConflicts([]);
      setPreTranslateKeptBlank(0);
      await invalidate();
      setBanner({
        text: `已执行预翻译：自动写入 ${result.outcome.updatedCount} 条，冲突处理 ${result.resolved} 条。`,
        showSyncLink: true,
        tone: "success",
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
      status: ReviewStatus;
    }) => {
      const selected = await getActionEntries(true);
      if (selected.length === 0) {
        throw new Error("请先勾选要审核的词条。");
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
      await invalidate();
      setBanner({
        text:
          result.conflicts.length > 0
            ? `${result.conflicts.length} 条词条审核通过失败（术语冲突），状态仍为「待审核」。`
            : "审核状态已更新。",
        showSyncLink: false,
        tone: result.conflicts.length > 0 ? "error" : "success",
        conflictIds: result.conflicts.map((item) => item.conflictId),
        conflictProductIds: [...new Set(result.conflicts.map((item) => item.productId))],
      });
    },
    onError: (error) => {
      setBanner({
        text: error instanceof Error ? error.message : "审核失败，请重试。",
        showSyncLink: false,
        tone: "error",
      });
    },
  });

  const importPreviewMutation = useMutation({
    mutationFn: async ({ content, fileName }: { content: string; fileName?: string }) =>
      getEntriesPort().previewAutoImport(content, fileName),
  });

  const importApplyMutation = useMutation({
    mutationFn: async (rows: readonly ImportPreviewRow[]) => {
      return getEntriesPort().importTranslations(rows);
    },
    onSuccess: async (result) => {
      setImportModalOpen(false);
      await invalidate();
      setBanner({
        text: `导入完成：写入 ${result.appliedCount} 行，失败 ${result.failedRows.length} 行。`,
        showSyncLink: true,
        tone: result.failedRows.length > 0 ? "error" : "success",
      });
    },
    onError: (error) => {
      setBanner({
        text: error instanceof Error ? error.message : "导入失败，请重试。",
        showSyncLink: false,
        tone: "error",
      });
    },
  });

  const refreshSnapshot = useCallback(async () => {
    setRefreshing(true);
    try {
      const port = getEntriesPort();
      const existing = await port.getSnapshot(selectedProductId);
      if (existing) {
        const result = await port.rebaselineSnapshot(selectedProductId);
        setSnapshotMissing(false);
        await invalidate();
        setBanner({
          text: `已拉取并更新快照：本地修改 ${result.dirtyCount} 条。`,
          showSyncLink: result.dirtyCount > 0,
          tone: "success",
        });
      } else {
        await port.ensureSnapshot(selectedProductId);
        setSnapshotMissing(false);
        await invalidate();
      }
    } finally {
      setRefreshing(false);
    }
  }, [invalidate, selectedProductId]);

  const rebaseline = useCallback(async () => {
    setRefreshing(true);
    try {
      const result = await getEntriesPort().rebaselineSnapshot(selectedProductId);
      setSnapshotMissing(false);
      await invalidate();
      setBanner({
        text: `重新拉取完成并已做全量 hash 比较：发现待提交本地修改 ${result.dirtyCount} 条。`,
        showSyncLink: result.dirtyCount > 0,
        tone: "success",
      });
    } finally {
      setRefreshing(false);
    }
  }, [invalidate, selectedProductId]);

  const openPreTranslate = useCallback((target: PreTranslateTarget) => {
    setPreTranslateTarget(target);
    setPreTranslateStage("form");
    setPreTranslateConflicts([]);
    setPreTranslateKeptBlank(0);
  }, []);

  const closePreTranslate = useCallback(() => {
    setPreTranslateTarget(null);
    setPreTranslateStage("form");
    setPreTranslateConflicts([]);
  }, []);

  const runSimilarity = useCallback(
    (overrideElapsedMs?: number) => {
      const startedAt = performance.now();
      const base = {
        threshold: configView.searchRecommend.threshold,
        topK: configView.searchRecommend.topK,
        indexState: configView.searchRecommend.indexState,
        timeoutMs: configView.searchRecommend.timeoutMs,
      };
      const corpus = allFilteredItems.slice(0, 200).map((entry) => ({
        term: entry.entry,
        translation: entry.translations.english || entry.entry,
        entryId: entry.id,
      }));
      const elapsed = overrideElapsedMs ?? performance.now() - startedAt;
      const outcome = querySimilarity(corpus, {
        ...base,
        query: similarityQuery,
        simulatedElapsedMs: elapsed > base.timeoutMs ? base.timeoutMs + 1 : elapsed,
      });
      setSimilarityOutcome(outcome);
      return outcome;
    },
    [allFilteredItems, configView.searchRecommend, similarityQuery]
  );

  const applySearch = useCallback(() => {
    setAppliedFilter({ ...draftFilter, similarQuery: false });
    setPage(1);
    setEditingEntryId(null);
    setSelectedGroupKeys(new Set());
  }, [draftFilter]);

  const applySimilarSearch = useCallback(() => {
    const nextDraft = { ...draftFilter, similarQuery: true };
    setDraftFilter(nextDraft);
    setAppliedFilter(nextDraft);
    setPage(1);
    setEditingEntryId(null);
    setSelectedGroupKeys(new Set());
  }, [draftFilter]);

  const resetSearch = useCallback(() => {
    setDraftFilter({});
    setAppliedFilter({});
    setPage(1);
    setEditingEntryId(null);
    setSelectedGroupKeys(new Set());
  }, []);

  const selectedProduct = useMemo(
    () => findProductNode(treeQuery.data ?? [], selectedProductId),
    [treeQuery.data, selectedProductId]
  );
  const selectedModuleName = selectedModuleByProduct.get(selectedProductId) ?? null;

  const allProductConflictsQuery = useQuery({
    queryKey: ["entries", "conflicts-all", selectedProductId],
    enabled: canRead,
    queryFn: () => getEntriesPort().getConflictGroups(selectedProductId),
  });

  const conflictGroups = useMemo(() => {
    const all = allProductConflictsQuery.data ?? [];
    if (!selectedModuleName) return all;
    return all.filter((group) => group.moduleName === selectedModuleName);
  }, [allProductConflictsQuery.data, selectedModuleName]);

  const gitVersionDiffQuery = useQuery({
    queryKey: [
      "entries",
      "git-version-diff",
      selectedProductId,
      baseCommitHash,
      targetCommitHash,
      selectedModuleName,
    ],
    enabled: canRead && viewMode === "history",
    queryFn: () =>
      getEntriesPort().getGitVersionDiff(
        selectedProductId,
        baseCommitHash,
        targetCommitHash,
        selectedModuleName ?? undefined
      ),
  });

  const pendingCommitQuery = useQuery({
    queryKey: ["entries", "pending-commit", selectedProductId],
    enabled: canRead && commitModalOpen,
    queryFn: () => getEntriesPort().getPendingCommitChanges(selectedProductId),
  });

  const modifiedCount = useMemo(
    () => allFilteredItems.filter((item) => item.isModified || item.isDirty).length,
    [allFilteredItems]
  );

  const conflictCount = useMemo(
    () =>
      (allProductConflictsQuery.data ?? []).reduce((sum, group) => sum + group.unresolvedCount, 0),
    [allProductConflictsQuery.data]
  );

  const isGitBound = selectedProduct?.isGitBound ?? true;

  const gitSyncStateQuery = useQuery({
    queryKey: ["entries", "git-sync-state", selectedProductId],
    enabled: canRead,
    queryFn: () => getEntriesPort().getGitSyncState(selectedProductId),
  });

  const aheadCount = gitSyncStateQuery.data?.aheadCount ?? 0;
  const behindCount = gitSyncStateQuery.data?.behindCount ?? 0;
  const hasLocalChanges =
    (gitSyncStateQuery.data?.modifiedCount ?? modifiedCount) > 0 || dirtyCount > 0;

  const createDirectoryMutation = useMutation({
    mutationFn: ({ parentId, name }: { parentId: string; name: string }) =>
      getEntriesPort().createDirectoryNode(parentId, name),
    onSuccess: async (_tree, vars) => {
      await invalidate();
      setBanner({ text: `已创建目录「${vars.name}」。`, showSyncLink: false });
    },
  });

  const createProductMutation = useMutation({
    mutationFn: ({
      parentId,
      name,
      isGitBound: bound,
      meta,
    }: {
      parentId: string;
      name: string;
      isGitBound: boolean;
      meta?: Parameters<ReturnType<typeof getEntriesPort>["createProductNode"]>[3];
    }) => getEntriesPort().createProductNode(parentId, name, bound, meta),
    onSuccess: async (res, vars) => {
      await invalidate();
      setSelectedProductId(res.createdProductId);
      setTreeSelectedIds([]);
      setBanner({
        text: `已创建产品「${vars.name}」（${vars.isGitBound ? "已绑定 Git" : "未绑定 Git"}）。`,
        showSyncLink: false,
      });
    },
  });

  const editTreeNodeMutation = useMutation({
    mutationFn: ({
      nodeId,
      name,
      isGitBound: bound,
      meta,
    }: {
      nodeId: string;
      name: string;
      isGitBound?: boolean;
      meta?: Parameters<ReturnType<typeof getEntriesPort>["createProductNode"]>[3];
    }) => getEntriesPort().editTreeNode(nodeId, { name, isGitBound: bound, ...meta }),
    onSuccess: async (_tree, vars) => {
      await invalidate();
      setBanner({ text: `已更新节点「${vars.name}」。`, showSyncLink: false });
    },
  });

  const pullGitMutation = useMutation({
    mutationFn: () => getEntriesPort().pullFromGit(selectedProductId),
    onSuccess: async (res) => {
      await invalidate();
      setBanner({ text: res.message, showSyncLink: false });
    },
    onError: (err) => {
      setBanner({
        text: err instanceof Error ? err.message : "拉取失败",
        showSyncLink: false,
        tone: "error",
      });
    },
  });

  const commitGitMutation = useMutation({
    mutationFn: (message: string) =>
      getEntriesPort().commitToGit(
        selectedProductId,
        message,
        user?.displayName || user?.username || "当前用户"
      ),
    onSuccess: async (commit) => {
      await invalidate();
      setBanner({
        text: `已提交本地修改（${commit.shortHash}：${commit.message}）。`,
        showSyncLink: false,
      });
    },
    onError: (err) => {
      setBanner({
        text: err instanceof Error ? err.message : "提交失败",
        showSyncLink: false,
        tone: "error",
      });
    },
  });

  const pushGitMutation = useMutation({
    mutationFn: () => getEntriesPort().pushToGit(selectedProductId),
    onSuccess: async (res) => {
      await invalidate();
      setBanner({ text: res.message, showSyncLink: false });
    },
    onError: (err) => {
      setBanner({
        text: err instanceof Error ? err.message : "推送失败",
        showSyncLink: false,
        tone: "error",
      });
    },
  });

  const syncGitMutation = useMutation({
    mutationFn: () => getEntriesPort().syncWithGit(selectedProductId),
    onSuccess: async (res) => {
      await invalidate();
      setBanner({
        text: res.message,
        showSyncLink: false,
        tone: res.hasConflicts ? "error" : "success",
      });
    },
    onError: (err) => {
      setBanner({
        text: err instanceof Error ? err.message : "同步失败",
        showSyncLink: false,
        tone: "error",
      });
    },
  });

  const resolveConflictItemMutation = useMutation({
    mutationFn: ({
      fileId,
      entryId,
      lang,
      resolution,
    }: {
      fileId: string;
      entryId: string;
      lang: string;
      resolution: Exclude<SharedConflictResolution, "unresolved">;
    }) =>
      getEntriesPort().resolveConflictItem(selectedProductId, fileId, entryId, lang, resolution),
    onSuccess: async () => {
      await invalidate();
    },
  });

  const resolveConflictFileMutation = useMutation({
    mutationFn: ({
      fileId,
      resolution,
    }: {
      fileId: string;
      resolution: Exclude<SharedConflictResolution, "unresolved">;
    }) => getEntriesPort().resolveConflictFile(selectedProductId, fileId, resolution),
    onSuccess: async () => {
      await invalidate();
    },
  });

  const resolveConflictItemsMutation = useMutation({
    mutationFn: ({
      targets,
      resolution,
    }: {
      targets: readonly { fileId: string; entryId: string; lang: string }[];
      resolution: Exclude<SharedConflictResolution, "unresolved">;
    }) => getEntriesPort().resolveConflictItems(selectedProductId, targets, resolution),
    onSuccess: async () => {
      await invalidate();
    },
  });

  const preTranslateScopeEntries = useMemo<EntryRecord[]>(() => {
    if (!preTranslateTarget) return [];
    if (preTranslateTarget.mode === "single") return [preTranslateTarget.entry];
    return selectedCount > 0 ? computeActionEntries(true) : computeActionEntries(false);
  }, [preTranslateTarget, selectedCount, computeActionEntries]);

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
    canRead,
    canEdit,
    canReview,
    configView,
    blankPolicyDisabled,
    tree: treeQuery.data ?? [],
    loadingTree: treeQuery.isLoading,
    selectedProductId,
    selectedProduct,
    selectedModuleName,
    selectedProductIds: queryProductIds,
    treeSelectedIds,
    toggleTreeProduct,
    clearTreeProducts,
    selectProduct,
    selectModule,
    jumpIncludeIds,
    isJumpSelectionActive: Boolean(jumpIncludeIds?.length),
    jumpMeta,
    exitJumpSelection,
    draftFilter,
    setDraftFilter,
    appliedFilter,
    applySearch,
    applySimilarSearch,
    resetSearch,
    viewMode,
    setViewMode,
    treeModalState,
    setTreeModalState,
    commitModalOpen,
    setCommitModalOpen,
    commitValidation: pendingCommitQuery.data ?? null,
    loadingCommitValidation: pendingCommitQuery.isLoading || pendingCommitQuery.isFetching,
    baseCommitHash,
    setBaseCommitHash,
    targetCommitHash,
    setTargetCommitHash,
    isGitBound,
    modifiedCount,
    hasLocalChanges,
    aheadCount,
    behindCount,
    conflictCount,
    conflictGroups,
    loadingConflicts: allProductConflictsQuery.isLoading,
    gitVersionDiff: gitVersionDiffQuery.data ?? null,
    loadingGitVersionDiff: gitVersionDiffQuery.isLoading,
    allProducts,
    allFilteredItems,
    createDirectory: (parentId: string, name: string) =>
      createDirectoryMutation.mutateAsync({ parentId, name }).then(() => undefined),
    createProduct: (
      parentId: string,
      name: string,
      bound: boolean,
      meta?: Parameters<ReturnType<typeof getEntriesPort>["createProductNode"]>[3]
    ) =>
      createProductMutation
        .mutateAsync({ parentId, name, isGitBound: bound, meta })
        .then(() => undefined),
    editTreeNode: (
      nodeId: string,
      name: string,
      bound?: boolean,
      meta?: Parameters<ReturnType<typeof getEntriesPort>["createProductNode"]>[3]
    ) =>
      editTreeNodeMutation
        .mutateAsync({ nodeId, name, isGitBound: bound, meta })
        .then(() => undefined),
    submittingTreeNode:
      createDirectoryMutation.isPending ||
      createProductMutation.isPending ||
      editTreeNodeMutation.isPending,
    pullGit: () => pullGitMutation.mutateAsync(),
    commitGit: (message: string) => commitGitMutation.mutateAsync(message).then(() => undefined),
    pushGit: () => pushGitMutation.mutateAsync(),
    syncGit: () => syncGitMutation.mutateAsync(),
    gitBusy:
      pullGitMutation.isPending ||
      commitGitMutation.isPending ||
      pushGitMutation.isPending ||
      syncGitMutation.isPending,
    resolveConflictItem: (
      fileId: string,
      entryId: string,
      lang: string,
      resolution: Exclude<SharedConflictResolution, "unresolved">
    ) => resolveConflictItemMutation.mutateAsync({ fileId, entryId, lang, resolution }),
    resolveConflictFile: (
      fileId: string,
      resolution: Exclude<SharedConflictResolution, "unresolved">
    ) => resolveConflictFileMutation.mutateAsync({ fileId, resolution }),
    resolveConflictItems: (
      targets: readonly { fileId: string; entryId: string; lang: string }[],
      resolution: Exclude<SharedConflictResolution, "unresolved">
    ) => resolveConflictItemsMutation.mutateAsync({ targets, resolution }),
    resolvingConflict:
      resolveConflictItemMutation.isPending ||
      resolveConflictFileMutation.isPending ||
      resolveConflictItemsMutation.isPending,
    page,
    pageSize,
    changePage: (next: number) => setPage(Math.max(1, next)),
    changePageSize: (next: number) => {
      setPageSize(next);
      setPage(1);
    },
    items,
    total,
    displayTotal,
    pageGroups,
    allGroups,
    aggregateGroupCount,
    dirtyCount,
    loadingEntries: listQuery.isLoading,
    selection: selectionByProduct as ReadonlyMap<string, CrossPageSelection>,
    selectedCount,
    selectedProductCount,
    selectedEntries,
    selectedGroupKeys,
    selectedGroupCount,
    groupHeaderCheckState,
    headerCheckState,
    handleToggleSelectAll,
    handleToggleRow,
    handleToggleGroup,
    handleToggleSelectAllGroups,
    clearSelection,
    visibleFilters,
    setVisibleFilters,
    visibleColumns,
    setVisibleColumns,
    editingEntryId,
    setEditingEntryId,
    saveInlineEdit: (entry: EntryRecord, patch: EntryEditablePatch) =>
      saveInlineMutation.mutateAsync({ entry, patch }),
    savingInline: saveInlineMutation.isPending,
    saveGroupEdit: (entries: readonly EntryRecord[], patch: EntryEditablePatch) =>
      saveGroupEditMutation.mutateAsync({ entries, patch }),
    saveBatchEdits: (operations: readonly EntryBatchEditOperation[]) =>
      saveBatchEditsMutation.mutateAsync(operations),
    savingBatch: saveBatchEditsMutation.isPending,
    preTranslateTarget,
    openPreTranslate,
    closePreTranslate,
    preTranslateStage,
    preTranslateConflicts,
    preTranslateKeptBlank,
    preTranslateScopeEntries,
    previewPreTranslate: (config: PreTranslateConfig) =>
      preTranslatePreviewMutation.mutateAsync(config),
    applyPreTranslate: (config: PreTranslateConfig, resolutions: readonly ConflictResolution[]) =>
      preTranslateApplyMutation.mutateAsync({ config, resolutions }),
    submittingPreTranslate:
      preTranslatePreviewMutation.isPending || preTranslateApplyMutation.isPending,
    reviewModalOpen,
    setReviewModalOpen,
    submitReview: (language: EntryLanguageCode, status: ReviewStatus) =>
      reviewMutation.mutateAsync({ language, status }),
    submittingReview: reviewMutation.isPending,
    exportModalOpen,
    setExportModalOpen,
    importModalOpen,
    setImportModalOpen,
    previewAutoImport: (content: string, fileName?: string) =>
      importPreviewMutation.mutateAsync({ content, fileName }),
    applyImport: (rows: readonly ImportPreviewRow[]) => importApplyMutation.mutateAsync(rows),
    isAggregated,
    aggregateFields,
    aggregateBusy,
    aggregateImpactKey,
    toggleAggregate: () => {
      if (aggregateBusy) return;
      const nextAggregated = !isAggregated;
      setSelectedGroupKeys(new Set());
      setAggregateBusy(true);
      void getEntriesPort().setProductAggregation(selectedProductId, nextAggregated);
      if (aggregateTimerRef.current !== null) window.clearTimeout(aggregateTimerRef.current);
      aggregateTimerRef.current = window.setTimeout(() => {
        setIsAggregated(nextAggregated);
        setAggregateBusy(false);
        setAggregateImpactKey((key) => key + 1);
        void queryClient.invalidateQueries({
          queryKey: ["entries", "aggregation", selectedProductId],
        });
        aggregateTimerRef.current = null;
      }, readAggregateSwitchDelayMs());
    },
    groupDetail,
    setGroupDetail,
    similarityOpen,
    setSimilarityOpen,
    similarityQuery,
    setSimilarityQuery,
    similarityOutcome,
    runSimilarity,
    getSelectedEntries: () => getActionEntries(true),
    snapshotMissing,
    refreshSnapshot,
    rebaseline,
    refreshing,
    banner,
    setBanner,
    actionScope,
  };
}

function getProductSelectionLocal(
  map: ReadonlyMap<string, CrossPageSelection>,
  productId: string
): CrossPageSelection {
  return map.get(productId) ?? createEmptySelection();
}
