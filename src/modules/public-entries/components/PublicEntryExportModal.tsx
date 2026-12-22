import { X } from "lucide-react";
import { useEffect, useState } from "react";

interface PublicEntryExportModalProps {
  open: boolean;
  total: number;
  selectedCount: number;
  exporting: boolean;
  onClose: () => void;
  onConfirm: (scope: "selection" | "filtered") => void;
}

export function PublicEntryExportModal({
  open,
  total,
  selectedCount,
  exporting,
  onClose,
  onConfirm,
}: PublicEntryExportModalProps) {
  const [scope, setScope] = useState<"selection" | "filtered">(
    selectedCount > 0 ? "selection" : "filtered"
  );

  useEffect(() => {
    if (open) {
      setScope(selectedCount > 0 ? "selection" : "filtered");
    }
  }, [open, selectedCount]);

  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="导出公共词条"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">导出公共词条</h3>
          <button
            type="button"
            aria-label="关闭导出弹窗"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          <fieldset className="space-y-2">
            <legend className="font-medium text-slate-700">导出范围</legend>
            <div className="flex flex-col gap-2">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="publicEntryExportScope"
                  disabled={selectedCount === 0}
                  checked={scope === "selection"}
                  onChange={() => setScope("selection")}
                />
                <span className={selectedCount === 0 ? "text-slate-400" : "text-slate-700"}>
                  已勾选词条（{selectedCount} 条）
                </span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="publicEntryExportScope"
                  checked={scope === "filtered"}
                  onChange={() => setScope("filtered")}
                />
                <span className="text-slate-700">当前筛选全部（{total} 条）</span>
              </label>
            </div>
          </fieldset>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            导出格式固定为 <strong>UTF-8 BOM CSV</strong>（Excel
            可直接打开编辑，已启用公式注入防护，可直接用于回导）。
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            disabled={exporting || (scope === "filtered" && total === 0)}
            onClick={() => onConfirm(scope)}
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {exporting ? "导出中..." : "确认导出"}
          </button>
        </div>
      </div>
    </div>
  );
}
