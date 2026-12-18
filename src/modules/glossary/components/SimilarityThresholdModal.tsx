import { useEffect, useState } from "react";

interface SimilarityThresholdModalProps {
  open: boolean;
  value: number;
  onClose: () => void;
  onConfirm: (value: number) => void;
}

export function SimilarityThresholdModal({
  open,
  value,
  onClose,
  onConfirm,
}: SimilarityThresholdModalProps) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/35 p-4">
      <button
        type="button"
        aria-label="关闭相似度设置"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="similarity-threshold-title"
        className="relative z-10 w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
      >
        <h2 id="similarity-threshold-title" className="text-sm font-semibold text-slate-900">
          语义检索范围
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          设置结果所需的最低相似度，数值越高，结果越接近查询词。
        </p>
        <label
          htmlFor="similarity-threshold-range"
          className="mt-5 flex items-center justify-between gap-3 text-xs font-medium text-slate-700"
        >
          <span>最低相似度</span>
          <span>{draft}%</span>
        </label>
        <input
          id="similarity-threshold-range"
          type="range"
          aria-label="最低相似度"
          min={50}
          max={90}
          step={5}
          value={draft}
          onChange={(event) => setDraft(Number(event.target.value))}
          className="mt-2 w-full accent-blue-600"
        />
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => onConfirm(draft)}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
          >
            确认并检索
          </button>
        </div>
      </section>
    </div>
  );
}
