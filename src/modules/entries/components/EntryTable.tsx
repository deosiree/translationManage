import { useEffect, useRef, useState } from "react";
import {
  getProductSelection,
  type MultiProductSelection,
} from "@/shared/selection/multiProductSelection";
import {
  ENTRY_LANGUAGES,
  type EntryColumnKey,
  TRANSLATE_STATUS_OPTIONS,
} from "../domain/constants";
import { type HeaderCheckState, isRowSelected } from "../domain/selection";
import type { EntryEditablePatch, EntryLanguageCode, EntryRecord } from "../domain/types";

interface EntryTableProps {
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
  onToggleSelectAll: () => void;
  onToggleRow: (entry: EntryRecord) => void;
  onStartEdit: (entry: EntryRecord) => void;
  onCancelEdit: () => void;
  onSaveEdit: (entryId: string, patch: EntryEditablePatch) => Promise<unknown>;
  onSinglePreTranslate: (entry: EntryRecord) => void;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}

const STATUS_LABELS = new Map(TRANSLATE_STATUS_OPTIONS.map((item) => [item.value, item.label]));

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
  onToggleSelectAll,
  onToggleRow,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onSinglePreTranslate,
  onPageChange,
  onPageSizeChange,
}: EntryTableProps) {
  const headerCheckboxRef = useRef<HTMLInputElement>(null);
  const [editDraft, setEditDraft] = useState<{
    comment: string;
    translations: Record<EntryLanguageCode, string>;
  } | null>(null);

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = headerCheckState === "indeterminate";
    }
  }, [headerCheckState]);

  const colSet = new Set(visibleColumns);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  function beginEdit(row: EntryRecord) {
    setEditDraft({
      comment: row.comment,
      translations: { ...row.translations },
    });
    onStartEdit(row);
  }

  async function confirmSave(rowId: string) {
    if (!editDraft) return;
    await onSaveEdit(rowId, {
      comment: editDraft.comment,
      translations: editDraft.translations,
    });
    setEditDraft(null);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="min-h-0 flex-1 overflow-auto">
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
              {colSet.has("entry") && <th className="py-2.5 px-3 min-w-[200px]">词条</th>}
              {colSet.has("comment") && <th className="py-2.5 px-3 min-w-[140px]">Comment</th>}
              {ENTRY_LANGUAGES.map(
                (lang) =>
                  colSet.has(lang.code) && (
                    <th key={lang.code} className="py-2.5 px-3 min-w-[160px]">
                      {lang.label}翻译
                    </th>
                  )
              )}
              {colSet.has("translateStatus") && (
                <th className="py-2.5 px-3 min-w-[90px]">翻译状态</th>
              )}
              {colSet.has("tag") && <th className="py-2.5 px-3">tag</th>}
              {colSet.has("entrySource") && <th className="py-2.5 px-3">词条来源</th>}
              {colSet.has("diFileName") && <th className="py-2.5 px-3">辞典名称</th>}
              {colSet.has("updater") && <th className="py-2.5 px-3">修改人</th>}
              {colSet.has("updatedAt") && <th className="py-2.5 px-3">修改时间</th>}
              <th className="py-2.5 px-3 text-right min-w-[120px]">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={14} className="py-12 text-center text-slate-400">
                  正在加载词条数据...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={14} className="py-12 text-center text-slate-400">
                  当前产品暂无匹配词条，请调整筛选条件或切换左侧产品节点
                </td>
              </tr>
            ) : (
              items.map((row, idx) => {
                const checked = isRowSelected(
                  getProductSelection(selection, row.productId),
                  row.id
                );
                const isEditing = editingEntryId === row.id && editDraft !== null;
                return (
                  <tr
                    key={row.id}
                    className={`border-b border-slate-100 hover:bg-slate-50/80 ${
                      row.isDirty ? "bg-amber-50/40" : checked ? "bg-blue-50/40" : ""
                    }`}
                  >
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
                      <td className="py-2 px-2 font-mono text-slate-400">
                        {(page - 1) * pageSize + idx + 1}
                      </td>
                    )}
                    {colSet.has("entry") && (
                      <td className="py-2 px-3">
                        <div className="font-medium text-slate-900 flex items-center gap-1.5">
                          <span>{row.entry}</span>
                          {row.isDirty && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                              待提交
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">{row.key}</div>
                      </td>
                    )}
                    {colSet.has("comment") && (
                      <td className="py-2 px-3 text-slate-600">
                        {isEditing ? (
                          <input
                            type="text"
                            aria-label="编辑 Comment"
                            value={editDraft.comment}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, comment: e.target.value })
                            }
                            className="w-full rounded border border-blue-400 px-2 py-1 text-xs focus:outline-none"
                          />
                        ) : (
                          row.comment || "-"
                        )}
                      </td>
                    )}
                    {ENTRY_LANGUAGES.map(
                      (lang) =>
                        colSet.has(lang.code) && (
                          <td key={lang.code} className="py-2 px-3 text-slate-700">
                            {isEditing ? (
                              <input
                                type="text"
                                aria-label={`编辑${lang.label}翻译`}
                                value={editDraft.translations[lang.code]}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    translations: {
                                      ...editDraft.translations,
                                      [lang.code]: e.target.value,
                                    },
                                  })
                                }
                                className="w-full rounded border border-blue-400 px-2 py-1 text-xs focus:outline-none"
                              />
                            ) : (
                              row.translations[lang.code] || (
                                <span className="text-slate-300">-</span>
                              )
                            )}
                          </td>
                        )
                    )}
                    {colSet.has("translateStatus") && (
                      <td className="py-2 px-3">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                          {STATUS_LABELS.get(row.translateStatus) ?? row.translateStatus}
                        </span>
                      </td>
                    )}
                    {colSet.has("tag") && <td className="py-2 px-3 text-slate-600">{row.tag}</td>}
                    {colSet.has("entrySource") && (
                      <td className="py-2 px-3 font-mono text-slate-600">{row.entrySource}</td>
                    )}
                    {colSet.has("diFileName") && (
                      <td className="py-2 px-3 text-slate-600">{row.diFileName}</td>
                    )}
                    {colSet.has("updater") && (
                      <td className="py-2 px-3 text-slate-600">{row.updater}</td>
                    )}
                    {colSet.has("updatedAt") && (
                      <td className="py-2 px-3 text-slate-500">{row.updatedAt}</td>
                    )}
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={savingInline}
                            onClick={() => confirmSave(row.id)}
                            className="rounded bg-blue-600 px-2 py-1 text-[11px] text-white hover:bg-blue-700 cursor-pointer"
                          >
                            保存
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditDraft(null);
                              onCancelEdit();
                            }}
                            className="rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            取消
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => beginEdit(row)}
                            className="text-blue-600 hover:underline cursor-pointer"
                          >
                            编辑
                          </button>
                          <button
                            type="button"
                            onClick={() => onSinglePreTranslate(row)}
                            className="text-slate-700 hover:text-blue-600 hover:underline cursor-pointer"
                          >
                            预翻译
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex items-center gap-3">
          <span>
            共 {total} 条 · 第 {page} / {totalPages} 页
          </span>
          <select
            aria-label="每页条数"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs focus:outline-none"
          >
            <option value={20}>20 条/页</option>
            <option value={50}>50 条/页</option>
            <option value={100}>100 条/页</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            上一页
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            下一页
          </button>
        </div>
      </div>
    </div>
  );
}
