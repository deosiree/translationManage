import { X } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import {
  DEFAULT_PUBLIC_ENTRY_MAX_BYTE,
  PUBLIC_ENTRY_LANGUAGES,
  PUBLIC_ENTRY_STATUS_OPTIONS,
} from "../domain/constants";
import { createEmptyTranslations, hasAnyTranslation } from "../domain/identity";
import type {
  CreatePublicEntryPayload,
  PublicEntryLanguageCode,
  PublicEntryRecord,
  PublicEntryStatus,
} from "../domain/types";

interface PublicEntryFormModalProps {
  open: boolean;
  mode: "create" | "edit";
  initialRecord?: PublicEntryRecord | null;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: CreatePublicEntryPayload) => Promise<void>;
}

export function PublicEntryFormModal({
  open,
  mode,
  initialRecord,
  submitting,
  onClose,
  onSubmit,
}: PublicEntryFormModalProps) {
  const idPrefix = useId();
  const [entry, setEntry] = useState("");
  const [comment, setComment] = useState("");
  const [translations, setTranslations] =
    useState<Record<PublicEntryLanguageCode, string>>(createEmptyTranslations);
  const [tag, setTag] = useState("");
  const [entrySource, setEntrySource] = useState("");
  const [diFileName, setDiFileName] = useState("");
  const [maxByte, setMaxByte] = useState(String(DEFAULT_PUBLIC_ENTRY_MAX_BYTE));
  const [entryStatus, setEntryStatus] = useState<PublicEntryStatus>("active");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (mode === "edit" && initialRecord) {
      setEntry(initialRecord.entry);
      setComment(initialRecord.comment);
      setTranslations({ ...initialRecord.translations });
      setTag(initialRecord.tag);
      setEntrySource(initialRecord.entrySource);
      setDiFileName(initialRecord.diFileName);
      setMaxByte(String(initialRecord.maxByte));
      setEntryStatus(initialRecord.entryStatus);
    } else {
      setEntry("");
      setComment("");
      setTranslations(createEmptyTranslations());
      setTag("");
      setEntrySource("");
      setDiFileName("");
      setMaxByte(String(DEFAULT_PUBLIC_ENTRY_MAX_BYTE));
      setEntryStatus("active");
    }
  }, [open, mode, initialRecord]);

  if (!open) {
    return null;
  }

  const title = mode === "create" ? "新增公共词条" : "编辑公共词条";

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!entry.trim()) {
      setError("词条内容不能为空");
      return;
    }
    if (!hasAnyTranslation(translations)) {
      setError("至少需要填写 1 个语种的翻译");
      return;
    }
    const parsedMaxByte = Number(maxByte.trim());
    if (
      !/^\d+$/.test(maxByte.trim()) ||
      !Number.isSafeInteger(parsedMaxByte) ||
      parsedMaxByte <= 0
    ) {
      setError("字节限制必须为正整数");
      return;
    }

    try {
      await onSubmit({
        entry: entry.trim(),
        comment: comment.trim(),
        translations,
        tag: tag.trim(),
        entrySource: entrySource.trim(),
        diFileName: diFileName.trim(),
        maxByte: parsedMaxByte,
        entryStatus,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败，请稍后重试");
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            aria-label="关闭弹窗"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5 text-xs">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor={`${idPrefix}-entry`} className="font-medium text-slate-700">
                词条
              </label>
              <input
                id={`${idPrefix}-entry`}
                type="text"
                value={entry}
                onChange={(event) => setEntry(event.target.value)}
                placeholder="请输入词条原文（必填）"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor={`${idPrefix}-comment`} className="font-medium text-slate-700">
                Comment
              </label>
              <input
                id={`${idPrefix}-comment`}
                type="text"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder="可选，与词条组成唯一主键"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-medium text-slate-700">多语种翻译（至少填写 1 项）</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {PUBLIC_ENTRY_LANGUAGES.map((lang) => (
                <div key={lang.code} className="flex flex-col gap-1">
                  <label
                    htmlFor={`${idPrefix}-${lang.code}`}
                    className="font-medium text-slate-600"
                  >
                    {lang.label}翻译
                  </label>
                  <input
                    id={`${idPrefix}-${lang.code}`}
                    type="text"
                    value={translations[lang.code]}
                    onChange={(event) =>
                      setTranslations((prev) => ({
                        ...prev,
                        [lang.code]: event.target.value,
                      }))
                    }
                    placeholder={`请输入${lang.label}翻译`}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor={`${idPrefix}-tag`} className="font-medium text-slate-700">
                tag
              </label>
              <input
                id={`${idPrefix}-tag`}
                type="text"
                value={tag}
                onChange={(event) => setTag(event.target.value)}
                placeholder="如 alarm / button"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor={`${idPrefix}-entrySource`} className="font-medium text-slate-700">
                词条来源
              </label>
              <input
                id={`${idPrefix}-entrySource`}
                type="text"
                value={entrySource}
                onChange={(event) => setEntrySource(event.target.value)}
                placeholder="如 common_button.ts"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor={`${idPrefix}-diFileName`} className="font-medium text-slate-700">
                辞典名称
              </label>
              <input
                id={`${idPrefix}-diFileName`}
                type="text"
                value={diFileName}
                onChange={(event) => setDiFileName(event.target.value)}
                placeholder="如 ui_dict"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor={`${idPrefix}-maxByte`} className="font-medium text-slate-700">
                字节限制
              </label>
              <input
                id={`${idPrefix}-maxByte`}
                type="number"
                min={1}
                value={maxByte}
                onChange={(event) => setMaxByte(event.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          <fieldset className="space-y-1.5">
            <legend className="font-medium text-slate-700">词条状态</legend>
            <div className="flex items-center gap-4">
              {PUBLIC_ENTRY_STATUS_OPTIONS.map((opt) => (
                <label key={opt.value} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name={`${idPrefix}-entryStatus`}
                    checked={entryStatus === opt.value}
                    onChange={() => setEntryStatus(opt.value)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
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
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "保存中..." : "保存"}
          </button>
        </div>
      </form>
    </div>
  );
}
