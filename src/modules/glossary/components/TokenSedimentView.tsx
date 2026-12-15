import { useMutation, useQuery } from "@tanstack/react-query";
import { Play, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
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
import type {
  GlossaryLanguage,
  GlossaryQaLanguage,
  GlossaryScope,
  TokenTermFilter,
} from "../domain/types";
import { GlossaryRelationModal } from "./GlossaryRelationModal";
import { TermRecommendPanel } from "./TermRecommendPanel";

interface TokenSedimentViewProps {
  userDepartment: string;
  canSwitchScope: boolean;
  canDelete: boolean;
  onMutated: () => Promise<void>;
}

type TokenTab = "tokens" | "recommend" | "discovery";

export function TokenSedimentView({
  userDepartment,
  canSwitchScope,
  canDelete,
  onMutated,
}: TokenSedimentViewProps) {
  const [activeTab, setActiveTab] = useState<TokenTab>("tokens");
  const [notice, setNotice] = useState<string | null>(null);

  // Tab 1: 词元术语
  const [draftFilter, setDraftFilter] = useState<TokenTermFilter>({});
  const [appliedFilter, setAppliedFilter] = useState<TokenTermFilter>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [selection, setSelection] = useState<CrossPageSelection>(() => createEmptySelection());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editStdDraft, setEditStdDraft] = useState("");
  const [editForbiddenDraft, setEditForbiddenDraft] = useState("");
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newToken, setNewToken] = useState("");
  const [newStdTranslate, setNewStdTranslate] = useState("");
  const [newForbidden, setNewForbidden] = useState("");
  const [newLang, setNewLang] = useState<GlossaryLanguage>("english");
  const [newDomain, setNewDomain] = useState<string>(TOKEN_DOMAINS[0]);
  const [newScope, setNewScope] = useState<GlossaryScope>(() =>
    normalizeGlossaryScope(userDepartment)
  );
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [relationTarget, setRelationTarget] = useState<{ id: string; label: string } | null>(null);

  // Tab 2: 推荐新增词元
  const [minFrequency, setMinFrequency] = useState(10);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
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

  const activeCandidate = useMemo(() => {
    if (selectedCandidateId) {
      const exact = pendingCandidates.find((c) => c.id === selectedCandidateId);
      if (exact) return exact;
    }
    return pendingCandidates[0] ?? null;
  }, [pendingCandidates, selectedCandidateId]);

  useEffect(() => {
    if (!activeCandidate) return;
    setEntityResolution("new_token");
    setSelectedTranslates({
      english: activeCandidate.languageOptions.english[0]?.translate ?? "",
      russian: activeCandidate.languageOptions.russian[0]?.translate ?? "",
      spanish: activeCandidate.languageOptions.spanish[0]?.translate ?? "",
      french: activeCandidate.languageOptions.french[0]?.translate ?? "",
    });
    setAddRejectedToForbidden(true);
  }, [activeCandidate]);

  const createTokenMutation = useMutation({
    mutationFn: () =>
      getGlossaryPort().createTokenTerm({
        token: newToken,
        standardTranslate: newStdTranslate,
        forbiddenTranslates: newForbidden.split(/[,，/]/),
        language: newLang,
        domain: newDomain,
        visibleScope: canSwitchScope ? newScope : normalizeGlossaryScope(userDepartment),
      }),
    onSuccess: async (created) => {
      setCreateModalOpen(false);
      setNewToken("");
      setNewStdTranslate("");
      setNewForbidden("");
      await onMutated();
      setNotice(`已新增词元「${created.token} → ${created.standardTranslate}」`);
    },
  });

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
    mutationFn: () => getGlossaryPort().runClusterDiscovery([], minFrequency),
    onSuccess: async (res) => {
      await onMutated();
      setNotice(`聚类分析完成，当前共有 ${res.snapshot.pendingCandidateCount} 个待评估推荐词元。`);
    },
  });

  const acceptCandidateMutation = useMutation({
    mutationFn: () => {
      if (!activeCandidate) {
        throw new Error("未选择候选词元");
      }
      return getGlossaryPort().acceptClusterCandidate({
        candidateId: activeCandidate.id,
        entityResolution,
        selectedTranslates,
        addRejectedToForbidden,
        visibleScope: normalizeGlossaryScope(userDepartment),
        domain: discoveryDomain,
      });
    },
    onSuccess: async (created) => {
      setSelectedCandidateId(null);
      await onMutated();
      setNotice(
        `已完成消歧并新增词元「${created.token} → ${created.standardTranslate}」，可前往「词元 · 术语质检」批量校准产品译文。`
      );
    },
  });

  const ignoreCandidateMutation = useMutation({
    mutationFn: (id: string) => getGlossaryPort().ignoreClusterCandidate(id),
    onSuccess: async () => {
      setSelectedCandidateId(null);
      await onMutated();
      setNotice("已忽略该推荐词元");
    },
  });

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
          aria-label="词元沉淀视图"
          className="flex shrink-0 border-b border-slate-200 px-4"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "recommend"}
            onClick={() => setActiveTab("recommend")}
            className={`px-4 py-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
              activeTab === "recommend"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            词元推荐
          </button>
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
            词元术语（{total}）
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
            推荐新增词元（待评估 {pendingCandidates.length}）
          </button>
        </div>

        {activeTab === "recommend" ? (
          <TermRecommendPanel
            kind="token"
            userDepartment={userDepartment}
            canSwitchScope={canSwitchScope}
          />
        ) : activeTab === "tokens" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                aria-label="搜索词元或译文"
                placeholder="搜索词元、标准译文或禁译词..."
                value={draftFilter.keyword ?? ""}
                onChange={(e) => setDraftFilter((f) => ({ ...f, keyword: e.target.value }))}
                className="w-56 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <select
                aria-label="词元语种"
                value={draftFilter.language ?? ""}
                onChange={(e) =>
                  setDraftFilter((f) => ({
                    ...f,
                    language: e.target.value as TokenTermFilter["language"],
                  }))
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">语种：全部</option>
                {GLOSSARY_LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="词元领域"
                value={draftFilter.domain ?? ""}
                onChange={(e) => setDraftFilter((f) => ({ ...f, domain: e.target.value }))}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">领域：全部</option>
                {TOKEN_DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              {canSwitchScope && (
                <select
                  aria-label="可见范围"
                  value={draftFilter.visibleScope ?? ""}
                  onChange={(e) =>
                    setDraftFilter((f) => ({
                      ...f,
                      visibleScope: e.target.value as TokenTermFilter["visibleScope"],
                    }))
                  }
                  className="rounded-lg border border-blue-300 bg-blue-50/40 px-2.5 py-1.5 text-xs"
                >
                  <option value="">可见范围：全部门</option>
                  {GLOSSARY_SCOPES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => {
                  setAppliedFilter({ ...draftFilter });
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
                  setDraftFilter({});
                  setAppliedFilter({});
                  setPage(1);
                  setSelection(createEmptySelection());
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重置</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setNewScope(normalizeGlossaryScope(userDepartment));
                    setCreateModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>新增词元</span>
                </button>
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
                    <th className="py-2.5 px-3">标准译文</th>
                    <th className="py-2.5 px-3">禁译词</th>
                    <th className="py-2.5 px-3 w-20">语种</th>
                    <th className="py-2.5 px-3 w-24">领域</th>
                    <th className="py-2.5 px-3 w-28">可见范围</th>
                    <th className="py-2.5 px-3 w-36 text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {tokenItems.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-400">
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
                                aria-label="编辑词元标准译文"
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
        ) : (
          <div className="min-h-0 flex-1 space-y-4 overflow-auto p-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-slate-600">
                <strong>上次聚类快照：</strong>
                {snapshot?.lastRunAt ?? "—"}（覆盖 {snapshot?.scannedProductCount ?? 3} 个产品 /{" "}
                {snapshot?.scannedEntryCount ?? 3003} 条词条 · 待评估{" "}
                <strong>{pendingCandidates.length}</strong> 项）
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="聚类频次阈值"
                  value={minFrequency}
                  onChange={(e) => setMinFrequency(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                >
                  <option value={10}>全部产品 · 频次 ≥ 10</option>
                  <option value={20}>全部产品 · 频次 ≥ 20</option>
                </select>
                <button
                  type="button"
                  disabled={runClusterMutation.isPending}
                  onClick={() => runClusterMutation.mutate()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{runClusterMutation.isPending ? "聚类计算中..." : "运行聚类发现"}</span>
                </button>
              </div>
            </div>

            {pendingCandidates.length === 0 ? (
              <div className="rounded-xl border border-slate-200 py-12 text-center text-xs text-slate-500">
                当前所有推荐词元均已完成评估处理，可随时点击右上角「运行聚类发现」触发新一轮挖掘。
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-4 space-y-2.5">
                  {pendingCandidates.map((cand) => {
                    const isSelected = activeCandidate?.id === cand.id;
                    const hasLangConflict =
                      cand.languageOptions.english.length > 1 ||
                      cand.languageOptions.russian.length > 1;
                    return (
                      <div
                        key={cand.id}
                        className={`rounded-xl border p-3.5 space-y-2 transition-all ${
                          isSelected
                            ? "border-blue-500 bg-blue-50/40 ring-1 ring-blue-500"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedCandidateId(cand.id)}
                            className="text-left font-bold text-sm text-slate-900 hover:text-blue-700 cursor-pointer"
                          >
                            {cand.token}
                          </button>
                          <span className="text-[11px] text-slate-500">
                            {cand.productCount} 产品 · {cand.occurrenceCount} 次
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {hasLangConflict ? (
                            <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                              译法分歧
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              四语种统一
                            </span>
                          )}
                          {cand.similarExistingToken && (
                            <span className="rounded-full bg-red-50 border border-red-200 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                              疑似重复实体
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          例句：{cand.examples.join("、")}
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => ignoreCandidateMutation.mutate(cand.id)}
                            className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            忽略
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedCandidateId(cand.id)}
                            className="rounded border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                          >
                            评估并消歧
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {activeCandidate && (
                  <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900">
                          正在评估推荐词元：「{activeCandidate.token}」
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          跨 {activeCandidate.productCount} 个产品出现{" "}
                          {activeCandidate.occurrenceCount} 次 · 请完成实体重复检查与多语种消歧
                        </p>
                      </div>
                      <select
                        aria-label="归属领域"
                        value={discoveryDomain}
                        onChange={(e) => setDiscoveryDomain(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                      >
                        {TOKEN_DOMAINS.map((d) => (
                          <option key={d} value={d}>
                            领域：{d}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-800">
                        第 1 步 · 中文实体重复检查（防同义词元重复建库）
                      </div>
                      {activeCandidate.similarExistingToken ? (
                        <>
                          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                            检测到词元库已有相似词元{" "}
                            <strong>「{activeCandidate.similarExistingToken.token}」</strong>
                            （标准 EN：{activeCandidate.similarExistingToken.standardTranslate}
                            ），请确认两者实体关系：
                          </div>
                          <fieldset className="flex flex-wrap gap-3 text-xs">
                            <legend className="sr-only">实体重复判定</legend>
                            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 cursor-pointer">
                              <input
                                type="radio"
                                name="entity-resolution"
                                checked={entityResolution === "new_token"}
                                onChange={() => setEntityResolution("new_token")}
                              />
                              <span>作为独立新词元「{activeCandidate.token}」新增</span>
                            </label>
                            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 cursor-pointer">
                              <input
                                type="radio"
                                name="entity-resolution"
                                checked={entityResolution === "merge_synonym"}
                                onChange={() => setEntityResolution("merge_synonym")}
                              />
                              <span>
                                合并为「{activeCandidate.similarExistingToken.token}」同义词
                              </span>
                            </label>
                          </fieldset>
                        </>
                      ) : (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                          库内未检测到重复或相近中文实体词元，可直接作为独立词元新增。
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          第 2 步 · 多语种译法消歧（选定唯一标准译文）
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={addRejectedToForbidden}
                            onChange={(e) => setAddRejectedToForbidden(e.target.checked)}
                          />
                          <span>落选译法自动记入禁译词</span>
                        </label>
                      </div>

                      <div className="overflow-x-auto rounded-lg border border-slate-200">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                              <th className="py-2 px-3 w-24">语种</th>
                              <th className="py-2 px-3 w-20">状态</th>
                              <th className="py-2 px-3">候选译法选择</th>
                            </tr>
                          </thead>
                          <tbody>
                            {GLOSSARY_QA_LANGUAGES.map((langMeta) => {
                              const opts = activeCandidate.languageOptions[langMeta.value];
                              const hasConflict = opts.length > 1;
                              return (
                                <tr
                                  key={langMeta.value}
                                  className="border-b border-slate-100 last:border-none"
                                >
                                  <td className="py-2 px-3 font-medium text-slate-800">
                                    {langMeta.label}
                                  </td>
                                  <td className="py-2 px-3">
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                                        hasConflict
                                          ? "bg-amber-50 text-amber-700 border-amber-200"
                                          : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      }`}
                                    >
                                      {hasConflict ? "冲突" : "统一"}
                                    </span>
                                  </td>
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
                                            name={`lang-choice-${activeCandidate.id}-${langMeta.value}`}
                                            checked={
                                              selectedTranslates[langMeta.value] === opt.translate
                                            }
                                            onChange={() =>
                                              setSelectedTranslates((prev) => ({
                                                ...prev,
                                                [langMeta.value]: opt.translate,
                                              }))
                                            }
                                          />
                                          <span className="font-mono">{opt.translate}</span>
                                          <span className="text-[10px] text-slate-500">
                                            ({opt.count}次)
                                          </span>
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
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        disabled={ignoreCandidateMutation.isPending}
                        onClick={() => ignoreCandidateMutation.mutate(activeCandidate.id)}
                        className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        忽略此推荐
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
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {createModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="新增词元术语"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 space-y-3 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h3 className="text-sm font-semibold text-slate-900">新增词元术语</h3>
              <button
                type="button"
                aria-label="关闭新增词元弹窗"
                onClick={() => setCreateModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="font-medium text-slate-700">中文词元 *</span>
              <input
                type="text"
                placeholder="例如：光字牌"
                value={newToken}
                onChange={(e) => setNewToken(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">标准译文 *</span>
              <input
                type="text"
                placeholder="例如：Annunciator"
                value={newStdTranslate}
                onChange={(e) => setNewStdTranslate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">禁译词（多个用逗号分隔）</span>
              <input
                type="text"
                placeholder="例如：Light Signal Board, Lamp Sign"
                value={newForbidden}
                onChange={(e) => setNewForbidden(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">语种</span>
                <select
                  value={newLang}
                  onChange={(e) => setNewLang(e.target.value as GlossaryLanguage)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                >
                  {GLOSSARY_LANGUAGES.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">领域</span>
                <select
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                >
                  {TOKEN_DOMAINS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {canSwitchScope && (
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">可见范围</span>
                <select
                  value={newScope}
                  onChange={(e) => setNewScope(e.target.value as GlossaryScope)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                >
                  {GLOSSARY_SCOPES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={
                  createTokenMutation.isPending || !newToken.trim() || !newStdTranslate.trim()
                }
                onClick={() => createTokenMutation.mutate()}
                className="rounded-lg bg-blue-600 px-4 py-1.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-45 cursor-pointer"
              >
                保存新增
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
