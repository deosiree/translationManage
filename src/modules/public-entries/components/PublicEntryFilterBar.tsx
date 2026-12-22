import { SlidersHorizontal } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { PatternSearchInput } from "@/shared/ui/PatternSearchInput";
import { TagMultiSelect, type TagMultiSelectOption } from "@/shared/ui/TagMultiSelect";
import type { TextSearchOptions } from "@/shared/utils/textPatternMatch";
import {
  PUBLIC_ENTRY_COMPLETENESS_OPTIONS,
  PUBLIC_ENTRY_FILTER_CONDITION_DEFS,
  PUBLIC_ENTRY_LANGUAGES,
  PUBLIC_ENTRY_STATUS_OPTIONS,
  type PublicEntryFilterConditionKey,
} from "../domain/constants";
import type {
  PublicEntryFilter,
  PublicEntryLanguageCode,
  PublicEntryStatus,
  PublicEntryTextFilterField,
} from "../domain/types";

const LANGUAGE_OPTIONS: readonly TagMultiSelectOption[] = PUBLIC_ENTRY_LANGUAGES.map((lang) => ({
  value: lang.code,
  label: lang.label,
  keywords: `${lang.code} ${lang.shortLabel}`,
}));

const COMPLETENESS_OPTIONS: readonly TagMultiSelectOption[] = PUBLIC_ENTRY_COMPLETENESS_OPTIONS.map(
  (item) => ({
    value: item.value,
    label: item.label,
    keywords: item.value,
  })
);

const STATUS_OPTIONS: readonly TagMultiSelectOption[] = PUBLIC_ENTRY_STATUS_OPTIONS.map((item) => ({
  value: item.value,
  label: item.label,
  keywords: item.value,
}));

interface PublicEntryFilterBarProps {
  draftFilter: PublicEntryFilter;
  visibleFilters: readonly PublicEntryFilterConditionKey[];
  onDraftChange: (next: PublicEntryFilter) => void;
  onVisibleFiltersChange: (next: PublicEntryFilterConditionKey[]) => void;
  onSearch: () => void;
  onReset: () => void;
}

