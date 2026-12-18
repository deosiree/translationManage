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
import { GLOSSARY_LANGUAGES, GLOSSARY_SCOPES, LANGUAGE_LABELS } from "../domain/constants";
import type { EntryTermFilter } from "../domain/types";
import { GlossaryRelationModal } from "./GlossaryRelationModal";
import { SegmentedControl } from "./SegmentedControl";
import { SimilarityThresholdModal } from "./SimilarityThresholdModal";
import { TermRecommendPanel } from "./TermRecommendPanel";

interface EntrySedimentViewProps {
  userDepartment: string;
  canSwitchScope: boolean;
  canDelete: boolean;
  onMutated: () => Promise<void>;
}

export function EntrySedimentView({
  userDepartment,
  canSwitchScope,
  canDelete,
  onMutated,
}: EntrySedimentViewProps) {
  const [notice, setNotice] = useState<string | null>(null);

  const [draftFilter, setDraftFilter] = useState<EntryTermFilter>({});
  const [appliedFilter, setAppliedFilter] = useState<EntryTermFilter>({});
  const [similarThreshold, setSimilarThreshold] = useState(60);
  const [queryMode, setQueryMode] = useState<"exact" | "similar">("exact");
  const [thresholdModalOpen, setThresholdModalOpen] = useState(false);
  const [similarFilter, setSimilarFilter] = useState<EntryTermFilter>({});
  const [similarOpen, setSimilarOpen] = useState(false);
  const [termsPage, setTermsPage] = useState(1);
  const [termsPageSize, setTermsPageSize] = useState(20);
  const [termsSelection, setTermsSelection] = useState<CrossPageSelection>(() =>
    createEmptySelection()
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [relationTarget, setRelationTarget] = useState<{ id: string; label: string } | null>(null);

  const scopeCtx = useMemo(
    () => ({ userDepartment, canSwitchScope }),
    [userDepartment, canSwitchScope]
  );

  const termsQuery = useQuery({
    queryKey: ["glossary", "entry-terms", appliedFilter, termsPage, termsPageSize, scopeCtx],
    enabled: !similarOpen,
    queryFn: () =>
      getGlossaryPort().queryEntryTerms({
        filter: appliedFilter,
        page: termsPage,
        pageSize: termsPageSize,
        userDepartment,
        canSwitchScope,
      }),
  });

  const termsTotal = termsQuery.data?.total ?? 0;
  const termItems = termsQuery.data?.items ?? [];
  const termsSelectedCount = getSelectedCount(termsSelection, termsTotal);
  const termsHeaderState = getHeaderCheckState(termsSelection, termsTotal);

  const termsHeaderRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (termsHeaderRef.current) {
      termsHeaderRef.current.indeterminate = termsHeaderState === "indeterminate";
    }
  }, [termsHeaderState]);

  const saveEditMutation = useMutation({
    mutationFn: ({ id, translate }: { id: string; translate: string }) =>
      getGlossaryPort().updateEntryTermTranslate(id, translate),
    onSuccess: async () => {
      setEditingId(null);
      await onMutated();
      setNotice("已保存词条术语翻译修改");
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

  function beginInlineEdit(id: string, currentTranslate: string) {
    setEditingId(id);
    setEditDraft(currentTranslate);
  }

  function runExactQuery() {
    setQueryMode("exact");
    setSimilarOpen(false);
    setAppliedFilter({ ...draftFilter });
    setTermsPage(1);
    setTermsSelection(createEmptySelection());
    setEditingId(null);
  }

  function runSimilarQuery(threshold = similarThreshold) {
    setSimilarThreshold(threshold);
    setSimilarFilter({ ...draftFilter });
    setSimilarOpen(true);
    setTermsSelection(createEmptySelection());
    setEditingId(null);
  }

  function resetQuery() {
    setQueryMode("exact");
    setSimilarOpen(false);
    setThresholdModalOpen(false);
    setDraftFilter({});
    setAppliedFilter({});
    setTermsPage(1);
    setTermsSelection(createEmptySelection());
    setEditingId(null);
  }

  const termsTotalPages = Math.max(1, Math.ceil(termsTotal / termsPageSize));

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
          aria-label="词条术语沉淀"
          className="flex shrink-0 border-b border-slate-200 px-4"
        >
          <button
            type="button"
            role="tab"
            aria-selected
            className="px-4 py-3 text-xs font-semibold border-b-2 border-blue-600 text-blue-600 cursor-pointer"
          >
            术语查询
          </button>
        </div>

        <div className="flex shrink-0 flex-wrap items-end gap-2 border-b border-slate-100 px-4 py-3">
          <label className="flex flex-col gap-1 text-[10px] font-medium text-slate-500">
            关键字
            <input
              type="search"
              aria-label="关键字"
              placeholder="输入关键字"
              value={draftFilter.keyword ?? ""}
              onChange={(e) => setDraftFilter((f) => ({ ...f, keyword: e.target.value }))}
              className="w-40 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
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
              className="w-40 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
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
                  language: e.target.value as EntryTermFilter["language"],
                }))
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="">全部</option>
              {GLOSSARY_LANGUAGES.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.label}
                </option>
              ))}
            </select>
          </label>
          {canSwitchScope && (
            <label className="flex flex-col gap-1 text-[10px] font-medium text-slate-500">
              可见范围
              <select
                aria-label="可见范围"
                value={draftFilter.visibleScope ?? ""}
                onChange={(e) =>
                  setDraftFilter((f) => ({
                    ...f,
                    visibleScope: e.target.value as EntryTermFilter["visibleScope"],
                  }))
                }
                className="rounded-lg border border-blue-300 bg-blue-50/40 px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="">全部部门</option>
                {GLOSSARY_SCOPES.map((scope) => (
                  <option key={scope} value={scope}>
                    {scope}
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

        {similarOpen ? (
          <TermRecommendPanel
            kind="entry"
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
                共 {termsTotal} 条 · 双击「翻译」单元格或点编辑可直接修改
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50">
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
                    <th className="py-2.5 px-3">Comment</th>
                    <th className="py-2.5 px-3 w-20">语种</th>
                    <th className="py-2.5 px-3 w-28">可见范围</th>
                    <th className="py-2.5 px-3 w-24">词条审核员</th>
                    <th className="py-2.5 px-3 w-36 text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {termItems.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-400">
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
                                aria-label="编辑词条术语翻译"
                                value={editDraft}
                                onChange={(e) => setEditDraft(e.target.value)}
                                className="w-full rounded border border-blue-400 px-2 py-1 text-xs focus:outline-none"
                              />
                            ) : (
                              <span title="双击可编辑">{row.translate}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{row.comment}</td>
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

            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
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
        kind="entry"
        onClose={() => setRelationTarget(null)}
      />
    </div>
  );
}
