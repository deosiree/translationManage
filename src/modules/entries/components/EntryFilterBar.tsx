import { SlidersHorizontal } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { PatternSearchInput } from "@/shared/ui/PatternSearchInput";
import { TagMultiSelect, type TagMultiSelectOption } from "@/shared/ui/TagMultiSelect";
import type { TextSearchOptions } from "@/shared/utils/textPatternMatch";
import {
  COMPLETENESS_OPTIONS,
  DIFF_STATUS_FILTER_OPTIONS,
  ENTRY_LANGUAGES,
  ENTRY_STATUS_OPTIONS,
  FILTER_CONDITION_DEFS,
  type FilterConditionKey,
  REVIEW_STATUS_OPTIONS,
} from "../domain/constants";
import type {
  EntryDiffStatusFilterValue,
  EntryLanguageCode,
  EntryQueryFilter,
  EntryStatus,
  EntryTextFilterField,
  ReviewStatus,
} from "../domain/types";

const LANGUAGE_SELECT_OPTIONS: readonly TagMultiSelectOption[] = ENTRY_LANGUAGES.map((lang) => ({
  value: lang.code,
  label: lang.label,
  keywords: `${lang.code} ${lang.shortLabel}`,
}));

const COMPLETENESS_SELECT_OPTIONS: readonly TagMultiSelectOption[] = COMPLETENESS_OPTIONS.map(
  (item) => ({
    value: item.value,
    label: item.label,
    keywords: item.value,
  })
);

const REVIEW_SELECT_OPTIONS: readonly TagMultiSelectOption[] = REVIEW_STATUS_OPTIONS.map(
  (item) => ({
    value: item.value,
    label: item.label,
    keywords: item.value,
  })
);

const DIFF_STATUS_SELECT_OPTIONS: readonly TagMultiSelectOption[] = DIFF_STATUS_FILTER_OPTIONS.map(
  (item) => ({
    value: item.value,
    label: item.label,
    keywords: `${item.value} ${item.label}`,
  })
);

const ENTRY_STATUS_SELECT_OPTIONS: readonly TagMultiSelectOption[] = ENTRY_STATUS_OPTIONS.map(
  (item) => ({
    value: item.value,
    label: item.label,
    keywords: item.value,
  })
);

interface EntryFilterBarProps {
  draftFilter: EntryQueryFilter;
  visibleFilters: readonly FilterConditionKey[];
  similarActive?: boolean;
  onDraftChange: (next: EntryQueryFilter) => void;
  onVisibleFiltersChange: (next: FilterConditionKey[]) => void;
  onSearch: () => void;
  onSimilarSearch: () => void;
  onReset: () => void;
}

