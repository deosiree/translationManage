import { useEffect, useRef, useState } from "react";
import { type AggregateGroup, groupRows, isAggregateConfigValid } from "@/shared/aggregate";
import {
  getProductSelection,
  type MultiProductSelection,
} from "@/shared/selection/multiProductSelection";
import {
  DIFF_STATUS_OPTIONS,
  ENTRY_LANGUAGES,
  type EntryColumnKey,
  REVIEW_STATUS_OPTIONS,
} from "../domain/constants";
import { type HeaderCheckState, isRowSelected } from "../domain/selection";
import type { EntryEditablePatch, EntryLanguageCode, EntryRecord } from "../domain/types";

export interface EntryTableProps {
  items: readonly EntryRecord[];
  total: number;
  page: number;
  pageSize: number;
  loading: boolean;
  selection: MultiProductSelection;
  headerCheckState: HeaderCheckState;
  visibleColumns: readonly EntryColumnKey[];
  editingEntryId: string | null;
  savingInline: boolean;
  canEdit: boolean;
  /** 聚合字段；null 表示取消聚合（默认）。 */
  aggregateFields: readonly string[] | null;
  /** 聚合切换中的感知延迟（骨架屏）。 */
  aggregateBusy?: boolean;
  /** 每次聚合/取消聚合完成时自增，重放 Impact Frame 动画。 */
  impactKey?: number;
  /** 聚合模式下的组页（由 hook 按全量过滤结果分组后切页）。 */
  pageGroups?: readonly AggregateGroup<EntryRecord>[] | null;
  /** 视口总行数：聚合时=组数，否则=筛选词条数。 */
  displayTotal?: number;
  onToggleSelectAll: () => void;
  onToggleRow: (entry: EntryRecord) => void;
  onStartEdit: (entry: EntryRecord) => void;
  onCancelEdit: () => void;
  onSaveEdit: (entry: EntryRecord, patch: EntryEditablePatch) => Promise<unknown>;
  onSaveGroupEdit?: (
    entries: readonly EntryRecord[],
    patch: EntryEditablePatch
  ) => Promise<unknown>;
  onOpenGroupDetail?: (group: AggregateGroup<EntryRecord>) => void;
  onSinglePreTranslate: (entry: EntryRecord) => void;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}

const STATUS_LABEL = new Map(REVIEW_STATUS_OPTIONS.map((item) => [item.value, item.label]));
const DIFF_STATUS_LABEL = new Map(DIFF_STATUS_OPTIONS.map((item) => [item.value, item.label]));

interface RowEditDraft {
  translations: Record<EntryLanguageCode, string>;
  /** 打开编辑时的原始翻译，用于只提交实际变化的语种（INV-01）。 */
  origin: Record<EntryLanguageCode, string>;
}

