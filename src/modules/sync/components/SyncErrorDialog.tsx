import { AlertCircle, X } from "lucide-react";
import type { SyncTaskItem } from "../domain/types";

interface SyncErrorDialogProps {
  task: SyncTaskItem | null;
  retrying: boolean;
  onClose: () => void;
  onRetry: (taskId: string) => Promise<void>;
}

export function SyncErrorDialog({ task, retrying, onClose, onRetry }: SyncErrorDialogProps) {
  if (!task) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="同步任务失败"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-rose-200 bg-white shadow-xl overflow-hidden text-xs">
        <div className="flex items-center justify-between border-b border-rose-200 bg-rose-50 px-5 py-3.5">
          <div className="flex items-center gap-2 text-rose-900 font-semibold text-sm">
            <AlertCircle className="h-4 w-4 text-rose-600" />
            <span>{task.operation === "pull" ? "拉取" : "推送"}任务执行失败</span>
          </div>
          <button
            type="button"
            aria-label="关闭失败提示弹窗"
            onClick={onClose}
            className="text-rose-500 hover:text-rose-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <div className="text-slate-700">
            绑定：<strong>{task.productName}</strong>（
            <span className="font-mono">{task.branch}</span>）
          </div>
          <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-3 text-rose-800 leading-relaxed">
            {task.errorMessage || task.stage}
          </div>
          <p className="text-[11px] text-slate-500">
            失败不会删除已有绑定关系；点击「重试」将重新入队执行，不会产生重复绑定。
          </p>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            关闭
          </button>
          <button
            type="button"
            disabled={retrying}
            onClick={() => void onRetry(task.id)}
            className="rounded-lg bg-blue-600 px-3.5 py-1.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            重试
          </button>
        </div>
      </div>
    </div>
  );
}
