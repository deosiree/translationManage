import {
  ArrowLeft,
  CheckCircle2,
  Columns3,
  GitMerge,
  History,
  SlidersHorizontal,
  UploadCloud,
} from "lucide-react";
import { type FormEvent, type ReactNode, useId, useMemo, useState } from "react";
import {
  type ConflictChangeType,
  type ConflictEntryItem,
  type ConflictFileGroup,
  type ConflictResolution,
  SHORT_LANG_LABELS,
  type ShortLanguageCode,
} from "@/shared/contracts/workspace";
import { PatternSearchInput } from "@/shared/ui/PatternSearchInput";
import { TagMultiSelect, type TagMultiSelectOption } from "@/shared/ui/TagMultiSelect";
import { matchTextPattern, type TextSearchOptions } from "@/shared/utils/textPatternMatch";
import { GitActionButton } from "./GitActionButton";

export interface ConflictResolveTarget {
  fileId: string;
  entryId: string;
  lang: string;
}

export type EntriesConflictViewMode = "conflict" | "history";

interface EntriesConflictViewProps {
  mode?: EntriesConflictViewMode;
  productName: string;
  moduleName: string | null;
  isGitBound: boolean;
  groups: readonly ConflictFileGroup[];
  loading?: boolean;
  busy?: boolean;
  onBack?: () => void;
  headerActions?: ReactNode;
  pushVisible?: boolean;
  onPush?: () => void;
  pushBusy?: boolean;
  onResolveItem?: (
    fileId: string,
    entryId: string,
    lang: string,
    resolution: Exclude<ConflictResolution, "unresolved">
  ) => void;
  onResolveItems?: (
    targets: readonly ConflictResolveTarget[],
    resolution: Exclude<ConflictResolution, "unresolved">
  ) => void;
}

type ConflictTextField = "entry" | "tag" | "comment" | "translation";
type HistoryChangeFilter = "conflict" | ConflictChangeType;
type ConflictFilterFieldKey =
  "entry" | "entrySource" | "lang" | "tag" | "comment" | "translation" | "change";

interface ConflictFilterFieldDef {
  key: ConflictFilterFieldKey;
  label: string;
  defaultVisible: boolean;
}

const CONFLICT_FILTER_FIELD_DEFS: readonly ConflictFilterFieldDef[] = [
  { key: "entry", label: "词条", defaultVisible: true },
  { key: "entrySource", label: "词条来源", defaultVisible: false },
  { key: "lang", label: "语种", defaultVisible: true },
  { key: "tag", label: "Tag", defaultVisible: false },
  { key: "comment", label: "Comment", defaultVisible: false },
  { key: "translation", label: "翻译", defaultVisible: true },
  { key: "change", label: "变更", defaultVisible: false },
];

const DEFAULT_VISIBLE_CONFLICT_FILTERS: readonly ConflictFilterFieldKey[] =
  CONFLICT_FILTER_FIELD_DEFS.filter((def) => def.defaultVisible).map((def) => def.key);

type ConflictTableColumnKey =
  "entry" | "tag" | "comment" | "entrySource" | "lang" | "gitValue" | "change" | "dbValue";

interface ConflictTableColumnDef {
  key: ConflictTableColumnKey;
  label: string;
  defaultVisible: boolean;
  headerClassName: string;
}

const CONFLICT_TABLE_COLUMN_DEFS: readonly ConflictTableColumnDef[] = [
  {
    key: "entry",
    label: "词条",
    defaultVisible: true,
    headerClassName: "py-2.5 px-4 min-w-[200px]",
  },
  { key: "tag", label: "Tag", defaultVisible: false, headerClassName: "py-2.5 px-3 w-24" },
  {
    key: "comment",
    label: "Comment",
    defaultVisible: true,
    headerClassName: "py-2.5 px-3 min-w-[140px]",
  },
  {
    key: "entrySource",
    label: "词条来源",
    defaultVisible: false,
    headerClassName: "py-2.5 px-3 min-w-[130px]",
  },
  { key: "lang", label: "语种", defaultVisible: true, headerClassName: "py-2.5 px-3 w-20" },
  {
    key: "gitValue",
    label: "Git 端翻译",
    defaultVisible: true,
    headerClassName: "py-2.5 px-3 min-w-[210px]",
  },
  { key: "change", label: "变更", defaultVisible: true, headerClassName: "py-2.5 px-3 w-28" },
  {
    key: "dbValue",
    label: "DB 端翻译",
    defaultVisible: true,
    headerClassName: "py-2.5 px-3 min-w-[210px]",
  },
];

