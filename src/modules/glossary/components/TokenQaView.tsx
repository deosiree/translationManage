import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  type CrossPageSelection,
  createEmptySelection,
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
  GlossaryProductOption,
  GlossaryQaLanguage,
  GlossaryQaTab,
  TokenConflictFilter,
  TokenConflictItem,
} from "../domain/types";
import { OrphanCleanupView } from "./OrphanCleanupView";
import { QaScopePickerModal } from "./QaScopePickerModal";
import { SimilarityCheckView } from "./SimilarityCheckView";

function removeSelectedTokenRows(
  selection: CrossPageSelection,
  rowIds: readonly string[]
): CrossPageSelection {
  if (selection.mode === "include") {
    const ids = new Set(selection.ids);
    for (const id of rowIds) {
      ids.delete(id);
    }
    return { mode: "include", ids };
  }

  const excludedIds = new Set(selection.excludedIds);
  for (const id of rowIds) {
    excludedIds.add(id);
  }
  return { mode: "exclude", excludedIds };
}

interface TokenQaViewProps {
  productOptions: readonly GlossaryProductOption[];
  userDepartment: string;
  canSwitchScope: boolean;
  onMutated: () => Promise<void>;
}

export function TokenQaView({ userDepartment, canSwitchScope, onMutated }: TokenQaViewProps) {
  const [qaTab, setQaTab] = useState<GlossaryQaTab>("conflicts");
  const [productId, setProductId] = useState("prod-develop");
  const [productPicking, setProductPicking] = useState(true);
  const [language, setLanguage] = useState<GlossaryQaLanguage>("english");
  const [view, setView] = useState<"pending" | "exempt">("pending");
  const [selectedTokenId, setSelectedTokenId] = useState("");
  const [scopeProductIds, setScopeProductIds] = useState<string[]>([]);
  const [scopeModuleIds, setScopeModuleIds] = useState<string[]>([]);
  const [scopeModalOpen, setScopeModalOpen] = useState(false);
  const [detailRows, setDetailRows] = useState<TokenConflictItem[]>([]);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set());
  const [editTarget, setEditTarget] = useState<{
    tokenId: string;
    token: string;
    translate: string;
  } | null>(null);
  const [editTranslate, setEditTranslate] = useState("");
  const [draftKeyword, setDraftKeyword] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [onlySelected, setOnlySelected] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [selection, setSelection] = useState<CrossPageSelection>(() => createEmptySelection());
  const [notice, setNotice] = useState<string | null>(null);

  const appliedFilter: TokenConflictFilter = useMemo(
    () => ({
      productId,
      productIds: scopeProductIds.length ? scopeProductIds : undefined,
      moduleIds: scopeModuleIds.length ? scopeModuleIds : undefined,
      language,
      tokenId: selectedTokenId || undefined,
      keyword: appliedKeyword,
      view,
      selectedIds:
        onlySelected && selection.mode === "include" ? Array.from(selection.ids) : undefined,
      excludedIds:
        onlySelected && selection.mode === "exclude"
          ? Array.from(selection.excludedIds)
          : undefined,
    }),
    [
      productId,
      scopeProductIds,
      scopeModuleIds,
      language,
      selectedTokenId,
      appliedKeyword,
      view,
      onlySelected,
      selection,
    ]
  );

  const qaQuery = useQuery({
    queryKey: ["glossary", "token-qa", appliedFilter, page, pageSize],
    enabled: !productPicking && scopeProductIds.length > 0,
    placeholderData: keepPreviousData,
    queryFn: () =>
      getGlossaryPort().queryTokenConflicts({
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
    const grouped = new Map<string, TokenConflictItem[]>();
    for (const item of items) {
      const rows = grouped.get(item.tokenId) ?? [];
      rows.push(item);
      grouped.set(item.tokenId, rows);
    }
    return Array.from(grouped, ([key, rows]) => {
      const variants = new Map<string, TokenConflictItem[]>();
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

  const calibrateMutation = useMutation({
    mutationFn: (overrideSelection?: CrossPageSelection) =>
      getGlossaryPort().calibrateTokenConflicts(overrideSelection ?? selection, appliedFilter),
    onSuccess: async (res) => {
      setSelection(createEmptySelection());
      await onMutated();
      setNotice(
        `已按标准词元校准 ${res.affectedCount} 条翻译并自动消警，同步回流至词条管理待提交。`
      );
    },
  });

  const variantMutation = useMutation({
    mutationFn: (overrideSelection?: CrossPageSelection) =>
      getGlossaryPort().acceptTokenVariants(overrideSelection ?? selection, appliedFilter),
    onSuccess: async (res) => {
      setSelection(createEmptySelection());
      await onMutated();
      setNotice(`已将 ${res.affectedCount} 条纳为允许变体并自动消警。`);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (overrideSelection?: CrossPageSelection) =>
      getGlossaryPort().rejectTokenConflicts(overrideSelection ?? selection, appliedFilter),
    onSuccess: async (res) => {
      setSelection(createEmptySelection());
      await onMutated();
      setNotice(`已将 ${res.affectedCount} 条标为「审核不通过」（留在待消警列表中）。`);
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
      getGlossaryPort().exemptTokenConflicts(overrideSelection ?? selection, appliedFilter, exempt),
    onSuccess: async (res, vars) => {
      setSelection(createEmptySelection());
      await onMutated();
      setNotice(
        vars.exempt
          ? `已将 ${res.affectedCount} 条移入已豁免`
          : `已取消 ${res.affectedCount} 条豁免并恢复待消警`
      );
    },
  });

  const updateTermMutation = useMutation({
    mutationFn: ({ id, standardTranslate }: { id: string; standardTranslate: string }) =>
      getGlossaryPort().updateTokenTerm(id, { standardTranslate }),
    onSuccess: async () => {
      setEditTarget(null);
      await onMutated();
      setNotice("已修改词元标准翻译");
    },
  });

  const totalPages = Math.max(1, Math.ceil((data?.groupTotal ?? 0) / pageSize));
  const currentPage = data?.page ?? page;
  const hasSelection =
    selectedCount > 0 ||
    (selection.mode === "include" ? selection.ids.size > 0 : selection.excludedIds.size > 0);
  const clearSelection = () => {
    setSelection(createEmptySelection());
    setOnlySelected(false);
    setPage(1);
  };
  const anyBusy =
    calibrateMutation.isPending ||
    variantMutation.isPending ||
    rejectMutation.isPending ||
    exemptMutation.isPending ||
    updateTermMutation.isPending;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden">
      <div
        role="tablist"
        aria-label="原子词元术语质检子视图"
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
          objectKind="token"
          userDepartment={userDepartment}
          canSwitchScope={canSwitchScope}
        />
      ) : qaTab === "orphan" ? (
        <OrphanCleanupView
          userDepartment={userDepartment}
          canSwitchScope={canSwitchScope}
          objectKind="token"
        />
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
                  setOnlySelected(false);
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
                          aria-label="词元质检语种"
                          value={language}
                          onChange={(e) => {
                            setLanguage(e.target.value as GlossaryQaLanguage);
                            setSelectedTokenId("");
                            setPage(1);
                            setSelection(createEmptySelection());
                            setOnlySelected(false);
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
                          aria-label="搜索命中词元或词条"
                          placeholder="搜索词元、词条或翻译..."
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
                          setOnlySelected(false);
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
                          setOnlySelected(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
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

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <fieldset className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                      <legend className="sr-only">词元消警视图</legend>
                      <button
                        type="button"
                        onClick={() => {
                          setView("pending");
                          setSelectedTokenId("");
                          setPage(1);
                          setSelection(createEmptySelection());
                          setOnlySelected(false);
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
                          setSelectedTokenId("");
                          setPage(1);
                          setSelection(createEmptySelection());
                          setOnlySelected(false);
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
                      {hasSelection && (
                        <button
                          type="button"
                          onClick={clearSelection}
                          className="text-blue-600 hover:underline cursor-pointer"
                        >
                          {onlySelected ? "清空全部已选" : "清空勾选"}
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {view === "pending" ? (
                        <>
                          <button
                            type="button"
                            disabled={selectedCount === 0 || anyBusy || hasArchivedProduct}
                            title={hasArchivedProduct ? GLOSSARY_ARCHIVED_TOOLTIP : undefined}
                            aria-disabled={hasArchivedProduct}
                            onClick={() => calibrateMutation.mutate(undefined)}
                            className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                          >
                            按词元校准（{selectedCount}）
                          </button>
                          <button
                            type="button"
                            disabled={selectedCount === 0 || anyBusy}
                            onClick={() => variantMutation.mutate(undefined)}
                            className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                          >
                            纳为允许变体（{selectedCount}）
                          </button>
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
                              aria-label="全选当前筛选词元冲突"
                              checked={headerState === "checked"}
                              onChange={() => {
                                if (onlySelected) {
                                  clearSelection();
                                  return;
                                }
                                setSelection((cur) => toggleSelectAll(cur, total));
                              }}
                              className="h-3.5 w-3.5 rounded border-slate-300 cursor-pointer"
                            />
                          </th>
                          <th className="py-2.5 px-3 w-48">词条</th>
                          <th className="py-2.5 px-3 w-44">命中词元规范</th>
                          <th className="py-2.5 px-3">当前翻译 → 校准预览</th>
                          <th className="py-2.5 px-3 w-44 text-right">操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-10 text-center text-slate-400">
                              {scopeProductIds.length === 0
                                ? "请先选择质检产品以查看异译冲突"
                                : "当前产品暂无待校准词元告警"}
                            </td>
                          </tr>
                        ) : (
                          entityGroups.flatMap((group) => {
                            const first = group.rows[0];
                            if (!first) return [];
                            const ids = group.rows.map((row) => row.id);
                            const selectedRows = group.rows.filter((row) =>
                              isRowSelected(selection, row.id)
                            ).length;
                            const expanded = expandedGroups.has(group.key);
                            const toggleRows = (rowIds: string[]) =>
                              setSelection((current) =>
                                onlySelected
                                  ? removeSelectedTokenRows(current, rowIds)
                                  : rowIds.reduce(
                                      (next, id) => toggleRowSelection(next, id, total),
                                      current
                                    )
                              );
                            const parent = (
                              <tr
                                key={`${group.key}-parent`}
                                className="border-b border-slate-200 bg-slate-50/80"
                              >
                                <td className="px-3 py-2.5">
                                  <input
                                    type="checkbox"
                                    aria-label={`选择词元组 ${first.token}`}
                                    checked={selectedRows === group.rows.length}
                                    ref={(element) => {
                                      if (element)
                                        element.indeterminate =
                                          selectedRows > 0 && selectedRows < group.rows.length;
                                    }}
                                    onChange={() =>
                                      toggleRows(
                                        selectedRows === group.rows.length
                                          ? ids
                                          : group.rows
                                              .filter((row) => !isRowSelected(selection, row.id))
                                              .map((row) => row.id)
                                      )
                                    }
                                  />
                                </td>
                                <td className="px-3 py-2.5 font-semibold">
                                  <button
                                    type="button"
                                    aria-expanded={expanded}
                                    onClick={() =>
                                      setExpandedGroups((current) => {
                                        const next = new Set(current);
                                        if (next.has(group.key)) next.delete(group.key);
                                        else next.add(group.key);
                                        return next;
                                      })
                                    }
                                    className="inline-flex items-center gap-1"
                                  >
                                    <ChevronDown
                                      className={`h-3.5 w-3.5 transition-transform ${expanded ? "" : "-rotate-90"}`}
                                    />
                                    {first.token}
                                  </button>
                                </td>
                                <td className="px-3 py-2.5 text-slate-600">
                                  {group.variants.length} 种翻译 · {group.rows.length} 处
                                </td>
                                <td className="px-3 py-2.5 font-mono">{first.standardTranslate}</td>
                                <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-3">
                                  <button
                                    type="button"
                                    disabled={hasArchivedProduct}
                                    title={
                                      hasArchivedProduct ? GLOSSARY_ARCHIVED_TOOLTIP : undefined
                                    }
                                    aria-disabled={hasArchivedProduct}
                                    onClick={() =>
                                      rejectMutation.mutate({ mode: "include", ids: new Set(ids) })
                                    }
                                    className="text-red-600 hover:underline"
                                  >
                                    不通过
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditTarget({
                                        tokenId: first.tokenId,
                                        token: first.token,
                                        translate: first.standardTranslate,
                                      });
                                      setEditTranslate(first.standardTranslate);
                                    }}
                                    className="text-slate-700 hover:text-blue-600"
                                  >
                                    修改
                                  </button>
                                </td>
                              </tr>
                            );
                            const variants = expanded
                              ? group.variants.map(({ translation, rows }) => {
                                  const representative = rows[0];
                                  if (!representative) return null;
                                  const variantIds = rows.map((row) => row.id);
                                  const chosen = rows.filter((row) =>
                                    isRowSelected(selection, row.id)
                                  ).length;
                                  const diff = computeWordDiff(
                                    translation,
                                    representative.previewTranslate
                                  );
                                  return (
                                    <tr
                                      key={`${group.key}-${translation}`}
                                      className="border-b border-slate-100"
                                    >
                                      <td className="px-3 py-2.5">
                                        <input
                                          type="checkbox"
                                          aria-label={`选择词元翻译 ${translation}`}
                                          checked={chosen === rows.length}
                                          ref={(element) => {
                                            if (element)
                                              element.indeterminate =
                                                chosen > 0 && chosen < rows.length;
                                          }}
                                          onChange={() =>
                                            toggleRows(
                                              chosen === rows.length
                                                ? variantIds
                                                : rows
                                                    .filter(
                                                      (row) => !isRowSelected(selection, row.id)
                                                    )
                                                    .map((row) => row.id)
                                            )
                                          }
                                        />
                                      </td>
                                      <td className="px-3 py-2.5 pl-8">{rows.length} 条产品词条</td>
                                      <td className="px-3 py-2.5">
                                        <span className="font-medium">{representative.token}</span>{" "}
                                        · 禁译：
                                        {representative.forbiddenWord}
                                      </td>
                                      <td className="px-3 py-2.5 font-mono text-[11px]">
                                        {diff.leftParts.map((part) =>
                                          part.changed ? (
                                            <span
                                              key={part.id}
                                              className="rounded bg-red-100 px-1 text-red-700 line-through"
                                            >
                                              {part.text}
                                            </span>
                                          ) : (
                                            <span key={part.id}>{part.text}</span>
                                          )
                                        )}{" "}
                                        →{" "}
                                        {diff.rightParts.map((part) =>
                                          part.changed ? (
                                            <span
                                              key={part.id}
                                              className="rounded bg-emerald-100 px-1 text-emerald-800"
                                            >
                                              {part.text}
                                            </span>
                                          ) : (
                                            <span key={part.id}>{part.text}</span>
                                          )
                                        )}
                                      </td>
                                      <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-2">
                                        <span className="inline-flex overflow-hidden rounded border border-slate-300">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              variantMutation.mutate({
                                                mode: "include",
                                                ids: new Set(variantIds),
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
                                            aria-disabled={hasArchivedProduct}
                                            onClick={() =>
                                              calibrateMutation.mutate({
                                                mode: "include",
                                                ids: new Set(variantIds),
                                              })
                                            }
                                            className="border-l border-slate-300 bg-blue-50 px-2 py-1 text-blue-700"
                                          >
                                            以 术语 翻译为准
                                          </button>
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditTarget({
                                              tokenId: representative.tokenId,
                                              token: representative.token,
                                              translate: representative.standardTranslate,
                                            });
                                            setEditTranslate(representative.standardTranslate);
                                          }}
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
                                              ids: new Set(variantIds),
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
                                                ids: new Set(variantIds),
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
                        aria-label="词元质检每页组数"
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
                  <QaScopePickerModal
                    open={scopeModalOpen}
                    onClose={() => setScopeModalOpen(false)}
                    onConfirm={(products, modules) => {
                      setScopeProductIds(products);
                      setScopeModuleIds(modules);
                      setProductId(products[0] ?? productId);
                      setPage(1);
                      setSelection(createEmptySelection());
                      setOnlySelected(false);
                    }}
                  />
                  {editTarget && (
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-label={`修改词元 ${editTarget.token}`}
                      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
                    >
                      <div className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl">
                        <h3 className="text-sm font-semibold">
                          修改词元标准翻译：{editTarget.token}
                        </h3>
                        <input
                          aria-label="词元标准翻译"
                          value={editTranslate}
                          onChange={(event) => setEditTranslate(event.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditTarget(null)}
                            className="rounded-lg border px-3 py-1.5 text-xs"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            disabled={!editTranslate.trim() || updateTermMutation.isPending}
                            onClick={() =>
                              updateTermMutation.mutate({
                                id: editTarget.tokenId,
                                standardTranslate: editTranslate.trim(),
                              })
                            }
                            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs text-white disabled:opacity-45"
                          >
                            保存修改
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                  {detailRows.length > 0 && (
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-label={`词元冲突详情 ${detailRows.length} 条`}
                      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
                    >
                      <div className="max-h-[85vh] w-full max-w-4xl overflow-auto rounded-xl bg-white p-4 shadow-xl">
                        <div className="mb-3 flex justify-between">
                          <h3 className="text-sm font-semibold">
                            词元冲突详情（{detailRows.length}）
                          </h3>
                          <button
                            type="button"
                            onClick={() => setDetailRows([])}
                            className="text-xs"
                          >
                            关闭
                          </button>
                        </div>
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="bg-slate-50">
                              <th className="p-2">产品</th>
                              <th className="p-2">词条</th>
                              <th className="p-2">词元</th>
                              <th className="p-2">词条来源</th>
                              <th className="p-2">comment</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detailRows.map((row) => (
                              <tr key={row.id} className="border-t">
                                <td className="p-2">{row.productName}</td>
                                <td className="p-2">{row.term}</td>
                                <td className="p-2">{row.token}</td>
                                <td className="p-2">{row.source}</td>
                                <td className="p-2">{row.comment}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
