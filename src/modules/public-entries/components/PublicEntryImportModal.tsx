import { Download, Upload, X } from "lucide-react";
import { type ChangeEvent, useEffect, useId, useState } from "react";
import type { PublicEntryImportPlan } from "../domain/types";

interface PublicEntryImportModalProps {
  open: boolean;
  submitting: boolean;
  onClose: () => void;
  onDownloadTemplate: () => void;
  onPreviewFile: (bytes: Uint8Array, fileName: string) => Promise<PublicEntryImportPlan>;
  onConfirmImport: (plan: PublicEntryImportPlan) => Promise<void>;
}

/** 读取原始文件字节流，禁止使用 File.text() 以防止 UTF-8 BOM 被浏览器静默剥离。 */
async function readFileBytes(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === "function") {
    const buffer = await file.arrayBuffer();
    return new Uint8Array(buffer);
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result));
      } else {
        reject(new Error("无法读取文件字节内容"));
      }
    };
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsArrayBuffer(file);
  });
}

const ACTION_LABEL: Record<"new" | "update" | "invalid", { text: string; className: string }> = {
  new: {
    text: "新增",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  update: {
    text: "更新覆盖",
    className: "border-blue-200 bg-blue-50 text-blue-700",
  },
  invalid: {
    text: "异常",
    className: "border-red-200 bg-red-50 text-red-700",
  },
};

export function PublicEntryImportModal({
  open,
  submitting,
  onClose,
  onDownloadTemplate,
  onPreviewFile,
  onConfirmImport,
}: PublicEntryImportModalProps) {
  const inputId = useId();
  const [plan, setPlan] = useState<PublicEntryImportPlan | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPlan(null);
    setReadError(null);
    setParsing(false);
  }, [open]);

  if (!open) {
    return null;
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setReadError(null);
    setPlan(null);
    setParsing(true);
    try {
      const bytes = await readFileBytes(file);
      const nextPlan = await onPreviewFile(bytes, file.name);
      setPlan(nextPlan);
    } catch (err) {
      setReadError(err instanceof Error ? err.message : "解析文件失败");
    } finally {
      setParsing(false);
    }
  }

  const fileErrorMessage = readError ?? plan?.fileError ?? null;
  const canConfirm = Boolean(
    plan && !fileErrorMessage && plan.validCount > 0 && !parsing && !submitting
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="导入公共词条"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">导入公共词条（UTF-8 BOM CSV）</h3>
          <button
            type="button"
            aria-label="关闭导入弹窗"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
            <div className="space-y-1">
              <div className="font-medium text-slate-800">请上传 UTF-8 BOM 编码的 .csv 文件</div>
              <div className="text-[11px] text-slate-500">
                按「词条 +
                Comment」复合主键匹配：新词条将新增，已有词条仅用非空字段覆盖更新（空白不会清空已有译文）。
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onDownloadTemplate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>下载标准模板 CSV</span>
              </button>
              <label
                htmlFor={inputId}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{parsing ? "解析中..." : "选择文件"}</span>
              </label>
              <input
                id={inputId}
                type="file"
                accept=".csv,text/csv"
                aria-label="选择 CSV 文件"
                onChange={handleFileChange}
                className="sr-only"
              />
            </div>
          </div>

          {fileErrorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-700"
            >
              {fileErrorMessage}
            </div>
          )}

          {plan && !fileErrorMessage && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2">
                <span className="font-medium text-slate-800">{plan.fileName}</span>
                <span className="text-slate-400">|</span>
                <span className="text-slate-700">共 {plan.totalRows} 行</span>
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  新增 {plan.newCount}
                </span>
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                  更新覆盖 {plan.updateCount}
                </span>
                <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                  异常 {plan.invalidCount}
                </span>
              </div>

              <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="w-16 px-3 py-2 font-semibold">行号</th>
                      <th className="px-3 py-2 font-semibold">词条</th>
                      <th className="px-3 py-2 font-semibold">Comment</th>
                      <th className="w-24 px-3 py-2 font-semibold">处理方式</th>
                      <th className="px-3 py-2 font-semibold">校验说明</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {plan.items.map((item) => {
                      const badge = ACTION_LABEL[item.action];
                      return (
                        <tr key={`${item.rowNumber}-${item.entry}-${item.comment}`}>
                          <td className="px-3 py-2 tabular-nums text-slate-500">
                            {item.rowNumber}
                          </td>
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {item.entry || <span className="text-slate-300">(空)</span>}
                          </td>
                          <td className="px-3 py-2 text-slate-600">{item.comment || "-"}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                            >
                              {badge.text}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {item.errorMessage ??
                              (item.action === "update"
                                ? "命中复合主键，仅覆盖非空字段"
                                : "校验通过")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => {
              if (plan && canConfirm) {
                void onConfirmImport(plan);
              }
            }}
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "入库中..." : "确认入库"}
          </button>
        </div>
      </div>
    </div>
  );
}
