import type { EntryConflictItem } from "../domain/types";

interface QaVariantDetailModalProps {
  rows: readonly EntryConflictItem[];
  onClose: () => void;
}

export function QaVariantDetailModal({ rows, onClose }: QaVariantDetailModalProps) {
  if (rows.length === 0) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`冲突词条详情 ${rows.length} 条`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="max-h-[85vh] w-full max-w-5xl overflow-hidden rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-semibold">冲突词条详情（{rows.length}）</h3>
          <button
            type="button"
            aria-label="关闭冲突详情"
            onClick={onClose}
            className="text-xs text-slate-600"
          >
            关闭
          </button>
        </div>
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-slate-600">
              <tr>
                <th className="p-2.5">产品</th>
                <th className="p-2.5">模块</th>
                <th className="p-2.5">词条</th>
                <th className="p-2.5">Tag</th>
                <th className="p-2.5">词条来源</th>
                <th className="p-2.5">辞典</th>
                <th className="p-2.5">版本</th>
                <th className="p-2.5">修改人</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-slate-100">
                  <td className="p-2.5">{row.productName}</td>
                  <td className="p-2.5">{row.module ?? "—"}</td>
                  <td className="p-2.5">{row.term}</td>
                  <td className="p-2.5">{row.tag ?? "—"}</td>
                  <td className="p-2.5">{row.source}</td>
                  <td className="p-2.5">{row.dictionaryName ?? "—"}</td>
                  <td className="p-2.5">{row.version ?? "—"}</td>
                  <td className="p-2.5">{row.updater ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
