import {
  AlertTriangle,
  Check,
  ChevronDown,
  Columns3,
  Download,
  FileUp,
  GitCommitHorizontal,
  GitPullRequestArrow,
  History,
  Languages,
  Layers,
  Pencil,
  UploadCloud,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FIXED_AGGREGATE_RULE_TIP } from "../domain/aggregation";
import {
  DEFAULT_VISIBLE_COLUMN_KEYS,
  type EntryColumnKey,
  TABLE_COLUMN_DEFS,
} from "../domain/constants";

export interface EntryToolbarProps {
  total: number;
  /** 聚合模式下的组数；null 表示未聚合。 */
  aggregateGroupCount?: number | null;
  /** 聚合前的筛选词条总数（用于「共 X 组（原始 Y 条）」展示）。 */
  rawTotal?: number;
  selectedCount: number;
  selectedProductCount: number;
  isAllSelected: boolean;
  gitBusy?: boolean;
  visibleColumns: readonly EntryColumnKey[];
  onVisibleColumnsChange: (next: EntryColumnKey[]) => void;
  onClearSelection: () => void;
  /** 翻译 ▾ → 本地翻译 */
  onOpenLocalTranslate: () => void;
  /** 翻译 ▾ → 导入翻译 */
  onOpenImportTranslate: () => void;
  /** 同步与比对 ▾ → 5 项动作 */
  onPullGit: () => void;
  onOpenConflict: () => void;
  onOpenCommit: () => void;
  onPushGit: () => void;
  onOpenHistoryDiff: () => void;
  canEdit: boolean;
  /** 批量编辑（PR #43 保留能力） */
  editingEntryId?: string | null;
  selectedGroupCount?: number;
  batchEditing?: boolean;
  batchSaving?: boolean;
  onStartBatchEdit?: () => void;
  onSaveBatchEdit?: () => void;
  onCancelBatchEdit?: () => void;
  /** 导出 */
  onOpenExport: () => void;
  /** 聚合状态（规则写死：词条 + Comment + 英文，一键切换无弹窗） */
  isAggregated: boolean;
  aggregateBusy?: boolean;
  onToggleAggregate: () => void;
  disabled?: boolean;
}

type OpenMenuId = "translate" | "sync" | "columns" | null;

/**
 * 词条管理顶部工具栏（DP-01 彻底重写）：
 * 严格对齐设计图 5 入口下拉风格：
 *   1. 翻译 ▾（本地翻译 / 导入翻译）
 *   2. 聚合 / 取消聚合（悬浮 tips 展示固定规则：词条 + Comment + 英文）
 *   3. 同步与比对 ▾（拉取 / 处理冲突 / 提交 / 推送 | 历史比对）
 *   4. 导出
 *   5. 列设置（纯图标按钮）
 * 并无损保留批量编辑（编辑 / 保存 / 取消）入口。
 */