export function EntryTable({
  items,
  total,
  page,
  pageSize,
  loading,
  selection,
  headerCheckState,
  visibleColumns,
  editingEntryId,
  savingInline,
  canEdit,
  aggregateFields,
  aggregateBusy = false,
  impactKey = 0,
  pageGroups = null,
  displayTotal,
  onToggleSelectAll,
  onToggleRow,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onSaveGroupEdit,
  onOpenGroupDetail,
  onSinglePreTranslate,
  onPageChange,
  onPageSizeChange,
}: EntryTableProps) {
  const headerCheckboxRef = useRef<HTMLInputElement>(null);
  const [editDraft, setEditDraft] = useState<RowEditDraft | null>(null);
  const [groupEditDraft, setGroupEditDraft] = useState<RowEditDraft | null>(null);
  const [editingGroupKey, setEditingGroupKey] = useState<string | null>(null);

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = headerCheckState === "indeterminate";
    }
  }, [headerCheckState]);

  const colSet = new Set(visibleColumns);
  const aggregating =
    aggregateFields !== null &&
    isAggregateConfigValid(aggregateFields) &&
    aggregateFields.length > 0;
  const groups = aggregating ? (pageGroups ?? groupRows(items, aggregateFields ?? [])) : [];
  const shownTotal = aggregating ? (displayTotal ?? groups.length) : total;
  const totalPages = Math.max(1, Math.ceil(shownTotal / pageSize));

  function beginEdit(row: EntryRecord) {
    setGroupEditDraft(null);
    setEditingGroupKey(null);
    setEditDraft({
      translations: { ...row.translations },
      origin: { ...row.translations },
    });
    onStartEdit(row);
  }

  function changedTranslations(draft: RowEditDraft): Partial<Record<EntryLanguageCode, string>> {
    const changed: Partial<Record<EntryLanguageCode, string>> = {};
    for (const lang of ENTRY_LANGUAGES) {
      if (draft.translations[lang.code] !== draft.origin[lang.code]) {
        changed[lang.code] = draft.translations[lang.code];
      }
    }
    return changed;
  }

  async function confirmSave(row: EntryRecord) {
    if (!editDraft) return;
    const translations = changedTranslations(editDraft);
    if (Object.keys(translations).length === 0) {
      setEditDraft(null);
      onCancelEdit();
      return;
    }
    await onSaveEdit(row, { translations });
    setEditDraft(null);
  }

  function beginGroupEdit(group: AggregateGroup<EntryRecord>) {
    const first = group.rows[0];
    if (!first) return;
    setEditDraft(null);
    setEditingGroupKey(group.groupKey);
    setGroupEditDraft({
      translations: { ...first.translations },
      origin: { ...first.translations },
    });
  }

  async function confirmGroupSave(group: AggregateGroup<EntryRecord>) {
    if (!groupEditDraft || !onSaveGroupEdit) return;
    const translations = changedTranslations(groupEditDraft);
    if (Object.keys(translations).length > 0) {
      await onSaveGroupEdit(group.rows, { translations });
    }
    setGroupEditDraft(null);
    setEditingGroupKey(null);
  }

  function renderTranslationCell(row: EntryRecord, lang: EntryLanguageCode, editable: boolean) {
    if (editable && editDraft) {
      return (
        <input
          type="text"
          aria-label={`编辑${ENTRY_LANGUAGES.find((l) => l.code === lang)?.label ?? lang}翻译`}
          value={editDraft.translations[lang]}
          onChange={(e) =>
            setEditDraft({
              ...editDraft,
              translations: { ...editDraft.translations, [lang]: e.target.value },
            })
          }
          className="w-full rounded border border-blue-400 px-2 py-1 text-xs focus:outline-none"
        />
      );
    }
    return <span className="text-slate-700">{row.translations[lang] || "-"}</span>;
  }

  function renderReviewCell(row: EntryRecord, lang: EntryLanguageCode) {
    const status = row.reviewByLanguage[lang] ?? "pending_review";
    return (
      <span
        className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium ${
          status === "approved"
            ? "bg-emerald-50 text-emerald-700"
            : status === "rejected"
              ? "bg-red-50 text-red-700"
              : "bg-amber-50 text-amber-700"
        }`}
      >
        {STATUS_LABEL.get(status) ?? status}
      </span>
    );
  }

  function renderDiffCell(row: EntryRecord, lang: EntryLanguageCode) {
    const status = row.diffStatusByLanguage?.[lang] ?? "synced";
    const tone =
      status === "conflict"
        ? "bg-red-100/80 font-medium text-red-950"
        : status === "modified"
          ? "bg-amber-100/80 font-medium text-amber-950"
          : status === "committed"
            ? "bg-blue-100/80 font-medium text-blue-950"
            : "bg-slate-100 text-slate-600";
    return (
      <td
        key={`diff:${lang}`}
        data-diff-status={status}
        className="py-2 px-3"
        title={DIFF_STATUS_LABEL.get(status) ?? status}
      >
        <span className={`inline-flex rounded px-1.5 py-0.5 text-[10px] ${tone}`}>
          {DIFF_STATUS_LABEL.get(status) ?? status}
        </span>
      </td>
    );
  }

  function renderRowCells(row: EntryRecord, indexLabel: string, editable: boolean) {
    const checked = isRowSelected(getProductSelection(selection, row.productId), row.id);
    const isEditing =
      editable && editingEntryId === `${row.productId}::${row.id}` && editDraft !== null;
    return (
      <>
        <td className="py-2 px-3">
          <input
            type="checkbox"
            aria-label={`选择词条 ${row.entry}`}
            checked={checked}
            onChange={() => onToggleRow(row)}
            className="cursor-pointer"
          />
        </td>
        {colSet.has("index") && (
          <td className="py-2 px-2 font-mono text-slate-400">{indexLabel}</td>
        )}
        {colSet.has("comment") && (
          <td className="py-2 px-3 text-slate-600">{row.comment || "-"}</td>
        )}
        {colSet.has("entry") && (
          <td className="py-2 px-3">
            <div className="font-medium text-slate-900 flex flex-wrap items-center gap-1.5">
              <span>{row.entry}</span>
              {row.hasConflict && (
                <span className="rounded bg-red-100/80 px-1.5 py-0.5 text-[10px] font-medium text-red-950">
                  冲突
                </span>
              )}
              {row.similarityScore !== undefined && (
                <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                  相似度 {Math.round(row.similarityScore * 100)}%
                </span>
              )}
            </div>
          </td>
        )}
        {ENTRY_LANGUAGES.map(
          (lang) =>
            colSet.has(lang.code) && (
              <td
                key={lang.code}
                data-modified={row.modifiedLangs?.includes(lang.code) ? "true" : undefined}
                className={`py-2 px-3 text-slate-700 ${
                  row.modifiedLangs?.includes(lang.code)
                    ? "bg-amber-100/80 font-medium text-amber-950"
                    : ""
                }`}
              >
                {renderTranslationCell(row, lang.code, isEditing)}
              </td>
            )
        )}
        {ENTRY_LANGUAGES.map(
          (lang) =>
            colSet.has(`review:${lang.code}`) && (
              <td key={`review:${lang.code}`} className="py-2 px-3">
                {renderReviewCell(row, lang.code)}
              </td>
            )
        )}
        {ENTRY_LANGUAGES.map(
          (lang) => colSet.has(`diff:${lang.code}`) && renderDiffCell(row, lang.code)
        )}
        {colSet.has("tag") && <td className="py-2 px-3 text-slate-600">{row.tag}</td>}
        {colSet.has("entrySource") && (
          <td className="py-2 px-3 text-slate-600">{row.entrySource}</td>
        )}
        {colSet.has("diFileName") && <td className="py-2 px-3 text-slate-600">{row.diFileName}</td>}
        {colSet.has("updater") && <td className="py-2 px-3 text-slate-600">{row.updater}</td>}
        {colSet.has("updatedAt") && <td className="py-2 px-3 text-slate-500">{row.updatedAt}</td>}
        <td className="py-2 px-3 text-right">
          <div className="inline-flex items-center gap-1.5">
            {isEditing ? (
              <>
                <button
                  type="button"
                  disabled={savingInline}
                  onClick={() => confirmSave(row)}
                  className="rounded bg-blue-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  保存
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditDraft(null);
                    onCancelEdit();
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  取消
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => beginEdit(row)}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  编辑
                </button>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => onSinglePreTranslate(row)}
                  className="rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] text-blue-700 hover:bg-blue-100 disabled:opacity-40 cursor-pointer"
                >
                  预翻译
                </button>
              </>
            )}
          </div>
        </td>
      </>
    );
  }

  const columnCount =
    (colSet.has("index") ? 1 : 0) +
    visibleColumns.filter((key) => key !== "index").length +
    (aggregating ? 1 : 0) +
    2; // checkbox + 操作列

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col rounded-xl border border-slate-200 bg-white overflow-hidden"
      data-impact-key={impactKey}
    >
      {aggregateBusy && (
        <>
          <div
            role="status"
            aria-label="聚合切换中"
            className="absolute inset-0 z-30 flex items-center justify-center bg-white/55 backdrop-blur-[1px]"
          >
            <div className="skeleton-line h-4 w-40 rounded" />
            <span className="ml-2 text-xs font-medium text-indigo-700">正在切换聚合视图…</span>
          </div>
          <div className="skeleton-line absolute inset-x-0 top-0 z-20 h-0.5" />
        </>
      )}
      {!aggregateBusy && impactKey > 0 && (
        <div
          key={`impact-${impactKey}`}
          aria-hidden="true"
          className="impact-frame absolute inset-0 z-20 rounded-xl border-2 border-indigo-400/70 bg-indigo-50/40"
        />
      )}
      <div
        className={
          aggregateBusy ? "min-h-0 flex-1 overflow-auto opacity-40" : "min-h-0 flex-1 overflow-auto"
        }
      >
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 z-10">
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <th className="py-2.5 px-3 w-10">
                <input
                  ref={headerCheckboxRef}
                  type="checkbox"
                  aria-label="全选当前筛选的全部词条"
                  title={`勾选/取消勾选当前筛选全部 ${total} 条词条`}
                  disabled={total === 0}
                  checked={headerCheckState === "checked"}
                  onChange={onToggleSelectAll}
                  className="cursor-pointer"
                />
              </th>
              {colSet.has("index") && <th className="py-2.5 px-2 w-14">序号</th>}
              {colSet.has("comment") && <th className="py-2.5 px-3 min-w-[140px]">Comment</th>}
              {colSet.has("entry") && <th className="py-2.5 px-3 min-w-[200px]">词条</th>}
              {ENTRY_LANGUAGES.map(
                (lang) =>
                  colSet.has(lang.code) && (
                    <th key={lang.code} className="py-2.5 px-3 min-w-[160px]">
                      {lang.label}翻译
                    </th>
                  )
              )}
              {ENTRY_LANGUAGES.map(
                (lang) =>
                  colSet.has(`review:${lang.code}`) && (
                    <th key={`review:${lang.code}`} className="py-2.5 px-3 min-w-[96px]">
                      {lang.label}审核状态
                    </th>
                  )
              )}
              {ENTRY_LANGUAGES.map(
                (lang) =>
                  colSet.has(`diff:${lang.code}`) && (
                    <th key={`diff:${lang.code}`} className="py-2.5 px-3 min-w-[96px]">
                      {lang.label}差异状态
                    </th>
                  )
              )}
              {colSet.has("tag") && <th className="py-2.5 px-3">tag</th>}
              {colSet.has("entrySource") && <th className="py-2.5 px-3">词条来源</th>}
              {colSet.has("diFileName") && <th className="py-2.5 px-3">辞典名称</th>}
              {colSet.has("updater") && <th className="py-2.5 px-3">修改人</th>}
              {colSet.has("updatedAt") && <th className="py-2.5 px-3">修改时间</th>}
              {aggregating && <th className="py-2.5 px-3 min-w-[70px]">聚合数</th>}
              <th className="py-2.5 px-3 text-right min-w-[140px]">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={columnCount} className="py-12 text-center text-slate-400">
                  正在加载词条数据...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={columnCount} className="py-12 text-center text-slate-400">
                  当前产品暂无匹配词条，请调整筛选条件或切换左侧产品节点
                </td>
              </tr>
            ) : aggregating ? (
              groups.map((group, groupIdx) => {
                const head = group.rows[0];
                if (!head) return null;
                const isEditingGroup =
                  editingGroupKey === group.groupKey && groupEditDraft !== null;
                return (
                  <tr
                    key={group.groupKey}
                    className="border-b border-slate-100 hover:bg-slate-50/80"
                  >
                    <td className="py-2 px-3 text-slate-400">—</td>
                    {colSet.has("index") && (
                      <td className="py-2 px-2 font-mono text-slate-400">{groupIdx + 1}</td>
                    )}
                    {colSet.has("comment") && (
                      <td className="py-2 px-3 text-slate-600">{head.comment || "-"}</td>
                    )}
                    {colSet.has("entry") && (
                      <td className="py-2 px-3 font-medium text-slate-900">
                        {head.entry}
                        <div className="text-[11px] font-mono text-slate-400">{group.count} 条</div>
                      </td>
                    )}
                    {ENTRY_LANGUAGES.map(
                      (lang) =>
                        colSet.has(lang.code) && (
                          <td key={lang.code} className="py-2 px-3">
                            {isEditingGroup ? (
                              <input
                                type="text"
                                aria-label={`编辑组内${lang.label}翻译`}
                                value={groupEditDraft.translations[lang.code]}
                                onChange={(e) =>
                                  setGroupEditDraft({
                                    ...groupEditDraft,
                                    translations: {
                                      ...groupEditDraft.translations,
                                      [lang.code]: e.target.value,
                                    },
                                  })
                                }
                                className="w-full rounded border border-blue-400 px-2 py-1 text-xs focus:outline-none"
                              />
                            ) : (
                              <span className="text-slate-700">
                                {head.translations[lang.code] || "-"}
                              </span>
                            )}
                          </td>
                        )
                    )}
                    {ENTRY_LANGUAGES.map(
                      (lang) =>
                        colSet.has(`review:${lang.code}`) && (
                          <td key={`review:${lang.code}`} className="py-2 px-3">
                            {renderReviewCell(head, lang.code)}
                          </td>
                        )
                    )}
                    {ENTRY_LANGUAGES.map(
                      (lang) => colSet.has(`diff:${lang.code}`) && renderDiffCell(head, lang.code)
                    )}
                    {colSet.has("tag") && <td className="py-2 px-3 text-slate-600">{head.tag}</td>}
                    {colSet.has("entrySource") && (
                      <td className="py-2 px-3 text-slate-600">{head.entrySource}</td>
                    )}
                    {colSet.has("diFileName") && (
                      <td className="py-2 px-3 text-slate-600">{head.diFileName}</td>
                    )}
                    {colSet.has("updater") && (
                      <td className="py-2 px-3 text-slate-600">{head.updater}</td>
                    )}
                    {colSet.has("updatedAt") && (
                      <td className="py-2 px-3 text-slate-500">{head.updatedAt}</td>
                    )}
                    <td className="py-2 px-3">
                      <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] text-indigo-700">
                        聚合数 {group.count}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {onOpenGroupDetail && (
                          <button
                            type="button"
                            onClick={() => onOpenGroupDetail(group)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            详情
                          </button>
                        )}
                        {canEdit && !isEditingGroup && (
                          <button
                            type="button"
                            onClick={() => beginGroupEdit(group)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            编辑组
                          </button>
                        )}
                        {isEditingGroup && (
                          <>
                            <button
                              type="button"
                              disabled={savingInline}
                              onClick={() => confirmGroupSave(group)}
                              className="rounded bg-blue-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                            >
                              保存
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setGroupEditDraft(null);
                                setEditingGroupKey(null);
                              }}
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              取消
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              items.map((row, idx) => (
                <tr
                  key={`${row.productId}::${row.id}`}
                  data-entry-modified={row.isModified || row.isDirty ? "true" : undefined}
                  className={`border-b border-slate-100 hover:bg-slate-50/80 ${
                    row.isModified || row.isDirty ? "bg-amber-50/40" : ""
                  }`}
                >
                  {renderRowCells(row, String((page - 1) * pageSize + idx + 1), canEdit)}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="shrink-0 border-t border-slate-200 bg-white px-3 py-2 flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-600">
          第 {page} / {totalPages} 页，共 {shownTotal} 条
        </span>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1 text-slate-600">
            <span>每页</span>
            <select
              aria-label="每页条数"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="rounded border border-slate-300 bg-white px-1.5 py-1"
            >
              {[20, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
            <span>条</span>
          </label>
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            上一页
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            下一页
          </button>
        </div>
      </div>
    </div>
  );
}
