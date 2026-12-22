import {
  AlertTriangle,
  Check,
  Columns3,
  Download,
  GitCommitHorizontal,
  GitPullRequestArrow,
  History,
  Languages,
  Layers,
  Pencil,
  RefreshCw,
  UploadCloud,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  DEFAULT_VISIBLE_COLUMN_KEYS,
  type EntryColumnKey,
  TABLE_COLUMN_DEFS,
} from "../domain/constants";
import { GitActionButton } from "./GitActionButton";

interface EntryToolbarProps {
  total: number;
  /** 聚合模式下的组数；null 表示未聚合。 */
  aggregateGroupCount?: number | null;
  /** 聚合前的筛选词条总数（用于「共 X 组（原始 Y 条）」展示）。 */
  rawTotal?: number;
  selectedCount: number;
  selectedProductCount: number;
  isAllSelected: boolean;
  modifiedCount?: number;
  hasLocalChanges?: boolean;
  aheadCount?: number;
  behindCount?: number;
  conflictCount: number;
  isGitBound: boolean;
  gitBusy?: boolean;
  visibleColumns: readonly EntryColumnKey[];
  onVisibleColumnsChange: (next: EntryColumnKey[]) => void;
  onClearSelection: () => void;
  onPullGit: () => void;
  onPushGit: () => void;
  onSyncGit?: () => void;
  onOpenCommit: () => void;
  onOpenConflict: () => void;
  onOpenHistoryDiff: () => void;
  onOpenPreTranslate: () => void;
  canEdit: boolean;
  /** 当前正在单行/单组编辑的词条 key；非空时禁用批量编辑。 */
  editingEntryId?: string | null;
  /** 聚合视图已勾选的聚合组数量。 */
  selectedGroupCount?: number;
  /** 批量编辑进行中：工具栏表格组显示「保存 / 取消」。 */
  batchEditing?: boolean;
  batchSaving?: boolean;
  onStartBatchEdit?: () => void;
  onSaveBatchEdit?: () => void;
  onCancelBatchEdit?: () => void;
  onOpenExport: () => void;
  /** 聚合状态：null = 取消聚合（默认）。 */
  aggregateFields: readonly string[] | null;
  aggregateBusy?: boolean;
  onOpenAggregateConfig: () => void;
  onCancelAggregate: () => void;
  disabled?: boolean;
}

