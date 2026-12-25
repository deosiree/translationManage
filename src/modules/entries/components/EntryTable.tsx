import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { type AggregateGroup, groupRows, isAggregateConfigValid } from "@/shared/aggregate";
import {
  getProductSelection,
  type MultiProductSelection,
} from "@/shared/selection/multiProductSelection";
import {
  DIFF_STATUS_OPTIONS,
  ENTRY_LANGUAGES,
  type EntryColumnKey,
  REVIEW_STATUS_OPTIONS,
} from "../domain/constants";
import { formatIssueItemsText, formatIssueItemsTooltip } from "../domain/issueItems";
import { type HeaderCheckState, isRowSelected } from "../domain/selection";
import type {
  EntryBatchEditOperation,
  EntryEditablePatch,
  EntryLanguageCode,
  EntryRecord,
} from "../domain/types";
import { ClampedTextCell } from "./ClampedTextCell";

export interface EntryTableHandle {
  /** 对已勾选的词条（或聚合组）进入批量编辑；无可编辑目标时返回 false。 */
  startBatchEdit: () => boolean;
  /** 统一保存批量草稿（未改动项直接跳过），完成后退出批量编辑态。 */
  saveBatchEdit: () => Promise<void>;
  /** 放弃全部批量草稿并退出批量编辑态。 */
  cancelBatchEdit: () => void;
  isBatchEditing: () => boolean;
}

export interface EntryTableProps {
  items: readonly EntryRecord[];
  total: number;
  page: number;
  pageSize: number;
  loading: boolean;
  selection: MultiProductSelection;
  headerCheckState: HeaderCheckState;
  visibleColumns: readonly EntryColumnKey[];
  editingEntryId: string | null;
  savingInline: boolean;
  canEdit: boolean;
  /** 聚合字段；null 表示取消聚合（默认）。 */
  aggregateFields: readonly string[] | null;
  /** 聚合切换中的感知延迟（骨架屏）。 */
  aggregateBusy?: boolean;
  /** 每次聚合/取消聚合完成时自增，重放 Impact Frame 动画。 */
  impactKey?: number;
  /** 聚合模式下的组页（由 hook 按全量过滤结果分组后切页）。 */
  pageGroups?: readonly AggregateGroup<EntryRecord>[] | null;
  /** 聚合模式下的全部聚合组（跨页批量编辑用）。 */
  allGroups?: readonly AggregateGroup<EntryRecord>[] | null;
  /** 视口总行数：聚合时=组数，否则=筛选词条数。 */
  displayTotal?: number;
  /** 当前全部已勾选词条（跨页批量编辑用）。 */
  selectedEntries?: readonly EntryRecord[];
  /** 聚合视图已勾选聚合组 key。 */
  selectedGroupKeys?: ReadonlySet<string>;
  /** 聚合视图全选状态。 */
  groupHeaderCheckState?: HeaderCheckState;
  onToggleGroup?: (groupKey: string) => void;
  onToggleSelectAllGroups?: () => void;
  onToggleSelectAll: () => void;
  onToggleRow: (entry: EntryRecord) => void;
  onStartEdit: (entry: EntryRecord) => void;
  onCancelEdit: () => void;
  onSaveEdit: (entry: EntryRecord, patch: EntryEditablePatch) => Promise<unknown>;
  onSaveGroupEdit?: (
    entries: readonly EntryRecord[],
    patch: EntryEditablePatch
  ) => Promise<unknown>;
  /** 批量保存：按操作统一写入并按产品完整重算问题项。 */
  onSaveBatchEdits?: (operations: readonly EntryBatchEditOperation[]) => Promise<unknown>;
  /** 批量编辑状态变化回调（工具栏显示「保存 / 取消」）。 */
  onBatchEditingChange?: (batchEditing: boolean) => void;
  onOpenGroupDetail?: (group: AggregateGroup<EntryRecord>) => void;
  onSinglePreTranslate: (entry: EntryRecord) => void;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}

const STATUS_LABEL = new Map(REVIEW_STATUS_OPTIONS.map((item) => [item.value, item.label]));
const DIFF_STATUS_LABEL = new Map(DIFF_STATUS_OPTIONS.map((item) => [item.value, item.label]));

