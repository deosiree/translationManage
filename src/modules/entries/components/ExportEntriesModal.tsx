import { X } from "lucide-react";
import { useState } from "react";
import { type EntryColumnKey, TABLE_COLUMN_DEFS } from "../domain/constants";
import {
  buildDualSheetExportWorkbook,
  type DualSheetExportWorkbook,
  triggerDualSheetWorkbookDownload,
} from "../domain/exportWorkbook";
import type { EntryRecord } from "../domain/types";

export interface ExportEntriesModalProps {
  open: boolean;
  productName: string;
  total: number;
  selectedCount: number;
  isAggregated: boolean;
  visibleColumns: readonly EntryColumnKey[];
  filteredEntries: readonly EntryRecord[];
  selectedEntries: readonly EntryRecord[];
  onClose: () => void;
  onConfirm: (summary: string, workbook: DualSheetExportWorkbook) => void;
}

/**
 * 极简导出弹窗（DP-07 彻底重写）：
 * - 仅选导出范围（有勾选默认已勾选，未勾选默认当前筛选全部）与导出列
 * - 无手工“去重/不去重”切换，统一导出含「完整词条」与「聚合代表项」的双 Sheet 文件，文件名按聚合/普通态自动打标
 */
export function ExportEntriesModal({
  open,
  productName,
  total,
  selectedCount,
  isAggregated,
  visibleColumns,
  filteredEntries,
  selectedEntries,
  onClose,
  onConfirm,
}: ExportEntriesModalProps) {
  const [range, setRange] = useState<"selection" | "filtered">(
    selectedCount > 0 ? "selection" : "filtered"
  );
  const [fields, setFields] = useState<EntryColumnKey[]>(() =>
    visibleColumns.filter((k) => k !== "index")
  );

  if (!open) return null;

  function toggleField(key: EntryColumnKey) {
    setFields((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  }

  function handleExport() {
    const targetEntries =
      range === "selection" && selectedEntries.length > 0 ? selectedEntries : filteredEntries;
    const workbook = buildDualSheetExportWorkbook({
      productName,
      entries: targetEntries,
      columns: fields,
      isAggregated,
    });
    triggerDualSheetWorkbookDownload(workbook);
    onConfirm(
      `已导出 ${workbook.fileName}（Sheet1 完整词条 ${workbook.totalEntries} 条 / Sheet2 聚合代表项 ${workbook.totalAggregateGroups} 组）`,
      workbook
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="导出词条"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="w-full max-w-lg max-h-[85vh] rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 shrink-0">
          <h3 className="text-sm font-semibold text-slate-900">导出词条</h3>
          <button
            type="button"
            aria-label="关闭导出弹窗"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs overflow-y-auto">
          <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-blue-900">
            统一导出双 Sheet 文件：<strong>Sheet 1「完整词条」</strong> +{" "}
            <strong>Sheet 2「聚合代表项（按词条+Comment+英文去重）」</strong>
            ，文件名自动标注当前状态（
            <strong>{isAggregated ? "聚合" : "普通"}</strong>）。
          </div>

          <div className="space-y-1.5">
            <div className="font-medium text-slate-700">导出范围</div>
            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="exportRange"
                  disabled={selectedCount === 0}
                  checked={range === "selection"}
                  onChange={() => setRange("selection")}
                />
                <span>已勾选词条（{selectedCount} 条）</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="exportRange"
                  checked={range === "filtered"}
                  onChange={() => setRange("filtered")}
                />
                <span>当前筛选全部（{total} 条）</span>
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-medium text-slate-700">导出字段（{fields.length} 列）</div>
            <div className="grid grid-cols-2 gap-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 p-2">
              {TABLE_COLUMN_DEFS.filter((def) => def.key !== "index").map((col) => (
                <label
                  key={col.key}
                  className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={fields.includes(col.key)}
                    onChange={() => toggleField(col.key)}
                  />
                  <span>{col.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 bg-slate-50 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            disabled={fields.length === 0}
            onClick={handleExport}
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
          >
            导出
          </button>
        </div>
      </div>
    </div>
  );
}