export function PublicEntryFilterBar({
  draftFilter,
  visibleFilters,
  onDraftChange,
  onVisibleFiltersChange,
  onSearch,
  onReset,
}: PublicEntryFilterBarProps) {
  const [prefsOpen, setPrefsOpen] = useState(false);
  const idPrefix = useId();
  const visibleSet = new Set(visibleFilters);

  function updateFieldOptions(field: PublicEntryTextFilterField, next: TextSearchOptions) {
    const hasAny = Boolean(next.caseSensitive || next.wholeWord || next.useRegex);
    const nextMap: Partial<Record<PublicEntryTextFilterField, TextSearchOptions>> = {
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

  function toggleFilterPref(key: PublicEntryFilterConditionKey) {
    if (visibleSet.has(key)) {
      onVisibleFiltersChange(visibleFilters.filter((item) => item !== key));
    } else {
      onVisibleFiltersChange([...visibleFilters, key]);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onSearch();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="shrink-0 rounded-xl border border-slate-200 bg-white p-3.5 space-y-3"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
        {visibleSet.has("entry") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-entry`} className="font-medium text-slate-600">
              词条
            </label>
            <PatternSearchInput
              id={`${idPrefix}-entry`}
              ariaLabel="词条"
              value={draftFilter.entry ?? ""}
              options={draftFilter.fieldSearchOptions?.entry}
              onChange={(value) => onDraftChange({ ...draftFilter, entry: value })}
              onOptionsChange={(opts) => updateFieldOptions("entry", opts)}
              placeholder="输入词条关键词"
            />
          </div>
        )}

        {visibleSet.has("language") && (
          <div className="flex flex-col gap-1">
            <span className="font-medium text-slate-600">翻译语种</span>
            <TagMultiSelect
              ariaLabel="翻译语种"
              options={LANGUAGE_OPTIONS}
              value={draftFilter.languages ?? []}
              onChange={(next) =>
                onDraftChange({
                  ...draftFilter,
                  languages: next as PublicEntryLanguageCode[],
                })
              }
              placeholder="全部语种"
            />
          </div>
        )}

        {visibleSet.has("completeness") && (
          <div className="flex flex-col gap-1">
            <span className="font-medium text-slate-600">完整度</span>
            <TagMultiSelect
              ariaLabel="完整度"
              options={COMPLETENESS_OPTIONS}
              value={draftFilter.completenessList ?? []}
              onChange={(next) =>
                onDraftChange({
                  ...draftFilter,
                  completenessList: next as ("complete" | "missing")[],
                })
              }
              placeholder="全部完整度"
            />
          </div>
        )}

        {visibleSet.has("translate") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-translate`} className="font-medium text-slate-600">
              翻译结果
            </label>
            <PatternSearchInput
              id={`${idPrefix}-translate`}
              ariaLabel="翻译结果"
              value={draftFilter.translate ?? ""}
              options={draftFilter.fieldSearchOptions?.translate}
              onChange={(value) => onDraftChange({ ...draftFilter, translate: value })}
              onOptionsChange={(opts) => updateFieldOptions("translate", opts)}
              placeholder="输入译文关键词"
            />
          </div>
        )}

        {visibleSet.has("comment") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-comment`} className="font-medium text-slate-600">
              Comment
            </label>
            <PatternSearchInput
              id={`${idPrefix}-comment`}
              ariaLabel="Comment"
              value={draftFilter.comment ?? ""}
              options={draftFilter.fieldSearchOptions?.comment}
              onChange={(value) => onDraftChange({ ...draftFilter, comment: value })}
              onOptionsChange={(opts) => updateFieldOptions("comment", opts)}
              placeholder="输入 Comment"
            />
          </div>
        )}

        {visibleSet.has("entryStatus") && (
          <div className="flex flex-col gap-1">
            <span className="font-medium text-slate-600">词条状态</span>
            <TagMultiSelect
              ariaLabel="词条状态"
              options={STATUS_OPTIONS}
              value={draftFilter.entryStatuses ?? []}
              onChange={(next) =>
                onDraftChange({
                  ...draftFilter,
                  entryStatuses: next as PublicEntryStatus[],
                })
              }
              placeholder="全部状态"
            />
          </div>
        )}

        {visibleSet.has("tag") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-tag`} className="font-medium text-slate-600">
              tag
            </label>
            <PatternSearchInput
              id={`${idPrefix}-tag`}
              ariaLabel="tag"
              value={draftFilter.tag ?? ""}
              options={draftFilter.fieldSearchOptions?.tag}
              onChange={(value) => onDraftChange({ ...draftFilter, tag: value })}
              onOptionsChange={(opts) => updateFieldOptions("tag", opts)}
              placeholder="输入 tag"
            />
          </div>
        )}

        {visibleSet.has("entrySource") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-entrySource`} className="font-medium text-slate-600">
              词条来源
            </label>
            <PatternSearchInput
              id={`${idPrefix}-entrySource`}
              ariaLabel="词条来源"
              value={draftFilter.entrySource ?? ""}
              options={draftFilter.fieldSearchOptions?.entrySource}
              onChange={(value) => onDraftChange({ ...draftFilter, entrySource: value })}
              onOptionsChange={(opts) => updateFieldOptions("entrySource", opts)}
              placeholder="输入文件名或模块"
            />
          </div>
        )}

        {visibleSet.has("maxByteLimit") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-maxByteLimit`} className="font-medium text-slate-600">
              字节限制
            </label>
            <input
              id={`${idPrefix}-maxByteLimit`}
              type="number"
              min={1}
              aria-label="字节限制"
              value={draftFilter.maxByteLimit ?? ""}
              onChange={(event) => {
                const raw = event.target.value.trim();
                const parsed = raw === "" ? null : Number(raw);
                onDraftChange({
                  ...draftFilter,
                  maxByteLimit:
                    parsed !== null && Number.isFinite(parsed) && parsed > 0 ? parsed : null,
                });
              }}
              placeholder="上限字节数"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 hover:border-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        )}

        {visibleSet.has("diFileName") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-diFileName`} className="font-medium text-slate-600">
              辞典名称
            </label>
            <PatternSearchInput
              id={`${idPrefix}-diFileName`}
              ariaLabel="辞典名称"
              value={draftFilter.diFileName ?? ""}
              options={draftFilter.fieldSearchOptions?.diFileName}
              onChange={(value) => onDraftChange({ ...draftFilter, diFileName: value })}
              onOptionsChange={(opts) => updateFieldOptions("diFileName", opts)}
              placeholder="输入辞典名称"
            />
          </div>
        )}

        {visibleSet.has("updater") && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-updater`} className="font-medium text-slate-600">
              修改人
            </label>
            <PatternSearchInput
              id={`${idPrefix}-updater`}
              ariaLabel="修改人"
              value={draftFilter.updater ?? ""}
              options={draftFilter.fieldSearchOptions?.updater}
              onChange={(value) => onDraftChange({ ...draftFilter, updater: value })}
              onOptionsChange={(opts) => updateFieldOptions("updater", opts)}
              placeholder="输入修改人"
            />
          </div>
        )}
      </div>

      <div className="relative flex flex-wrap items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={() => setPrefsOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer transition-colors"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>条件设置</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer transition-colors"
        >
          重置
        </button>

        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer transition-colors"
        >
          查询
        </button>

        {prefsOpen && (
          <div className="absolute right-0 top-full z-20 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
            <div className="mb-2 text-xs font-semibold text-slate-800">显示筛选条件</div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {PUBLIC_ENTRY_FILTER_CONDITION_DEFS.map((def) => (
                <label
                  key={def.key}
                  className="inline-flex items-center gap-1.5 rounded px-1.5 py-1 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    aria-label={`显示条件 ${def.label}`}
                    checked={visibleSet.has(def.key)}
                    onChange={() => toggleFilterPref(def.key)}
                  />
                  <span>{def.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
    </form>
  );
}
