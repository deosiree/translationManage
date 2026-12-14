import { useMutation, useQuery } from "@tanstack/react-query";
import { RotateCcw, Search, Trash2, X } from "lucide-react";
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
  GLOSSARY_SCOPES,
  LANGUAGE_LABELS,
  normalizeGlossaryScope,
} from "../domain/constants";
import type {
  EntryTermFilter,
  GlossaryProductOption,
  GlossaryScope,
  PendingEntryFilter,
} from "../domain/types";
import { GlossaryRelationModal } from "./GlossaryRelationModal";

interface EntrySedimentViewProps {
  userDepartment: string;
  reviewerName: string;
  canSwitchScope: boolean;
  canDelete: boolean;
  productOptions: readonly GlossaryProductOption[];
  onMutated: () => Promise<void>;
}

type SedimentTab = "terms" | "pending";

export function EntrySedimentView({
  userDepartment,
  reviewerName,
  canSwitchScope,
  canDelete,
  productOptions,
  onMutated,
}: EntrySedimentViewProps) {
  const [activeTab, setActiveTab] = useState<SedimentTab>("terms");
  const [notice, setNotice] = useState<string | null>(null);

  // Tab 1: 词条术语 state
  const [draftFilter, setDraftFilter] = useState<EntryTermFilter>({});
  const [appliedFilter, setAppliedFilter] = useState<EntryTermFilter>({});
  const [termsPage, setTermsPage] = useState(1);
  const [termsPageSize, setTermsPageSize] = useState(20);
  const [termsSelection, setTermsSelection] = useState<CrossPageSelection>(() =>
    createEmptySelection()
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [relationTarget, setRelationTarget] = useState<{ id: string; label: string } | null>(null);

  // Tab 2: 待审核词条 state
  const [pendingDraft, setPendingDraft] = useState<PendingEntryFilter>({});
  const [pendingApplied, setPendingApplied] = useState<PendingEntryFilter>({});
  const [pendingPage, setPendingPage] = useState(1);
  const [pendingPageSize, setPendingPageSize] = useState(20);
  const [pendingSelection, setPendingSelection] = useState<CrossPageSelection>(() =>
    createEmptySelection()
  );

  const scopeCtx = useMemo(
    () => ({ userDepartment, canSwitchScope }),
    [userDepartment, canSwitchScope]
  );

  const termsQuery = useQuery({
    queryKey: ["glossary", "entry-terms", appliedFilter, termsPage, termsPageSize, scopeCtx],
    queryFn: () =>
      getGlossaryPort().queryEntryTerms({
        filter: appliedFilter,
        page: termsPage,
        pageSize: termsPageSize,
        userDepartment,
        canSwitchScope,
      }),
  });

  const pendingQuery = useQuery({
    queryKey: ["glossary", "pending-entries", pendingApplied, pendingPage, pendingPageSize],
    queryFn: () =>
      getGlossaryPort().queryPendingReviewEntries({
        filter: pendingApplied,
        page: pendingPage,
        pageSize: pendingPageSize,
      }),
  });

  const termsTotal = termsQuery.data?.total ?? 0;
  const termItems = termsQuery.data?.items ?? [];
  const termsSelectedCount = getSelectedCount(termsSelection, termsTotal);
  const termsHeaderState = getHeaderCheckState(termsSelection, termsTotal);

  const pendingTotal = pendingQuery.data?.total ?? 0;
  const pendingItems = pendingQuery.data?.items ?? [];
  const pendingSelectedCount = getSelectedCount(pendingSelection, pendingTotal);
  const pendingHeaderState = getHeaderCheckState(pendingSelection, pendingTotal);

  const termsHeaderRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (termsHeaderRef.current) {
      termsHeaderRef.current.indeterminate = termsHeaderState === "indeterminate";
    }
  }, [termsHeaderState]);

  const pendingHeaderRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (pendingHeaderRef.current) {
      pendingHeaderRef.current.indeterminate = pendingHeaderState === "indeterminate";
    }
  }, [pendingHeaderState]);

  const saveEditMutation = useMutation({
    mutationFn: ({ id, translate }: { id: string; translate: string }) =>
      getGlossaryPort().updateEntryTermTranslate(id, translate),
    onSuccess: async () => {
      setEditingId(null);
      await onMutated();
      setNotice("已保存词条术语译文修改");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => getGlossaryPort().deleteEntryTerms(termsSelection, appliedFilter, scopeCtx),
    onSuccess: async (res) => {
      setConfirmDeleteOpen(false);
      setTermsSelection(createEmptySelection());
      await onMutated();
      setNotice(`已删除 ${res.deletedCount} 条词条术语`);
    },
  });

  const approveMutation = useMutation({
    mutationFn: (overrideSelection?: CrossPageSelection) => {
      const targetScope: GlossaryScope = normalizeGlossaryScope(userDepartment);
      return getGlossaryPort().approvePendingEntries(
        overrideSelection ?? pendingSelection,
        pendingApplied,
        reviewerName,
        targetScope
      );
    },
    onSuccess: async (res) => {
      setPendingSelection(createEmptySelection());
      await onMutated();
      setNotice(`已通过 ${res.approvedCount} 条待审核词条并同步沉淀至词条术语`);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (overrideSelection?: CrossPageSelection) =>
      getGlossaryPort().rejectPendingEntries(overrideSelection ?? pendingSelection, pendingApplied),
    onSuccess: async (res) => {
      setPendingSelection(createEmptySelection());
      await onMutated();
      setNotice(`已将 ${res.rejectedCount} 条词条退回为「审核不通过」`);
    },
  });

  function beginInlineEdit(id: string, currentTranslate: string) {
    setEditingId(id);
    setEditDraft(currentTranslate);
  }

  const termsTotalPages = Math.max(1, Math.ceil(termsTotal / termsPageSize));
  const pendingTotalPages = Math.max(1, Math.ceil(pendingTotal / pendingPageSize));

  return (
    <div className="space-y-3">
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

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div
          role="tablist"
          aria-label="词条沉淀视图"
          className="flex border-b border-slate-200 px-4"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "terms"}
            onClick={() => setActiveTab("terms")}
            className={`px-4 py-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
              activeTab === "terms"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            词条术语（{termsTotal}）
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "pending"}
            onClick={() => setActiveTab("pending")}
            className={`px-4 py-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
              activeTab === "pending"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            待审核词条 · 来自词条管理（{pendingTotal}）
          </button>
        </div>

        {activeTab === "terms" ? (
          <div className="p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                aria-label="搜索词条或译文"
                placeholder="搜索词条、译文或审核员..."
                value={draftFilter.keyword ?? ""}
                onChange={(e) => setDraftFilter((f) => ({ ...f, keyword: e.target.value }))}
                className="w-56 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
              />
              <select
                aria-label="翻译类型"
                value={draftFilter.language ?? ""}
                onChange={(e) =>
                  setDraftFilter((f) => ({
                    ...f,
                    language: e.target.value as EntryTermFilter["language"],
                  }))
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
              >
                <option value="">翻译类型：全部</option>
                {GLOSSARY_LANGUAGES.map((lang) => (
                  <option key={lang.value} value={lang.value}>
                    {lang.label}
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
                      visibleScope: e.target.value as EntryTermFilter["visibleScope"],
                    }))
                  }
                  className="rounded-lg border border-blue-300 bg-blue-50/40 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                >
                  <option value="">可见范围：全部门</option>
                  {GLOSSARY_SCOPES.map((scope) => (
                    <option key={scope} value={scope}>
                      {scope}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => {
                  setAppliedFilter({ ...draftFilter });
                  setTermsPage(1);
                  setTermsSelection(createEmptySelection());
                  setEditingId(null);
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
                  setTermsPage(1);
                  setTermsSelection(createEmptySelection());
                  setEditingId(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重置</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                {canDelete && (
                  <button
                    type="button"
                    disabled={termsSelectedCount === 0}
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>删除（{termsSelectedCount}）</span>
                  </button>
                )}
                {termsSelectedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setTermsSelection(createEmptySelection())}
                    className="text-blue-600 hover:underline cursor-pointer"
                  >
                    清空勾选
                  </button>
                )}
              </div>
              <div className="text-slate-500">
                共 {termsTotal} 条 · 双击「翻译」单元格或点编辑可直接改译文
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2.5 px-3 w-9">
                      <input
                        ref={termsHeaderRef}
                        type="checkbox"
                        aria-label="全选当前筛选词条术语"
                        checked={termsHeaderState === "checked"}
                        onChange={() =>
                          setTermsSelection((cur) => toggleSelectAll(cur, termsTotal))
                        }
                        className="h-3.5 w-3.5 rounded border-slate-300 cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-3 w-14">序号</th>
                    <th className="py-2.5 px-3">词条</th>
                    <th className="py-2.5 px-3">翻译</th>
                    <th className="py-2.5 px-3 w-20">翻译类型</th>
                    <th className="py-2.5 px-3 w-28">可见范围</th>
                    <th className="py-2.5 px-3 w-24">词条审核员</th>
                    <th className="py-2.5 px-3 w-36 text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {termItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        暂无匹配的词条术语
                      </td>
                    </tr>
                  ) : (
                    termItems.map((row, idx) => {
                      const isEditing = editingId === row.id;
                      const checked = isRowSelected(termsSelection, row.id);
                      const rowNum = (termsPage - 1) * termsPageSize + idx + 1;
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
                              aria-label={`选择词条术语 ${row.term}`}
                              checked={checked}
                              onChange={() =>
                                setTermsSelection((cur) =>
                                  toggleRowSelection(cur, row.id, termsTotal)
                                )
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 cursor-pointer"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-slate-500 font-mono">{rowNum}</td>
                          <td className="py-2.5 px-3 font-medium text-slate-900">{row.term}</td>
                          <td
                            className="py-2.5 px-3 text-slate-800"
                            onDoubleClick={() => beginInlineEdit(row.id, row.translate)}
                          >
                            {isEditing ? (
                              <input
                                type="text"
                                aria-label="编辑词条术语译文"
                                value={editDraft}
                                onChange={(e) => setEditDraft(e.target.value)}
                                className="w-full rounded border border-blue-400 px-2 py-1 text-xs focus:outline-none"
                              />
                            ) : (
                              <span title="双击可编辑">{row.translate}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {LANGUAGE_LABELS[row.language]}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                              {row.visibleScope}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{row.reviewer}</td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  disabled={saveEditMutation.isPending}
                                  onClick={() =>
                                    saveEditMutation.mutate({ id: row.id, translate: editDraft })
                                  }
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
                                onClick={() => beginInlineEdit(row.id, row.translate)}
                                className="text-blue-600 font-medium hover:underline cursor-pointer"
                              >
                                编辑
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setRelationTarget({ id: row.id, label: row.term })}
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

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span>每页</span>
                <select
                  aria-label="词条术语每页条数"
                  value={termsPageSize}
                  onChange={(e) => {
                    setTermsPageSize(Number(e.target.value));
                    setTermsPage(1);
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value={20}>20 条</option>
                  <option value={50}>50 条</option>
                  <option value={100}>100 条</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={termsPage <= 1}
                  onClick={() => setTermsPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-45 cursor-pointer"
                >
                  上一页
                </button>
                <span>
                  第 {termsPage} / {termsTotalPages} 页
                </span>
                <button
                  type="button"
                  disabled={termsPage >= termsTotalPages}
                  onClick={() => setTermsPage((p) => Math.min(termsTotalPages, p + 1))}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-45 cursor-pointer"
                >
                  下一页
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 space-y-3">
            <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-blue-900">
              汇总「词条管理」中术语库尚无记录的待审核词条（与已有术语译文一致的默认自动免审，存在冲突的自动分流进「词条
              · 术语质检」）。点击
              <strong>「通过」</strong> 一步置为已审核并自动沉淀为词条术语。
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="待审核来源产品"
                value={pendingDraft.productId ?? ""}
                onChange={(e) => setPendingDraft((f) => ({ ...f, productId: e.target.value }))}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">来源产品：全部产品</option>
                {productOptions
                  .filter((p) => p.entryCount > 0)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.path}
                    </option>
                  ))}
              </select>
              <select
                aria-label="待审核翻译类型"
                value={pendingDraft.language ?? ""}
                onChange={(e) =>
                  setPendingDraft((f) => ({
                    ...f,
                    language: e.target.value as PendingEntryFilter["language"],
                  }))
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">翻译类型：英文</option>
                {GLOSSARY_LANGUAGES.filter((l) => l.value !== "chinese").map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
              <input
                type="search"
                aria-label="搜索待审核词条"
                placeholder="搜索词条、译文或修改人..."
                value={pendingDraft.keyword ?? ""}
                onChange={(e) => setPendingDraft((f) => ({ ...f, keyword: e.target.value }))}
                className="w-52 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  setPendingApplied({ ...pendingDraft });
                  setPendingPage(1);
                  setPendingSelection(createEmptySelection());
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                <Search className="h-3.5 w-3.5" />
                <span>查询</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pendingSelectedCount === 0 || approveMutation.isPending}
                  onClick={() => approveMutation.mutate(undefined)}
                  className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                >
                  通过（{pendingSelectedCount}）
                </button>
                <button
                  type="button"
                  disabled={pendingSelectedCount === 0 || rejectMutation.isPending}
                  onClick={() => rejectMutation.mutate(undefined)}
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                >
                  不通过（{pendingSelectedCount}）
                </button>
              </div>
              <span className="text-slate-500">共 {pendingTotal} 条待审新词条</span>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2.5 px-3 w-9">
                      <input
                        ref={pendingHeaderRef}
                        type="checkbox"
                        aria-label="全选当前筛选待审核词条"
                        checked={pendingHeaderState === "checked"}
                        onChange={() =>
                          setPendingSelection((cur) => toggleSelectAll(cur, pendingTotal))
                        }
                        className="h-3.5 w-3.5 rounded border-slate-300 cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-3">中文词条</th>
                    <th className="py-2.5 px-3">产品待审译文</th>
                    <th className="py-2.5 px-3 w-44">来源产品 & 修改人</th>
                    <th className="py-2.5 px-3 w-28 text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        暂无待审核的新词条
                      </td>
                    </tr>
                  ) : (
                    pendingItems.map((row) => {
                      const checked = isRowSelected(pendingSelection, row.id);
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
                              aria-label={`选择待审核词条 ${row.term}`}
                              checked={checked}
                              onChange={() =>
                                setPendingSelection((cur) =>
                                  toggleRowSelection(cur, row.id, pendingTotal)
                                )
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 cursor-pointer"
                            />
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-slate-900">{row.term}</div>
                            <div className="text-[11px] text-slate-500">{row.comment}</div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-800">{row.translate}</td>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-slate-800">{row.productName}</div>
                            <div className="text-[11px] text-slate-500">
                              {row.updater} · {row.source}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                            <button
                              type="button"
                              onClick={() =>
                                approveMutation.mutate({
                                  mode: "include",
                                  ids: new Set([row.id]),
                                })
                              }
                              className="text-blue-600 font-semibold hover:underline cursor-pointer"
                            >
                              通过
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                rejectMutation.mutate({
                                  mode: "include",
                                  ids: new Set([row.id]),
                                })
                              }
                              className="text-red-600 font-medium hover:underline cursor-pointer"
                            >
                              不通过
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span>每页</span>
                <select
                  aria-label="待审核词条每页条数"
                  value={pendingPageSize}
                  onChange={(e) => {
                    setPendingPageSize(Number(e.target.value));
                    setPendingPage(1);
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
                  disabled={pendingPage <= 1}
                  onClick={() => setPendingPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-45 cursor-pointer"
                >
                  上一页
                </button>
                <span>
                  第 {pendingPage} / {pendingTotalPages} 页
                </span>
                <button
                  type="button"
                  disabled={pendingPage >= pendingTotalPages}
                  onClick={() => setPendingPage((p) => Math.min(pendingTotalPages, p + 1))}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-45 cursor-pointer"
                >
                  下一页
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {confirmDeleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="确认删除词条术语"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-xl">
            <h3 className="text-sm font-semibold text-slate-900">确认删除词条术语</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              确定要从标准术语库中删除已勾选的 <strong>{termsSelectedCount}</strong>{" "}
              条词条术语吗？删除后将停止预翻译复用，但不影响各产品既有词条。
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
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
        kind="entry"
        onClose={() => setRelationTarget(null)}
      />
    </div>
  );
}
