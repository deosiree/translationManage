import { Upload, X } from "lucide-react";
import { type ChangeEvent, useState } from "react";
import { buildFailedRowsTable } from "../domain/csvExchange";
import type { AutoImportPreviewResult } from "../domain/importAutoDetect";
import type { ImportPreviewRow } from "../domain/port";

export interface ImportTranslateModalProps {
  open: boolean;
  onClose: () => void;
  onPreview: (content: string, fileName?: string) => Promise<AutoImportPreviewResult>;
  onImport: (rows: readonly ImportPreviewRow[]) => Promise<unknown>;
}

const SAMPLE_PLAIN_CSV = `product,entryId,entry,comment,language,translation
prod-develop,prod-develop-entry-0001,,,english,Updated English via Import`;

/**
 * 导入翻译弹窗（并入「翻译 ▾」下拉）：
 * - 用户选择已翻译文件（支持 CSV / 本系统导出的双 Sheet 文件）或直接粘贴内容
 * - 后台自动识别普通文件或聚合文件属性并预览待更新行与失败行，绝不新增源词条
 */
export function ImportTranslateModal({
  open,
  onClose,
  onPreview,
  onImport,
}: ImportTranslateModalProps) {
  const [fileName, setFileName] = useState("已翻译文件.csv");
  const [content, setContent] = useState(SAMPLE_PLAIN_CSV);
  const [preview, setPreview] = useState<AutoImportPreviewResult | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    setContent(text);
    setPreview(null);
  }

  async function runPreview() {
    setBusy(true);
    try {
      const result = await onPreview(content, fileName);
      setPreview(result);
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    if (!preview || preview.updateCount === 0) return;
    setBusy(true);
    try {
      await onImport(preview.rows);
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }

  function exportFailedRows() {
    if (!preview || preview.failedCount === 0) return;
    const table = buildFailedRowsTable(preview.rows);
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
            <h3 className="text-sm font-semibold text-slate-900">导入翻译</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              选择已翻译文件（支持普通文件或聚合文件），系统自动识别属性并仅更新已有词条翻译，不新增源词条
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭导入翻译弹窗"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-3 py-2.5">
            <div className="flex items-center gap-2 text-slate-700">
              <Upload className="h-4 w-4 text-blue-600" />
              <span>当前文件：</span>
              <strong className="font-mono text-slate-900">{fileName}</strong>
            </div>
            <label className="rounded-md border border-blue-300 bg-white px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 cursor-pointer">
              <span>选择翻译文件</span>
              <input
                type="file"
                aria-label="选择翻译文件"
                accept=".csv,.xls,.xml,.txt"
                onChange={(e) => void handleFileChange(e)}
                className="sr-only"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-medium text-slate-700">文件内容预览 / 粘贴（Mock 校验）</span>
            <textarea
              aria-label="导入文件内容"
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setPreview(null);
              }}
              rows={6}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-[11px]"
            />
          </label>

          {preview && (
            <div className="space-y-2">
              <div
                data-testid="import-auto-detect-summary"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700"
              >
                <span className="inline-flex items-center gap-2">
                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                    {preview.detectedKind === "aggregate" ? "识别为：聚合文件" : "识别为：普通文件"}
                  </span>
                  <span className="text-[11px] text-slate-500">{preview.sourceLabel}</span>
                </span>
                <span>
                  将更新 <strong className="text-emerald-700">{preview.updateCount}</strong> 条
                  {preview.detectedKind === "aggregate"
                    ? `（命中 ${preview.matchedGroupCount} 个聚合组）`
                    : ""}
                  ；失败 <strong className="text-red-600">{preview.failedCount}</strong> 行
                </span>
              </div>

              <div className="max-h-56 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-2 py-1.5">行</th>
                      <th className="px-2 py-1.5">结果</th>
                      <th className="px-2 py-1.5">词条 ID</th>
                      <th className="px-2 py-1.5">语种</th>
                      <th className="px-2 py-1.5">说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => (
                      <tr
                        key={`${row.line}-${row.entryId ?? ""}-${row.language ?? ""}-${row.kind}-${row.raw}`}
                        className="border-t border-slate-100"
                      >
                        <td className="px-2 py-1.5">{row.line}</td>
                        <td className="px-2 py-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 ${
                              row.kind === "update"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {row.kind}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 font-mono">{row.entryId ?? "-"}</td>
                        <td className="px-2 py-1.5">{row.language ?? "-"}</td>
                        <td className="px-2 py-1.5 text-slate-600">
                          {row.reason ?? (row.kind === "update" ? row.translation : "")}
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
            disabled={!preview || preview.failedCount === 0}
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
              {busy ? "解析中..." : "解析预览"}
            </button>
            <button
              type="button"
              disabled={busy || !preview || preview.updateCount === 0}
              onClick={() => void runImport()}
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              确认导入（{preview?.updateCount ?? 0}）
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