const DEFAULT_VISIBLE_CONFLICT_COLUMNS: readonly ConflictTableColumnKey[] =
  CONFLICT_TABLE_COLUMN_DEFS.filter((def) => def.defaultVisible).map((def) => def.key);

interface ConflictFilterState {
  entry: string;
  entrySources: string[];
  langs: string[];
  tag: string;
  comment: string;
  translation: string;
  resolutions: ConflictResolution[];
  historyChanges: HistoryChangeFilter[];
  fieldOptions: Partial<Record<ConflictTextField, TextSearchOptions>>;
}

const EMPTY_FILTER: ConflictFilterState = {
  entry: "",
  entrySources: [],
  langs: [],
  tag: "",
  comment: "",
  translation: "",
  resolutions: [],
  historyChanges: [],
  fieldOptions: {},
};

interface FlatConflictRow extends ConflictEntryItem {
  fileId: string;
  fileName: string;
  moduleName: string;
  resolvedEntry: string;
  resolvedTag: string;
  resolvedComment: string;
  resolvedSource: string;
}

const LANG_OPTIONS = Object.entries(SHORT_LANG_LABELS) as [ShortLanguageCode, string][];

const LANG_MULTI_OPTIONS: readonly TagMultiSelectOption[] = LANG_OPTIONS.map(([code, label]) => ({
  value: code,
  label,
  keywords: code,
}));

const RESOLUTION_MULTI_OPTIONS: readonly TagMultiSelectOption[] = [
  { value: "unresolved", label: "未解决", keywords: "unresolved" },
  { value: "git", label: "已选 Git", keywords: "git" },
  { value: "db", label: "已选 DB", keywords: "db" },
];

const HISTORY_CHANGE_MULTI_OPTIONS: readonly TagMultiSelectOption[] = [
  { value: "conflict", label: "冲突", keywords: "conflict" },
  { value: "added", label: "新增", keywords: "added" },
  { value: "modified", label: "修改", keywords: "modified" },
  { value: "deleted", label: "删除", keywords: "deleted" },
];

const CHANGE_TYPE_LABELS: Record<ConflictChangeType, string> = {
  added: "新增",
  modified: "修改",
  deleted: "删除",
};

const CHANGE_TYPE_CLASSES: Record<ConflictChangeType, string> = {
  added: "bg-emerald-100 text-emerald-800",
  modified: "bg-amber-100 text-amber-800",
  deleted: "bg-red-100 text-red-700",
};

function langLabel(code: string): string {
  return SHORT_LANG_LABELS[code as ShortLanguageCode] ?? code;
}

function isUnresolvedHistoryConflict(
  row: Pick<ConflictEntryItem, "isConflict" | "resolution">
): boolean {
  return row.isConflict === true && row.resolution === "unresolved";
}

function historyChangeOf(row: ConflictEntryItem): HistoryChangeFilter | null {
  if (isUnresolvedHistoryConflict(row)) return "conflict";
  return row.changeType ?? null;
}

