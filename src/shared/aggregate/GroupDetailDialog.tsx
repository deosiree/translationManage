import { X } from "lucide-react";
import type { ReactNode } from "react";

interface GroupDetailDialogProps<T> {
  open: boolean;
  title: string;
  rows: readonly T[];
  columnLabels: readonly { key: string; label: string }[];
  cellOf: (row: T, key: string) => ReactNode;
  rowKey?: (row: T) => string;
  onClose: () => void;
}

/**
 * 聚合组详情弹窗（AT-29 / AT-41）：展示该聚合组的成员表格。
 * shared 层复用：主表聚合行「详情」与预翻译冲突区共用。
 */
export function GroupDetailDialog<T>({
  open,
  title,
  rows,
  columnLabels,
  cellOf,
  rowKey,
  onClose,
}: GroupDetailDialogProps<T>) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="聚合组详情"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="w-full max-w-4xl max-h-[80vh] rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 shrink-0">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">聚合组详情</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {title} · 共 {rows.length} 条
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭聚合组详情"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50">
              <tr className="border-b border-slate-200 text-slate-600">
                {columnLabels.map((col) => (
                  <th key={col.key} className="py-2 px-3 min-w-[110px]">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={rowKey ? rowKey(row) : `${columnLabels[0]?.key ?? "row"}-${index}`}
                  className="border-b border-slate-100"
                >
                  {columnLabels.map((col) => (
                    <td key={col.key} className="py-2 px-3 text-slate-700">
                      {cellOf(row, col.key)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
