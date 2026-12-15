import { ArrowRightLeft, Columns3, Download, GitCommitVertical, Languages, X } from "lucide-react";
import { useState } from "react";
import { type EntryColumnKey, TABLE_COLUMN_DEFS } from "../domain/constants";

interface EntryToolbarProps {
  total: number;
  selectedCount: number;
  selectedProductCount: number;
  isAllSelected: boolean;
  dirtyCount: number;
  visibleColumns: readonly EntryColumnKey[];
  onVisibleColumnsChange: (next: EntryColumnKey[]) => void;
  onClearSelection: () => void;
  onOpenCommit: () => void;
  onOpenPreTranslate: () => void;
  canReview: boolean;
  onOpenReview: () => void;
  onOpenExport: () => void;
  onGoSync: () => void;
}

export function EntryToolbar({
  total,
  selectedCount,
  selectedProductCount,
  isAllSelected,
  dirtyCount,
  visibleColumns,
  onVisibleColumnsChange,
  onClearSelection,
  onOpenCommit,
  onOpenPreTranslate,
  canReview,
  onOpenReview,
  onOpenExport,
  onGoSync,
}: EntryToolbarProps) {
  const [colsOpen, setColsOpen] = useState(false);
  const colSet = new Set(visibleColumns);

  function toggleCol(key: EntryColumnKey) {
    if (colSet.has(key)) {
      onVisibleColumnsChange(visibleColumns.filter((k) => k !== key));
    } else {
      onVisibleColumnsChange([...visibleColumns, key]);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <span className="text-slate-600">
          共 <strong className="text-slate-900">{total}</strong> 条
        </span>

        {selectedCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-blue-700 font-medium">
            <span>
              已选 {selectedCount} 条（跨 {selectedProductCount} 个产品
              {isAllSelected ? "，全选筛选结果" : ""}）
            </span>
            <button
              type="button"
              onClick={onClearSelection}
              aria-label="清空选择"
              className="hover:text-blue-900 cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}
        {selectedCount > 0 && (
          <button
            type="button"
            onClick={onClearSelection}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            清空全部已选
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {dirtyCount > 0 && (
          <button
            type="button"
            title="冻结本地 DB 修改，供同步管理与对应 Git 远端分支做 Diff 对比"
            onClick={onOpenCommit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 cursor-pointer transition-colors"
          >
            <GitCommitVertical className="h-3.5 w-3.5" />
            <span>提交（{dirtyCount}）</span>
          </button>
        )}

        <button
          type="button"
          disabled={total === 0}
          onClick={onOpenPreTranslate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
        >
          <Languages className="h-3.5 w-3.5" />
          <span>预翻译</span>
        </button>

        {canReview && (
          <button
            type="button"
            disabled={selectedCount === 0}
            onClick={onOpenReview}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-40 cursor-pointer"
          >
            <span>审核</span>
          </button>
        )}

        <button
          type="button"
          disabled={total === 0}
          onClick={onOpenExport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>导出</span>
        </button>

        <button
          type="button"
          onClick={onGoSync}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowRightLeft className="h-3.5 w-3.5" />
          <span>前往同步管理</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setColsOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Columns3 className="h-3.5 w-3.5" />
            <span>列设置</span>
          </button>

          {colsOpen && (
            <div className="absolute right-0 top-full mt-1.5 z-20 w-48 rounded-xl border border-slate-200 bg-white p-2.5 shadow-lg space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-700 pb-1 border-b border-slate-100">
                表格展示列
              </div>
              <div className="max-h-60 overflow-y-auto space-y-1">
                {TABLE_COLUMN_DEFS.map((col) => (
                  <label
                    key={col.key}
                    className="flex items-center gap-2 text-xs text-slate-700 py-0.5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      disabled={col.required}
                      checked={col.required || colSet.has(col.key)}
                      onChange={() => toggleCol(col.key)}
                    />
                    <span>{col.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