export function EntriesConflictView({
  mode = "conflict",
  productName,
  moduleName,
  isGitBound,
  groups,
  loading = false,
  busy = false,
  onBack,
  headerActions,
  pushVisible = false,
  onPush,
  pushBusy = false,
  onResolveItem,
  onResolveItems,
}: EntriesConflictViewProps) {
  const [draftFilter, setDraftFilter] = useState<ConflictFilterState>(EMPTY_FILTER);
  const [appliedFilter, setAppliedFilter] = useState<ConflictFilterState>(EMPTY_FILTER);
  const [visibleFilters, setVisibleFilters] = useState<ConflictFilterFieldKey[]>(() => [
    ...DEFAULT_VISIBLE_CONFLICT_FILTERS,
  ]);
  const [visibleColumns, setVisibleColumns] = useState<ConflictTableColumnKey[]>(() => [
    ...DEFAULT_VISIBLE_CONFLICT_COLUMNS,
  ]);
  const [filterPrefsOpen, setFilterPrefsOpen] = useState(false);
  const [colsOpen, setColsOpen] = useState(false);
  const idPrefix = useId();
  const isHistory = mode === "history";
  const visibleFilterSet = useMemo(() => new Set(visibleFilters), [visibleFilters]);
  const visibleColumnSet = useMemo(() => new Set(visibleColumns), [visibleColumns]);
  const visibleTableColumns = useMemo(
    () => CONFLICT_TABLE_COLUMN_DEFS.filter((def) => visibleColumnSet.has(def.key)),
    [visibleColumnSet]
  );
  const totalColumnCount = visibleTableColumns.length + (isHistory ? 0 : 1);

  function toggleFilterField(key: ConflictFilterFieldKey) {
    setVisibleFilters((previous) =>
      previous.includes(key) ? previous.filter((item) => item !== key) : [...previous, key]
    );
  }

  function toggleColumn(key: ConflictTableColumnKey) {
    setVisibleColumns((previous) =>
      previous.includes(key) ? previous.filter((item) => item !== key) : [...previous, key]
    );
  }

  function updateFieldOptions(field: ConflictTextField, next: TextSearchOptions) {
    const hasAny = Boolean(next.caseSensitive || next.wholeWord || next.useRegex);
    const nextMap: Partial<Record<ConflictTextField, TextSearchOptions>> = {
      ...draftFilter.fieldOptions,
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
    setDraftFilter({ ...draftFilter, fieldOptions: nextMap });
  }

  const flatRows = useMemo<FlatConflictRow[]>(
    () =>
      groups.flatMap((group) =>
        group.items.map((item) => ({
          ...item,
          fileId: group.fileId,
          fileName: group.fileName,
          moduleName: group.moduleName,
          resolvedEntry: item.entry || item.key,
          resolvedTag: item.tag ?? "",
          resolvedComment: item.comment ?? "",
          resolvedSource: item.entrySource || group.moduleName,
        }))
      ),
    [groups]
  );

  const sourceOptions = useMemo<TagMultiSelectOption[]>(() => {
    const set = new Set<string>();
    for (const row of flatRows) {
      if (row.resolvedSource) {
        set.add(row.resolvedSource);
      }
    }
    return [...set].sort((a, b) => a.localeCompare(b)).map((src) => ({ value: src, label: src }));
  }, [flatRows]);

  const filteredRows = useMemo(() => {
    return flatRows.filter((row) => {
      const entryOpts = appliedFilter.fieldOptions.entry;
      if (
        appliedFilter.entry &&
        (entryOpts?.useRegex || appliedFilter.entry.trim().length > 0) &&
        !matchTextPattern(row.resolvedEntry, appliedFilter.entry, entryOpts) &&
        !matchTextPattern(row.key, appliedFilter.entry, entryOpts)
      ) {
        return false;
      }
      if (
        appliedFilter.entrySources.length > 0 &&
        !appliedFilter.entrySources.includes(row.resolvedSource)
      ) {
        return false;
      }
      if (appliedFilter.langs.length > 0 && !appliedFilter.langs.includes(row.lang)) {
        return false;
      }
      const tagOpts = appliedFilter.fieldOptions.tag;
      if (
        appliedFilter.tag &&
        (tagOpts?.useRegex || appliedFilter.tag.trim().length > 0) &&
        !matchTextPattern(row.resolvedTag, appliedFilter.tag, tagOpts)
      ) {
        return false;
      }
      const commentOpts = appliedFilter.fieldOptions.comment;
      if (
        appliedFilter.comment &&
        (commentOpts?.useRegex || appliedFilter.comment.trim().length > 0) &&
        !matchTextPattern(row.resolvedComment, appliedFilter.comment, commentOpts)
      ) {
        return false;
      }
      const translationOpts = appliedFilter.fieldOptions.translation;
      if (
        appliedFilter.translation &&
        (translationOpts?.useRegex || appliedFilter.translation.trim().length > 0) &&
        !matchTextPattern(row.gitValue, appliedFilter.translation, translationOpts) &&
        !matchTextPattern(row.dbValue, appliedFilter.translation, translationOpts)
      ) {
        return false;
      }
      if (isHistory) {
        if (appliedFilter.historyChanges.length > 0) {
          const change = historyChangeOf(row);
          if (!change || !appliedFilter.historyChanges.includes(change)) {
            return false;
          }
        }
      } else if (
        appliedFilter.resolutions.length > 0 &&
        !appliedFilter.resolutions.includes(row.resolution)
      ) {
        return false;
      }
      return true;
    });
  }, [appliedFilter, flatRows, isHistory]);

  const filteredUnresolvedCount = useMemo(
    () =>
      isHistory
        ? filteredRows.filter(isUnresolvedHistoryConflict).length
        : filteredRows.filter((row) => row.resolution === "unresolved").length,
    [filteredRows, isHistory]
  );

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    setAppliedFilter({ ...draftFilter, fieldOptions: { ...draftFilter.fieldOptions } });
  }

  function handleReset() {
    setDraftFilter(EMPTY_FILTER);
    setAppliedFilter(EMPTY_FILTER);
  }

  function handleBatchResolve(resolution: Exclude<ConflictResolution, "unresolved">) {
    if (filteredRows.length === 0 || !onResolveItems) return;
    onResolveItems(
      filteredRows.map((row) => ({
        fileId: row.fileId,
        entryId: row.entryId,
        lang: row.lang,
      })),
      resolution
    );
  }

  const scopeLabel = moduleName ? `${productName} / ${moduleName}` : productName;
  const viewTitle = isHistory ? "历史版本比对" : "冲突解决";
  const summaryText =
    filteredUnresolvedCount > 0
      ? `共 ${filteredRows.length} 条 · 未解决 ${filteredUnresolvedCount} 条`
      : `共 ${filteredRows.length} 条 · 已全部解决`;

  return (
    <section
      aria-label={isHistory ? "历史版本比对视图" : "冲突解决视图"}
      className="flex flex-1 min-h-0 min-w-0 flex-col gap-3 overflow-hidden"
    >
      <div className="shrink-0 rounded-xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              title="返回词条管理"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>后退</span>
            </button>
          )}
          <span className="text-sm font-semibold text-slate-900">{viewTitle}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {headerActions}
          <div className="relative">
            <button
              type="button"
              onClick={() => setColsOpen((value) => !value)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span>列设置</span>
            </button>
            {colsOpen && (
              <div className="absolute right-0 top-full mt-1.5 z-30 w-52 rounded-xl border border-slate-200 bg-white p-2.5 shadow-lg space-y-1">
                {CONFLICT_TABLE_COLUMN_DEFS.map((def) => (
                  <label
                    key={def.key}
                    className="flex items-center gap-2 text-xs text-slate-700 py-0.5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={visibleColumnSet.has(def.key)}
                      onChange={() => toggleColumn(def.key)}
                    />
                    <span>{def.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          {isHistory && onPush && (
            <GitActionButton
              visible={pushVisible}
              ariaLabel="推送"
              title="推送历史版本比对结果"
              disabled={pushBusy}
              onClick={onPush}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-40 cursor-pointer"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              <span>推送</span>
            </GitActionButton>
          )}
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
          {isHistory ? "正在计算历史版本差异..." : "正在加载冲突列表..."}
        </div>
      ) : !isGitBound ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-2">
          {isHistory ? (
            <History className="h-8 w-8 text-slate-300 mx-auto" />
          ) : (
            <GitMerge className="h-8 w-8 text-slate-300 mx-auto" />
          )}
          <div className="text-sm font-medium text-slate-800">
            {isHistory ? "当前产品未绑定 Git" : "当前产品尚未绑定 Git"}
          </div>
          <p className="text-xs text-slate-500">
            {isHistory
              ? "未绑定 Git 仓库的产品暂无历史 Commit 记录，可在左侧树右键编辑开启绑定 Git，或点击顶部「后退」返回词条表格继续维护。"
              : "可在左侧产品树右键点击「编辑」开启绑定 Git，或点击顶部「后退」返回词条表格继续维护。"}
          </p>
        </div>
      ) : flatRows.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-2">
          <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
          <div className="text-sm font-medium text-slate-800">
            {isHistory ? "当前范围无翻译差异" : "当前范围无冲突词条"}
          </div>
          <p className="text-xs text-slate-500">
            {isHistory
              ? "当前范围与所选基线 Commit 无翻译差异。"
              : `${scopeLabel} 下暂无待合并冲突。`}
          </p>
        </div>
      ) : (
        <>
          <form
            aria-label="冲突查询区"
            onSubmit={handleSearch}
            className="shrink-0 rounded-xl border border-slate-200 bg-white p-3.5 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 text-xs">
              {visibleFilterSet.has("entry") && (
                <div className="flex flex-col gap-1">
                  <label htmlFor={`${idPrefix}-entry`} className="text-slate-600 font-medium">
                    词条
                  </label>
                  <PatternSearchInput
                    id={`${idPrefix}-entry`}
                    ariaLabel="词条"
                    placeholder="搜索词条或 Key"
                    value={draftFilter.entry}
                    options={draftFilter.fieldOptions.entry}
                    onChange={(value) => setDraftFilter({ ...draftFilter, entry: value })}
                    onOptionsChange={(opts) => updateFieldOptions("entry", opts)}
                    clearable
                  />
                </div>
              )}

              {visibleFilterSet.has("entrySource") && (
                <div className="flex flex-col gap-1">
                  <span className="text-slate-600 font-medium">词条来源</span>
                  <TagMultiSelect
                    ariaLabel="词条来源"
                    options={sourceOptions}
                    value={draftFilter.entrySources}
                    onChange={(next) => setDraftFilter({ ...draftFilter, entrySources: next })}
                    placeholder="全部来源（可输入多选）"
                  />
                </div>
              )}

              {visibleFilterSet.has("lang") && (
                <div className="flex flex-col gap-1">
                  <span className="text-slate-600 font-medium">语种</span>
                  <TagMultiSelect
                    ariaLabel="语种"
                    options={LANG_MULTI_OPTIONS}
                    value={draftFilter.langs}
                    onChange={(next) => setDraftFilter({ ...draftFilter, langs: next })}
                    placeholder="全部语种（可输入多选）"
                  />
                </div>
              )}

              {visibleFilterSet.has("tag") && (
                <div className="flex flex-col gap-1">
                  <label htmlFor={`${idPrefix}-tag`} className="text-slate-600 font-medium">
                    Tag
                  </label>
                  <PatternSearchInput
                    id={`${idPrefix}-tag`}
                    ariaLabel="Tag"
                    placeholder="搜索 Tag"
                    value={draftFilter.tag}
                    options={draftFilter.fieldOptions.tag}
                    onChange={(value) => setDraftFilter({ ...draftFilter, tag: value })}
                    onOptionsChange={(opts) => updateFieldOptions("tag", opts)}
                    clearable
                  />
                </div>
              )}

              {visibleFilterSet.has("comment") && (
                <div className="flex flex-col gap-1">
                  <label htmlFor={`${idPrefix}-comment`} className="text-slate-600 font-medium">
                    Comment
                  </label>
                  <PatternSearchInput
                    id={`${idPrefix}-comment`}
                    ariaLabel="Comment"
                    placeholder="搜索 Comment"
                    value={draftFilter.comment}
                    options={draftFilter.fieldOptions.comment}
                    onChange={(value) => setDraftFilter({ ...draftFilter, comment: value })}
                    onOptionsChange={(opts) => updateFieldOptions("comment", opts)}
                    clearable
                  />
                </div>
              )}

              {visibleFilterSet.has("translation") && (
                <div className="flex flex-col gap-1">
                  <label htmlFor={`${idPrefix}-translation`} className="text-slate-600 font-medium">
                    翻译
                  </label>
                  <PatternSearchInput
                    id={`${idPrefix}-translation`}
                    ariaLabel="翻译"
                    placeholder="搜索 Git 或 DB 翻译"
                    value={draftFilter.translation}
                    options={draftFilter.fieldOptions.translation}
                    onChange={(value) => setDraftFilter({ ...draftFilter, translation: value })}
                    onOptionsChange={(opts) => updateFieldOptions("translation", opts)}
                    clearable
                  />
                </div>
              )}

              {visibleFilterSet.has("change") && (
                <div className="flex flex-col gap-1">
                  <span className="text-slate-600 font-medium">变更</span>
                  {isHistory ? (
                    <TagMultiSelect
                      ariaLabel="变更"
                      options={HISTORY_CHANGE_MULTI_OPTIONS}
                      value={draftFilter.historyChanges}
                      onChange={(next) =>
                        setDraftFilter({
                          ...draftFilter,
                          historyChanges: next as HistoryChangeFilter[],
                        })
                      }
                      placeholder="全部变更（可输入多选）"
                    />
                  ) : (
                    <TagMultiSelect
                      ariaLabel="变更"
                      options={RESOLUTION_MULTI_OPTIONS}
                      value={draftFilter.resolutions}
                      onChange={(next) =>
                        setDraftFilter({
                          ...draftFilter,
                          resolutions: next as ConflictResolution[],
                        })
                      }
                      placeholder="全部变更（可输入多选）"
                    />
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setFilterPrefsOpen((value) => !value)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>条件设置</span>
                </button>
                {filterPrefsOpen && (
                  <div className="absolute right-0 top-full mt-1.5 z-30 w-52 rounded-xl border border-slate-200 bg-white p-2.5 shadow-lg space-y-1">
                    {CONFLICT_FILTER_FIELD_DEFS.map((def) => (
                      <label
                        key={def.key}
                        className="flex items-center gap-2 text-xs text-slate-700 py-0.5 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={visibleFilterSet.has(def.key)}
                          onChange={() => toggleFilterField(def.key)}
                        />
                        <span>{def.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
              >
                重置
              </button>
              <button
                type="submit"
                className="rounded-lg border border-blue-600 bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:border-blue-700 hover:bg-blue-700 cursor-pointer"
              >
                查询
              </button>
            </div>
          </form>

          <div className="min-h-0 flex-1 flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
            {!isHistory && (
              <div className="shrink-0 px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900">{scopeLabel}</span>
                  <span
                    data-testid="conflict-table-summary"
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      filteredUnresolvedCount > 0
                        ? "bg-red-100 text-red-700"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {summaryText}
                  </span>
                </div>

                <fieldset
                  aria-label="当前表格批量决策"
                  className="m-0 inline-flex items-center gap-1.5 border-0 p-0"
                >
                  <button
                    type="button"
                    disabled={busy || filteredRows.length === 0}
                    aria-label="当前表格批量用 Git"
                    onClick={() => handleBatchResolve("git")}
                    className="rounded-md border border-blue-300 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:border-blue-400 hover:bg-blue-100 disabled:opacity-40 cursor-pointer"
                  >
                    用 Git
                  </button>
                  <button
                    type="button"
                    disabled={busy || filteredRows.length === 0}
                    aria-label="当前表格批量用 DB"
                    onClick={() => handleBatchResolve("db")}
                    className="rounded-md border border-blue-300 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:border-blue-400 hover:bg-blue-100 disabled:opacity-40 cursor-pointer"
                  >
                    用 DB
                  </button>
                </fieldset>
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    {visibleTableColumns.map((column) => (
                      <th key={column.key} className={column.headerClassName}>
                        {column.label}
                      </th>
                    ))}
                    {!isHistory && <th className="py-2.5 px-4 text-right w-36">操作</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(totalColumnCount, 1)}
                        className="py-12 text-center text-slate-400"
                      >
                        {isHistory ? "暂无符合筛选条件的历史差异" : "暂无符合筛选条件的冲突词条"}
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const rowKey = `${row.fileId}::${row.entryId}::${row.lang}`;
                      const unresolved = isHistory
                        ? isUnresolvedHistoryConflict(row)
                        : row.resolution === "unresolved";
                      const historyChange = isHistory ? historyChangeOf(row) : null;
                      return (
                        <tr
                          key={rowKey}
                          data-resolution={isHistory ? undefined : row.resolution}
                          data-change={historyChange ?? undefined}
                          data-entry-key={row.key}
                          data-lang={row.lang}
                          className={`border-b border-slate-100 last:border-b-0 ${
                            unresolved ? "bg-red-50/20" : "bg-white"
                          }`}
                        >
                          {visibleColumnSet.has("entry") && (
                            <td className="py-2.5 px-4">
                              <div className="font-medium text-slate-900">{row.resolvedEntry}</div>
                            </td>
                          )}
                          {visibleColumnSet.has("tag") && (
                            <td className="py-2.5 px-3 text-slate-600">{row.resolvedTag || "-"}</td>
                          )}
                          {visibleColumnSet.has("comment") && (
                            <td className="py-2.5 px-3 text-slate-600">
                              {row.resolvedComment || "-"}
                            </td>
                          )}
                          {visibleColumnSet.has("entrySource") && (
                            <td className="py-2.5 px-3 font-mono text-slate-700">
                              {row.resolvedSource || "-"}
                            </td>
                          )}
                          {visibleColumnSet.has("lang") && (
                            <td className="py-2.5 px-3 text-slate-700">{langLabel(row.lang)}</td>
                          )}
                          {visibleColumnSet.has("gitValue") && (
                            <td
                              className={`py-2.5 px-3 ${
                                !isHistory && row.resolution === "git"
                                  ? "bg-blue-50/70 font-medium text-blue-900"
                                  : "text-slate-700"
                              }`}
                            >
                              {row.gitValue}
                            </td>
                          )}
                          {visibleColumnSet.has("change") && (
                            <td className="py-2.5 px-3">
                              {isHistory ? (
                                historyChange === "conflict" ? (
                                  <span className="inline-flex rounded bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700">
                                    冲突
                                  </span>
                                ) : row.changeType ? (
                                  <span
                                    className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium ${
                                      CHANGE_TYPE_CLASSES[row.changeType]
                                    }`}
                                  >
                                    {CHANGE_TYPE_LABELS[row.changeType]}
                                  </span>
                                ) : (
                                  "-"
                                )
                              ) : row.resolution === "git" ? (
                                <span className="inline-flex rounded bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                                  已选 Git
                                </span>
                              ) : row.resolution === "db" ? (
                                <span className="inline-flex rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                                  已选 DB
                                </span>
                              ) : (
                                <span className="inline-flex rounded bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700">
                                  未解决
                                </span>
                              )}
                            </td>
                          )}
                          {visibleColumnSet.has("dbValue") && (
                            <td
                              className={`py-2.5 px-3 ${
                                !isHistory && row.resolution === "db"
                                  ? "bg-emerald-50/70 font-medium text-emerald-900"
                                  : "text-slate-700"
                              }`}
                            >
                              {row.dbValue}
                            </td>
                          )}
                          {!isHistory && (
                            <td className="py-2.5 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  aria-label={`词条 ${row.key} (${row.lang}) 用 Git`}
                                  onClick={() =>
                                    onResolveItem?.(row.fileId, row.entryId, row.lang, "git")
                                  }
                                  className={`rounded px-2 py-1 text-[11px] font-medium cursor-pointer border ${
                                    row.resolution === "git"
                                      ? "border-blue-600 bg-blue-600 text-white"
                                      : "border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-600"
                                  }`}
                                >
                                  用 Git
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  aria-label={`词条 ${row.key} (${row.lang}) 用 DB`}
                                  onClick={() =>
                                    onResolveItem?.(row.fileId, row.entryId, row.lang, "db")
                                  }
                                  className={`rounded px-2 py-1 text-[11px] font-medium cursor-pointer border ${
                                    row.resolution === "db"
                                      ? "border-blue-600 bg-blue-600 text-white"
                                      : "border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-600"
                                  }`}
                                >
                                  用 DB
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
