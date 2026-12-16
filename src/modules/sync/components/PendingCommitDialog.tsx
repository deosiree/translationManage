import { X } from "lucide-react";
import { useState } from "react";
import type { SyncBindingItem } from "../domain/types";

interface PendingCommitDialogProps {
  binding: SyncBindingItem | null;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (bindingId: string, commitMessage: string) => Promise<void>;
}

export function PendingCommitDialog({
  binding,
  submitting,
  onClose,
  onSubmit,
}: PendingCommitDialogProps) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!binding) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!binding) return;
    if (!message.trim()) {
      setError("提交说明不能为空");
      return;
    }
    setError(null);
    await onSubmit(binding.id, message.trim());
    setMessage("");
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="提交并推送"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">提交并推送</h2>
            <p className="text-[11px] text-slate-500">
              {binding.productName} · 分支 {binding.branch}（人工提交唯一入口）
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭提交推送弹窗"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700"
            >
              {error}
            </div>
          )}
          <label className="block space-y-1">
            <span className="font-medium text-slate-700">提交说明（必填）</span>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="请输入本次译文修改的提交说明..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
            >
              确认提交并推送
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
