import { SlidersHorizontal } from "lucide-react";
import { type FormEvent, useState } from "react";
import {
  ENTRY_LANGUAGES,
  ENTRY_STATUS_OPTIONS,
  FILTER_CONDITION_DEFS,
  type FilterConditionKey,
  TRANSLATE_STATUS_OPTIONS,
} from "../domain/constants";
import type {
  EntryLanguageCode,
  EntryQueryFilter,
  EntryStatus,
  TranslateStatus,
} from "../domain/types";

interface EntryFilterBarProps {
  draftFilter: EntryQueryFilter;
  visibleFilters: readonly FilterConditionKey[];
  onDraftChange: (next: EntryQueryFilter) => void;
  onVisibleFiltersChange: (next: FilterConditionKey[]) => void;
  onSearch: () => void;
  onReset: () => void;
}

export function EntryFilterBar({
  draftFilter,
  visibleFilters,
  onDraftChange,
  onVisibleFiltersChange,
  onSearch,
  onReset,
}: EntryFilterBarProps) {
  const [prefsOpen, setPrefsOpen] = useState(false);

  const visibleSet = new Set(visibleFilters);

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
          <label className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">词条</span>
            <input
              type="text"
              placeholder="输入词条或 Key"
              value={draftFilter.entry ?? ""}
              onChange={(e) => onDraftChange({ ...draftFilter, entry: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </label>
        )}

        {visibleSet.has("language") && (
          <label className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">翻译语种</span>
            <select
              value={draftFilter.language ?? ""}
              onChange={(e) =>
                onDraftChange({
                  ...draftFilter,
                  language: e.target.value as EntryLanguageCode | "",
                })
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            >
              <option value="">全部语种</option>
              {ENTRY_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {visibleSet.has("translateStatus") && (
          <label className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">翻译状态</span>
            <select
              value={draftFilter.translateStatus ?? ""}
              onChange={(e) =>
                onDraftChange({
                  ...draftFilter,
                  translateStatus: e.target.value as TranslateStatus | "",
                })
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            >
              <option value="">全部状态</option>
              {TRANSLATE_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {visibleSet.has("translate") && (
          <label className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">翻译结果</span>
            <input
              type="text"
              placeholder="按译文内容过滤"
              value={draftFilter.translate ?? ""}
              onChange={(e) => onDraftChange({ ...draftFilter, translate: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </label>
        )}

        {visibleSet.has("entryStatus") && (
          <label className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">词条状态</span>
            <select
              value={draftFilter.entryStatus ?? ""}
              onChange={(e) =>
                onDraftChange({
                  ...draftFilter,
                  entryStatus: e.target.value as EntryStatus | "",
                })
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            >
              <option value="">全部</option>
              {ENTRY_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {visibleSet.has("tag") && (
          <label className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">tag</span>
            <input
              type="text"
              placeholder="如 alarm / ui"
              value={draftFilter.tag ?? ""}
              onChange={(e) => onDraftChange({ ...draftFilter, tag: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </label>
        )}

        {visibleSet.has("entrySource") && (
          <label className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">词条来源</span>
            <input
              type="text"
              placeholder="如 alarm_panel.ts"
              value={draftFilter.entrySource ?? ""}
              onChange={(e) => onDraftChange({ ...draftFilter, entrySource: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </label>
        )}

        {visibleSet.has("maxByteLimit") && (
          <label className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">字节限制（大于）</span>
            <input
              type="number"
              min={1}
              placeholder="输入字节上限"
              value={draftFilter.maxByteLimit ?? ""}
              onChange={(e) => {
                const raw = e.target.value;
                onDraftChange({
                  ...draftFilter,
                  maxByteLimit: raw ? Number(raw) : null,
                });
              }}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </label>
        )}

        {visibleSet.has("comment") && (
          <label className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">Comment</span>
            <input
              type="text"
              placeholder="输入备注说明"
              value={draftFilter.comment ?? ""}
              onChange={(e) => onDraftChange({ ...draftFilter, comment: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </label>
        )}

        {visibleSet.has("diFileName") && (
          <label className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">辞典名称</span>
            <input
              type="text"
              placeholder="输入辞典名称"
              value={draftFilter.diFileName ?? ""}
              onChange={(e) => onDraftChange({ ...draftFilter, diFileName: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </label>
        )}

        {visibleSet.has("updater") && (
          <label className="flex flex-col gap-1">
            <span className="text-slate-600 font-medium">修改人</span>
            <input
              type="text"
              placeholder="输入修改人"
              value={draftFilter.updater ?? ""}
              onChange={(e) => onDraftChange({ ...draftFilter, updater: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(draftFilter.exactMatch)}
            onChange={(e) => onDraftChange({ ...draftFilter, exactMatch: e.target.checked })}
            className="rounded border-slate-300"
          />
          <span>精确匹配</span>
        </label>

        <div className="flex flex-wrap items-center gap-2 relative">
          <button
            type="button"
            onClick={onReset}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            重置
          </button>
          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
          >
            查询
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setPrefsOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>展示条件</span>
            </button>

            {prefsOpen && (
              <div className="absolute right-0 top-full mt-1.5 z-20 w-48 rounded-xl border border-slate-200 bg-white p-2.5 shadow-lg space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-700 pb-1 border-b border-slate-100">
                  勾选展示筛选条件
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1">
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
              </div>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