interface RowEditDraft {
  translations: Record<EntryLanguageCode, string>;
  /** 打开编辑时的原始翻译，用于只提交实际变化的语种（INV-01）。 */
  origin: Record<EntryLanguageCode, string>;
}

interface BatchDraft {
  draft: RowEditDraft;
  /** 保存时需要写入补丁的全部词条（普通行 1 条；聚合组为组内全部词条）。 */
  entries: readonly EntryRecord[];
}

function rowKeyOf(row: EntryRecord): string {
  return `${row.productId}::${row.id}`;
}

function batchRowKey(row: EntryRecord): string {
  return `r:${rowKeyOf(row)}`;
}

function batchGroupKey(groupKey: string): string {
  return `g:${groupKey}`;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest("input, button, textarea, select, a, label, option"));
}

function changedTranslations(draft: RowEditDraft): Partial<Record<EntryLanguageCode, string>> {
  const changed: Partial<Record<EntryLanguageCode, string>> = {};
  for (const lang of ENTRY_LANGUAGES) {
    if (draft.translations[lang.code] !== draft.origin[lang.code]) {
      changed[lang.code] = draft.translations[lang.code];
    }
  }
  return changed;
}

interface TranslationTextareaProps {
  label: string;
  value: string;
  onChange: (next: string) => void;
}

function TranslationTextarea({ label, value, onChange }: TranslationTextareaProps) {
  return (
    <textarea
      aria-label={label}
      value={value}
      rows={5}
      onChange={(event) => onChange(event.target.value)}
      className="w-full max-h-20 min-h-[5rem] resize-none overflow-y-auto rounded border border-blue-400 px-2 py-1 text-xs leading-4 focus:outline-none"
      style={{ resize: "none" }}
    />
  );
}

