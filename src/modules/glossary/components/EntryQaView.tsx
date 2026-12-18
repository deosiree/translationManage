import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, ChevronDown, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  type CrossPageSelection,
  createEmptySelection,
  deselectSelectedIds,
  getHeaderCheckState,
  getSelectedCount,
  isRowSelected,
  toggleRowSelection,
  toggleSelectAll,
} from "@/shared/selection/crossPageSelection";
import { getGlossaryPort } from "../adapters";
import {
  ARCHIVED_PRODUCT_IDS,
  computeWordDiff,
  GLOSSARY_ARCHIVED_TOOLTIP,
  GLOSSARY_QA_LANGUAGES,
} from "../domain/constants";
import type {
  EntryConflictFilter,
  GlossaryProductOption,
  GlossaryQaLanguage,
  GlossaryQaTab,
  GroupedEntryConflictItem,
} from "../domain/types";
import { OrphanCleanupView } from "./OrphanCleanupView";
import { QaScopePickerModal } from "./QaScopePickerModal";
import { QaVariantDetailModal } from "./QaVariantDetailModal";
import { SimilarityCheckView } from "./SimilarityCheckView";

interface EntryQaViewProps {
  productOptions: readonly GlossaryProductOption[];
  userDepartment: string;
  canSwitchScope: boolean;
  initialSelectedIds?: string[];
  initialProductIds?: string[];
  initialOnlySelected?: boolean;
  onMutated: () => Promise<void>;
}

