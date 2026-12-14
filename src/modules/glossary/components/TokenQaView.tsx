import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Search, X } from "lucide-react";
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
  GlossaryProductOption,
  GlossaryQaLanguage,
  TokenConflictFilter,
} from "../domain/types";

interface TokenQaViewProps {
  productOptions: readonly GlossaryProductOption[];
  onMutated: () => Promise<void>;
}

export function TokenQaView({ productOptions, onMutated }: TokenQaViewProps) {
  const [productId, setProductId] = useState("prod-develop");
  const [language, setLanguage] = useState<GlossaryQaLanguage>("english");
  const [view, setView] = useState<"pending" | "exempt">("pending");
  const [selectedTokenId, setSelectedTokenId] = useState("");
  const [draftKeyword, setDraftKeyword] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [selection, setSelection] = useState<CrossPageSelection>(() => createEmptySelection());
  const [notice, setNotice] = useState<string | null>(null);

  const appliedFilter: TokenConflictFilter = useMemo(
    () => ({
      productId,
      language,
      tokenId: selectedTokenId || undefined,
      keyword: appliedKeyword,
      view,
    }),
    [productId, language, selectedTokenId, appliedKeyword, view]
  );

  const qaQuery = useQuery({
    queryKey: ["glossary", "token-qa", appliedFilter, page, pageSize],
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
  const buckets = data?.buckets ?? [];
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

  const calibrateMutation = useMutation({
    mutationFn: (overrideSelection?: CrossPageSelection) =>
      getGlossaryPort().calibrateTokenConflicts(overrideSelection ?? selection, appliedFilter),
    onSuccess: async (res) => {
      setSelection(createEmptySelection());
      await onMutated();
      setNotice(
        `已按标准词元校准 ${res.affectedCount} 条译文并自动消警，同步回流至词条管理待提交。`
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

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const anyBusy =
    calibrateMutation.isPending ||
    variantMutation.isPending ||
    rejectMutation.isPending ||
    exemptMutation.isPending;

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
              aria-label="词元质检产品树"
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                setSelectedTokenId("");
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
              aria-label="词元质检语种"
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value as GlossaryQaLanguage);
                setSelectedTokenId("");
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
              aria-label="搜索命中词元或词条"
              placeholder="搜索词元、词条或译文..."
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
          </div>

          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            本周自动消警：{weeklyAutoResolved}
          </span>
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
              }}
              className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                view === "exempt" ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              已豁免（{exemptCount}）
            </button>
          </fieldset>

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

        {buckets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setSelectedTokenId("");
                setPage(1);
                setSelection(createEmptySelection());
              }}
              className={`rounded-lg border px-2.5 py-1 text-xs cursor-pointer transition-colors ${
                selectedTokenId === ""
                  ? "border-blue-600 bg-blue-50 text-blue-700 font-semibold"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              全部词元（{view === "pending" ? pendingCount : exemptCount}）
            </button>
            {buckets.map((bucket) => (
              <button
                key={bucket.tokenId}
                type="button"
                onClick={() => {
                  setSelectedTokenId(bucket.tokenId);
                  setPage(1);
                  setSelection(createEmptySelection());
                }}
                className={`rounded-lg border px-2.5 py-1 text-xs cursor-pointer transition-colors ${
                  selectedTokenId === bucket.tokenId
                    ? "border-blue-600 bg-blue-50 text-blue-700 font-semibold"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {bucket.token} → {bucket.standardTranslate}（{bucket.count}）
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs">
          <div className="flex items-center gap-2 font-medium text-blue-900">
            <span>
              已选 <strong>{selectedCount}</strong> 条（共 {total} 条）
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
                    aria-label="全选当前筛选词元冲突"
                    checked={headerState === "checked"}
                    onChange={() => setSelection((cur) => toggleSelectAll(cur, total))}
                    className="h-3.5 w-3.5 rounded border-slate-300 cursor-pointer"
                  />
                </th>
                <th className="py-2.5 px-3 w-48">词条</th>
                <th className="py-2.5 px-3 w-44">命中词元规范</th>
                <th className="py-2.5 px-3">当前译文 → 校准预览</th>
                <th className="py-2.5 px-3 w-24">翻译状态</th>
                <th className="py-2.5 px-3 w-44 text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    当前产品暂无待校准词元告警
                  </td>
                </tr>
              ) : (
                items.map((row) => {
                  const checked = isRowSelected(selection, row.id);
                  const diff = computeWordDiff(row.productTranslate, row.previewTranslate);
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
                          aria-label={`选择词元告警 ${row.term}`}
                          checked={checked}
                          onChange={() =>
                            setSelection((cur) => toggleRowSelection(cur, row.id, total))
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{row.term}</div>
                        <div className="text-[11px] text-slate-500">
                          comment：{row.comment} · {row.source}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">
                          {row.token} →{" "}
                          <span className="text-emerald-700 font-mono">
                            {row.standardTranslate}
                          </span>
                        </div>
                        <div className="text-[11px] text-red-600 font-mono">
                          禁译：{row.forbiddenWord}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] space-y-1">
                        <div className="text-slate-700">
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
                        </div>
                        <div className="text-slate-900">
                          →{" "}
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
                                calibrateMutation.mutate({
                                  mode: "include",
                                  ids: new Set([row.id]),
                                })
                              }
                              className="text-blue-600 font-semibold hover:underline cursor-pointer"
                            >
                              校准
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                variantMutation.mutate({ mode: "include", ids: new Set([row.id]) })
                              }
                              className="text-amber-700 hover:underline cursor-pointer"
                            >
                              纳变体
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
              aria-label="词元质检每页条数"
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
    </div>
  );
}
