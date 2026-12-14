import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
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
import { computeWordDiff, GLOSSARY_QA_LANGUAGES } from "../domain/constants";
import type {
  EntryConflictFilter,
  GlossaryProductOption,
  GlossaryQaLanguage,
  GroupedEntryConflictItem,
} from "../domain/types";

interface EntryQaViewProps {
  productOptions: readonly GlossaryProductOption[];
  onMutated: () => Promise<void>;
}

export function EntryQaView({ productOptions, onMutated }: EntryQaViewProps) {
  const [productId, setProductId] = useState("prod-develop");
  const [language, setLanguage] = useState<GlossaryQaLanguage>("english");
  const [view, setView] = useState<"pending" | "exempt">("pending");
  const [translateStatusFilter, setTranslateStatusFilter] = useState<
    "" | "pending_review" | "rejected"
  >("");
  const [draftKeyword, setDraftKeyword] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [selection, setSelection] = useState<CrossPageSelection>(() => createEmptySelection());
  const [notice, setNotice] = useState<string | null>(null);
  const [tweakItem, setTweakItem] = useState<GroupedEntryConflictItem | null>(null);
  const [tweakText, setTweakText] = useState("");

  const appliedFilter: EntryConflictFilter = useMemo(
    () => ({
      productId,
      language,
      keyword: appliedKeyword,
      view,
      translateStatusFilter: view === "pending" ? translateStatusFilter : "",
    }),
    [productId, language, appliedKeyword, view, translateStatusFilter]
  );

  const qaQuery = useQuery({
    queryKey: ["glossary", "entry-qa", appliedFilter, page, pageSize],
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
  const selectedCount = getSelectedCount(selection, total);
  const headerState = getHeaderCheckState(selection, total);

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
      setNotice(`已用产品译文刷新 ${res.affectedCount} 条术语库标准并自动消警。`);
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
      setNotice("已微调并同步两端译文，该冲突已自动消警并回流至词条管理。");
    },
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const anyBusy =
    alignMutation.isPending ||
    updateStdMutation.isPending ||
    rejectMutation.isPending ||
    exemptMutation.isPending ||
    tweakMutation.isPending;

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

      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="质检产品树"
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                setPage(1);
                setSelection(createEmptySelection());
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
            >
              {productOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.path}（{opt.entryCount} 条）
                </option>
              ))}
            </select>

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

            <input
              type="search"
              aria-label="搜索冲突词条或译文"
              placeholder="搜索词条、comment 或译文..."
              value={draftKeyword}
              onChange={(e) => setDraftKeyword(e.target.value)}
              className="w-52 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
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
                setTranslateStatusFilter("");
                setPage(1);
                setSelection(createEmptySelection());
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重置</span>
            </button>
          </div>

          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            本周自动消警：{weeklyAutoResolved}
          </span>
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
                  setTranslateStatusFilter("");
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

            {view === "pending" && (
              <select
                aria-label="翻译状态筛选"
                value={translateStatusFilter}
                onChange={(e) => {
                  setTranslateStatusFilter(e.target.value as "" | "pending_review" | "rejected");
                  setPage(1);
                  setSelection(createEmptySelection());
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
              >
                <option value="">翻译状态：全部待消警</option>
                <option value="pending_review">待审核</option>
                <option value="rejected">审核不通过</option>
              </select>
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
              已选 <strong>{selectedCount}</strong> 条（共 {total} 条 · 按「词条 +
              comment」字典序聚合）
            </span>
            {selectedCount > 0 && (
              <button
                type="button"
                onClick={() => setSelection(createEmptySelection())}
                className="text-blue-600 hover:underline cursor-pointer"
              >
                清空勾选
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {view === "pending" ? (
              <>
                <button
                  type="button"
                  disabled={selectedCount === 0 || anyBusy}
                  onClick={() => alignMutation.mutate(undefined)}
                  className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                >
                  对齐库（{selectedCount}）
                </button>
                <button
                  type="button"
                  disabled={selectedCount === 0 || anyBusy}
                  onClick={() => updateStdMutation.mutate(undefined)}
                  className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                >
                  更新术语库（{selectedCount}）
                </button>
                <button
                  type="button"
                  disabled={selectedCount === 0 || anyBusy}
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

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-2.5 px-3 w-9">
                  <input
                    ref={headerRef}
                    type="checkbox"
                    aria-label="全选当前筛选词条冲突"
                    checked={headerState === "checked"}
                    onChange={() => setSelection((cur) => toggleSelectAll(cur, total))}
                    className="h-3.5 w-3.5 rounded border-slate-300 cursor-pointer"
                  />
                </th>
                <th className="py-2.5 px-3 w-56">词条</th>
                <th className="py-2.5 px-3">产品当前译文（左）</th>
                <th className="py-2.5 px-3">术语库标准译文（右）</th>
                <th className="py-2.5 px-3 w-24">翻译状态</th>
                <th className="py-2.5 px-3 w-52 text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    {view === "pending"
                      ? "当前产品该语种暂无待消警冲突（已对齐与一致项自动消警）"
                      : "当前产品暂无已豁免记录"}
                  </td>
                </tr>
              ) : (
                items.map((row) => {
                  const checked = isRowSelected(selection, row.id);
                  const diff = computeWordDiff(row.productTranslate, row.standardTranslate);
                  const isGrouped = row.groupSize > 1;
                  return (
                    <tr
                      key={row.id}
                      className={`border-b border-slate-100 last:border-none ${
                        isGrouped ? "border-l-4 border-l-blue-500" : ""
                      } ${checked ? "bg-blue-50/40" : "hover:bg-slate-50/70"}`}
                    >
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          aria-label={`选择冲突 ${row.term} ${row.productTranslate}`}
                          checked={checked}
                          onChange={() =>
                            setSelection((cur) => toggleRowSelection(cur, row.id, total))
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-slate-900">{row.term}</span>
                          {isGrouped && row.groupIndex === 0 && (
                            <span className="rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                              同词条 {row.groupSize} 项待消歧
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          comment：{row.comment} · {row.source}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-800">
                        {diff.leftParts.map((part) =>
                          part.changed ? (
                            <span
                              key={part.id}
                              className="bg-red-100 text-red-700 line-through px-1 rounded font-semibold"
                            >
                              {part.text}
                            </span>
                          ) : (
                            <span key={part.id}>{part.text}</span>
                          )
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-800">
                        <div>
                          {diff.rightParts.map((part) =>
                            part.changed ? (
                              <span
                                key={part.id}
                                className="bg-emerald-100 text-emerald-800 px-1 rounded font-semibold"
                              >
                                {part.text}
                              </span>
                            ) : (
                              <span key={part.id}>{part.text}</span>
                            )
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 font-sans mt-0.5">
                          标准术语引用 {row.referenceCount} 次
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                            row.translateStatus === "rejected"
                              ? "bg-red-50 text-red-700 border-red-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          {row.translateStatus === "rejected" ? "审核不通过" : "待审核"}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                        {view === "pending" ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                alignMutation.mutate({ mode: "include", ids: new Set([row.id]) })
                              }
                              className="text-blue-600 font-semibold hover:underline cursor-pointer"
                            >
                              对齐库
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateStdMutation.mutate({
                                  mode: "include",
                                  ids: new Set([row.id]),
                                })
                              }
                              className="text-amber-700 font-medium hover:underline cursor-pointer"
                            >
                              更新库
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                rejectMutation.mutate({ mode: "include", ids: new Set([row.id]) })
                              }
                              className="text-red-600 hover:underline cursor-pointer"
                            >
                              不通过
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTweakItem(row);
                                setTweakText(row.standardTranslate);
                              }}
                              className="inline-flex items-center gap-0.5 text-slate-700 hover:text-blue-600 hover:underline cursor-pointer"
                            >
                              <SlidersHorizontal className="h-3 w-3" />
                              <span>微调</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              exemptMutation.mutate({
                                exempt: false,
                                overrideSelection: { mode: "include", ids: new Set([row.id]) },
                              })
                            }
                            className="text-blue-600 font-semibold hover:underline cursor-pointer"
                          >
                            取消豁免
                          </button>
                        )}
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
              aria-label="词条质检每页条数"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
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

      {tweakItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="微调译文对比"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">微调译文：{tweakItem.term}</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  comment：{tweakItem.comment} · {tweakItem.source}
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭微调弹窗"
                onClick={() => setTweakItem(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3 space-y-1">
                <div className="font-semibold text-blue-800">产品当前译文</div>
                <div className="font-mono text-slate-900">{tweakItem.productTranslate}</div>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-1">
                <div className="font-semibold text-amber-800">术语库标准译文</div>
                <div className="font-mono text-slate-900">{tweakItem.standardTranslate}</div>
              </div>
            </div>

            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-slate-700">统一后的最终译文</span>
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
                onClick={() => tweakMutation.mutate({ id: tweakItem.id, text: tweakText })}
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                同步修改两端并消警
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