export const EntryTable = forwardRef<EntryTableHandle, EntryTableProps>(function EntryTable(
  {
    items,
    total,
    page,
    pageSize,
    loading,
    selection,
    headerCheckState,
    visibleColumns,
    editingEntryId,
    savingInline,
    canEdit,
    aggregateFields,
    aggregateBusy = false,
    impactKey = 0,
    pageGroups = null,
    allGroups = null,
    displayTotal,
    selectedEntries = [],
    selectedGroupKeys,
    groupHeaderCheckState = "unchecked",
    onToggleGroup,
    onToggleSelectAllGroups,
    onToggleSelectAll,
    onToggleRow,
    onStartEdit,
    onCancelEdit,
    onSaveEdit,
    onSaveGroupEdit,
    onSaveBatchEdits,
    onBatchEditingChange,
    onOpenGroupDetail,
    onSinglePreTranslate,
    onPageChange,
    onPageSizeChange,
  },
  ref
) {
  const headerCheckboxRef = useRef<HTMLInputElement>(null);
  const [editDraft, setEditDraft] = useState<RowEditDraft | null>(null);
  const [groupEditDraft, setGroupEditDraft] = useState<RowEditDraft | null>(null);
  const [editingGroupKey, setEditingGroupKey] = useState<string | null>(null);
  const [batchEditing, setBatchEditing] = useState(false);
  const [batchDrafts, setBatchDrafts] = useState<Record<string, BatchDraft>>({});

  const colSet = new Set(visibleColumns);
  const aggregating =
    aggregateFields !== null &&
    isAggregateConfigValid(aggregateFields) &&
    aggregateFields.length > 0;
  const groups = aggregating ? (pageGroups ?? groupRows(items, aggregateFields ?? [])) : [];
  const shownTotal = aggregating ? (displayTotal ?? groups.length) : total;
  const totalPages = Math.max(1, Math.ceil(shownTotal / pageSize));
  const effectiveHeaderCheckState = aggregating ? groupHeaderCheckState : headerCheckState;

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = effectiveHeaderCheckState === "indeterminate";
    }
  }, [effectiveHeaderCheckState]);

  function beginEdit(row: EntryRecord) {
    if (!canEdit || batchEditing) return;
    if (editDraft && editingEntryId === rowKeyOf(row)) return;
    setGroupEditDraft(null);
    setEditingGroupKey(null);
    setEditDraft({
      translations: { ...row.translations },
      origin: { ...row.translations },
    });
    onStartEdit(row);
  }

  async function confirmSave(row: EntryRecord) {
    if (!editDraft) return;
    const translations = changedTranslations(editDraft);
    if (Object.keys(translations).length === 0) {
      setEditDraft(null);
      onCancelEdit();
      return;
    }
    await onSaveEdit(row, { translations });
    setEditDraft(null);
  }

  function cancelRowEdit() {
    setEditDraft(null);
    onCancelEdit();
  }

  function beginGroupEdit(group: AggregateGroup<EntryRecord>) {
    if (!canEdit || batchEditing) return;
    if (editingGroupKey === group.groupKey && groupEditDraft) return;
    const first = group.rows[0];
    if (!first) return;
    setEditDraft(null);
    setEditingGroupKey(group.groupKey);
    setGroupEditDraft({
      translations: { ...first.translations },
      origin: { ...first.translations },
    });
    onStartEdit(first);
  }

  async function confirmGroupSave(group: AggregateGroup<EntryRecord>) {
    if (!groupEditDraft || !onSaveGroupEdit) return;
    const translations = changedTranslations(groupEditDraft);
    if (Object.keys(translations).length > 0) {
      await onSaveGroupEdit(group.rows, { translations });
    }
    setGroupEditDraft(null);
    setEditingGroupKey(null);
    onCancelEdit();
  }

  function cancelGroupEdit() {
    setGroupEditDraft(null);
    setEditingGroupKey(null);
    onCancelEdit();
  }

  function buildBatchDrafts(): Record<string, BatchDraft> | null {
    if (aggregating) {
      const sourceGroups = allGroups ?? pageGroups ?? groups;
      const chosen = selectedGroupKeys ?? new Set<string>();
      const next: Record<string, BatchDraft> = {};
      for (const group of sourceGroups) {
        if (!chosen.has(group.groupKey)) continue;
        const head = group.rows[0];
        if (!head) continue;
        next[batchGroupKey(group.groupKey)] = {
          draft: {
            translations: { ...head.translations },
            origin: { ...head.translations },
          },
          entries: group.rows,
        };
      }
      return Object.keys(next).length > 0 ? next : null;
    }
    const next: Record<string, BatchDraft> = {};
    for (const entry of selectedEntries) {
      next[batchRowKey(entry)] = {
        draft: {
          translations: { ...entry.translations },
          origin: { ...entry.translations },
        },
        entries: [entry],
      };
    }
    return Object.keys(next).length > 0 ? next : null;
  }

  function startBatchEdit(): boolean {
    if (!canEdit || batchEditing || editDraft !== null || groupEditDraft !== null) return false;
    const next = buildBatchDrafts();
    if (!next) return false;
    setBatchDrafts(next);
    setBatchEditing(true);
    onBatchEditingChange?.(true);
    return true;
  }

  function cancelBatchEdit() {
    if (!batchEditing) return;
    setBatchDrafts({});
    setBatchEditing(false);
    onBatchEditingChange?.(false);
  }

  async function saveBatchEdit() {
    if (!batchEditing) return;
    const operations: EntryBatchEditOperation[] = [];
    for (const item of Object.values(batchDrafts)) {
      const translations = changedTranslations(item.draft);
      if (Object.keys(translations).length === 0) continue;
      operations.push({ entries: item.entries, translations });
    }
    if (operations.length > 0 && onSaveBatchEdits) {
      await onSaveBatchEdits(operations);
    }
    setBatchDrafts({});
    setBatchEditing(false);
    onBatchEditingChange?.(false);
  }

  useImperativeHandle(ref, () => ({
    startBatchEdit,
    saveBatchEdit,
    cancelBatchEdit,
    isBatchEditing: () => batchEditing,
  }));

  function updateBatchTranslation(key: string, lang: EntryLanguageCode, value: string): void {
    setBatchDrafts((current) => {
      const existing = current[key];
      if (!existing) return current;
      return {
        ...current,
        [key]: {
          ...existing,
          draft: {
            ...existing.draft,
            translations: { ...existing.draft.translations, [lang]: value },
          },
        },
      };
    });
  }

  function renderReviewCell(row: EntryRecord, lang: EntryLanguageCode) {
    const status = row.reviewByLanguage[lang] ?? "pending_review";
    return (
      <span
        className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium ${
          status === "approved"
            ? "bg-emerald-50 text-emerald-700"
            : status === "rejected"
              ? "bg-red-50 text-red-700"
              : "bg-amber-50 text-amber-700"
        }`}
      >
        {STATUS_LABEL.get(status) ?? status}
      </span>
    );
  }

  function renderDiffCell(row: EntryRecord, lang: EntryLanguageCode) {
    const status = row.diffStatusByLanguage?.[lang] ?? "synced";
    const tone =
      status === "conflict"
        ? "bg-red-100/80 font-medium text-red-950"
        : status === "modified"
          ? "bg-amber-100/80 font-medium text-amber-950"
          : status === "committed"
            ? "bg-blue-100/80 font-medium text-blue-950"
            : "bg-slate-100 text-slate-600";
    return (
      <td
        key={`diff:${lang}`}
        data-diff-status={status}
        className="py-2 px-3 align-top"
        title={DIFF_STATUS_LABEL.get(status) ?? status}
      >
        <span className={`inline-flex rounded px-1.5 py-0.5 text-[10px] ${tone}`}>
          {DIFF_STATUS_LABEL.get(status) ?? status}
        </span>
      </td>
    );
  }

  function renderIssueItemsCell(row: EntryRecord) {
    return (
      <td key="issueItems" className="py-2 px-3 align-top" data-issue-items="true">
        <ClampedTextCell
          text={formatIssueItemsText(row.issueItems)}
          title={formatIssueItemsTooltip(row.issueItems) || undefined}
          className="text-slate-700"
        />
      </td>
    );
  }

  function renderRowCells(row: EntryRecord, indexLabel: string, editable: boolean) {
    const checked = isRowSelected(getProductSelection(selection, row.productId), row.id);
    const rowKey = rowKeyOf(row);
    const isEditing = editable && editingEntryId === rowKey && editDraft !== null;
    const batchDraft = batchEditing ? batchDrafts[batchRowKey(row)] : undefined;
    return (
      <>
        <td className="py-2 px-3 align-top">
          <input
            type="checkbox"
            aria-label={`选择词条 ${row.entry}`}
            checked={checked}
            disabled={batchEditing}
            onChange={() => onToggleRow(row)}
            className="cursor-pointer"
          />
        </td>
        {colSet.has("index") && (
          <td className="py-2 px-2 align-top font-mono text-slate-400">{indexLabel}</td>
        )}
        {colSet.has("comment") && (
          <td className="py-2 px-3 align-top">
            <ClampedTextCell text={row.comment} className="text-slate-600" />
          </td>
        )}
        {colSet.has("entry") && (
          <td className="py-2 px-3 align-top">
            <div className="flex flex-col gap-1">
              <ClampedTextCell text={row.entry} className="font-medium text-slate-900" />
              {row.similarityScore !== undefined && (
                <span className="self-start rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                  相似度 {Math.round(row.similarityScore * 100)}%
                </span>
              )}
            </div>
          </td>
        )}
        {ENTRY_LANGUAGES.map(
          (lang) =>
            colSet.has(lang.code) && (
              <td
                key={lang.code}
                data-modified={row.modifiedLangs?.includes(lang.code) ? "true" : undefined}
                className={`py-2 px-3 align-top text-slate-700 ${
                  row.modifiedLangs?.includes(lang.code)
                    ? "bg-amber-100/80 font-medium text-amber-950"
                    : ""
                }`}
              >
                {isEditing && editDraft ? (
                  <TranslationTextarea
                    label={`编辑${lang.label}翻译`}
                    value={editDraft.translations[lang.code]}
                    onChange={(next) =>
                      setEditDraft({
                        ...editDraft,
                        translations: { ...editDraft.translations, [lang.code]: next },
                      })
                    }
                  />
                ) : batchDraft ? (
                  <TranslationTextarea
                    label={`编辑${lang.label}翻译`}
                    value={batchDraft.draft.translations[lang.code]}
                    onChange={(next) => updateBatchTranslation(batchRowKey(row), lang.code, next)}
                  />
                ) : (
                  <ClampedTextCell text={row.translations[lang.code]} />
                )}
              </td>
            )
        )}
        {colSet.has("issueItems") && renderIssueItemsCell(row)}
        {ENTRY_LANGUAGES.map(
          (lang) =>
            colSet.has(`review:${lang.code}`) && (
              <td key={`review:${lang.code}`} className="py-2 px-3 align-top">
                {renderReviewCell(row, lang.code)}
              </td>
            )
        )}
        {ENTRY_LANGUAGES.map(
          (lang) => colSet.has(`diff:${lang.code}`) && renderDiffCell(row, lang.code)
        )}
        {colSet.has("tag") && (
          <td className="py-2 px-3 align-top">
            <ClampedTextCell text={row.tag} className="text-slate-600" />
          </td>
        )}
        {colSet.has("entrySource") && (
          <td className="py-2 px-3 align-top">
            <ClampedTextCell text={row.entrySource} className="text-slate-600" />
          </td>
        )}
        {colSet.has("diFileName") && (
          <td className="py-2 px-3 align-top">
            <ClampedTextCell text={row.diFileName} className="text-slate-600" />
          </td>
        )}
        {colSet.has("updater") && (
          <td className="py-2 px-3 align-top">
            <ClampedTextCell text={row.updater} className="text-slate-600" />
          </td>
        )}
        {colSet.has("updatedAt") && (
          <td className="py-2 px-3 align-top">
            <ClampedTextCell text={row.updatedAt} className="text-slate-500" />
          </td>
        )}
        <td className="py-2 px-3 align-top text-right">
          <div className="inline-flex items-center gap-1.5">
            {isEditing ? (
              <>
                <button
                  type="button"
                  disabled={savingInline}
                  onClick={() => confirmSave(row)}
                  className="rounded bg-blue-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  保存
                </button>
                <button
                  type="button"
                  onClick={cancelRowEdit}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  取消
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={!canEdit || batchEditing}
                onClick={() => onSinglePreTranslate(row)}
                className="rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] text-blue-700 hover:bg-blue-100 disabled:opacity-40 cursor-pointer"
              >
                预翻译
              </button>
            )}
          </div>
        </td>
      </>
    );
  }

  function renderGroupRow(group: AggregateGroup<EntryRecord>, groupIdx: number) {
    const head = group.rows[0];
    if (!head) return null;
    const isEditingGroup = editingGroupKey === group.groupKey && groupEditDraft !== null;
    const groupDraft = batchEditing ? batchDrafts[batchGroupKey(group.groupKey)] : undefined;
    const checked = selectedGroupKeys?.has(group.groupKey) ?? false;
    return (
      <tr
        key={group.groupKey}
        data-group-key={group.groupKey}
        className="border-b border-slate-100 hover:bg-slate-50/80"
        onDoubleClick={(event) => {
          if (isInteractiveTarget(event.target)) return;
          beginGroupEdit(group);
        }}
      >
        <td className="py-2 px-3 align-top">
          <input
            type="checkbox"
            aria-label={`选择聚合组 ${head.entry}`}
            checked={checked}
            disabled={batchEditing}
            onChange={() => onToggleGroup?.(group.groupKey)}
            className="cursor-pointer"
          />
        </td>
        {colSet.has("index") && (
          <td className="py-2 px-2 align-top font-mono text-slate-400">{groupIdx + 1}</td>
        )}
        {colSet.has("comment") && (
          <td className="py-2 px-3 align-top">
            <ClampedTextCell text={head.comment} className="text-slate-600" />
          </td>
        )}
        {colSet.has("entry") && (
          <td className="py-2 px-3 align-top">
            <div className="flex flex-col gap-1">
              <ClampedTextCell text={head.entry} className="font-medium text-slate-900" />
              <div className="text-[11px] font-mono text-slate-400">{group.count} 条</div>
            </div>
          </td>
        )}
        {ENTRY_LANGUAGES.map(
          (lang) =>
            colSet.has(lang.code) && (
              <td key={lang.code} className="py-2 px-3 align-top">
                {isEditingGroup && groupEditDraft ? (
                  <TranslationTextarea
                    label={`编辑组内${lang.label}翻译`}
                    value={groupEditDraft.translations[lang.code]}
                    onChange={(next) =>
                      setGroupEditDraft({
                        ...groupEditDraft,
                        translations: { ...groupEditDraft.translations, [lang.code]: next },
                      })
                    }
                  />
                ) : groupDraft ? (
                  <TranslationTextarea
                    label={`编辑组内${lang.label}翻译`}
                    value={groupDraft.draft.translations[lang.code]}
                    onChange={(next) =>
                      updateBatchTranslation(batchGroupKey(group.groupKey), lang.code, next)
                    }
                  />
                ) : (
                  <ClampedTextCell text={head.translations[lang.code]} />
                )}
              </td>
            )
        )}
        {colSet.has("issueItems") && renderIssueItemsCell(head)}
        {ENTRY_LANGUAGES.map(
          (lang) =>
            colSet.has(`review:${lang.code}`) && (
              <td key={`review:${lang.code}`} className="py-2 px-3 align-top">
                {renderReviewCell(head, lang.code)}
              </td>
            )
        )}
        {ENTRY_LANGUAGES.map(
          (lang) => colSet.has(`diff:${lang.code}`) && renderDiffCell(head, lang.code)
        )}
        {colSet.has("tag") && (
          <td className="py-2 px-3 align-top">
            <ClampedTextCell text={head.tag} className="text-slate-600" />
          </td>
        )}
        {colSet.has("entrySource") && (
          <td className="py-2 px-3 align-top">
            <ClampedTextCell text={head.entrySource} className="text-slate-600" />
          </td>
        )}
        {colSet.has("diFileName") && (
          <td className="py-2 px-3 align-top">
            <ClampedTextCell text={head.diFileName} className="text-slate-600" />
          </td>
        )}
        {colSet.has("updater") && (
          <td className="py-2 px-3 align-top">
            <ClampedTextCell text={head.updater} className="text-slate-600" />
          </td>
        )}
        {colSet.has("updatedAt") && (
          <td className="py-2 px-3 align-top">
            <ClampedTextCell text={head.updatedAt} className="text-slate-500" />
          </td>
        )}
        <td className="py-2 px-3 align-top">
          <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] text-indigo-700">
            聚合数 {group.count}
          </span>
        </td>
        <td className="py-2 px-3 align-top text-right">
          <div className="inline-flex items-center gap-1.5">
            {isEditingGroup ? (
              <>
                <button
                  type="button"
                  disabled={savingInline}
                  onClick={() => confirmGroupSave(group)}
                  className="rounded bg-blue-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  保存
                </button>
                <button
                  type="button"
                  onClick={cancelGroupEdit}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  取消
                </button>
              </>
            ) : (
              onOpenGroupDetail && (
                <button
                  type="button"
                  onClick={() => onOpenGroupDetail(group)}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  详情
                </button>
              )
            )}
          </div>
        </td>
      </tr>
    );
  }

  const columnCount =
    (colSet.has("index") ? 1 : 0) +
    visibleColumns.filter((key) => key !== "index").length +
    (aggregating ? 1 : 0) +
    2; // checkbox + 操作列

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col rounded-xl border border-slate-200 bg-white overflow-hidden"
      data-impact-key={impactKey}
    >
      {aggregateBusy && (
        <>
          <div
            role="status"
            aria-label="聚合切换中"
            className="absolute inset-0 z-30 flex items-center justify-center bg-white/55 backdrop-blur-[1px]"
          >
            <div className="skeleton-line h-4 w-40 rounded" />
            <span className="ml-2 text-xs font-medium text-indigo-700">正在切换聚合视图…</span>
          </div>
          <div className="skeleton-line absolute inset-x-0 top-0 z-20 h-0.5" />
        </>
      )}
      {!aggregateBusy && impactKey > 0 && (
        <div
          key={`impact-${impactKey}`}
          aria-hidden="true"
          className="impact-frame absolute inset-0 z-20 rounded-xl border-2 border-indigo-400/70 bg-indigo-50/40"
        />
      )}
      <div
        className={
          aggregateBusy ? "min-h-0 flex-1 overflow-auto opacity-40" : "min-h-0 flex-1 overflow-auto"
        }
      >
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 z-10">
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <th className="py-2.5 px-3 w-10">
                <input
                  ref={headerCheckboxRef}
                  type="checkbox"
                  aria-label={aggregating ? "全选当前筛选的全部聚合组" : "全选当前筛选的全部词条"}
                  title={
                    aggregating
                      ? `勾选/取消勾选当前筛选全部 ${shownTotal} 个聚合组`
                      : `勾选/取消勾选当前筛选全部 ${total} 条词条`
                  }
                  disabled={batchEditing || (aggregating ? shownTotal === 0 : total === 0)}
                  checked={effectiveHeaderCheckState === "checked"}
                  onChange={aggregating ? onToggleSelectAllGroups : onToggleSelectAll}
                  className="cursor-pointer"
                />
              </th>
              {colSet.has("index") && <th className="py-2.5 px-2 w-14">序号</th>}
              {colSet.has("comment") && <th className="py-2.5 px-3 min-w-[140px]">Comment</th>}
              {colSet.has("entry") && <th className="py-2.5 px-3 min-w-[200px]">词条</th>}
              {ENTRY_LANGUAGES.map(
                (lang) =>
                  colSet.has(lang.code) && (
                    <th key={lang.code} className="py-2.5 px-3 min-w-[160px]">
                      {lang.label}翻译
                    </th>
                  )
              )}
              {colSet.has("issueItems") && (
                <th key="issueItems" className="py-2.5 px-3 min-w-[180px]">
                  问题项
                </th>
              )}
              {ENTRY_LANGUAGES.map(
                (lang) =>
                  colSet.has(`review:${lang.code}`) && (
                    <th key={`review:${lang.code}`} className="py-2.5 px-3 min-w-[96px]">
                      {lang.label}审核状态
                    </th>
                  )
              )}
              {ENTRY_LANGUAGES.map(
                (lang) =>
                  colSet.has(`diff:${lang.code}`) && (
                    <th key={`diff:${lang.code}`} className="py-2.5 px-3 min-w-[96px]">
                      {lang.label}变更状态
                    </th>
                  )
              )}
              {colSet.has("tag") && <th className="py-2.5 px-3">tag</th>}
              {colSet.has("entrySource") && <th className="py-2.5 px-3">词条来源</th>}
              {colSet.has("diFileName") && <th className="py-2.5 px-3">辞典名称</th>}
              {colSet.has("updater") && <th className="py-2.5 px-3">修改人</th>}
              {colSet.has("updatedAt") && <th className="py-2.5 px-3">修改时间</th>}
              {aggregating && <th className="py-2.5 px-3 min-w-[70px]">聚合数</th>}
              <th className="py-2.5 px-3 text-right min-w-[140px]">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={columnCount} className="py-12 text-center text-slate-400">
                  正在加载词条数据...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={columnCount} className="py-12 text-center text-slate-400">
                  当前产品暂无匹配词条，请调整筛选条件或切换左侧产品节点
                </td>
              </tr>
            ) : aggregating ? (
              groups.map((group, groupIdx) => renderGroupRow(group, groupIdx))
            ) : (
              items.map((row, idx) => (
                <tr
                  key={`${row.productId}::${row.id}`}
                  data-entry-modified={row.isModified || row.isDirty ? "true" : undefined}
                  className={`border-b border-slate-100 hover:bg-slate-50/80 ${
                    row.isModified || row.isDirty ? "bg-amber-50/40" : ""
                  }`}
                  onDoubleClick={(event) => {
                    if (isInteractiveTarget(event.target)) return;
                    beginEdit(row);
                  }}
                >
                  {renderRowCells(row, String((page - 1) * pageSize + idx + 1), canEdit)}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="shrink-0 border-t border-slate-200 bg-white px-3 py-2 flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-600">
          第 {page} / {totalPages} 页，共 {shownTotal} 条
        </span>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1 text-slate-600">
            <span>每页</span>
            <select
              aria-label="每页条数"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="rounded border border-slate-300 bg-white px-1.5 py-1"
            >
              {[20, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
            <span>条</span>
          </label>
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            上一页
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            下一页
          </button>
        </div>
      </div>
    </div>
  );
});