export function EntryToolbar({
  total,
  aggregateGroupCount = null,
  rawTotal,
  selectedCount,
  selectedProductCount,
  isAllSelected,
  modifiedCount,
  hasLocalChanges,
  aheadCount = 0,
  behindCount = 0,
  conflictCount,
  isGitBound,
  gitBusy = false,
  visibleColumns,
  onVisibleColumnsChange,
  onClearSelection,
  onPullGit,
  onPushGit,
  onSyncGit,
  onOpenCommit,
  onOpenConflict,
  onOpenHistoryDiff,
  onOpenPreTranslate,
  canEdit,
  editingEntryId = null,
  selectedGroupCount = 0,
  batchEditing = false,
  batchSaving = false,
  onStartBatchEdit,
  onSaveBatchEdit,
  onCancelBatchEdit,
  onOpenExport,
  aggregateFields,
  aggregateBusy = false,
  onOpenAggregateConfig,
  onCancelAggregate,
  disabled = false,
}: EntryToolbarProps) {
  const [colsOpen, setColsOpen] = useState(false);
  const colSet = new Set(visibleColumns);
  const aggregating = aggregateFields !== null && aggregateFields.length > 0;
  const hasBatchTarget = aggregating ? selectedGroupCount > 0 : selectedCount > 0;
  const batchEditDisabled =
    total === 0 ||
    disabled ||
    !canEdit ||
    batchSaving ||
    Boolean(editingEntryId) ||
    !hasBatchTarget;

  // Git 组按需显隐：拉取与提交/推送同时需要时合并为「同步」，横向平滑展宽进退场
  const effectiveLocalChanges = hasLocalChanges ?? (modifiedCount ?? 0) > 0;
  const hasConflict = isGitBound && conflictCount > 0;
  const hasPendingCommit = effectiveLocalChanges && canEdit;
  const hasLocalOutbound = hasPendingCommit || aheadCount > 0;
  const showSync = isGitBound && !hasConflict && behindCount > 0 && hasLocalOutbound;
  const showPull = isGitBound && !hasConflict && behindCount > 0 && !hasLocalOutbound;
  const showCommit = isGitBound && hasPendingCommit && !showSync;
  const showPush = isGitBound && !hasConflict && aheadCount > 0 && behindCount === 0;
  const showConflict = hasConflict;

  // Ant Design / 蓝白 B 端按钮配色 SOP
  const gitActionBtnClass =
    "inline-flex h-7 items-center gap-1 rounded-md border border-blue-300 bg-blue-50 px-2.5 text-xs font-medium text-blue-700 hover:border-blue-400 hover:bg-blue-100 disabled:opacity-40 cursor-pointer";
  const conflictBtnClass =
    "inline-flex h-7 items-center gap-1 rounded-md border border-red-300 bg-red-50 px-2.5 text-xs font-medium text-red-600 hover:border-red-400 hover:bg-red-100 disabled:opacity-40 cursor-pointer";
  const secondaryBtnClass =
    "inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 disabled:opacity-40 cursor-pointer";
  const primaryBtnClass =
    "inline-flex h-7 items-center gap-1 rounded-md border border-blue-600 bg-blue-600 px-2.5 text-xs font-medium text-white hover:border-blue-700 hover:bg-blue-700 disabled:opacity-40 cursor-pointer";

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
        {aggregateGroupCount !== null && (
          <span className="text-slate-600">
            聚合视图：共 <strong className="text-slate-900">{aggregateGroupCount}</strong> 组（原始{" "}
            <strong className="text-slate-900">{rawTotal ?? total}</strong> 条）
          </span>
        )}

        {aggregating ? (
          selectedGroupCount === 0 ? (
            <span data-testid="toolbar-selection-summary" className="text-slate-600">
              已选 <strong className="text-slate-900">0</strong> 组
            </span>
          ) : (
            <>
              <span
                data-testid="toolbar-selection-summary"
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-blue-700 font-medium"
              >
                <span>已选 {selectedGroupCount} 组</span>
                <button
                  type="button"
                  onClick={onClearSelection}
                  aria-label="清空选择"
                  className="hover:text-blue-900 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
              <button
                type="button"
                onClick={onClearSelection}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                清空全部已选
              </button>
            </>
          )
        ) : selectedCount === 0 ? (
          <span data-testid="toolbar-selection-summary" className="text-slate-600">
            已选 <strong className="text-slate-900">0</strong> 条
          </span>
        ) : (
          <>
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
            <button
              type="button"
              onClick={onClearSelection}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              清空全部已选
            </button>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {/* Git 组：按状态按需显示（历史版本比对常驻） */}
        <fieldset
          aria-label="Git 组"
          className="m-0 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-1"
        >
          <GitActionButton
            visible={showPull}
            disabled={gitBusy}
            title="从远端 Git 拉取最新更新"
            onClick={onPullGit}
            className={gitActionBtnClass}
          >
            <GitPullRequestArrow className="h-3.5 w-3.5" />
            <span>拉取</span>
          </GitActionButton>

          <GitActionButton
            visible={showPush}
            disabled={gitBusy}
            title="推送已提交改动至远端仓库"
            onClick={onPushGit}
            className={gitActionBtnClass}
          >
            <UploadCloud className="h-3.5 w-3.5" />
            <span>推送</span>
          </GitActionButton>

          <GitActionButton
            visible={showSync}
            disabled={gitBusy}
            title={
              hasPendingCommit
                ? "远端有更新且本地有未提交修改，点击提交并双向同步"
                : "远端有更新且本地有未推送提交，点击执行双向同步"
            }
            onClick={() => onSyncGit?.()}
            className={gitActionBtnClass}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${gitBusy ? "motion-safe:animate-spin" : ""}`} />
            <span>同步</span>
          </GitActionButton>

          <GitActionButton
            visible={showCommit}
            disabled={gitBusy}
            title="提交当前产品的本地词条修改"
            onClick={onOpenCommit}
            className={gitActionBtnClass}
          >
            <GitCommitHorizontal className="h-3.5 w-3.5" />
            <span>提交</span>
          </GitActionButton>

          <GitActionButton
            visible={showConflict}
            disabled={gitBusy}
            title="查看并解决合并冲突"
            onClick={onOpenConflict}
            className={conflictBtnClass}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>冲突</span>
          </GitActionButton>

          <button type="button" onClick={onOpenHistoryDiff} className={secondaryBtnClass}>
            <History className="h-3.5 w-3.5" />
            <span>历史版本比对</span>
          </button>
        </fieldset>

        {/* 表格组 */}
        <fieldset
          aria-label="表格组"
          className="m-0 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-1"
        >
          <button
            type="button"
            disabled={total === 0 || disabled || !canEdit || batchEditing}
            onClick={onOpenPreTranslate}
            className={primaryBtnClass}
          >
            <Languages className="h-3.5 w-3.5" />
            <span>翻译</span>
          </button>

          {batchEditing ? (
            <>
              <button
                type="button"
                disabled={batchSaving}
                onClick={onSaveBatchEdit}
                className={primaryBtnClass}
              >
                <Check className="h-3.5 w-3.5" />
                <span>保存</span>
              </button>
              <button
                type="button"
                disabled={batchSaving}
                onClick={onCancelBatchEdit}
                className={secondaryBtnClass}
              >
                <X className="h-3.5 w-3.5" />
                <span>取消</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={batchEditDisabled}
              title={hasBatchTarget ? "对已勾选的词条进入批量编辑" : "请先勾选要编辑的词条或聚合组"}
              onClick={onStartBatchEdit}
              className={secondaryBtnClass}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>编辑</span>
            </button>
          )}

          <button
            type="button"
            disabled={total === 0 || disabled || batchEditing}
            onClick={onOpenExport}
            className={secondaryBtnClass}
          >
            <Download className="h-3.5 w-3.5" />
            <span>导出</span>
          </button>

          <button
            type="button"
            aria-label={aggregating ? "取消聚合" : "聚合"}
            aria-busy={aggregateBusy}
            title={aggregating ? "取消聚合，恢复逐条行" : "按所选字段聚合（只改变视图）"}
            disabled={aggregateBusy || batchEditing || (aggregating ? false : total === 0)}
            onClick={aggregating ? onCancelAggregate : onOpenAggregateConfig}
            data-face={aggregating ? "cancel" : "aggregate"}
            className={`flip-btn inline-flex h-7 w-[88px] shrink-0 items-center justify-center rounded-md border text-xs font-medium disabled:opacity-40 cursor-pointer ${
              aggregating
                ? "border-blue-400 bg-blue-50 text-blue-700"
                : "border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-600"
            } ${aggregateBusy ? "ring-2 ring-blue-300" : ""}`}
          >
            <span className="flip-btn-inner block h-full w-full">
              <span className="flip-btn-face absolute inset-0 flex items-center justify-center gap-1">
                <Layers className="h-3.5 w-3.5" />
                <span>聚合</span>
              </span>
              <span className="flip-btn-face flip-btn-face-back flex items-center justify-center gap-1 text-blue-700">
                <Layers className="h-3.5 w-3.5" />
                <span>取消聚合</span>
              </span>
            </span>
          </button>
        </fieldset>

        {/* 布局组 */}
        <fieldset aria-label="布局组" className="relative m-0 border-0 p-0">
          <button
            type="button"
            onClick={() => setColsOpen((v) => !v)}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
          >
            <Columns3 className="h-3.5 w-3.5" />
            <span>列设置</span>
          </button>

          {colsOpen && (
            <div className="absolute right-0 top-full mt-1.5 z-20 w-52 rounded-xl border border-slate-200 bg-white p-2.5 shadow-lg space-y-2">
              <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                <span className="text-[11px] font-semibold text-slate-700">表格展示列（独立）</span>
                <button
                  type="button"
                  onClick={() => onVisibleColumnsChange([...DEFAULT_VISIBLE_COLUMN_KEYS])}
                  className="text-[10px] text-blue-600 hover:underline cursor-pointer"
                >
                  恢复简洁默认
                </button>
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
        </fieldset>
      </div>
    </div>
  );
}
