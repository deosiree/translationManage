import { X } from "lucide-react";
import { useState } from "react";
import { type EntryColumnKey, TABLE_COLUMN_DEFS } from "../domain/constants";

interface ExportEntriesModalProps {
  open: boolean;
  total: number;
  selectedCount: number;
  visibleColumns: readonly EntryColumnKey[];
  onClose: () => void;
  onConfirm: (summary: string) => void;
}

/** 去重唯一键可配（默认「词条 + Comment」，C-01）。 */
const DEDUPE_KEYS: readonly { key: string; label: string }[] = [
  { key: "entry", label: "词条" },
  { key: "comment", label: "Comment" },
  { key: "tag", label: "Tag" },
  { key: "entrySource", label: "词条来源" },
];

export function ExportEntriesModal({
  open,
  total,
  selectedCount,
  visibleColumns,
  onClose,
  onConfirm,
}: ExportEntriesModalProps) {
  const [range, setRange] = useState<"selection" | "filtered">(
    selectedCount > 0 ? "selection" : "filtered"
  );
  const [format, setFormat] = useState<"csv" | "xlsx">("xlsx");
  const [dedupe, setDedupe] = useState<"unique" | "allow_duplicate">("unique");
  const [dedupeKeys, setDedupeKeys] = useState<string[]>(["entry", "comment"]);
  const [fields, setFields] = useState<EntryColumnKey[]>(() =>
    visibleColumns.filter((k) => k !== "index")
  );

  if (!open) {
    return null;
  }

  function toggleField(key: EntryColumnKey) {
    setFields((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  }

  function toggleDedupeKey(key: string) {
    setDedupeKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  }

  function handleExport() {
    const count = range === "selection" && selectedCount > 0 ? selectedCount : total;
    const dedupeLabel =
      dedupe === "unique" ? `去重(${dedupeKeys.join("+") || "未选键"})` : "不去重";
    onConfirm(
      `已触发导出（${count} 条，${format.toUpperCase()} 格式，${fields.length} 列，${dedupeLabel}，Mock 预览）`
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
            <div className="font-medium text-slate-700">文件格式</div>
            <div className="flex gap-4">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="exportFormat"
                  checked={format === "xlsx"}
                  onChange={() => setFormat("xlsx")}
                />
                <span>Excel (.xlsx)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="exportFormat"
                  checked={format === "csv"}
                  onChange={() => setFormat("csv")}
                />
                <span>CSV (.csv)</span>
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-medium text-slate-700">去重</div>
            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="exportDedupe"
                  checked={dedupe === "unique"}
                  onChange={() => setDedupe("unique")}
                />
                <span>去重 Excel</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="exportDedupe"
                  checked={dedupe === "allow_duplicate"}
                  onChange={() => setDedupe("allow_duplicate")}
                />
                <span>不去重 Excel</span>
              </label>
            </div>
            {dedupe === "unique" && (
              <div className="flex flex-wrap gap-3 pt-1">
                {DEDUPE_KEYS.map((item) => (
                  <label key={item.key} className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dedupeKeys.includes(item.key)}
                      onChange={() => toggleDedupeKey(item.key)}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="font-medium text-slate-700">导出字段（{fields.length} 列）</div>
            <div className="grid grid-cols-2 gap-1 max-h-40 overflow-y-auto rounded-lg border border-slate-200 p-2">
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