export function EntryToolbar({
  total,
  aggregateGroupCount = null,
  rawTotal,
  selectedCount,
  selectedProductCount,
  isAllSelected,
  gitBusy = false,
  visibleColumns,
  onVisibleColumnsChange,
  onClearSelection,
  onOpenLocalTranslate,
  onOpenImportTranslate,
  onPullGit,
  onOpenConflict,
  onOpenCommit,
  onPushGit,
  onOpenHistoryDiff,
  canEdit,
  editingEntryId = null,
  selectedGroupCount = 0,
  batchEditing = false,
  batchSaving = false,
  onStartBatchEdit,
  onSaveBatchEdit,
  onCancelBatchEdit,
  onOpenExport,
  isAggregated,
  aggregateBusy = false,
  onToggleAggregate,
  disabled = false,
}: EntryToolbarProps) {
  const [openMenu, setOpenMenu] = useState<OpenMenuId>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const colSet = new Set(visibleColumns);

  const hasBatchTarget = isAggregated ? selectedGroupCount > 0 : selectedCount > 0;
  const batchEditDisabled =
    total === 0 ||
    disabled ||
    !canEdit ||
    batchSaving ||
    Boolean(editingEntryId) ||
    !hasBatchTarget;

  useEffect(() => {
    if (!openMenu) return;
    function handleOutsideClick(event: MouseEvent) {
      if (actionsRef.current && !actionsRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenMenu(null);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

  function toggleMenu(menu: Exclude<OpenMenuId, null>) {
    setOpenMenu((prev) => (prev === menu ? null : menu));
  }

  function toggleCol(key: EntryColumnKey) {
    if (colSet.has(key)) {
      onVisibleColumnsChange(visibleColumns.filter((k) => k !== key));
    } else {
      onVisibleColumnsChange([...visibleColumns, key]);
    }
  }

  const primaryBtnClass =
    "inline-flex h-8 items-center gap-1.5 rounded-md border border-blue-500 bg-blue-500 px-3 text-xs font-medium text-white hover:border-blue-600 hover:bg-blue-600 disabled:opacity-40 cursor-pointer transition-colors";
  const outlineBlueBtnClass =
    "inline-flex h-8 items-center gap-1.5 rounded-md border border-blue-400 bg-white px-3 text-xs font-medium text-blue-600 hover:border-blue-500 hover:bg-blue-50 disabled:opacity-40 cursor-pointer transition-colors";
  const menuPanelClass =
    "absolute left-0 top-full mt-1.5 z-30 min-w-[144px] rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg";
  const menuItemClass =
    "flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-40 cursor-pointer";

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
      {/* 左侧选择摘要 */}
      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        {aggregateGroupCount !== null && (
          <span className="text-slate-600">
            聚合视图：共 <strong className="text-slate-900">{aggregateGroupCount}</strong> 组（原始{" "}
            <strong className="text-slate-900">{rawTotal ?? total}</strong> 条）
          </span>
        )}

        {isAggregated ? (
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
                className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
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
              className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              清空全部已选
            </button>
          </>
        )}
      </div>

      {/* 右侧 5 入口下拉操作栏（+ 批量编辑态） */}
      <div
        ref={actionsRef}
        role="toolbar"
        aria-label="词条工具栏"
        className="flex flex-wrap items-center gap-2"
      >
        {/* 1. 翻译 ▾ */}
        <div className="relative">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={openMenu === "translate"}
            disabled={disabled || !canEdit || batchEditing}
            onClick={() => toggleMenu("translate")}
            className={primaryBtnClass}
          >
            <span>翻译</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>

          {openMenu === "translate" && (
            <div role="menu" aria-label="翻译菜单" className={menuPanelClass}>
              <button
                type="button"
                role="menuitem"
                disabled={total === 0}
                onClick={() => {
                  setOpenMenu(null);
                  onOpenLocalTranslate();
                }}
                className={menuItemClass}
              >
                <Languages className="h-3.5 w-3.5 text-slate-500" />
                <span>本地翻译</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenImportTranslate();
                }}
                className={menuItemClass}
              >
                <FileUp className="h-3.5 w-3.5 text-slate-500" />
                <span>导入翻译</span>
              </button>
            </div>
          )}
        </div>

        {/* 批量编辑（PR #43 保留能力） */}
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
              className={outlineBlueBtnClass}
            >
              <X className="h-3.5 w-3.5" />
              <span>取消</span>
            </button>
          </>
        ) : (
          onStartBatchEdit && (
            <button
              type="button"
              disabled={batchEditDisabled}
              title={hasBatchTarget ? "对已勾选的词条进入批量编辑" : "请先勾选要编辑的词条或聚合组"}
              onClick={onStartBatchEdit}
              className={outlineBlueBtnClass}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>编辑</span>
            </button>
          )
        )}

        {/* 2. 聚合 / 取消聚合（规则写死：词条 + Comment + 英文，悬浮 tips 展示） */}
        <button
          type="button"
          aria-label={isAggregated ? "取消聚合" : "聚合"}
          aria-pressed={isAggregated}
          aria-busy={aggregateBusy}
          title={FIXED_AGGREGATE_RULE_TIP}
          disabled={aggregateBusy || batchEditing || (!isAggregated && total === 0)}
          onClick={onToggleAggregate}
          className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium disabled:opacity-40 cursor-pointer transition-colors ${
            isAggregated
              ? "border-blue-500 bg-blue-50 text-blue-700"
              : "border-blue-400 bg-white text-blue-600 hover:border-blue-500 hover:bg-blue-50"
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>{isAggregated ? "取消聚合" : "聚合"}</span>
        </button>

        {/* 3. 同步与比对 ▾（拉取 / 处理冲突 / 提交 / 推送 | 历史比对） */}
        <div className="relative">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={openMenu === "sync"}
            disabled={gitBusy || batchEditing}
            onClick={() => toggleMenu("sync")}
            className={outlineBlueBtnClass}
          >
            <span>同步与比对</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>

          {openMenu === "sync" && (
            <div role="menu" aria-label="同步与比对菜单" className={menuPanelClass}>
              <button
                type="button"
                role="menuitem"
                disabled={gitBusy}
                onClick={() => {
                  setOpenMenu(null);
                  onPullGit();
                }}
                className={menuItemClass}
              >
                <GitPullRequestArrow className="h-3.5 w-3.5 text-slate-500" />
                <span>拉取</span>
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={gitBusy}
                onClick={() => {
                  setOpenMenu(null);
                  onOpenConflict();
                }}
                className={menuItemClass}
              >
                <AlertTriangle className="h-3.5 w-3.5 text-slate-500" />
                <span>处理冲突</span>
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={gitBusy || !canEdit}
                onClick={() => {
                  setOpenMenu(null);
                  onOpenCommit();
                }}
                className={menuItemClass}
              >
                <GitCommitHorizontal className="h-3.5 w-3.5 text-slate-500" />
                <span>提交</span>
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={gitBusy}
                onClick={() => {
                  setOpenMenu(null);
                  onPushGit();
                }}
                className={menuItemClass}
              >
                <UploadCloud className="h-3.5 w-3.5 text-slate-500" />
                <span>推送</span>
              </button>
              <hr className="my-1 border-slate-200" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  onOpenHistoryDiff();
                }}
                className={menuItemClass}
              >
                <History className="h-3.5 w-3.5 text-slate-500" />
                <span>历史比对</span>
              </button>
            </div>
          )}
        </div>

        {/* 4. 导出 */}
        <button
          type="button"
          disabled={total === 0 || disabled || batchEditing}
          onClick={onOpenExport}
          className={outlineBlueBtnClass}
        >
          <Download className="h-3.5 w-3.5" />
          <span>导出</span>
        </button>

        {/* 5. 列设置（纯图标按钮，对齐设计图） */}
        <div className="relative">
          <button
            type="button"
            aria-label="列设置"
            aria-expanded={openMenu === "columns"}
            title="列设置"
            onClick={() => toggleMenu("columns")}
            className="inline-flex h-8 w-9 items-center justify-center rounded-md border border-blue-400 bg-white text-blue-600 hover:border-blue-500 hover:bg-blue-50 cursor-pointer transition-colors"
          >
            <Columns3 className="h-4 w-4" />
          </button>

          {openMenu === "columns" && (
            <div className="absolute right-0 top-full mt-1.5 z-30 w-52 rounded-xl border border-slate-200 bg-white p-2.5 shadow-lg space-y-2">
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
        </div>
      </div>
    </div>
  );
}
