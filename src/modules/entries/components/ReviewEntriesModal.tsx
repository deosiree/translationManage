import { X } from "lucide-react";
import { useState } from "react";
import { ENTRY_LANGUAGES } from "../domain/constants";
import type { EntryLanguageCode, TranslateStatus } from "../domain/types";

interface ReviewEntriesModalProps {
  count: number;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (language: EntryLanguageCode, status: TranslateStatus) => Promise<unknown>;
}

export function ReviewEntriesModal({
  count,
  submitting,
  onClose,
  onSubmit,
}: ReviewEntriesModalProps) {
  const [language, setLanguage] = useState<EntryLanguageCode>("english");
  const [status, setStatus] = useState<TranslateStatus>("approved");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="审核词条"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">审核词条</h3>
          <button
            type="button"
            aria-label="关闭审核弹窗"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 text-xs">
          <p className="text-slate-600">
            将审核当前跨产品已选的 {count} 条词条，只更新所选语种的翻译状态。
          </p>
          <label className="flex flex-col gap-1.5">
            <span className="font-medium text-slate-700">目标语种</span>
            <select
              aria-label="审核目标语种"
              value={language}
              onChange={(event) => setLanguage(event.target.value as EntryLanguageCode)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              {ENTRY_LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-medium text-slate-700">审核状态</span>
            <select
              aria-label="审核状态"
              value={status}
              onChange={(event) => setStatus(event.target.value as TranslateStatus)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="pending_review">待审核</option>
              <option value="rejected">审核不通过</option>
              <option value="approved">审核通过</option>
            </select>
          </label>
          {status === "approved" && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">
              若译文与标准术语冲突，该词条会保持「待审核」，并进入术语质检。
            </p>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void onSubmit(language, status)}
            className="rounded-lg bg-violet-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "提交中..." : "确认审核"}
          </button>
        </div>
      </div>
    </div>
  );
}
