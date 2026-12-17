import { X } from "lucide-react";
import { useState } from "react";
import { ENTRY_LANGUAGES, REVIEW_STATUS_OPTIONS } from "../domain/constants";
import type { EntryLanguageCode, ReviewStatus } from "../domain/types";

interface ReviewEntriesModalProps {
  count: number;
  productCount: number;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (language: EntryLanguageCode, status: ReviewStatus) => Promise<unknown>;
}

export function ReviewEntriesModal({
  count,
  productCount,
  submitting,
  onClose,
  onSubmit,
}: ReviewEntriesModalProps) {
  const [language, setLanguage] = useState<EntryLanguageCode>("english");
  const [status, setStatus] = useState<ReviewStatus>("approved");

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
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700 space-y-1">
            <div>
              已选 <strong>{count}</strong> 条，涉及 <strong>{productCount}</strong> 个产品
            </div>
            <div className="text-slate-500">
              动作只改审核状态，不改翻译内容；审核状态不计未提交改动数。
            </div>
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-medium text-slate-700">目标语种</span>
            <select
              aria-label="审核目标语种"
              value={language}
              onChange={(e) => setLanguage(e.target.value as EntryLanguageCode)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {ENTRY_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-medium text-slate-700">审核状态</span>
            <select
              aria-label="审核状态"
              value={status}
              onChange={(e) => setStatus(e.target.value as ReviewStatus)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {REVIEW_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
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
            disabled={submitting || count === 0}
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
