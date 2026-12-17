import { X } from "lucide-react";
import { useState } from "react";
import { buildFailedRowsTable, parseImportCsv } from "../domain/csvExchange";
import type { ImportPreviewRow } from "../domain/port";

interface ImportEntriesModalProps {
  open: boolean;
  onClose: () => void;
  onPreview: (csvText: string) => Promise<ImportPreviewRow[]>;
  onImport: (rows: readonly ImportPreviewRow[]) => Promise<unknown>;
}

const SAMPLE_CSV = `product,entryId,entry,comment,language,translation
prod-develop,prod-develop-entry-0001,,,english,Mock English update`;

/** 导入 UTF-8 CSV：预览更新/未匹配/重复/格式错误/block 行，通过的落库，可导出失败行。 */
export function ImportEntriesModal({
  open,
  onClose,
  onPreview,
  onImport,
}: ImportEntriesModalProps) {
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [previews, setPreviews] = useState<ImportPreviewRow[] | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const updateCount = previews?.filter((row) => row.kind === "update").length ?? 0;
  const failedCount = previews ? previews.length - updateCount : 0;

  async function runPreview() {
    setBusy(true);
    try {
      const rows = parseImportCsv(csvText);
      const result = await onPreview(csvText);
      void rows;
      setPreviews(result);
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    if (!previews) return;
    setBusy(true);
    try {
      await onImport(previews);
      setPreviews(null);
    } finally {
      setBusy(false);
    }
  }

  function exportFailedRows() {
    if (!previews) return;
    const table = buildFailedRowsTable(previews);
    const blob = new Blob([`\uFEFF${table}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "校验失败行.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="导入翻译"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="w-full max-w-3xl max-h-[85vh] rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 shrink-0">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">导入翻译（UTF-8 CSV）</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              列：产品、词条 ID、源词条、Comment、目标语种、翻译；不新增源词条
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭导入弹窗"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs overflow-y-auto">
          <textarea
            aria-label="CSV 内容"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            rows={6}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-[11px]"
          />

          {previews && (
            <div className="space-y-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700">
                将更新 <strong>{updateCount}</strong> 行；失败 <strong>{failedCount}</strong> 行
              </div>
              <div className="max-h-56 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-2 py-1.5">行</th>
                      <th className="px-2 py-1.5">类型</th>
                      <th className="px-2 py-1.5">词条 ID</th>
                      <th className="px-2 py-1.5">语种</th>
                      <th className="px-2 py-1.5">原因 / 候选</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previews.map((row) => (
                      <tr
                        key={`${row.line}-${row.entryId ?? ""}`}
                        className="border-t border-slate-100"
                      >
                        <td className="px-2 py-1.5">{row.line}</td>
                        <td className="px-2 py-1.5">{row.kind}</td>
                        <td className="px-2 py-1.5 font-mono">{row.entryId ?? "-"}</td>
                        <td className="px-2 py-1.5">{row.language ?? "-"}</td>
                        <td className="px-2 py-1.5 text-slate-600">
                          {row.reason ?? ""}
                          {row.candidates?.length ? `（候选：${row.candidates.join("、")}）` : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-5 py-3 bg-slate-50 shrink-0">
          <button
            type="button"
            disabled={!previews || failedCount === 0}
            onClick={exportFailedRows}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            导出校验失败行
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void runPreview()}
              className="rounded-lg border border-blue-300 bg-white px-3.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50 cursor-pointer"
            >
              {busy ? "处理中..." : "解析预览"}
            </button>
            <button
              type="button"
              disabled={busy || !previews || updateCount === 0}
              onClick={() => void runImport()}
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              确认导入（{updateCount}）
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