export function EntryFilterBar({
  draftFilter,
  visibleFilters,
  similarActive = false,
  onDraftChange,
  onVisibleFiltersChange,
  onSearch,
  onSimilarSearch,
  onReset,
}: EntryFilterBarProps) {
  const [prefsOpen, setPrefsOpen] = useState(false);
  const idPrefix = useId();

  const visibleSet = new Set(visibleFilters);

  function updateFieldOptions(field: EntryTextFilterField, next: TextSearchOptions) {
    const hasAny = Boolean(next.caseSensitive || next.wholeWord || next.useRegex);
    const nextMap: Partial<Record<EntryTextFilterField, TextSearchOptions>> = {
      ...(draftFilter.fieldSearchOptions ?? {}),
    };
    if (hasAny) {
      nextMap[field] = {
        caseSensitive: Boolean(next.caseSensitive),
        wholeWord: Boolean(next.wholeWord),
        useRegex: Boolean(next.useRegex),
      };
    } else {
      delete nextMap[field];
    }
    onDraftChange({
      ...draftFilter,
      fieldSearchOptions: Object.keys(nextMap).length > 0 ? nextMap : undefined,
    });
  }

  function toggleFilterPref(key: FilterConditionKey) {
    if (visibleSet.has(key)) {
      onVisibleFiltersChange(visibleFilters.filter((k) => k !== key));
    } else {
      onVisibleFiltersChange([...visibleFilters, key]);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onSearch();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 text-xs">
        {visibleSet.has("entry") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-entry`} className="text-slate-600 font-medium">
              词条
            </label>
            <PatternSearchInput
              id={`${idPrefix}-entry`}
              ariaLabel="词条"
              placeholder="输入词条或 Key"
              value={draftFilter.entry ?? ""}
              options={draftFilter.fieldSearchOptions?.entry}
              onChange={(value) => onDraftChange({ ...draftFilter, entry: value })}
              onOptionsChange={(opts) => updateFieldOptions("entry", opts)}
              clearable
            />
          </div>
        )}

        {visibleSet.has("language") && (
          <div className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">翻译语种</span>
            <TagMultiSelect
              ariaLabel="翻译语种"
              options={LANGUAGE_SELECT_OPTIONS}
              value={draftFilter.languages ?? (draftFilter.language ? [draftFilter.language] : [])}
              onChange={(next) =>
                onDraftChange({
                  ...draftFilter,
                  languages: next.length > 0 ? (next as EntryLanguageCode[]) : undefined,
                  language: undefined,
                })
              }
              placeholder="全部语种（可输入多选）"
            />
          </div>
        )}

        {visibleSet.has("completeness") && (
          <div className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">完整度</span>
            <TagMultiSelect
              ariaLabel="完整度"
              options={COMPLETENESS_SELECT_OPTIONS}
              value={
                draftFilter.completenessList ??
                (draftFilter.completeness ? [draftFilter.completeness] : [])
              }
              onChange={(next) =>
                onDraftChange({
                  ...draftFilter,
                  completenessList:
                    next.length > 0 ? (next as ("complete" | "missing")[]) : undefined,
                  completeness: undefined,
                })
              }
              placeholder="全部（可输入多选）"
            />
          </div>
        )}

        {visibleSet.has("reviewStatus") && (
          <div className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">审核状态</span>
            <TagMultiSelect
              ariaLabel="审核状态"
              options={REVIEW_SELECT_OPTIONS}
              value={
                draftFilter.reviewStatuses ??
                (draftFilter.reviewStatus ? [draftFilter.reviewStatus] : [])
              }
              onChange={(next) =>
                onDraftChange({
                  ...draftFilter,
                  reviewStatuses: next.length > 0 ? (next as ReviewStatus[]) : undefined,
                  reviewStatus: undefined,
                })
              }
              placeholder="全部（可输入多选）"
            />
          </div>
        )}

        {visibleSet.has("diffStatus") && (
          <div className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">差异状态</span>
            <TagMultiSelect
              ariaLabel="差异状态"
              options={DIFF_STATUS_SELECT_OPTIONS}
              value={
                draftFilter.diffStatuses ?? (draftFilter.diffStatus ? [draftFilter.diffStatus] : [])
              }
              onChange={(next) =>
                onDraftChange({
                  ...draftFilter,
                  diffStatuses:
                    next.length > 0 ? (next as EntryDiffStatusFilterValue[]) : undefined,
                  diffStatus: undefined,
                })
              }
              placeholder="全部（可输入多选）"
            />
          </div>
        )}

        {visibleSet.has("translate") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-translate`} className="text-slate-600 font-medium">
              翻译结果
            </label>
            <PatternSearchInput
              id={`${idPrefix}-translate`}
              ariaLabel="翻译结果"
              placeholder="搜索翻译内容"
              value={draftFilter.translate ?? ""}
              options={draftFilter.fieldSearchOptions?.translate}
              onChange={(value) => onDraftChange({ ...draftFilter, translate: value })}
              onOptionsChange={(opts) => updateFieldOptions("translate", opts)}
              clearable
            />
          </div>
        )}

        {visibleSet.has("entryStatus") && (
          <div className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">词条状态</span>
            <TagMultiSelect
              ariaLabel="词条状态"
              options={ENTRY_STATUS_SELECT_OPTIONS}
              value={
                draftFilter.entryStatuses ??
                (draftFilter.entryStatus ? [draftFilter.entryStatus] : [])
              }
              onChange={(next) =>
                onDraftChange({
                  ...draftFilter,
                  entryStatuses: next.length > 0 ? (next as EntryStatus[]) : undefined,
                  entryStatus: undefined,
                })
              }
              placeholder="全部（可输入多选）"
            />
          </div>
        )}

        {visibleSet.has("tag") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-tag`} className="text-slate-600 font-medium">
              tag
            </label>
            <PatternSearchInput
              id={`${idPrefix}-tag`}
              ariaLabel="tag"
              value={draftFilter.tag ?? ""}
              options={draftFilter.fieldSearchOptions?.tag}
              onChange={(value) => onDraftChange({ ...draftFilter, tag: value })}
              onOptionsChange={(opts) => updateFieldOptions("tag", opts)}
              clearable
            />
          </div>
        )}

        {visibleSet.has("entrySource") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-entrySource`} className="text-slate-600 font-medium">
              词条来源
            </label>
            <PatternSearchInput
              id={`${idPrefix}-entrySource`}
              ariaLabel="词条来源"
              value={draftFilter.entrySource ?? ""}
              options={draftFilter.fieldSearchOptions?.entrySource}
              onChange={(value) => onDraftChange({ ...draftFilter, entrySource: value })}
              onOptionsChange={(opts) => updateFieldOptions("entrySource", opts)}
              clearable
            />
          </div>
        )}

        {visibleSet.has("maxByteLimit") && (
          <label className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">字节限制（超出）</span>
            <input
              type="number"
              min={1}
              value={draftFilter.maxByteLimit ?? ""}
              onChange={(e) =>
                onDraftChange({
                  ...draftFilter,
                  maxByteLimit: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </label>
        )}

        {visibleSet.has("comment") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-comment`} className="text-slate-600 font-medium">
              Comment
            </label>
            <PatternSearchInput
              id={`${idPrefix}-comment`}
              ariaLabel="Comment"
              value={draftFilter.comment ?? ""}
              options={draftFilter.fieldSearchOptions?.comment}
              onChange={(value) => onDraftChange({ ...draftFilter, comment: value })}
              onOptionsChange={(opts) => updateFieldOptions("comment", opts)}
              clearable
            />
          </div>
        )}

        {visibleSet.has("diFileName") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-diFileName`} className="text-slate-600 font-medium">
              辞典名称
            </label>
            <PatternSearchInput
              id={`${idPrefix}-diFileName`}
              ariaLabel="辞典名称"
              value={draftFilter.diFileName ?? ""}
              options={draftFilter.fieldSearchOptions?.diFileName}
              onChange={(value) => onDraftChange({ ...draftFilter, diFileName: value })}
              onOptionsChange={(opts) => updateFieldOptions("diFileName", opts)}
              clearable
            />
          </div>
        )}

        {visibleSet.has("updater") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-updater`} className="text-slate-600 font-medium">
              修改人
            </label>
            <PatternSearchInput
              id={`${idPrefix}-updater`}
              ariaLabel="修改人"
              value={draftFilter.updater ?? ""}
              options={draftFilter.fieldSearchOptions?.updater}
              onChange={(value) => onDraftChange({ ...draftFilter, updater: value })}
              onOptionsChange={(opts) => updateFieldOptions("updater", opts)}
              clearable
            />
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 flex-wrap">
        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => setPrefsOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>条件设置</span>
          </button>
          {prefsOpen && (
            <div className="absolute right-0 top-full mt-1.5 z-20 w-52 rounded-xl border border-slate-200 bg-white p-2.5 shadow-lg space-y-1">
              {FILTER_CONDITION_DEFS.map((def) => (
                <label
                  key={def.key}
                  className="flex items-center gap-2 text-xs text-slate-700 py-0.5 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={visibleSet.has(def.key)}
                    onChange={() => toggleFilterPref(def.key)}
                  />
                  <span>{def.label}</span>
                </label>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={onReset}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
          >
            重置
          </button>
          <button
            type="button"
            onClick={onSimilarSearch}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
              similarActive
                ? "border-blue-400 bg-blue-50 text-blue-700"
                : "border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-600"
            }`}
          >
            近似查询
          </button>
          <button
            type="submit"
            className="rounded-lg border border-blue-600 bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:border-blue-700 hover:bg-blue-700 cursor-pointer"
          >
            查询
          </button>
        </div>
      </div>
    </form>
  );
}
