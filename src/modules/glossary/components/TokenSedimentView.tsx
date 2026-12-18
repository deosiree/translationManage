import { useMutation, useQuery } from "@tanstack/react-query";
import { Play, RotateCcw, Search, Trash2, X } from "lucide-react";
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
  GLOSSARY_LANGUAGES,
  GLOSSARY_QA_LANGUAGES,
  GLOSSARY_SCOPES,
  LANGUAGE_LABELS,
  normalizeGlossaryScope,
  TOKEN_DOMAINS,
} from "../domain/constants";
import type { ClusterCandidateItem, GlossaryQaLanguage, TokenTermFilter } from "../domain/types";
import { GlossaryMultiSelect } from "./GlossaryMultiSelect";
import { GlossaryRelationModal } from "./GlossaryRelationModal";
import { SegmentedControl } from "./SegmentedControl";
import { SimilarityThresholdModal } from "./SimilarityThresholdModal";
import { TermRecommendPanel } from "./TermRecommendPanel";

interface TokenSedimentViewProps {
  userDepartment: string;
  canSwitchScope: boolean;
  canDelete: boolean;
  onMutated: () => Promise<void>;
}

type TokenTab = "tokens" | "discovery";

export function TokenSedimentView({
  userDepartment,
  canSwitchScope,
  canDelete,
  onMutated,
}: TokenSedimentViewProps) {
  const [activeTab, setActiveTab] = useState<TokenTab>("tokens");
  const [notice, setNotice] = useState<string | null>(null);
  const [discoveryProductId, setDiscoveryProductId] = useState("prod-develop");

  const [draftFilter, setDraftFilter] = useState<TokenTermFilter>({});
  const [appliedFilter, setAppliedFilter] = useState<TokenTermFilter>({});
  const [similarThreshold, setSimilarThreshold] = useState(60);
  const [queryMode, setQueryMode] = useState<"exact" | "similar">("exact");
  const [thresholdModalOpen, setThresholdModalOpen] = useState(false);
  const [similarFilter, setSimilarFilter] = useState<TokenTermFilter>({});
  const [similarOpen, setSimilarOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [selection, setSelection] = useState<CrossPageSelection>(() => createEmptySelection());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editStdDraft, setEditStdDraft] = useState("");
  const [editForbiddenDraft, setEditForbiddenDraft] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [relationTarget, setRelationTarget] = useState<{ id: string; label: string } | null>(null);

  const [minFrequency, setMinFrequency] = useState(10);
  const [frequencyDraft, setFrequencyDraft] = useState("10");
  const [evaluatingCandidate, setEvaluatingCandidate] = useState<ClusterCandidateItem | null>(null);
  const [entityResolution, setEntityResolution] = useState<"new_token" | "merge_synonym">(
    "new_token"
  );
  const [selectedTranslates, setSelectedTranslates] = useState<Record<GlossaryQaLanguage, string>>({
    english: "",
    russian: "",
    spanish: "",
    french: "",
  });
  const [addRejectedToForbidden, setAddRejectedToForbidden] = useState(true);
  const [discoveryDomain, setDiscoveryDomain] = useState<string>("告警信号");

  const scopeCtx = useMemo(
    () => ({ userDepartment, canSwitchScope }),
    [userDepartment, canSwitchScope]
  );

  const tokensQuery = useQuery({
    queryKey: ["glossary", "token-terms", appliedFilter, page, pageSize, scopeCtx],
    enabled: activeTab === "tokens" && !similarOpen,
    queryFn: () =>
      getGlossaryPort().queryTokenTerms({
        filter: appliedFilter,
        page,
        pageSize,
        userDepartment,
        canSwitchScope,
      }),
  });

  const clusterQuery = useQuery({
    queryKey: ["glossary", "cluster-discovery"],
    queryFn: () => getGlossaryPort().getClusterDiscoveryState(),
  });

  const tokenItems = tokensQuery.data?.items ?? [];
  const total = tokensQuery.data?.total ?? 0;
  const selectedCount = getSelectedCount(selection, total);
  const headerState = getHeaderCheckState(selection, total);

  const headerRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (headerRef.current) {
      headerRef.current.indeterminate = headerState === "indeterminate";
    }
  }, [headerState]);

  const candidates = clusterQuery.data?.candidates ?? [];
  const pendingCandidates = useMemo(
    () => candidates.filter((c) => c.status === "pending"),
    [candidates]
  );

  useEffect(() => {
    if (!evaluatingCandidate) return;
    setEntityResolution("new_token");
    setSelectedTranslates({
      english: evaluatingCandidate.languageOptions.english[0]?.translate ?? "",
      russian: evaluatingCandidate.languageOptions.russian[0]?.translate ?? "",
      spanish: evaluatingCandidate.languageOptions.spanish[0]?.translate ?? "",
      french: evaluatingCandidate.languageOptions.french[0]?.translate ?? "",
    });
    setAddRejectedToForbidden(true);
  }, [evaluatingCandidate]);

  const saveEditMutation = useMutation({
    mutationFn: ({ id }: { id: string }) =>
      getGlossaryPort().updateTokenTerm(id, {
        standardTranslate: editStdDraft.trim(),
        forbiddenTranslates: editForbiddenDraft
          .split(/[,，/]/)
          .map((s) => s.trim())
          .filter((s) => s.length > 0),
      }),
    onSuccess: async () => {
      setEditingId(null);
      await onMutated();
      setNotice("已保存词元术语修订");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => getGlossaryPort().deleteTokenTerms(selection, appliedFilter, scopeCtx),
    onSuccess: async (res) => {
      setConfirmDeleteOpen(false);
      setSelection(createEmptySelection());
      await onMutated();
      setNotice(`已删除 ${res.deletedCount} 条词元术语`);
    },
  });

  const runClusterMutation = useMutation({
    mutationFn: () => getGlossaryPort().runClusterDiscovery([discoveryProductId], minFrequency),
    onSuccess: async (res) => {
      await onMutated();
      setNotice(`聚类分析完成，当前共有 ${res.snapshot.pendingCandidateCount} 个待评估推荐词元。`);
    },
  });

  const productsQuery = useQuery({
    queryKey: ["glossary", "product-options"],
    queryFn: () => getGlossaryPort().listProductOptions(),
  });
  const discoveryProducts = productsQuery.data ?? [];

  const acceptCandidateMutation = useMutation({
    mutationFn: async () => {
      if (!evaluatingCandidate) {
        throw new Error("未选择候选词元");
      }
      const chosenTranslate = selectedTranslates.english.trim();
      if (!chosenTranslate) {
        throw new Error("请先填写标准翻译");
      }
      const existing = await getGlossaryPort().queryTokenTerms({
        filter: { keyword: evaluatingCandidate.token, language: "english" },
        page: 1,
        pageSize: 50,
        userDepartment,
        canSwitchScope,
      });
      const conflict = existing.items.find(
        (item) =>
          item.token === evaluatingCandidate.token && item.standardTranslate !== chosenTranslate
      );
      if (conflict) {
        throw new Error(
          `异译拦截：所选产品 ${discoveryProductId} 已存在词元「${conflict.token} → ${conflict.standardTranslate}」，与当前翻译「${chosenTranslate}」冲突，请先到「原子词元 · 术语质检 → 异译冲突」处理。`
        );
      }
      return getGlossaryPort().acceptClusterCandidate({
        candidateId: evaluatingCandidate.id,
        entityResolution,
        selectedTranslates,
        addRejectedToForbidden,
        visibleScope: normalizeGlossaryScope(userDepartment),
        domain: discoveryDomain,
      });
    },
    onSuccess: async (created) => {
      setEvaluatingCandidate(null);
      await onMutated();
      setNotice(
        `已完成消歧并新增词元「${created.token} → ${created.standardTranslate}」，可前往「原子词元 · 术语质检」批量校准产品翻译。`
      );
    },
    onError: (error) => {
      setNotice(error instanceof Error ? error.message : "收编候选词元失败");
    },
  });

  const ignoreCandidateMutation = useMutation({
    mutationFn: (id: string) => getGlossaryPort().ignoreClusterCandidate(id),
    onSuccess: async () => {
      await onMutated();
      setNotice("已忽略该推荐词元");
    },
  });

  function runExactQuery() {
    setQueryMode("exact");
    setActiveTab("tokens");
    setSimilarOpen(false);
    setAppliedFilter({ ...draftFilter });
    setPage(1);
    setSelection(createEmptySelection());
  }

  function runSimilarQuery(threshold = similarThreshold) {
    setActiveTab("tokens");
    setQueryMode("similar");
    setSimilarThreshold(threshold);
    setSimilarFilter({ ...draftFilter });
    setSimilarOpen(true);
    setSelection(createEmptySelection());
  }

  function resetQuery() {
    setQueryMode("exact");
    setActiveTab("tokens");
    setSimilarOpen(false);
    setThresholdModalOpen(false);
    setDraftFilter({});
    setAppliedFilter({});
    setPage(1);
    setSelection(createEmptySelection());
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const snapshot = clusterQuery.data?.snapshot;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden">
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

      <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div
          role="tablist"
          aria-label="词元术语沉淀"
          className="flex shrink-0 border-b border-slate-200 px-4"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "tokens"}
            onClick={() => setActiveTab("tokens")}
            className={`px-4 py-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
              activeTab === "tokens"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            术语查询（{total}）
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "discovery"}
            onClick={() => setActiveTab("discovery")}
            className={`px-4 py-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
              activeTab === "discovery"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            候选挖掘（待评估 {pendingCandidates.length}）
          </button>
        </div>

        {activeTab === "tokens" && (
          <div className="flex shrink-0 flex-wrap items-end gap-2 border-b border-slate-100 px-4 py-3">
            <label className="flex flex-col gap-1 text-[10px] font-medium text-slate-500">
              关键字
              <input
                type="search"
                aria-label="关键字"
                placeholder="输入关键字"
                value={draftFilter.keyword ?? ""}
                onChange={(e) => setDraftFilter((f) => ({ ...f, keyword: e.target.value }))}
                className="w-40 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800"
              />
            </label>
            <label className="flex flex-col gap-1 text-[10px] font-medium text-slate-500">
              Comment
              <input
                type="search"
                aria-label="Comment"
                placeholder="输入 Comment"
                value={draftFilter.comment ?? ""}
                onChange={(e) => setDraftFilter((f) => ({ ...f, comment: e.target.value }))}
                className="w-40 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800"
              />
            </label>
            <label className="flex flex-col gap-1 text-[10px] font-medium text-slate-500">
              语种
              <select
                aria-label="语种"
                value={draftFilter.language ?? ""}
                onChange={(e) =>
                  setDraftFilter((f) => ({
                    ...f,
                    language: e.target.value as TokenTermFilter["language"],
                  }))
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="">全部</option>
                {GLOSSARY_LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <GlossaryMultiSelect
              label="模块"
              ariaLabel="词元模块"
              options={TOKEN_DOMAINS.map((domain) => ({ value: domain, label: domain }))}
              value={draftFilter.modules ?? []}
              onChange={(modules) => setDraftFilter((filter) => ({ ...filter, modules }))}
              searchable
            />
            {canSwitchScope && (
              <label className="flex flex-col gap-1 text-[10px] font-medium text-slate-500">
                可见范围
                <select
                  aria-label="可见范围"
                  value={draftFilter.visibleScope ?? ""}
                  onChange={(e) =>
                    setDraftFilter((f) => ({
                      ...f,
                      visibleScope: e.target.value as TokenTermFilter["visibleScope"],
                    }))
                  }
                  className="rounded-lg border border-blue-300 bg-blue-50/40 px-2.5 py-1.5 text-xs text-slate-800"
                >
                  <option value="">全部部门</option>
                  {GLOSSARY_SCOPES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <SegmentedControl
              label="检索方式"
              value={queryMode}
              options={[
                { value: "exact", label: "常规查询" },
                { value: "similar", label: "语义检索" },
              ]}
              onChange={(mode) => {
                setQueryMode(mode);
                if (mode === "similar") setThresholdModalOpen(true);
                else setSimilarOpen(false);
              }}
            />
            <button
              type="button"
              onClick={() => (queryMode === "similar" ? runSimilarQuery() : runExactQuery())}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span>查询</span>
            </button>
            <button
              type="button"
              onClick={resetQuery}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重置</span>
            </button>
          </div>
        )}

        {activeTab === "discovery" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex flex-col gap-1 text-[10px] font-medium text-slate-500">
                产品
                <select
                  aria-label="候选挖掘产品"
                  value={discoveryProductId}
                  onChange={(e) => setDiscoveryProductId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                >
                  {discoveryProducts.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.path}（{product.entryCount} 条）
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-slate-600">
                <span className="flex flex-col gap-1 text-[10px] font-medium text-slate-500">
                  最低频次
                  <input
                    type="number"
                    aria-label="频次"
                    min={2}
                    max={999999}
                    value={frequencyDraft}
                    onChange={(e) => {
                      const value = e.target.value;
                      setFrequencyDraft(value);
                      const parsed = Number(value);
                      if (Number.isInteger(parsed) && parsed >= 2 && parsed <= 999999) {
                        setMinFrequency(parsed);
                      }
                    }}
                    className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </span>
              </label>
              <button
                type="button"
                disabled={runClusterMutation.isPending}
                onClick={() => runClusterMutation.mutate()}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{runClusterMutation.isPending ? "计算中..." : "运行聚类发现"}</span>
              </button>
              <span className="text-slate-500">
                上次聚类：{snapshot?.lastRunAt ?? "—"} · 待评估 {pendingCandidates.length} 项
              </span>
            </div>

            <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th className="px-3 py-2.5">词元</th>
                    <th className="px-3 py-2.5">出现产品数</th>
                    <th className="px-3 py-2.5">出现次数</th>
                    <th className="px-3 py-2.5">状态</th>
                    <th className="px-3 py-2.5">例句</th>
                    <th className="px-3 py-2.5 text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingCandidates.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        暂无待评估候选词元
                      </td>
                    </tr>
                  ) : (
                    pendingCandidates.map((cand) => (
                      <tr
                        key={cand.id}
                        className="border-b border-slate-100 last:border-none hover:bg-slate-50/70"
                      >
                        <td className="px-3 py-2.5 font-semibold text-slate-900">{cand.token}</td>
                        <td className="px-3 py-2.5">{cand.productCount}</td>
                        <td className="px-3 py-2.5">{cand.occurrenceCount}</td>
                        <td className="px-3 py-2.5">
                          <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                            待评估
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {cand.examples.slice(0, 2).join("、")}
                        </td>
                        <td className="space-x-2 px-3 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setEvaluatingCandidate(cand)}
                            className="text-blue-600 font-medium hover:underline cursor-pointer"
                          >
                            评估
                          </button>
                          <button
                            type="button"
                            disabled={ignoreCandidateMutation.isPending}
                            onClick={() => ignoreCandidateMutation.mutate(cand.id)}
                            className="text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            忽略
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : similarOpen ? (
          <TermRecommendPanel
            kind="token"
            userDepartment={userDepartment}
            canSwitchScope={canSwitchScope}
            filter={similarFilter}
            threshold={similarThreshold}
          />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                {canDelete && (
                  <button
                    type="button"
                    disabled={selectedCount === 0}
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>删除（{selectedCount}）</span>
                  </button>
                )}
              </div>
              <span className="text-slate-500">共 {total} 条词元术语</span>
            </div>

            <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50">
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2.5 px-3 w-9">
                      <input
                        ref={headerRef}
                        type="checkbox"
                        aria-label="全选当前筛选词元术语"
                        checked={headerState === "checked"}
                        onChange={() => setSelection((cur) => toggleSelectAll(cur, total))}
                        className="h-3.5 w-3.5 rounded border-slate-300 cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-3 w-14">序号</th>
                    <th className="py-2.5 px-3">词元</th>
                    <th className="py-2.5 px-3">标准翻译</th>
                    <th className="py-2.5 px-3">禁译词</th>
                    <th className="py-2.5 px-3 w-20">语种</th>
                    <th className="py-2.5 px-3 w-32">Comment</th>
                    <th className="py-2.5 px-3 w-24">模块</th>
                    <th className="py-2.5 px-3 w-28">可见范围</th>
                    <th className="py-2.5 px-3 w-36 text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {tokenItems.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-10 text-center text-slate-400">
                        暂无匹配的词元术语
                      </td>
                    </tr>
                  ) : (
                    tokenItems.map((row, idx) => {
                      const isEditing = editingId === row.id;
                      const checked = isRowSelected(selection, row.id);
                      const rowNum = (page - 1) * pageSize + idx + 1;
                      return (
                        <tr
                          key={row.id}
                          className={`border-b border-slate-100 last:border-none ${
                            checked ? "bg-blue-50/40" : "hover:bg-slate-50/70"
                          }`}
                        >
                          <td className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              aria-label={`选择词元 ${row.token}`}
                              checked={checked}
                              onChange={() =>
                                setSelection((cur) => toggleRowSelection(cur, row.id, total))
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 cursor-pointer"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-slate-500 font-mono">{rowNum}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">{row.token}</td>
                          <td
                            className="py-2.5 px-3"
                            onDoubleClick={() => {
                              setEditingId(row.id);
                              setEditStdDraft(row.standardTranslate);
                              setEditForbiddenDraft(row.forbiddenTranslates.join(", "));
                            }}
                          >
                            {isEditing ? (
                              <input
                                type="text"
                                aria-label="编辑词元标准翻译"
                                value={editStdDraft}
                                onChange={(e) => setEditStdDraft(e.target.value)}
                                className="w-full rounded border border-blue-400 px-2 py-1 text-xs"
                              />
                            ) : (
                              <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
                                {row.standardTranslate}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            {isEditing ? (
                              <input
                                type="text"
                                aria-label="编辑禁译词"
                                value={editForbiddenDraft}
                                onChange={(e) => setEditForbiddenDraft(e.target.value)}
                                className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                              />
                            ) : row.forbiddenTranslates.length === 0 ? (
                              <span className="text-slate-400">—</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {row.forbiddenTranslates.map((bad) => (
                                  <span
                                    key={bad}
                                    className="rounded bg-red-50 border border-red-200 px-1.5 py-0.5 font-mono text-[11px] text-red-700"
                                  >
                                    {bad}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {LANGUAGE_LABELS[row.language]}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{row.comment}</td>
                          <td className="py-2.5 px-3 text-slate-700">{row.domain}</td>
                          <td className="py-2.5 px-3">
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                              {row.visibleScope}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  disabled={saveEditMutation.isPending}
                                  onClick={() => saveEditMutation.mutate({ id: row.id })}
                                  className="text-blue-600 font-semibold hover:underline cursor-pointer"
                                >
                                  保存
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="text-slate-500 hover:underline cursor-pointer"
                                >
                                  取消
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(row.id);
                                  setEditStdDraft(row.standardTranslate);
                                  setEditForbiddenDraft(row.forbiddenTranslates.join(", "));
                                }}
                                className="text-blue-600 font-medium hover:underline cursor-pointer"
                              >
                                编辑
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setRelationTarget({ id: row.id, label: row.token })}
                              className="text-slate-700 hover:text-blue-600 hover:underline cursor-pointer"
                            >
                              详情({row.referenceCount})
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span>每页</span>
                <select
                  aria-label="词元术语每页条数"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value={20}>20 条</option>
                  <option value={50}>50 条</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-45 cursor-pointer"
                >
                  上一页
                </button>
                <span>
                  第 {page} / {totalPages} 页
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-45 cursor-pointer"
                >
                  下一页
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {evaluatingCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="评估候选词元"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="max-h-[85vh] w-full max-w-2xl space-y-4 overflow-auto rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  评估候选词元：{evaluatingCandidate.token}
                </h3>
                <p className="text-[11px] text-slate-500">
                  跨 {evaluatingCandidate.productCount} 个产品出现{" "}
                  {evaluatingCandidate.occurrenceCount} 次
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭评估弹窗"
                onClick={() => setEvaluatingCandidate(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-medium text-slate-700">归属模块</span>
              <select
                aria-label="归属模块"
                value={discoveryDomain}
                onChange={(e) => setDiscoveryDomain(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {TOKEN_DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-800">实体重复检查</div>
              {evaluatingCandidate.similarExistingToken ? (
                <fieldset className="flex flex-wrap gap-3 text-xs">
                  <legend className="sr-only">实体重复判定</legend>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="entity-resolution"
                      checked={entityResolution === "new_token"}
                      onChange={() => setEntityResolution("new_token")}
                    />
                    <span>作为独立新词元新增</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="entity-resolution"
                      checked={entityResolution === "merge_synonym"}
                      onChange={() => setEntityResolution("merge_synonym")}
                    />
                    <span>合并为「{evaluatingCandidate.similarExistingToken.token}」同义词</span>
                  </label>
                </fieldset>
              ) : (
                <div className="text-xs text-slate-500">库内未检测到重复或相近中文实体词元</div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">多语种译法消歧</span>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addRejectedToForbidden}
                    onChange={(e) => setAddRejectedToForbidden(e.target.checked)}
                  />
                  <span>落选译法记入禁译词</span>
                </label>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2 px-3 w-24">语种</th>
                    <th className="py-2 px-3">候选翻译选择</th>
                  </tr>
                </thead>
                <tbody>
                  {GLOSSARY_QA_LANGUAGES.map((langMeta) => {
                    const opts = evaluatingCandidate.languageOptions[langMeta.value];
                    return (
                      <tr
                        key={langMeta.value}
                        className="border-b border-slate-100 last:border-none"
                      >
                        <td className="py-2 px-3 font-medium text-slate-800">{langMeta.label}</td>
                        <td className="py-2 px-3">
                          <div className="flex flex-wrap gap-2">
                            {opts.map((opt) => (
                              <label
                                key={opt.translate}
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 cursor-pointer ${
                                  selectedTranslates[langMeta.value] === opt.translate
                                    ? "border-blue-500 bg-blue-50 text-blue-800 font-semibold"
                                    : "border-slate-200 bg-white text-slate-700"
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`lang-choice-${evaluatingCandidate.id}-${langMeta.value}`}
                                  checked={selectedTranslates[langMeta.value] === opt.translate}
                                  onChange={() =>
                                    setSelectedTranslates((prev) => ({
                                      ...prev,
                                      [langMeta.value]: opt.translate,
                                    }))
                                  }
                                />
                                <span className="font-mono">{opt.translate}</span>
                                <span className="text-[10px] text-slate-500">({opt.count}次)</span>
                              </label>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => setEvaluatingCandidate(null)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={acceptCandidateMutation.isPending}
                onClick={() => acceptCandidateMutation.mutate()}
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                确认新增
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="确认删除词元术语"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-xl">
            <h3 className="text-sm font-semibold text-slate-900">确认删除词元术语</h3>
            <p className="text-xs text-slate-600">
              确定删除已勾选的 <strong>{selectedCount}</strong>{" "}
              条词元术语吗？删除后将不再触发对应词元质检规则。
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs text-slate-700 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate()}
                className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      <SimilarityThresholdModal
        open={thresholdModalOpen}
        value={similarThreshold}
        onClose={() => {
          setThresholdModalOpen(false);
          if (!similarOpen) setQueryMode("exact");
        }}
        onConfirm={(value) => {
          setThresholdModalOpen(false);
          runSimilarQuery(value);
        }}
      />
      <GlossaryRelationModal
        open={relationTarget !== null}
        termId={relationTarget?.id ?? null}
        termLabel={relationTarget?.label ?? ""}
        kind="token"
        onClose={() => setRelationTarget(null)}
      />
    </div>
  );
}
