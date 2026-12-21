import { type FormEvent, useEffect, useState } from "react";

interface GitCommitModalProps {
  open: boolean;
  mode?: "commit" | "sync";
  productName: string;
  modifiedCount: number;
  submitting?: boolean;
  onClose: () => void;
  onConfirm: (message: string) => Promise<void>;
}

export function GitCommitModal({
  open,
  mode = "commit",
  productName,
  modifiedCount,
  submitting = false,
  onClose,
  onConfirm,
}: GitCommitModalProps) {
  const isSyncMode = mode === "sync";
  const modalTitle = isSyncMode ? "提交并同步词条改动" : "提交词条改动";
  const submitLabel = submitting
    ? isSyncMode
      ? "同步中..."
      : "提交中..."
    : isSyncMode
      ? "确认并同步"
      : "确认提交";
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMessage(
        isSyncMode
          ? `feat(i18n): 同步 ${productName} 词条翻译`
          : `feat(i18n): 更新 ${productName} 词条翻译`
      );
      setError(null);
    }
  }, [isSyncMode, open, productName]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!message.trim()) {
      setError("提交说明不能为空");
      return;
    }
    try {
      await onConfirm(message.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "提交失败");
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={modalTitle}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">{modalTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            关闭
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-slate-600 space-y-1">
            <div>
              目标产品：<strong className="text-slate-900">{productName}</strong> · 本地修改{" "}
              <strong className="text-amber-700">{modifiedCount}</strong> 条
            </div>
            {isSyncMode && (
              <div className="text-[11px] text-blue-700">
                确认后将提交当前本地修改并与远端仓库执行双向同步。
              </div>
            )}
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-medium text-slate-700">提交说明（Commit Message）</span>
            <textarea
              rows={3}
              aria-label="提交说明"
              placeholder="请输入本次翻译提交说明..."
              value={message}
              onChange={(event) => {
                setMessage(event.target.value);
                setError(null);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
          </label>

          {error && (
            <div role="alert" className="text-red-600 font-medium">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