export function EntryQaView({
  userDepartment,
  canSwitchScope,
  initialSelectedIds = [],
  initialProductIds = [],
  initialOnlySelected = false,
  onMutated,
}: EntryQaViewProps) {
  const [qaTab, setQaTab] = useState<GlossaryQaTab>("conflicts");
  const [productId, setProductId] = useState(initialProductIds[0] ?? "prod-develop");
  const [productPicking, setProductPicking] = useState(initialProductIds.length === 0);
  const [scopeProductIds, setScopeProductIds] = useState<string[]>(initialProductIds);
  const [scopeModuleIds, setScopeModuleIds] = useState<string[]>([]);
  const [scopeModalOpen, setScopeModalOpen] = useState(false);
  const [onlySelected, setOnlySelected] = useState(initialOnlySelected);
  const [detailRows, setDetailRows] = useState<import("../domain/types").EntryConflictItem[]>([]);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set());
  const [language, setLanguage] = useState<GlossaryQaLanguage>("english");
  const [view, setView] = useState<"pending" | "exempt">("pending");
  const [draftKeyword, setDraftKeyword] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [selection, setSelection] = useState<CrossPageSelection>(() => ({
    mode: "include",
    ids: new Set(initialSelectedIds),
  }));
  const [notice, setNotice] = useState<string | null>(null);
  const [tweakItem, setTweakItem] = useState<GroupedEntryConflictItem | null>(null);
  const [tweakText, setTweakText] = useState("");
  const initialSelectionKey = initialSelectedIds.join("\u0000");
  const initialProductKey = initialProductIds.join("\u0000");

  useEffect(() => {
    if (initialSelectionKey) {
      setSelection({ mode: "include", ids: new Set(initialSelectionKey.split("\u0000")) });
      setOnlySelected(initialOnlySelected);
    }
    if (initialProductKey) {
      const productIds = initialProductKey.split("\u0000");
      setProductId(productIds[0] ?? "prod-develop");
      setScopeProductIds(productIds);
      setPage(1);
    }
  }, [initialSelectionKey, initialProductKey, initialOnlySelected]);

  const appliedFilter: EntryConflictFilter = useMemo(
    () => ({
      productId,
      productIds: scopeProductIds.length ? scopeProductIds : undefined,
      moduleIds: scopeModuleIds.length ? scopeModuleIds : undefined,
      selectedIds:
        onlySelected && selection.mode === "include" ? Array.from(selection.ids) : undefined,
      excludedIds:
        onlySelected && selection.mode === "exclude"
          ? Array.from(selection.excludedIds)
          : undefined,
      language,
      keyword: appliedKeyword,
      view,
    }),
    [
      productId,
      scopeProductIds,
      scopeModuleIds,
      onlySelected,
      selection,
      language,
      appliedKeyword,
      view,
    ]
  );

  const qaQuery = useQuery({
    queryKey: ["glossary", "entry-qa", appliedFilter, page, pageSize],
    enabled: !productPicking && scopeProductIds.length > 0,
    placeholderData: keepPreviousData,
    queryFn: () =>
      getGlossaryPort().queryEntryConflicts({
        filter: appliedFilter,
        page,
        pageSize,
      }),
  });

  const data = qaQuery.data;
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pendingCount = data?.pendingCount ?? 0;
  const exemptCount = data?.exemptCount ?? 0;
  const weeklyAutoResolved = data?.weeklyAutoResolvedCount ?? 0;
  const syncedCount = data?.syncedToEntriesCount ?? 0;
  const hasArchivedProduct = scopeProductIds.some((id) => ARCHIVED_PRODUCT_IDS.has(id));
  const selectedCount = onlySelected ? total : getSelectedCount(selection, total);
  const headerState = onlySelected
    ? total > 0
      ? "checked"
      : "unchecked"
    : getHeaderCheckState(selection, total);
  const entityGroups = useMemo(() => {
    const grouped = new Map<string, GroupedEntryConflictItem[]>();
    for (const item of items) {
      const rows = grouped.get(item.groupKey) ?? [];
      rows.push(item);
      grouped.set(item.groupKey, rows);
    }
    return Array.from(grouped, ([key, rows]) => {
      const variants = new Map<string, GroupedEntryConflictItem[]>();
      for (const row of rows) {
        const aggregate = variants.get(row.productTranslate) ?? [];
        aggregate.push(row);
        variants.set(row.productTranslate, aggregate);
      }
      return {
        key,
        rows,
        variants: Array.from(variants, ([translation, aggregate]) => ({
          translation,
          rows: aggregate,
        })),
      };
    });
  }, [items]);

  const headerRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (headerRef.current) {
      headerRef.current.indeterminate = headerState === "indeterminate";
    }
  }, [headerState]);

  const alignMutation = useMutation({
    mutationFn: (overrideSelection?: CrossPageSelection) =>
      getGlossaryPort().alignEntryConflictsToStandard(
        overrideSelection ?? selection,
        appliedFilter
      ),
    onSuccess: async (res) => {
      setSelection(createEmptySelection());
      await onMutated();
      setNotice(`已将 ${res.affectedCount} 条冲突对齐术语库并自动消警，同步回流至词条管理待提交。`);
    },
  });

  const updateStdMutation = useMutation({
    mutationFn: (overrideSelection?: CrossPageSelection) =>
      getGlossaryPort().updateStandardFromEntryConflicts(
        overrideSelection ?? selection,
        appliedFilter
      ),
    onSuccess: async (res) => {
      setSelection(createEmptySelection());
      await onMutated();
      setNotice(`已用产品翻译刷新 ${res.affectedCount} 条术语库标准并自动消警。`);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (overrideSelection?: CrossPageSelection) =>
      getGlossaryPort().rejectEntryConflicts(overrideSelection ?? selection, appliedFilter),
    onSuccess: async (res) => {
      setSelection(createEmptySelection());
      await onMutated();
      setNotice(`已将 ${res.affectedCount} 条标为「审核不通过」（仍保留在待消警列表）。`);
    },
  });

  const exemptMutation = useMutation({
    mutationFn: ({
      exempt,
      overrideSelection,
    }: {
      exempt: boolean;
      overrideSelection?: CrossPageSelection;
    }) =>
      getGlossaryPort().exemptEntryConflicts(overrideSelection ?? selection, appliedFilter, exempt),
    onSuccess: async (res, vars) => {
      setSelection(createEmptySelection());
      await onMutated();
      setNotice(
        vars.exempt
          ? `已将 ${res.affectedCount} 条设为已豁免（记录特例但不报错）。`
          : `已取消 ${res.affectedCount} 条的豁免状态并恢复待消警。`
      );
    },
  });

  const tweakMutation = useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) =>
      getGlossaryPort().tweakEntryConflict(id, text),
    onSuccess: async () => {
      setTweakItem(null);
      setSelection(createEmptySelection());
      await onMutated();
      setNotice("已修改并同步两端翻译，该冲突已自动消警并回流至词条管理。");
    },
  });

  const totalPages = Math.max(1, Math.ceil((data?.groupTotal ?? 0) / pageSize));
  const currentPage = data?.page ?? page;
  const anyBusy =
    alignMutation.isPending ||
    updateStdMutation.isPending ||
    rejectMutation.isPending ||
    exemptMutation.isPending ||
    tweakMutation.isPending;

  async function toggleHeaderSelection() {
    if (!onlySelected) {
      setSelection((current) => toggleSelectAll(current, total));
      return;
    }

    const selectedPage = await getGlossaryPort().queryEntryConflicts({
      filter: appliedFilter,
      page: 1,
      pageSize: Math.max(1, total),
    });
    setSelection((current) =>
      deselectSelectedIds(
        current,
        selectedPage.items.map((item) => item.id)
      )
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden">
      <div
        role="tablist"
        aria-label="完整词条术语质检子视图"
        className="flex shrink-0 border-b border-slate-200 bg-white rounded-t-xl px-4"
      >
        {(
          [
            ["conflicts", "异译冲突"],
            ["similarity", "聚类查重"],
            ["orphan", "空挂清理"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={qaTab === key}
            onClick={() => setQaTab(key)}
            className={`px-4 py-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
              qaTab === key
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {qaTab === "similarity" ? (
        <SimilarityCheckView
          objectKind="entry"
          userDepartment={userDepartment}
          canSwitchScope={canSwitchScope}
        />
      ) : qaTab === "orphan" ? (
        <OrphanCleanupView userDepartment={userDepartment} canSwitchScope={canSwitchScope} />
      ) : (
        <>
          {productPicking ? (
            <div className="relative min-h-0 flex-1">
              <QaScopePickerModal
                open
                onClose={() => setProductPicking(false)}
                onConfirm={(products, modules) => {
                  setScopeProductIds(products);
                  setScopeModuleIds(modules);
                  setProductId(products[0] ?? productId);
                  setProductPicking(false);
                  setPage(1);
                  setSelection(createEmptySelection());
                }}
              />
            </div>
          ) : (
            <>
              <div className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden">
                {notice && (
                  <div
                    role="status"
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800 flex items-center justify-between gap-2"
                  >
                    <span>{notice}</span>
                    <button
                      type="button"
                      aria-label="关闭提示"
                      onClick={() => setNotice(null)}
                      className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex min-h-0 flex-1 flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setScopeModalOpen(true)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        选择质检产品（{scopeProductIds.length}）
                      </button>

                      <label className="flex items-center gap-1.5 text-xs text-slate-600">
                        <span>语种</span>
                        <select
                          aria-label="质检语种"
                          value={language}
                          onChange={(e) => {
                            setLanguage(e.target.value as GlossaryQaLanguage);
                            setPage(1);
                            setSelection(createEmptySelection());
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          {GLOSSARY_QA_LANGUAGES.map((lang) => (
                            <option key={lang.value} value={lang.value}>
                              {lang.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex items-center gap-1.5 text-xs text-slate-600">
                        <span>关键字</span>
                        <input
                          type="search"
                          aria-label="搜索冲突词条或翻译"
                          placeholder="搜索词条、Comment 或翻译..."
                          value={draftKeyword}
                          onChange={(e) => setDraftKeyword(e.target.value)}
                          className="w-52 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedKeyword(draftKeyword);
                          setPage(1);
                          setSelection(createEmptySelection());
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                      >
                        <Search className="h-3.5 w-3.5" />
                        <span>查询</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftKeyword("");
                          setAppliedKeyword("");
                          setPage(1);
                          setSelection(createEmptySelection());
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>重置</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        本周自动消警：{weeklyAutoResolved}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <fieldset className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                        <legend className="sr-only">消警视图切换</legend>
                        <button
                          type="button"
                          onClick={() => {
                            setView("pending");
                            setPage(1);
                            setSelection(createEmptySelection());
                          }}
                          className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                            view === "pending" ? "bg-slate-900 text-white" : "text-slate-600"
                          }`}
                        >
                          待消警（{pendingCount}）
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setView("exempt");
                            setPage(1);
                            setSelection(createEmptySelection());
                          }}
                          className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                            view === "exempt" ? "bg-slate-900 text-white" : "text-slate-600"
                          }`}
                        >
                          已豁免（{exemptCount}）
                        </button>
                      </fieldset>

                      <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={onlySelected}
                          onChange={(event) => {
                            setOnlySelected(event.target.checked);
                            setPage(1);
                          }}
                        />
                        仅显示已选
                      </label>
                      {onlySelected && (
                        <button
                          type="button"
                          onClick={() => {
                            setOnlySelected(false);
                            setSelection(createEmptySelection());
                          }}
                          className="text-xs text-blue-600 hover:underline"
                        >
                          清空全部已选
                        </button>
                      )}
                    </div>

                    {syncedCount > 0 && (
                      <Link
                        to="/entries"
                        search={{ product: productId }}
                        className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        已回流 {syncedCount} 条至词条管理待提交 · 前往查看/提交 ↗
                      </Link>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 font-medium text-blue-900">
                      <span>
                        已选 <strong>{selectedCount}</strong> 条（共 {total} 条）
                      </span>
                      {selectedCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelection(createEmptySelection());
                            setOnlySelected(false);
                          }}
                          className="text-blue-600 hover:underline cursor-pointer"
                        >
                          清空勾选
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {view === "pending" ? (
                        <>
                          <span className="inline-flex overflow-hidden rounded-lg border border-slate-300">
                            <button
                              type="button"
                              disabled={selectedCount === 0 || anyBusy}
                              onClick={() => updateStdMutation.mutate(undefined)}
                              className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                            >
                              以 产品 翻译为准
                            </button>
                            <button
                              type="button"
                              disabled={selectedCount === 0 || anyBusy || hasArchivedProduct}
                              title={hasArchivedProduct ? GLOSSARY_ARCHIVED_TOOLTIP : undefined}
                              aria-disabled={hasArchivedProduct}
                              onClick={() => alignMutation.mutate(undefined)}
                              className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                            >
                              以 术语 翻译为准
                            </button>
                          </span>
                          <button
                            type="button"
                            disabled={selectedCount === 0 || anyBusy || hasArchivedProduct}
                            title={hasArchivedProduct ? GLOSSARY_ARCHIVED_TOOLTIP : undefined}
                            aria-disabled={hasArchivedProduct}
                            onClick={() => rejectMutation.mutate(undefined)}
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                          >
                            不通过（{selectedCount}）
                          </button>
                          <button
                            type="button"
                            disabled={selectedCount === 0 || anyBusy}
                            onClick={() => exemptMutation.mutate({ exempt: true })}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                          >
                            豁免（{selectedCount}）
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={selectedCount === 0 || anyBusy}
                          onClick={() => exemptMutation.mutate({ exempt: false })}
                          className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                        >
                          取消豁免（{selectedCount}）
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-50">
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="py-2.5 px-3 w-9">
                            <input
                              ref={headerRef}
                              type="checkbox"
                              aria-label="全选当前筛选词条冲突"
                              checked={headerState === "checked"}
                              disabled={qaQuery.isFetching || total === 0}
                              onChange={() => void toggleHeaderSelection()}
                              className="h-3.5 w-3.5 rounded border-slate-300 cursor-pointer"
                            />
                          </th>
                          <th className="py-2.5 px-3 w-56">词条</th>
                          <th className="py-2.5 px-3">产品当前翻译（左）</th>
                          <th className="py-2.5 px-3">术语库标准翻译（右）</th>
                          <th className="py-2.5 px-3 w-52 text-right">操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-10 text-center text-slate-400">
                              {scopeProductIds.length === 0
                                ? "请先选择质检产品以查看异译冲突"
                                : view === "pending"
                                  ? "当前产品该语种暂无待消警冲突（已对齐与一致项自动消警）"
                                  : "当前产品暂无已豁免记录"}
                            </td>
                          </tr>
                        ) : (
                          entityGroups.flatMap((group) => {
                            const first = group.rows[0];
                            if (!first) return [];
                            const groupIds = group.rows.map((row) => row.id);
                            const selectedRows = group.rows.filter((row) =>
                              isRowSelected(selection, row.id)
                            ).length;
                            const isExpanded = expandedGroups.has(group.key);
                            const toggleRows = (ids: string[]) =>
                              setSelection((current) =>
                                onlySelected
                                  ? deselectSelectedIds(current, ids)
                                  : ids.reduce(
                                      (next, id) => toggleRowSelection(next, id, total),
                                      current
                                    )
                              );
                            const modify = () => {
                              setTweakItem(first);
                              setTweakText(first.standardTranslate);
                            };
                            const parent = (
                              <tr
                                key={`${group.key}-parent`}
                                className="border-b border-slate-200 bg-slate-50/80"
                              >
                                <td className="px-3 py-2.5">
                                  <input
                                    type="checkbox"
                                    aria-label={`选择词条组 ${first.term}`}
                                    checked={selectedRows === group.rows.length}
                                    ref={(element) => {
                                      if (element)
                                        element.indeterminate =
                                          selectedRows > 0 && selectedRows < group.rows.length;
                                    }}
                                    onChange={() =>
                                      toggleRows(
                                        group.rows.filter((row) => isRowSelected(selection, row.id))
                                          .length === group.rows.length
                                          ? groupIds
                                          : group.rows
                                              .filter((row) => !isRowSelected(selection, row.id))
                                              .map((row) => row.id)
                                      )
                                    }
                                  />
                                </td>
                                <td className="px-3 py-2.5 font-semibold text-slate-900">
                                  <button
                                    type="button"
                                    aria-expanded={isExpanded}
                                    onClick={() =>
                                      setExpandedGroups((current) => {
                                        const next = new Set(current);
                                        if (next.has(group.key)) next.delete(group.key);
                                        else next.add(group.key);
                                        return next;
                                      })
                                    }
                                    className="mr-1 inline-flex items-center gap-1"
                                  >
                                    <ChevronDown
                                      className={`h-3.5 w-3.5 transition-transform ${isExpanded ? "" : "-rotate-90"}`}
                                    />
                                    {first.term}
                                  </button>
                                  <div className="ml-5 text-[11px] font-normal text-slate-500">
                                    {first.comment}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 text-slate-600">
                                  {group.variants.length} 种翻译 · {group.rows.length} 处
                                </td>
                                <td className="px-3 py-2.5 font-mono text-slate-800">
                                  {first.standardTranslate}
                                </td>
                                <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-3">
                                  <button
                                    type="button"
                                    disabled={hasArchivedProduct}
                                    title={
                                      hasArchivedProduct ? GLOSSARY_ARCHIVED_TOOLTIP : undefined
                                    }
                                    aria-disabled={hasArchivedProduct}
                                    onClick={() =>
                                      rejectMutation.mutate({
                                        mode: "include",
                                        ids: new Set(groupIds),
                                      })
                                    }
                                    className="text-red-600 hover:underline"
                                  >
                                    不通过
                                  </button>
                                  <button
                                    type="button"
                                    disabled={hasArchivedProduct}
                                    title={
                                      hasArchivedProduct ? GLOSSARY_ARCHIVED_TOOLTIP : undefined
                                    }
                                    onClick={modify}
                                    className="text-slate-700 hover:text-blue-600"
                                  >
                                    <SlidersHorizontal className="inline h-3 w-3" /> 修改
                                  </button>
                                </td>
                              </tr>
                            );
                            const variants = isExpanded
                              ? group.variants.map(({ translation, rows }) => {
                                  const representative = rows[0];
                                  if (!representative) return null;
                                  const ids = rows.map((row) => row.id);
                                  const variantSelected = rows.filter((row) =>
                                    isRowSelected(selection, row.id)
                                  ).length;
                                  const diff = computeWordDiff(
                                    translation,
                                    representative.standardTranslate
                                  );
                                  return (
                                    <tr
                                      key={`${group.key}-${translation}`}
                                      className="border-b border-slate-100 bg-white"
                                    >
                                      <td className="px-3 py-2.5">
                                        <input
                                          type="checkbox"
                                          aria-label={`选择翻译 ${first.term} ${translation}`}
                                          checked={variantSelected === rows.length}
                                          ref={(element) => {
                                            if (element)
                                              element.indeterminate =
                                                variantSelected > 0 &&
                                                variantSelected < rows.length;
                                          }}
                                          onChange={() =>
                                            toggleRows(
                                              variantSelected === rows.length
                                                ? ids
                                                : rows
                                                    .filter(
                                                      (row) => !isRowSelected(selection, row.id)
                                                    )
                                                    .map((row) => row.id)
                                            )
                                          }
                                        />
                                      </td>
                                      <td className="px-3 py-2.5 pl-8 text-slate-600">
                                        {rows.length} 条产品词条
                                      </td>
                                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-800">
                                        {diff.leftParts.map((part) =>
                                          part.changed ? (
                                            <span
                                              key={part.id}
                                              className="rounded bg-red-100 px-1 font-semibold text-red-700 line-through"
                                            >
                                              {part.text}
                                            </span>
                                          ) : (
                                            <span key={part.id}>{part.text}</span>
                                          )
                                        )}
                                      </td>
                                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-800">
                                        {diff.rightParts.map((part) =>
                                          part.changed ? (
                                            <span
                                              key={part.id}
                                              className="rounded bg-emerald-100 px-1 font-semibold text-emerald-800"
                                            >
                                              {part.text}
                                            </span>
                                          ) : (
                                            <span key={part.id}>{part.text}</span>
                                          )
                                        )}
                                      </td>
                                      <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-2">
                                        {view === "pending" ? (
                                          <>
                                            <span className="inline-flex overflow-hidden rounded border border-slate-300">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  updateStdMutation.mutate({
                                                    mode: "include",
                                                    ids: new Set(ids),
                                                  })
                                                }
                                                className="bg-amber-50 px-2 py-1 text-amber-800"
                                              >
                                                以 产品 翻译为准
                                              </button>
                                              <button
                                                type="button"
                                                disabled={hasArchivedProduct}
                                                title={
                                                  hasArchivedProduct
                                                    ? GLOSSARY_ARCHIVED_TOOLTIP
                                                    : undefined
                                                }
                                                onClick={() =>
                                                  alignMutation.mutate({
                                                    mode: "include",
                                                    ids: new Set(ids),
                                                  })
                                                }
                                                className="border-l border-slate-300 bg-blue-50 px-2 py-1 text-blue-700"
                                              >
                                                以 术语 翻译为准
                                              </button>
                                            </span>
                                            <button
                                              type="button"
                                              disabled={hasArchivedProduct}
                                              title={
                                                hasArchivedProduct
                                                  ? GLOSSARY_ARCHIVED_TOOLTIP
                                                  : undefined
                                              }
                                              onClick={modify}
                                              className="text-slate-700 hover:underline"
                                            >
                                              修改
                                            </button>
                                            <button
                                              type="button"
                                              disabled={hasArchivedProduct}
                                              title={
                                                hasArchivedProduct
                                                  ? GLOSSARY_ARCHIVED_TOOLTIP
                                                  : undefined
                                              }
                                              aria-disabled={hasArchivedProduct}
                                              onClick={() =>
                                                rejectMutation.mutate({
                                                  mode: "include",
                                                  ids: new Set(ids),
                                                })
                                              }
                                              className="text-red-600 hover:underline"
                                            >
                                              不通过
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                exemptMutation.mutate({
                                                  exempt: true,
                                                  overrideSelection: {
                                                    mode: "include",
                                                    ids: new Set(ids),
                                                  },
                                                })
                                              }
                                              className="text-slate-600 hover:underline"
                                            >
                                              豁免
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setDetailRows(rows)}
                                              className="text-blue-600 hover:underline"
                                            >
                                              详情({rows.length})
                                            </button>
                                          </>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              exemptMutation.mutate({
                                                exempt: false,
                                                overrideSelection: {
                                                  mode: "include",
                                                  ids: new Set(ids),
                                                },
                                              })
                                            }
                                            className="text-blue-600 hover:underline"
                                          >
                                            取消豁免
                                          </button>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })
                              : [];
                            return [parent, ...variants];
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <span>每页</span>
                      <select
                        aria-label="词条质检每页组数"
                        value={pageSize}
                        onChange={(e) => {
                          setPageSize(Number(e.target.value));
                          setPage(1);
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                      >
                        <option value={20}>20 组</option>
                        <option value={50}>50 组</option>
                        <option value={100}>100 组</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={currentPage <= 1}
                        onClick={() => setPage(Math.max(1, currentPage - 1))}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-45 cursor-pointer"
                      >
                        上一页
                      </button>
                      <span>
                        第 {currentPage} / {totalPages} 页
                      </span>
                      <button
                        type="button"
                        disabled={currentPage >= totalPages}
                        onClick={() => setPage(Math.min(totalPages, currentPage + 1))}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-45 cursor-pointer"
                      >
                        下一页
                      </button>
                    </div>
                  </div>
                </div>

                {tweakItem && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="修改翻译对比"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
                  >
                    <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-xl">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            修改翻译：{tweakItem.term}
                          </h3>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            comment：{tweakItem.comment} · {tweakItem.source}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label="关闭修改弹窗"
                          onClick={() => setTweakItem(null)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3 space-y-1">
                          <div className="font-semibold text-blue-800">产品当前翻译</div>
                          <div className="font-mono text-slate-900">
                            {tweakItem.productTranslate}
                          </div>
                        </div>
                        <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-1">
                          <div className="font-semibold text-amber-800">术语库标准翻译</div>
                          <div className="font-mono text-slate-900">
                            {tweakItem.standardTranslate}
                          </div>
                        </div>
                      </div>

                      <label className="block space-y-1.5 text-xs">
                        <span className="font-semibold text-slate-700">统一后的最终翻译</span>
                        <input
                          type="text"
                          value={tweakText}
                          onChange={(e) => setTweakText(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-blue-600 focus:outline-none"
                        />
                      </label>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                        <button
                          type="button"
                          onClick={() => setTweakItem(null)}
                          className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          disabled={tweakMutation.isPending || !tweakText.trim()}
                          onClick={() =>
                            tweakMutation.mutate({ id: tweakItem.id, text: tweakText })
                          }
                          className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                        >
                          同步修改两端并消警
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                <QaScopePickerModal
                  open={scopeModalOpen}
                  onClose={() => setScopeModalOpen(false)}
                  onConfirm={(products, modules) => {
                    setScopeProductIds(products);
                    setScopeModuleIds(modules);
                    setProductId(products[0] ?? productId);
                    setPage(1);
                    setSelection(createEmptySelection());
                  }}
                />
                <QaVariantDetailModal rows={detailRows} onClose={() => setDetailRows([])} />
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
