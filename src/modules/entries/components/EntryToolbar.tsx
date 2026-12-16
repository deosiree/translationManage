import {
  ArrowRightLeft,
  Columns3,
  Download,
  Languages,
  Layers,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import { useState } from "react";
import { type EntryColumnKey, TABLE_COLUMN_DEFS } from "../domain/constants";
import { AGGREGATE_DELAY_OPTIONS } from "../domain/mockLatency";

interface EntryToolbarProps {
  total: number;
  /** 聚合模式下的组数；null 表示未聚合。 */
  aggregateGroupCount?: number | null;
  /** 聚合前的筛选词条总数（用于「共 X 组（原始 Y 条）」展示）。 */
  rawTotal?: number;
  selectedCount: number;
  selectedProductCount: number;
  isAllSelected: boolean;
  dirtyCount: number;
  visibleColumns: readonly EntryColumnKey[];
  onVisibleColumnsChange: (next: EntryColumnKey[]) => void;
  onClearSelection: () => void;
  onOpenPreTranslate: () => void;
  canEdit: boolean;
  canReview: boolean;
  onOpenReview: () => void;
  onOpenExport: () => void;
  onOpenImport: () => void;
  onGoSync: () => void;
  /** 聚合状态：null = 取消聚合（默认）。 */
  aggregateFields: readonly string[] | null;
  aggregateBusy?: boolean;
  aggregateDelayMs?: number;
  onAggregateDelayChange?: (ms: number) => void;
  onOpenAggregateConfig: () => void;
  onCancelAggregate: () => void;
  onOpenSimilarity: () => void;
  onRefresh: () => void;
  refreshing?: boolean;
  disabled?: boolean;
}

export function EntryToolbar({
  total,
  aggregateGroupCount = null,
  rawTotal,
  selectedCount,
  selectedProductCount,
  isAllSelected,
  dirtyCount,
  visibleColumns,
  onVisibleColumnsChange,
  onClearSelection,
  onOpenPreTranslate,
  canEdit,
  canReview,
  onOpenReview,
  onOpenExport,
  onOpenImport,
  onGoSync,
  aggregateFields,
  aggregateBusy = false,
  aggregateDelayMs,
  onAggregateDelayChange,
  onOpenAggregateConfig,
  onCancelAggregate,
  onOpenSimilarity,
  onRefresh,
  refreshing = false,
  disabled = false,
}: EntryToolbarProps) {
  const [colsOpen, setColsOpen] = useState(false);
  const colSet = new Set(visibleColumns);
  const aggregating = aggregateFields !== null && aggregateFields.length > 0;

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
          {aggregateGroupCount !== null ? (
            <>
              聚合视图：共 <strong className="text-slate-900">{aggregateGroupCount}</strong>{" "}
              组（原始 <strong className="text-slate-900">{rawTotal ?? total}</strong> 条）
            </>
          ) : (
            <>
              共 <strong className="text-slate-900">{total}</strong> 条
            </>
          )}
        </span>

        {dirtyCount > 0 && (
          <button
            type="button"
            onClick={onGoSync}
            title="前往同步管理查看未提交改动"
            className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-amber-800 font-medium hover:bg-amber-100 cursor-pointer"
          >
            <span>未提交改动 {dirtyCount} 条 · 前往同步管理 →</span>
          </button>
        )}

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
        <button
          type="button"
          disabled={total === 0 || disabled || !canEdit}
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
          disabled={total === 0 || disabled}
          onClick={onOpenExport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>导出</span>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={onOpenImport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>导入</span>
        </button>

        <button
          type="button"
          aria-label={aggregating ? "取消聚合" : "聚合"}
          aria-busy={aggregateBusy}
          title={aggregating ? "取消聚合，恢复逐条行" : "按所选字段聚合（只改变视图）"}
          disabled={aggregateBusy || (aggregating ? false : total === 0)}
          onClick={aggregating ? onCancelAggregate : onOpenAggregateConfig}
          data-face={aggregating ? "cancel" : "aggregate"}
          className={`flip-btn inline-flex h-[30px] w-[96px] shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer ${aggregateBusy ? "ring-2 ring-indigo-300" : ""}`}
        >
          <span className="flip-btn-inner block h-full w-full">
            <span className="flip-btn-face absolute inset-0 flex items-center justify-center gap-1.5">
              <Layers className="h-3.5 w-3.5" />
              <span>聚合</span>
            </span>
            <span className="flip-btn-face flip-btn-face-back flex items-center justify-center gap-1.5 text-indigo-700">
              <Layers className="h-3.5 w-3.5" />
              <span>取消聚合</span>
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSimilarity}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <span>相似推荐</span>
        </button>

        {aggregateDelayMs !== undefined && onAggregateDelayChange && (
          <label
            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/60 px-2 py-1 text-[11px] text-indigo-700"
            title="Mock 感知延迟：聚合切换骨架屏时长"
          >
            <span>loading</span>
            <select
              aria-label="Mock 聚合加载时长"
              value={aggregateDelayMs}
              onChange={(e) => onAggregateDelayChange(Number(e.target.value))}
              className="rounded border border-indigo-200 bg-white px-1 py-0.5 text-[11px] text-indigo-700"
            >
              {AGGREGATE_DELAY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        )}

        <button
          type="button"
          title="拉取并更新当前产品快照"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          <span>拉取</span>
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
