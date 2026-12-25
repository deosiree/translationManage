import { getGlossaryPort } from "@/modules/glossary/adapters";
import { getPublicEntriesPort } from "@/modules/public-entries/adapters";
import type {
  EntryReviewApprovalResult,
  EntryReviewCandidate,
} from "@/shared/contracts/entryReview";
import type {
  CommitOption,
  ConflictEntryItem,
  ConflictFileGroup,
  ConflictResolution,
} from "@/shared/contracts/workspace";
import { createMockStore } from "@/shared/mock/storage";
import { findProductById } from "@/shared/product-tree";
import { matchTextPattern, type TextSearchOptions } from "@/shared/utils/textPatternMatch";
import {
  attachAggregateMetadata,
  buildPersistedAggregateGroups,
  type ProductAggregationState,
} from "../domain/aggregation";
import { getEntriesConfigView } from "../domain/configConsume";
import {
  buildImportTargetIndex,
  type ImportTargetIndex,
  previewImportRows,
} from "../domain/csvExchange";
import { computeDiffStatusByLanguage, expandDiffStatusFilter } from "../domain/diffStatus";
import { entryKeyOf } from "../domain/identity";
import {
  type AutoImportPreviewResult,
  buildAutoImportPreview,
  detectAndParseImportContent,
} from "../domain/importAutoDetect";
import { ISSUE_RULE_LABELS, matchesIssueRuleFilter } from "../domain/issueItems";
import { type EntryIssueReportRow, parseEntryIssueReportRows } from "../domain/issueReport";
import { recalculateProductIssueItems } from "../domain/issueRules";
import { publicEntryLookupKey, resolveLocalSourceTranslations } from "../domain/localTranslate";
import type {
  EntriesHistoryDiffResult,
  EntriesPort,
  EntryBatchPatch,
  GitVersionDiffResult,
  ImportPreviewRow,
  ImportResult,
  ImportRow,
  IssueReportSyncResult,
  PendingCommitChangeItem,
  PendingCommitValidationResult,
  PreTranslateOutcome,
  PreTranslateRequest,
  ProductGitSyncState,
  ProductNodeMeta,
} from "../domain/port";
import {
  applyConflictResolutions,
  moduleNameOf,
  normalizeTranslation,
  planPreTranslate,
} from "../domain/pretranslate";
import { evaluateQualityRules, firstBlockingMessage } from "../domain/qualityRules";
import { afterContentEdit, deriveLegacyStatus, emptyReviewMap } from "../domain/reviewStatus";
import { editSimilarity } from "../domain/similarity";
import { buildRebaselineResult, createSnapshot } from "../domain/snapshot";
import type {
  EntryContentSnapshot,
  EntryDiffStatus,
  EntryDiffStatusFilterValue,
  EntryEditablePatch,
  EntryIssueItem,
  EntryIssueRuleFilterValue,
  EntryLanguageCode,
  EntryPageResult,
  EntryQueryFilter,
  EntryQueryParams,
  EntryRecord,
  EntryStatus,
  EntryTextFilterField,
  PreTranslateConfig,
  ProductTreeNode,
  ReviewStatus,
  SnapshotRebaselineResult,
} from "../domain/types";
import { getGeneratedProductEntries } from "./entryGenerator";
import {
  buildEffectiveProductTree,
  buildGitVersionDiffInStore,
  buildHistoryDiffInStore,
  buildProductNameMap,
  commitProductChangesInStore,
  createDirectoryNodeInStore,
  createProductNodeInStore,
  editTreeNodeInStore,
  getConflictGroupsForProduct,
  getProductGitSnapshot,
  getProductGitSyncCounts,
  pullProductFromGitInStore,
  pushProductToGitInStore,
  recordModifiedLanguages,
  resolveConflictEntryInStore,
  resolveConflictFileInStore,
  resolveConflictItemsInStore,
  shortLangToEntryLang,
  syncProductWithGitInStore,
} from "./mockGitWorkspaceStore";
import { PRODUCT_TREE_SEED } from "./productTreeSeed";

export interface EntriesPatchState {
  /** 每产品每词条的内容补丁（仅 translations）。 */
  patches: Record<string, Record<string, EntryEditablePatch>>;
  /** 每产品每词条每语种的审核状态。 */
  reviewByLanguage: Record<
    string,
    Record<string, Partial<Record<EntryLanguageCode, ReviewStatus>>>
  >;
  /** 每个产品的未提交内容改动（词条 ID 列表）。 */
  dirtyByProduct: Record<string, string[]>;
  /** 每产品最近一次内容快照。 */
  snapshots: Record<string, EntryContentSnapshot>;
  /** 产品是否曾经建立过快照（用于区分「首次进入」与「快照丢失」门禁，M-6）。 */
  snapshotSeen: Record<string, boolean>;
}

export const entriesMockStore = createMockStore<EntriesPatchState>({
  key: "tm_entries_v1",
  version: 3,
  label: "词条列表数据",
  module: "entries",
  createSeed: () => ({
    patches: {},
    reviewByLanguage: {},
    dirtyByProduct: {},
    snapshots: {},
    snapshotSeen: {},
  }),
});

export interface EntriesIssueItemsState {
  /** 产品级问题项写回（重算或 CI 报告导入）：productId -> entryId -> items。 */
  overrides: Record<string, Record<string, EntryIssueItem[]>>;
  /** 是否已从 CI 报告导入过（首次同步 Git 触发）。 */
  imported: Record<string, boolean>;
}

export const entriesIssueItemsStore = createMockStore<EntriesIssueItemsState>({
  key: "tm_entries_issue_items_v1",
  version: 1,
  label: "词条问题项数据",
  module: "entries",
  createSeed: () => ({ overrides: {}, imported: {} }),
});

export interface EntriesAggregationStoreState {
  byProduct: Record<string, ProductAggregationState>;
}

export const entriesAggregationStore = createMockStore<EntriesAggregationStoreState>({
  key: "tm_entries_aggregation_v1",
  version: 1,
  label: "词条聚合态数据",
  module: "entries",
  createSeed: () => ({ byProduct: {} }),
});

/** 本地演示种子：不改 mock 词条文本/译文，仅给少量词条注入问题项；编辑后会被完整重算覆盖。 */
const ISSUE_ITEM_SEED: Readonly<
  Record<string, Readonly<Record<string, readonly EntryIssueItem[]>>>
> = {
  "prod-develop": {
    "prod-develop-entry-0002": [
      {
        ruleId: "missing_translation",
        ruleLabel: ISSUE_RULE_LABELS.missing_translation,
        languages: ["russian", "spanish"],
        reason: "必需语言译文缺失或聚合文本为空。",
      },
    ],
    "prod-develop-entry-0003": [
      {
        ruleId: "consecutive_spaces",
        ruleLabel: ISSUE_RULE_LABELS.consecutive_spaces,
        languages: ["english", "spanish"],
        reason: "包含多个连续空格。",
      },
    ],
    "prod-develop-entry-0004": [
      {
        ruleId: "missing_translation",
        ruleLabel: ISSUE_RULE_LABELS.missing_translation,
        languages: ["english", "russian", "spanish", "french", "chinese"],
        reason: "必需语言译文缺失或聚合文本为空。",
      },
    ],
    "prod-develop-entry-0005": [
      {
        ruleId: "display_anomalies",
        ruleLabel: ISSUE_RULE_LABELS.display_anomalies,
        languages: ["french"],
        reason: "包含异常字符 '·'（U+00B7）。",
      },
    ],
    "prod-develop-entry-0006": [
      {
        ruleId: "language_purity",
        ruleLabel: ISSUE_RULE_LABELS.language_purity,
        languages: ["english"],
        reason: "混写了其他语言。",
      },
    ],
    "prod-develop-entry-0007": [
      {
        ruleId: "placeholder_consistency",
        ruleLabel: ISSUE_RULE_LABELS.placeholder_consistency,
        languages: ["english"],
        reason: "缺少占位符 %n。",
      },
    ],
    "prod-develop-entry-0008": [
      {
        ruleId: "entry_uniqueness",
        ruleLabel: ISSUE_RULE_LABELS.entry_uniqueness,
        languages: ["russian"],
        reason: "同一文件同语言内词条身份重复出现（第 1 次，共 2 次）。",
      },
    ],
    "prod-develop-entry-0009": [
      {
        ruleId: "entity_disambiguation",
        ruleLabel: ISSUE_RULE_LABELS.entity_disambiguation,
        languages: ["english"],
        reason: "相同 source、comment 的重复词条存在不同译文。",
      },
    ],
  },
};

const textEncoder = new TextEncoder();

/** 「基于文件」Mock 映射表：普通文件按源词条文本映射（稳定标识缺失时按词条文本命中）。 */
const MOCK_PLAIN_FILE: Partial<Record<EntryLanguageCode, Record<string, string>>> = {
  english: {
    确认保存当前修改: "Confirm and save changes",
    画面: "Screen",
    告警: "Alarm",
  },
  russian: { 画面: "Экран", 告警: "Тревога", 确认保存当前修改: "Подтвердить и сохранить" },
  spanish: { 画面: "Pantalla", 告警: "Alarma" },
  french: { 画面: "Écran", 告警: "Alarme" },
};

/** 「基于文件 · 聚合文件」Mock 映射表：按聚合字段（词条 + Tag + Comment）命中。 */
const MOCK_AGGREGATE_FILE: Partial<Record<EntryLanguageCode, Record<string, string>>> = {
  english: {
    "画面::ui::界面": "Screen",
    "确认保存当前修改::ui::通用按钮文案": "Confirm current changes",
  },
  russian: { "画面::ui::界面": "Экран", "确认保存当前修改::ui::通用按钮文案": "Подтвердить" },
  spanish: { "画面::ui::界面": "Pantalla" },
  french: { "画面::ui::界面": "Écran" },
};

function getEntryModuleName(record: EntryRecord): string {
  return moduleNameOf(record.entrySource, record.diFileName);
}

const ALL_ENTRY_LANGUAGES: readonly EntryLanguageCode[] = [
  "english",
  "russian",
  "spanish",
  "french",
  "chinese",
];

/** 种子产品静态 Git 绑定状态索引（避免每次查询都遍历产品树）。 */
const BASE_PRODUCT_GIT_BOUND: ReadonlyMap<string, boolean> = (() => {
  const map = new Map<string, boolean>();
  const walk = (nodes: readonly ProductTreeNode[]) => {
    for (const node of nodes) {
      if (node.kind === "product" || node.type === "product") {
        map.set(node.id, node.isGitBound ?? true);
      }
      if (node.children) walk(node.children);
    }
  };
  walk(PRODUCT_TREE_SEED);
  return map;
})();

function resolveLanguages(filter: EntryQueryFilter): readonly EntryLanguageCode[] {
  if (filter.languages && filter.languages.length > 0) return filter.languages;
  return filter.language ? [filter.language] : [];
}

function resolveIssueRules(filter: EntryQueryFilter): readonly EntryIssueRuleFilterValue[] {
  return filter.issueRules ?? [];
}

function resolveReviewStatuses(filter: EntryQueryFilter): readonly ReviewStatus[] {
  if (filter.reviewStatuses && filter.reviewStatuses.length > 0) return filter.reviewStatuses;
  return filter.reviewStatus ? [filter.reviewStatus] : [];
}

function resolveEntryStatuses(filter: EntryQueryFilter): readonly EntryStatus[] {
  if (filter.entryStatuses && filter.entryStatuses.length > 0) return filter.entryStatuses;
  return filter.entryStatus ? [filter.entryStatus] : [];
}

function resolveDiffStatuses(filter: EntryQueryFilter): readonly EntryDiffStatusFilterValue[] {
  if (filter.diffStatuses && filter.diffStatuses.length > 0) return filter.diffStatuses;
  return filter.diffStatus ? [filter.diffStatus] : [];
}

function computeEntrySimilarityScore(
  record: EntryRecord,
  rawQuery: string,
  languages: readonly EntryLanguageCode[] = []
): number {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return 0;
  const candidates: string[] = [record.entry, record.key];
  if (languages.length > 0) {
    for (const lang of languages) {
      candidates.push(record.translations[lang] ?? "");
    }
  } else {
    candidates.push(...Object.values(record.translations));
  }
  let best = 0;
  for (const raw of candidates) {
    const candidate = raw.trim().toLowerCase();
    if (!candidate) continue;
    if (candidate === query) return 1;
    if (candidate.includes(query) || query.includes(candidate)) {
      const ratio =
        Math.min(query.length, candidate.length) / Math.max(query.length, candidate.length);
      best = Math.max(best, 0.72 + 0.28 * ratio);
    } else {
      best = Math.max(best, editSimilarity(query, candidate));
    }
  }
  return Number(best.toFixed(2));
}

function resolveFieldSearchOptions(
  filter: EntryQueryFilter,
  field: EntryTextFilterField
): TextSearchOptions {
  const fieldOpts = filter.fieldSearchOptions?.[field];
  return {
    caseSensitive: fieldOpts?.caseSensitive ?? filter.caseSensitive,
    wholeWord: fieldOpts?.wholeWord ?? filter.wholeWord,
    useRegex: fieldOpts?.useRegex ?? filter.useRegex,
    exactMatch: fieldOpts?.exactMatch ?? filter.exactMatch,
  };
}

function matchesFilter(record: EntryRecord, filter: EntryQueryFilter): boolean {
  if (filter.includeIds !== undefined && !filter.includeIds.includes(record.id)) {
    return false;
  }

  const entryOptions = resolveFieldSearchOptions(filter, "entry");
  if (
    filter.entry &&
    (entryOptions.useRegex || filter.entry.trim().length > 0) &&
    !matchTextPattern(record.entry, filter.entry, entryOptions) &&
    !matchTextPattern(record.key, filter.entry, entryOptions)
  ) {
    return false;
  }
  const entryStatuses = resolveEntryStatuses(filter);
  if (entryStatuses.length > 0 && !entryStatuses.includes(record.entryStatus)) {
    return false;
  }
  const languages = resolveLanguages(filter);
  const issueRules = resolveIssueRules(filter);
  const reviewStatuses = resolveReviewStatuses(filter);
  const allowedDiffStatuses = expandDiffStatusFilter(resolveDiffStatuses(filter));
  const targetLangs = languages.length > 0 ? languages : ALL_ENTRY_LANGUAGES;

  if (issueRules.length > 0 && !matchesIssueRuleFilter(record.issueItems, issueRules, languages)) {
    return false;
  }
  if (
    reviewStatuses.length > 0 &&
    !targetLangs.some((lang) => reviewStatuses.includes(record.reviewByLanguage[lang]))
  ) {
    return false;
  }
  if (
    allowedDiffStatuses &&
    !targetLangs.some((lang) =>
      allowedDiffStatuses.has(record.diffStatusByLanguage?.[lang] ?? "synced")
    )
  ) {
    return false;
  }
  if (filter.translateStatus) {
    if (filter.translateStatus === "translated") {
      if (languages.length > 0) {
        if (!languages.some((lang) => record.translations[lang].trim().length > 0)) return false;
      }
    } else if (filter.translateStatus === "untranslated") {
      if (languages.length > 0) {
        if (!languages.some((lang) => record.translations[lang].trim().length === 0)) return false;
      } else if (record.translateStatus !== "untranslated") {
        return false;
      }
    } else if (record.translateStatus !== filter.translateStatus) {
      return false;
    }
  }
  const translateOptions = resolveFieldSearchOptions(filter, "translate");
  if (filter.translate && (translateOptions.useRegex || filter.translate.trim().length > 0)) {
    const candidates =
      languages.length > 0
        ? languages.map((lang) => record.translations[lang])
        : Object.values(record.translations);
    if (!candidates.some((text) => matchTextPattern(text, filter.translate, translateOptions))) {
      return false;
    }
  }
  if (filter.moduleNames) {
    if (!filter.moduleNames.includes(getEntryModuleName(record))) {
      return false;
    }
  }
  if (!matchTextPattern(record.tag, filter.tag, resolveFieldSearchOptions(filter, "tag"))) {
    return false;
  }
  if (
    !matchTextPattern(
      record.entrySource,
      filter.entrySource,
      resolveFieldSearchOptions(filter, "entrySource")
    )
  ) {
    return false;
  }
  if (
    !matchTextPattern(record.comment, filter.comment, resolveFieldSearchOptions(filter, "comment"))
  ) {
    return false;
  }
  if (
    !matchTextPattern(
      record.diFileName,
      filter.diFileName,
      resolveFieldSearchOptions(filter, "diFileName")
    )
  ) {
    return false;
  }
  if (
    !matchTextPattern(record.updater, filter.updater, resolveFieldSearchOptions(filter, "updater"))
  ) {
    return false;
  }
  if (filter.maxByteLimit && filter.maxByteLimit > 0) {
    const limit = filter.maxByteLimit;
    const targets =
      languages.length > 0
        ? languages.map((lang) => record.translations[lang])
        : [
            record.translations.english,
            record.translations.russian,
            record.translations.spanish,
            record.translations.french,
          ];
    if (!targets.some((text) => textEncoder.encode(text).length > limit)) {
      return false;
    }
  }
  return true;
}

function applyEntryPatch(
  base: EntryRecord,
  patch: EntryEditablePatch | undefined,
  reviewPatch: Partial<Record<EntryLanguageCode, ReviewStatus>> | undefined,
  isDirty: boolean,
  modifiedLangs: readonly EntryLanguageCode[],
  hasConflict: boolean,
  diffStatusByLanguage: Record<EntryLanguageCode, EntryDiffStatus>,
  issueItems: readonly EntryIssueItem[]
): EntryRecord {
  const translations = patch?.translations
    ? { ...base.translations, ...patch.translations }
    : base.translations;
  const reviewByLanguage: Record<EntryLanguageCode, ReviewStatus> = {
    ...(base.reviewByLanguage ?? emptyReviewMap()),
    ...(reviewPatch ?? {}),
  };
  return {
    ...base,
    translations,
    reviewByLanguage,
    diffStatusByLanguage,
    translateStatus: deriveLegacyStatus({ translations }, reviewByLanguage),
    isDirty,
    modifiedLangs,
    isModified: isDirty || modifiedLangs.length > 0,
    hasConflict,
    issueItems,
  };
}

const EMPTY_LANGS: readonly EntryLanguageCode[] = [];

/** Read merged product entries (deterministic seeds + content/review patches). */
export function listProductEntriesMerged(productId: string): EntryRecord[] {
  const baseEntries = getGeneratedProductEntries(productId);
  if (baseEntries.length === 0) return [];
  const storeState = entriesMockStore.get();
  const productPatches = storeState.patches[productId] ?? {};
  const productReviews = storeState.reviewByLanguage[productId] ?? {};
  const dirtySet = new Set(storeState.dirtyByProduct[productId] ?? []);
  const issueState = entriesIssueItemsStore.get();
  const productIssueOverrides = issueState.overrides[productId];
  const seedIssueItems = ISSUE_ITEM_SEED[productId];
  const {
    modifiedLangsByEntry,
    committedLangsByEntry,
    conflictLangsByEntry,
    conflictEntryIds,
    isGitBound,
  } = getProductGitSnapshot(productId, {
    id: productId,
    isGitBound: BASE_PRODUCT_GIT_BOUND.get(productId) ?? true,
  });
  return baseEntries.map((item) => {
    const modifiedLangs = modifiedLangsByEntry[item.id] ?? EMPTY_LANGS;
    const committedLangs = committedLangsByEntry[item.id] ?? EMPTY_LANGS;
    const conflictLangs = conflictLangsByEntry[item.id] ?? EMPTY_LANGS;
    const issueItems = productIssueOverrides
      ? (productIssueOverrides[item.id] ?? [])
      : (seedIssueItems?.[item.id] ?? []);
    return applyEntryPatch(
      item,
      productPatches[item.id],
      productReviews[item.id],
      dirtySet.has(item.id),
      modifiedLangs,
      conflictEntryIds.has(item.id),
      computeDiffStatusByLanguage({
        isGitBound,
        conflictLangs,
        modifiedLangs,
        committedLangs,
      }),
      issueItems
    );
  });
}

/** 对受影响产品的全部词条执行 7 类规则完整重算并写回问题项 store。 */
export function recalculateProductIssueItemsInStore(productId: string): void {
  const entries = listProductEntriesMerged(productId);
  if (entries.length === 0) return;
  const result = recalculateProductIssueItems(entries);
  const overrides: Record<string, EntryIssueItem[]> = {};
  for (const entry of entries) {
    overrides[entry.id] = result.get(entry.id) ?? [];
  }
  entriesIssueItemsStore.update((current) => ({
    ...current,
    overrides: { ...current.overrides, [productId]: overrides },
  }));
}

/** 生成产品级 CI 报告行（mock 版 Excel 行数据；真实接入时由 Excel 解析替换）。 */
export function buildMockIssueReportRows(productId: string): EntryIssueReportRow[] {
  const entries = getGeneratedProductEntries(productId);
  if (entries.length === 0) return [];
  const rows: EntryIssueReportRow[] = [];
  const first = entries[0];
  const second = entries[1];
  const third = entries[2];
  const fourth = entries[3];
  if (first) {
    rows.push({
      类型: "TS",
      词条: first.entry,
      tag: first.tag,
      comment: first.comment,
      唯一性id: first.id,
      文件名: first.entrySource,
      相对路径: first.entrySource,
      缺项语言: "俄文",
      全部定位: first.entrySource,
    });
  }
  if (second) {
    rows.push({
      类型: "TS",
      词条: second.entry,
      tag: second.tag,
      comment: second.comment,
      唯一性id: second.id,
      文件名: second.entrySource,
      相对路径: second.entrySource,
      不合格语言: "英文、西文",
      全部定位: second.entrySource,
      规则: "1. 连续空格",
      问题原因: "1. 包含多个连续空格。",
    });
  }
  if (third) {
    rows.push({
      类型: "TS",
      词条: third.entry,
      tag: third.tag,
      comment: third.comment,
      唯一性id: third.id,
      文件名: third.entrySource,
      相对路径: third.entrySource,
      不合格语言: "法文",
      全部定位: third.entrySource,
      规则: "1. 显示异常字符",
      问题原因: "1. 包含异常字符 '·'（U+00B7）。",
    });
  }
  if (fourth) {
    rows.push({
      类型: "TS",
      词条: fourth.entry,
      tag: fourth.tag,
      comment: fourth.comment,
      唯一性id: fourth.id,
      文件名: fourth.entrySource,
      相对路径: fourth.entrySource,
      待消歧语言: "英文",
      全部定位: fourth.entrySource,
    });
  }
  return rows;
}

function resolveIssueReportOverrides(
  productId: string,
  rows: readonly EntryIssueReportRow[]
): Record<string, EntryIssueItem[]> {
  const entries = listProductEntriesMerged(productId);
  const parsed = parseEntryIssueReportRows(rows);
  const overrides: Record<string, EntryIssueItem[]> = {};
  for (const entry of entries) {
    const matched =
      parsed.get(entry.id) ??
      parsed.get(`${entry.productId}::${entry.id}`) ??
      parsed.get(entry.entry);
    overrides[entry.id] = matched ? [...matched] : [];
  }
  return overrides;
}

/** 解析 CI 报告行并写回产品全部词条的问题项属性。 */
export function syncIssueReportToEntriesInStore(
  productId: string,
  rows?: readonly EntryIssueReportRow[]
): IssueReportSyncResult {
  const entries = listProductEntriesMerged(productId);
  const reportRows = rows ?? buildMockIssueReportRows(productId);
  const overrides = resolveIssueReportOverrides(productId, reportRows);
  entriesIssueItemsStore.update((current) => ({
    ...current,
    overrides: { ...current.overrides, [productId]: overrides },
    imported: { ...current.imported, [productId]: true },
  }));
  let issueEntryCount = 0;
  for (const items of Object.values(overrides)) {
    if (items.length > 0) issueEntryCount += 1;
  }
  return { entryCount: entries.length, issueEntryCount };
}

function parseLanguagesFromPatch(patch: EntryEditablePatch): EntryLanguageCode[] {
  return patch.translations ? (Object.keys(patch.translations) as EntryLanguageCode[]) : [];
}

/**
 * 外部补丁入口（glossary 回写 / 兼容旧调用）。
 * - 只允许 translations 与审核状态字段；其余字段忽略（INV-04）
 * - 写内容 → 对应语种审核态 approved/rejected 回 pending（词条管理处规则）
 * - markDirty=false 时只改审核态、不计 dirty（INV-15）
 */
interface ApplyExternalEntryPatchOptions {
  markDirty?: boolean;
  markModified?: boolean;
  skipIssueRecalc?: boolean;
}

interface ApplyExternalEntryPatchOutcome {
  entry: EntryRecord;
  contentChanged: boolean;
}

function applyExternalEntryPatchOutcome(
  productId: string,
  entryId: string,
  patch: EntryEditablePatch,
  options: ApplyExternalEntryPatchOptions = {}
): ApplyExternalEntryPatchOutcome | null {
  const base = getGeneratedProductEntries(productId).find((item) => item.id === entryId);
  if (!base) {
    return null;
  }
  const shouldMarkDirty = options.markDirty ?? true;
  const currentMerged = listProductEntriesMerged(productId).find((item) => item.id === entryId);
  const currentReview: Partial<Record<EntryLanguageCode, ReviewStatus>> = {
    ...(currentMerged?.reviewByLanguage ?? emptyReviewMap()),
    ...(entriesMockStore.get().reviewByLanguage[productId]?.[entryId] ?? {}),
  };
  const languages = parseLanguagesFromPatch(patch);
  const incomingTranslations: Partial<Record<EntryLanguageCode, string>> = {};
  for (const language of languages) {
    const next = patch.translations?.[language];
    if (next !== undefined) incomingTranslations[language] = normalizeTranslation(next);
  }
  // 只对与「当前生效值」不同的语种判定内容变更（INV-01 该语种语义，M-1）。
  const changedLanguages = languages.filter((language) => {
    const next = incomingTranslations[language];
    return (
      next !== undefined &&
      next !==
        normalizeTranslation(currentMerged?.translations[language] ?? base.translations[language])
    );
  });
  const contentChanged = changedLanguages.length > 0;
  const reviewUpdate: Partial<Record<EntryLanguageCode, ReviewStatus>> = {
    ...currentReview,
  };
  if (patch.reviewByLanguage) {
    for (const [language, status] of Object.entries(patch.reviewByLanguage)) {
      if (status) reviewUpdate[language as EntryLanguageCode] = status;
    }
  }
  if (patch.translateStatus) {
    const mapped: ReviewStatus | null =
      patch.translateStatus === "approved"
        ? "approved"
        : patch.translateStatus === "rejected"
          ? "rejected"
          : patch.translateStatus === "pending_review"
            ? "pending_review"
            : null;
    if (mapped) {
      const targets = languages.length > 0 ? languages : (["english"] as EntryLanguageCode[]);
      for (const language of targets) reviewUpdate[language] = mapped;
    }
  }
  if (contentChanged && shouldMarkDirty) {
    for (const language of changedLanguages) {
      const status = reviewUpdate[language];
      if (status) reviewUpdate[language] = afterContentEdit(status);
    }
  }

  entriesMockStore.update((current) => {
    const prevProductPatches = current.patches[productId] ?? {};
    const prevPatch = prevProductPatches[entryId];
    const mergedPatch: EntryEditablePatch = {
      translations:
        prevPatch?.translations || Object.keys(incomingTranslations).length > 0
          ? { ...prevPatch?.translations, ...incomingTranslations }
          : undefined,
      // 兼容 glossary 旧契约：patches[pid][eid].translateStatus 反映 english 审核态
      translateStatus: reviewUpdate.english ?? prevPatch?.translateStatus ?? undefined,
    };
    const prevDirty = current.dirtyByProduct[productId] ?? [];
    const seedChanged = Object.entries(mergedPatch.translations ?? {}).some(
      ([language, value]) =>
        normalizeTranslation(value) !==
        normalizeTranslation(base.translations[language as EntryLanguageCode])
    );
    const dirtySet = new Set(prevDirty);
    if (contentChanged && shouldMarkDirty) {
      if (seedChanged) dirtySet.add(entryId);
      else dirtySet.delete(entryId);
    }
    return {
      ...current,
      patches: {
        ...current.patches,
        [productId]: { ...prevProductPatches, [entryId]: mergedPatch },
      },
      reviewByLanguage: {
        ...current.reviewByLanguage,
        [productId]: {
          ...(current.reviewByLanguage[productId] ?? {}),
          [entryId]: reviewUpdate,
        },
      },
      dirtyByProduct: {
        ...current.dirtyByProduct,
        [productId]: [...dirtySet],
      },
    };
  });

  const merged = listProductEntriesMerged(productId).find((item) => item.id === entryId);
  let entry = merged ?? null;
  if (contentChanged && shouldMarkDirty && options.markModified !== false) {
    recordModifiedLanguages(productId, entryId, changedLanguages);
    entry = listProductEntriesMerged(productId).find((item) => item.id === entryId) ?? entry;
  }
  if (!entry) return null;
  return { entry, contentChanged };
}

/**
 * 外部补丁入口（glossary 回写 / 兼容旧调用）。
 * - 只允许 translations 与审核状态字段；其余字段忽略（INV-04）
 * - 写内容 → 对应语种审核态 approved/rejected 回 pending（词条管理处规则）
 * - markDirty=false 时只改审核态、不计 dirty（INV-15）
 * - 内容变更后默认对产品全部词条完整重算问题项
 */
export function applyExternalEntryPatch(
  productId: string,
  entryId: string,
  patch: EntryEditablePatch,
  options: ApplyExternalEntryPatchOptions = {}
): EntryRecord | null {
  const outcome = applyExternalEntryPatchOutcome(productId, entryId, patch, options);
  if (!outcome) return null;
  if (outcome.contentChanged && options.skipIssueRecalc !== true) {
    recalculateProductIssueItemsInStore(productId);
  }
  return outcome.entry;
}

/** 批量外部补丁入口：写入后对受影响产品只完整重算一次问题项。 */
export function applyExternalEntryPatches(
  productId: string,
  updates: readonly EntryBatchPatch[],
  options: ApplyExternalEntryPatchOptions = {}
): EntryRecord[] {
  const results: EntryRecord[] = [];
  let anyChanged = false;
  for (const update of updates) {
    const outcome = applyExternalEntryPatchOutcome(productId, update.entryId, update.patch, {
      ...options,
      skipIssueRecalc: true,
    });
    if (!outcome) continue;
    if (outcome.contentChanged) anyChanged = true;
    results.push(outcome.entry);
  }
  if (anyChanged && options.skipIssueRecalc !== true) {
    recalculateProductIssueItemsInStore(productId);
  }
  return results;
}

/** 词条管理处审核状态写入：不计 dirty，不改快照（INV-01/INV-02）。 */
function writeReviewState(
  productId: string,
  entryIds: readonly string[],
  language: EntryLanguageCode,
  status: ReviewStatus
): { updatedCount: number; dirtyCount: number } {
  let changed = 0;
  entriesMockStore.update((current) => {
    const productReviews = { ...(current.reviewByLanguage[productId] ?? {}) };
    changed = 0;
    for (const entryId of entryIds) {
      const prev = productReviews[entryId] ?? {};
      if (prev[language] !== status) changed += 1;
      productReviews[entryId] = { ...prev, [language]: status };
    }
    return {
      ...current,
      reviewByLanguage: {
        ...current.reviewByLanguage,
        [productId]: productReviews,
      },
    };
  });
  return {
    updatedCount: changed,
    dirtyCount: entriesMockStore.get().dirtyByProduct[productId]?.length ?? 0,
  };
}

function collectImportEntries(
  productIds: readonly string[]
): { productId: string; id: string; entry: string; comment: string }[] {
  const out: { productId: string; id: string; entry: string; comment: string }[] = [];
  for (const productId of productIds) {
    for (const entry of listProductEntriesMerged(productId)) {
      out.push({
        productId: entry.productId,
        id: entry.id,
        entry: entry.entry,
        comment: entry.comment,
      });
    }
  }
  return out;
}

function buildTargetIndex(productIds: readonly string[]): ImportTargetIndex {
  return buildImportTargetIndex(collectImportEntries(productIds));
}

function validationErrorForImportRow(
  row: ImportRow,
  target: { productId: string; entryId: string }
): string | null {
  const entry = listProductEntriesMerged(target.productId).find(
    (item) => item.id === target.entryId
  );
  if (!entry || !row.language) return null;
  const probe: EntryRecord = {
    ...entry,
    translations: {
      ...entry.translations,
      [row.language]: normalizeTranslation(row.translation),
    },
  };
  const hits = evaluateQualityRules(probe, row.language, getEntriesConfigView().qualityRules);
  return firstBlockingMessage(hits);
}

export class MockEntriesAdapter implements EntriesPort {
  async getProductTree(): Promise<ProductTreeNode[]> {
    return structuredClone(buildEffectiveProductTree(PRODUCT_TREE_SEED, listProductEntriesMerged));
  }

  async getProductModules(productId: string): Promise<string[]> {
    const moduleNames = new Set(listProductEntriesMerged(productId).map(getEntryModuleName));
    return [...moduleNames].sort((left, right) => left.localeCompare(right));
  }

  async queryEntries(params: EntryQueryParams): Promise<EntryPageResult> {
    const merged = listProductEntriesMerged(params.productId);
    const dirtyIds = entriesMockStore.get().dirtyByProduct[params.productId] ?? [];
    const filtered = merged.filter((item) => matchesFilter(item, params.filter));

    const safePageSize = Math.max(1, params.pageSize);
    const totalPages = Math.max(1, Math.ceil(filtered.length / safePageSize));
    const safePage = Math.min(Math.max(1, params.page), totalPages);
    const start = (safePage - 1) * safePageSize;

    return {
      items: filtered.slice(start, start + safePageSize),
      total: filtered.length,
      page: safePage,
      pageSize: safePageSize,
      dirtyCount: dirtyIds.length,
    };
  }

  async queryMergedEntries(
    productIds: readonly string[],
    filter: EntryQueryFilter,
    page: number,
    pageSize: number
  ): Promise<EntryPageResult> {
    const storeState = entriesMockStore.get();
    const merged: EntryRecord[] = [];
    let dirtyCount = 0;
    const productNames = buildProductNameMap(PRODUCT_TREE_SEED);
    for (const productId of productIds) {
      dirtyCount += storeState.dirtyByProduct[productId]?.length ?? 0;
      for (const entry of listProductEntriesMerged(productId)) {
        merged.push({
          ...entry,
          sourceProductPath: productNames.get(productId) ?? productId,
        });
      }
    }

    let filtered: EntryRecord[];
    if (filter.similarQuery) {
      const searchText = (filter.entry?.trim() || filter.translate?.trim() || "").trim();
      const nonTextFilter: EntryQueryFilter = {
        ...filter,
        entry: undefined,
        translate: undefined,
        similarQuery: false,
      };
      const baseFiltered = merged.filter((item) => matchesFilter(item, nonTextFilter));
      if (!searchText) {
        filtered = baseFiltered;
      } else {
        const searchLanguages = resolveLanguages(filter);
        filtered = baseFiltered
          .map((item) => ({
            ...item,
            similarityScore: computeEntrySimilarityScore(item, searchText, searchLanguages),
          }))
          .filter((item) => (item.similarityScore ?? 0) >= 0.3)
          .sort((a, b) => (b.similarityScore ?? 0) - (a.similarityScore ?? 0));
      }
    } else {
      filtered = merged.filter((item) => matchesFilter(item, filter));
    }

    const safePageSize = Math.max(1, pageSize);
    const totalPages = Math.max(1, Math.ceil(filtered.length / safePageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * safePageSize;
    return {
      items: filtered.slice(start, start + safePageSize),
      total: filtered.length,
      page: safePage,
      pageSize: safePageSize,
      dirtyCount,
    };
  }

  async updateEntryPatch(
    productId: string,
    entryId: string,
    patch: EntryEditablePatch
  ): Promise<EntryRecord> {
    const current = listProductEntriesMerged(productId).find((item) => item.id === entryId);
    if (!current) {
      throw new Error(`Entry ${entryId} not found in product ${productId}`);
    }
    // INV-04 写白名单：只翻译内容进入内容通道。
    const updated = applyExternalEntryPatch(
      productId,
      entryId,
      { translations: patch.translations },
      { markDirty: true }
    );
    if (!updated) {
      throw new Error(`Entry ${entryId} not found in product ${productId}`);
    }
    return updated;
  }

  async updateEntryPatches(
    productId: string,
    updates: readonly EntryBatchPatch[]
  ): Promise<EntryRecord[]> {
    if (updates.length === 0) return [];
    const knownIds = new Set(listProductEntriesMerged(productId).map((item) => item.id));
    for (const update of updates) {
      if (!knownIds.has(update.entryId)) {
        throw new Error(`Entry ${update.entryId} not found in product ${productId}`);
      }
    }
    // INV-04 写白名单：只翻译内容进入内容通道；批量写入后统一重算一次。
    return applyExternalEntryPatches(
      productId,
      updates.map((update) => ({
        entryId: update.entryId,
        patch: { translations: update.patch.translations },
      })),
      { markDirty: true }
    );
  }

  async loadIssueReportRows(productId: string): Promise<readonly EntryIssueReportRow[]> {
    return buildMockIssueReportRows(productId);
  }

  async syncIssueReportToEntries(
    productId: string,
    rows?: readonly EntryIssueReportRow[]
  ): Promise<IssueReportSyncResult> {
    return syncIssueReportToEntriesInStore(productId, rows);
  }

  async updateReviewStatuses(
    productId: string,
    entryIds: readonly string[],
    language: EntryLanguageCode,
    status: ReviewStatus
  ): Promise<{ updatedCount: number; dirtyCount: number }> {
    return writeReviewState(productId, entryIds, language, status);
  }

  async preTranslate(request: PreTranslateRequest): Promise<PreTranslateOutcome> {
    const { productIds, entryIds, languages, config, strategy, status } = request;
    if (languages.length === 0) {
      throw new Error("请至少选择一个目标语种");
    }
    const targetIds = new Set(entryIds);
    let updatedCount = 0;
    let keptBlankCount = 0;
    const writtenKeys = new Set<string>();
    const affectedProducts = new Set<string>();
    const conflictItems: NonNullable<PreTranslateOutcome["conflictItems"]> = [];
    const reviewCandidates: EntryReviewCandidate[] = [];
    const needsPublicEntriesIndex =
      config.source === "public_entries" ||
      Boolean(config.localSteps?.some((step) => step.enabled && step.id === "public_entries"));
    const publicIndex = needsPublicEntriesIndex
      ? await this.loadPublicEntriesIndex(languages)
      : null;

    const needsGlossaryIndex =
      !config.localSteps &&
      (config.source === "glossary" ||
        (config.source === "combo" &&
          (config.comboConditions ?? []).some((condition) => condition.source === "glossary")));
    const glossaryIndex = needsGlossaryIndex ? await this.loadGlossaryIndex(languages) : null;

    for (const productId of productIds) {
      const entries = listProductEntriesMerged(productId).filter(
        (entry) => targetIds.size === 0 || targetIds.has(entry.id)
      );
      const items = entries.map((entry) => ({
        productId,
        entryId: entry.id,
        entryText: entry.entry,
        tag: entry.tag,
        comment: entry.comment,
        selfTranslations: entry.translations,
        sourceTranslations: config.localSteps
          ? resolveLocalSourceTranslations({
              entry,
              languages,
              steps: config.localSteps,
              publicIndex,
              resolveFromProducts: (targetEntry, lang, productSourceIds) => {
                const sourceIds = productSourceIds.filter((id) => id !== productId);
                for (const sourceId of sourceIds) {
                  const match = findProductSourceMatch(targetEntry, sourceId);
                  const text = match?.translations[lang]?.trim();
                  if (text) return text;
                }
                return "";
              },
            })
          : buildSourceTranslations(entry, config, productId, glossaryIndex),
        languages,
        strategy,
      }));
      const plan = planPreTranslate(items);
      for (const write of plan.writes) {
        if (request.dryRun) {
          updatedCount += 1;
          continue;
        }
        const updated = applyExternalEntryPatch(
          productId,
          write.entryId,
          { translations: { [write.language]: write.value } },
          { markDirty: true, skipIssueRecalc: true }
        );
        if (!updated) continue;
        affectedProducts.add(productId);
        updatedCount += 1;
        writtenKeys.add(`${productId}::${write.entryId}`);
        if (status === "approved") {
          reviewCandidates.push({
            productId,
            entryId: updated.id,
            term: updated.entry,
            language: write.language,
            translation: write.value,
            comment: updated.comment,
            source: updated.entrySource,
            updater: updated.updater,
            updatedAt: updated.updatedAt,
          });
        }
      }
      keptBlankCount += plan.keptBlank.length;
      for (const conflict of plan.conflicts) {
        conflictItems.push({
          productId: conflict.productId,
          entryId: conflict.entryId,
          language: conflict.language,
          entryText: conflict.entryText,
          tag: conflict.tag,
          comment: conflict.comment,
          sourceTranslation: conflict.sourceTranslation,
          selfTranslation: conflict.selfTranslation,
        });
      }
    }

    if (!request.dryRun && status === "approved" && reviewCandidates.length > 0) {
      await this.reviewEntryTranslations(reviewCandidates, status);
    } else if (!request.dryRun && status !== "pending_review") {
      // 仅对实际产生写入的行写审核态（Minor-5）。
      for (const productId of productIds) {
        const writtenEntries = listProductEntriesMerged(productId).filter((entry) =>
          writtenKeys.has(`${productId}::${entry.id}`)
        );
        for (const entry of writtenEntries) {
          for (const language of languages) {
            writeReviewState(productId, [entry.id], language, status);
          }
        }
      }
    }
    for (const productId of affectedProducts) {
      recalculateProductIssueItemsInStore(productId);
    }
    const dirtyTotal = productIds.reduce(
      (sum, productId) => sum + (entriesMockStore.get().dirtyByProduct[productId]?.length ?? 0),
      0
    );
    return {
      updatedCount,
      dirtyCount: dirtyTotal,
      conflicts: [],
      conflictItems,
      keptBlankCount,
    };
  }

  /** 加载公共词条库索引（DP-02，对接 public-entries 模块，零 glossary 依赖）。 */
  private async loadPublicEntriesIndex(
    languages: readonly EntryLanguageCode[]
  ): Promise<Map<string, string>> {
    const index = new Map<string, string>();
    try {
      const publicPort = getPublicEntriesPort();
      const page = await publicPort.queryEntries({
        filter: {},
        page: 1,
        pageSize: 10000,
      });
      for (const item of page.items) {
        if (item.entryStatus !== "active") continue;
        for (const language of languages) {
          const translated = (item.translations[language] ?? "").trim();
          if (!translated) continue;
          index.set(publicEntryLookupKey(language, item.entry, item.comment), translated);
          const fallbackKey = publicEntryLookupKey(language, item.entry, "");
          if (!index.has(fallbackKey)) {
            index.set(fallbackKey, translated);
          }
        }
      }
    } catch {
      // 公共词条库不可用时无命中，不污染写入。
    }
    return index;
  }

  /** 加载术语库标准术语索引：key = 语种 + 身份证（词条 + Comment）。 */
  private async loadGlossaryIndex(
    languages: readonly EntryLanguageCode[]
  ): Promise<Map<string, string>> {
    const index = new Map<string, string>();
    try {
      const glossary = getGlossaryPort();
      for (const language of languages) {
        const page = await glossary.queryEntryTerms({
          filter: { language },
          page: 1,
          pageSize: 5000,
          userDepartment: "",
          canSwitchScope: true,
        });
        for (const term of page.items) {
          index.set(
            `${term.language}::${JSON.stringify([term.term.trim(), term.comment.trim()])}`,
            term.translate
          );
        }
      }
    } catch {
      // 术语库不可用时无命中，预翻译不写入。
    }
    return index;
  }

  async reviewEntryTranslations(
    candidates: readonly EntryReviewCandidate[],
    status: ReviewStatus
  ): Promise<EntryReviewApprovalResult> {
    const approval: EntryReviewApprovalResult =
      status === "approved"
        ? await getGlossaryPort().approveEntryTranslations([...candidates])
        : { approvedCount: 0, conflicts: [] };
    const conflictKeys = new Set(
      approval.conflicts.map((item) => `${item.productId}:${item.entryId}`)
    );
    const grouped = new Map<
      string,
      { productId: string; entryId: string; languages: Set<EntryLanguageCode> }
    >();
    for (const candidate of candidates) {
      const key = `${candidate.productId}::${candidate.entryId}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.languages.add(candidate.language);
      } else {
        grouped.set(key, {
          productId: candidate.productId,
          entryId: candidate.entryId,
          languages: new Set([candidate.language]),
        });
      }
    }
    let approvedCount = 0;
    for (const group of grouped.values()) {
      const isConflict = conflictKeys.has(`${group.productId}:${group.entryId}`);
      const appliedStatus: ReviewStatus =
        status === "approved" && isConflict ? "pending_review" : status;
      for (const language of group.languages) {
        writeReviewState(group.productId, [group.entryId], language, appliedStatus);
      }
      if (appliedStatus === "approved") approvedCount += 1;
    }
    return { approvedCount, conflicts: approval.conflicts };
  }

  async writebackReviewStatus(
    productId: string,
    entryId: string,
    language: EntryLanguageCode,
    status: ReviewStatus
  ): Promise<void> {
    writeReviewState(productId, [entryId], language, status);
  }

  async ensureSnapshot(productId: string): Promise<EntryContentSnapshot> {
    const existing = entriesMockStore.get().snapshots[productId];
    if (existing) {
      entriesMockStore.update((current) => ({
        ...current,
        snapshotSeen: { ...current.snapshotSeen, [productId]: true },
      }));
      return existing;
    }
    const snapshot = createSnapshot(
      productId,
      listProductEntriesMerged(productId),
      new Date().toISOString()
    );
    entriesMockStore.update((current) => ({
      ...current,
      snapshots: { ...current.snapshots, [productId]: snapshot },
      snapshotSeen: { ...current.snapshotSeen, [productId]: true },
    }));
    return snapshot;
  }

  async getSnapshot(productId: string): Promise<EntryContentSnapshot | null> {
    return entriesMockStore.get().snapshots[productId] ?? null;
  }

  /** 该产品此前是否已建过快照（true 且 getSnapshot 为 null ⇒ 快照丢失，进入缺快照门禁）。 */
  hasSeenSnapshot(productId: string): boolean {
    return Boolean(entriesMockStore.get().snapshotSeen[productId]);
  }

  /** 每次拉取更新快照，并用旧快照行级 hash 与当前内容逐条比对（M-4/M-5）。 */ async rebaselineSnapshot(
    productId: string
  ): Promise<SnapshotRebaselineResult> {
    const entries = listProductEntriesMerged(productId);
    const previous = entriesMockStore.get().snapshots[productId] ?? null;
    const snapshot = createSnapshot(productId, entries, new Date().toISOString());
    entriesMockStore.update((current) => ({
      ...current,
      snapshots: { ...current.snapshots, [productId]: snapshot },
    }));
    return buildRebaselineResult(previous, snapshot, entries);
  }

  async previewImport(rows: readonly ImportRow[]): Promise<ImportPreviewRow[]> {
    // 导入目标范围：产品树中所有产品（不硬编码三个大产品，Minor-4）。
    const productIds: string[] = [];
    const walk = (nodes: readonly ProductTreeNode[]) => {
      for (const node of nodes) {
        if (node.kind === "product") productIds.push(node.id);
        if (node.children) walk(node.children);
      }
    };
    walk(PRODUCT_TREE_SEED);
    const index = buildTargetIndex(productIds);
    const allowedLanguages = getEntriesConfigView().targetLanguages;
    const preview = previewImportRows(rows, {
      index,
      allowedLanguages,
      validationError: validationErrorForImportRow,
    });
    return preview;
  }

  async previewAutoImport(content: string, fileName?: string): Promise<AutoImportPreviewResult> {
    const productIds: string[] = [];
    const walk = (nodes: readonly ProductTreeNode[]) => {
      for (const node of nodes) {
        if (node.kind === "product" || node.type === "product") productIds.push(node.id);
        if (node.children) walk(node.children);
      }
    };
    const tree = await this.getProductTree();
    walk(tree);
    const allEntries = productIds.flatMap((pid) => listProductEntriesMerged(pid));
    const parsed = detectAndParseImportContent(content, fileName);
    const allowedLanguages = getEntriesConfigView().targetLanguages;
    return buildAutoImportPreview(parsed, {
      entries: allEntries,
      allowedLanguages,
      validationError: validationErrorForImportRow,
    });
  }

  async importTranslations(rows: readonly ImportPreviewRow[]): Promise<ImportResult> {
    const applied = rows.filter((row) => row.kind === "update");
    const updatesByProduct = new Map<string, EntryBatchPatch[]>();
    for (const row of applied) {
      if (!row.productId || !row.entryId || !row.language) continue;
      const updates = updatesByProduct.get(row.productId) ?? [];
      updates.push({
        entryId: row.entryId,
        patch: { translations: { [row.language]: normalizeTranslation(row.translation) } },
      });
      updatesByProduct.set(row.productId, updates);
    }
    for (const [productId, updates] of updatesByProduct) {
      applyExternalEntryPatches(productId, updates, { markDirty: true });
    }
    const dirtyByProduct: Record<string, number> = {};
    const state = entriesMockStore.get();
    for (const [productId, ids] of Object.entries(state.dirtyByProduct)) {
      dirtyByProduct[productId] = ids.length;
    }
    return {
      appliedCount: applied.length,
      failedRows: rows.filter((row) => row.kind !== "update"),
      dirtyByProduct,
    };
  }

  async createDirectoryNode(parentId: string, name: string): Promise<ProductTreeNode[]> {
    createDirectoryNodeInStore(parentId, name);
    return this.getProductTree();
  }

  async createProductNode(
    parentId: string,
    name: string,
    isGitBound: boolean,
    meta?: ProductNodeMeta
  ): Promise<{ tree: ProductTreeNode[]; createdProductId: string }> {
    const createdProductId = createProductNodeInStore(parentId, name, isGitBound, meta);
    const tree = await this.getProductTree();
    return { tree, createdProductId };
  }

  async editTreeNode(
    nodeId: string,
    patch: { name: string; isGitBound?: boolean } & ProductNodeMeta
  ): Promise<ProductTreeNode[]> {
    editTreeNodeInStore(nodeId, patch);
    return this.getProductTree();
  }

  async pullFromGit(productId: string): Promise<{ message: string; updatedCount: number }> {
    const tree = await this.getProductTree();
    const product = findProductById(tree, productId);
    if (!product?.isGitBound) {
      throw new Error("当前产品未绑定 Git，无法执行拉取");
    }
    pullProductFromGitInStore(productId);
    await this.rebaselineSnapshot(productId);
    const conflicts = getConflictGroupsForProduct(productId);
    const unresolved = conflicts.reduce((sum, g) => sum + g.unresolvedCount, 0);
    return {
      message:
        unresolved > 0
          ? `已从远端拉取最新状态，当前存在 ${unresolved} 条冲突待解决`
          : `已成功拉取产品「${product.name}」最新远端快照`,
      updatedCount: 0,
    };
  }

  async commitToGit(productId: string, message: string, author: string): Promise<CommitOption> {
    const tree = await this.getProductTree();
    const product = findProductById(tree, productId);
    if (!product?.isGitBound) {
      throw new Error("当前产品未绑定 Git，无法执行提交");
    }
    const commit = commitProductChangesInStore(productId, message, author);
    entriesMockStore.update((current) => {
      const nextDirty = { ...current.dirtyByProduct };
      delete nextDirty[productId];
      return { ...current, dirtyByProduct: nextDirty };
    });
    return commit;
  }

  async pushToGit(productId: string): Promise<{ message: string }> {
    const tree = await this.getProductTree();
    const product = findProductById(tree, productId);
    if (!product?.isGitBound) {
      throw new Error("当前产品未绑定 Git，无法执行推送");
    }
    const conflicts = getConflictGroupsForProduct(productId);
    const unresolved = conflicts.reduce((sum, g) => sum + g.unresolvedCount, 0);
    if (unresolved > 0) {
      throw new Error(`尚有 ${unresolved} 条冲突未解决，请先解决冲突后再推送`);
    }
    pushProductToGitInStore(productId);
    return {
      message: `已推送产品「${product.name}」最新提交至远端分支 ${product.branch ?? "main"}`,
    };
  }

  async syncWithGit(
    productId: string
  ): Promise<{ message: string; hasConflicts: boolean; conflictCount: number }> {
    const tree = await this.getProductTree();
    const product = findProductById(tree, productId);
    if (!product?.isGitBound) {
      throw new Error("当前产品未绑定 Git，无法执行同步");
    }
    const syncCounts = getProductGitSyncCounts(productId);
    const hasDirty = (entriesMockStore.get().dirtyByProduct[productId]?.length ?? 0) > 0;
    if (syncCounts.modifiedCount > 0 || hasDirty) {
      commitProductChangesInStore(
        productId,
        `chore(i18n): 同步 ${product.name} 本地词条修改`,
        "当前用户"
      );
      entriesMockStore.update((current) => {
        const nextDirty = { ...current.dirtyByProduct };
        delete nextDirty[productId];
        return { ...current, dirtyByProduct: nextDirty };
      });
    }
    const outcome = syncProductWithGitInStore(productId);
    if (outcome.hasConflicts) {
      return {
        message: `同步触发远端冲突：存在 ${outcome.conflictCount} 条冲突待解决`,
        hasConflicts: true,
        conflictCount: outcome.conflictCount,
      };
    }
    await this.rebaselineSnapshot(productId);
    if (!entriesIssueItemsStore.get().imported[productId]) {
      syncIssueReportToEntriesInStore(productId);
    }
    return {
      message: `已同步产品「${product.name}」远端变更并推送本地提交`,
      hasConflicts: false,
      conflictCount: 0,
    };
  }

  async getGitSyncState(productId: string): Promise<ProductGitSyncState> {
    const tree = await this.getProductTree();
    const product = findProductById(tree, productId);
    const isGitBound = product?.isGitBound ?? true;
    const counts = getProductGitSyncCounts(productId);
    const dirtyCount = entriesMockStore.get().dirtyByProduct[productId]?.length ?? 0;
    return {
      isGitBound,
      aheadCount: counts.aheadCount,
      behindCount: counts.behindCount,
      conflictCount: counts.conflictCount,
      modifiedCount: Math.max(counts.modifiedCount, dirtyCount),
    };
  }

  async getConflictGroups(productId: string, moduleName?: string): Promise<ConflictFileGroup[]> {
    const groups = getConflictGroupsForProduct(productId, moduleName);
    const entryById = new Map(
      listProductEntriesMerged(productId).map((item) => [item.id, item] as const)
    );
    return groups.map((group) => ({
      ...group,
      items: group.items.map((item) => {
        const matched = entryById.get(item.entryId);
        return {
          ...item,
          entry: item.entry || matched?.entry || item.key,
          tag: item.tag ?? matched?.tag ?? "",
          comment: item.comment ?? matched?.comment ?? "",
          entrySource: item.entrySource || group.moduleName || matched?.entrySource || "",
        };
      }),
    }));
  }

  private applyResolvedGitValues(
    productId: string,
    resolvedItems: readonly ConflictEntryItem[]
  ): void {
    const updates: EntryBatchPatch[] = [];
    for (const item of resolvedItems) {
      if (item.resolution !== "git") continue;
      const lang = shortLangToEntryLang(item.lang);
      if (!lang) continue;
      updates.push({
        entryId: item.entryId,
        patch: { translations: { [lang]: item.gitValue } },
      });
    }
    if (updates.length > 0) {
      applyExternalEntryPatches(productId, updates, {
        markDirty: false,
        markModified: false,
      });
    }
  }

  async resolveConflictItem(
    productId: string,
    fileId: string,
    entryId: string,
    lang: string,
    resolution: Exclude<ConflictResolution, "unresolved">
  ): Promise<ConflictFileGroup[]> {
    const { groups, resolvedItems } = resolveConflictEntryInStore(
      productId,
      fileId,
      entryId,
      lang,
      resolution
    );
    this.applyResolvedGitValues(productId, resolvedItems);
    return groups;
  }

  async resolveConflictFile(
    productId: string,
    fileId: string,
    resolution: Exclude<ConflictResolution, "unresolved">
  ): Promise<ConflictFileGroup[]> {
    const { groups, resolvedItems } = resolveConflictFileInStore(productId, fileId, resolution);
    this.applyResolvedGitValues(productId, resolvedItems);
    return groups;
  }

  async resolveConflictItems(
    productId: string,
    targets: readonly { fileId: string; entryId: string; lang: string }[],
    resolution: Exclude<ConflictResolution, "unresolved">
  ): Promise<ConflictFileGroup[]> {
    const { groups, resolvedItems } = resolveConflictItemsInStore(productId, targets, resolution);
    this.applyResolvedGitValues(productId, resolvedItems);
    return groups;
  }

  async pushHistoryDiff(
    productId: string,
    _commitHash?: string,
    moduleName?: string
  ): Promise<{ message: string }> {
    const tree = await this.getProductTree();
    const product = findProductById(tree, productId);
    if (!product?.isGitBound) {
      throw new Error("当前产品未绑定 Git，无法执行推送");
    }
    const conflicts = getConflictGroupsForProduct(productId, moduleName);
    const unresolved = conflicts.reduce(
      (sum, group) => sum + group.items.filter((item) => item.resolution === "unresolved").length,
      0
    );
    if (unresolved > 0) {
      throw new Error(`尚有 ${unresolved} 条冲突未解决，请先解决冲突后再推送`);
    }
    pushProductToGitInStore(productId);
    return {
      message: `已推送产品「${product.name}」历史版本比对结果至远端分支 ${product.branch ?? "main"}`,
    };
  }

  async getHistoryDiff(
    productId: string,
    commitHash?: string,
    moduleName?: string
  ): Promise<EntriesHistoryDiffResult> {
    const tree = await this.getProductTree();
    const product = findProductById(tree, productId);
    if (!product) {
      throw new Error(`未找到产品节点：${productId}`);
    }
    const entries = listProductEntriesMerged(productId);
    return buildHistoryDiffInStore(product, entries, commitHash, moduleName);
  }

  async getGitVersionDiff(
    productId: string,
    baseCommitHash?: string,
    targetCommitHash?: string,
    moduleName?: string
  ): Promise<GitVersionDiffResult> {
    const tree = await this.getProductTree();
    const product = findProductById(tree, productId);
    if (!product) {
      throw new Error(`未找到产品节点：${productId}`);
    }
    // INV-06: 仅使用确定性 Git 基线词条，绝不混入本地 DB 未提交补丁
    const gitBaseEntries = getGeneratedProductEntries(productId);
    return buildGitVersionDiffInStore(
      product,
      gitBaseEntries,
      baseCommitHash,
      targetCommitHash,
      moduleName
    );
  }

  async getPendingCommitChanges(productId: string): Promise<PendingCommitValidationResult> {
    const tree = await this.getProductTree();
    const product = findProductById(tree, productId);
    if (!product?.isGitBound) {
      return {
        productId,
        isGitBound: false,
        hasChanges: false,
        changes: [],
        blockingErrorCount: 0,
        summaryMessage: "当前产品未绑定 Git 仓库，无法执行提交",
      };
    }

    const baseById = new Map(getGeneratedProductEntries(productId).map((e) => [e.id, e] as const));
    const mergedEntries = listProductEntriesMerged(productId);
    const changes: PendingCommitChangeItem[] = [];

    for (const current of mergedEntries) {
      const modifiedLangs = current.modifiedLangs ?? [];
      if (modifiedLangs.length === 0) continue;
      const base = baseById.get(current.id);
      for (const lang of modifiedLangs) {
        const beforeValue = base?.translations[lang] ?? "";
        const afterValue = current.translations[lang] ?? "";
        const normalizedBefore =
          beforeValue === afterValue ? `${beforeValue}（基线）` : beforeValue;
        const issueLabels = (current.issueItems ?? [])
          .filter((issue) => issue.languages.includes(lang))
          .map((issue) => issue.ruleLabel);
        changes.push({
          entryId: current.id,
          entry: current.entry,
          comment: current.comment,
          entrySource: current.entrySource || current.diFileName,
          language: lang,
          beforeValue: normalizedBefore,
          afterValue,
          issueLabels,
        });
      }
    }

    return {
      productId,
      isGitBound: true,
      hasChanges: changes.length > 0,
      changes,
      blockingErrorCount: 0,
      summaryMessage:
        changes.length > 0
          ? `校验通过，检测到 ${changes.length} 处词条变更待提交`
          : "当前产品无待提交的词条变更",
    };
  }

  async getProductAggregation(productId: string): Promise<ProductAggregationState | null> {
    return entriesAggregationStore.get().byProduct[productId] ?? null;
  }

  async setProductAggregation(
    productId: string,
    aggregated: boolean
  ): Promise<ProductAggregationState> {
    const nextState: ProductAggregationState = aggregated
      ? {
          isAggregated: true,
          groups: buildPersistedAggregateGroups(listProductEntriesMerged(productId)),
          updatedAt: new Date().toISOString(),
        }
      : {
          isAggregated: false,
          groups: [],
          updatedAt: new Date().toISOString(),
        };
    entriesAggregationStore.update((current) => ({
      byProduct: {
        ...current.byProduct,
        [productId]: nextState,
      },
    }));
    void attachAggregateMetadata;
    return nextState;
  }
}

/** 依据预翻译来源与策略，拼出每个词条的「来源翻译」映射。 */
function buildSourceTranslations(
  entry: EntryRecord,
  config: PreTranslateConfig,
  productId: string,
  glossaryIndex: Map<string, string> | null
): Partial<Record<EntryLanguageCode, string>> {
  const result: Partial<Record<EntryLanguageCode, string>> = {};
  switch (config.source) {
    case "public_entries":
      return result;
    case "glossary": {
      // 术语库身份证 = 词条 + Comment（命中即用，无优先级）
      for (const language of config.languages) {
        const key = `${language}::${JSON.stringify([entry.entry.trim(), entry.comment.trim()])}`;
        result[language] = glossaryIndex?.get(key) ?? "";
      }
      return result;
    }
    case "product": {
      const sourceIds = (config.productSourceIds ?? []).filter((id) => id !== productId);
      for (const sourceId of sourceIds) {
        const match = findProductSourceMatch(entry, sourceId);
        if (!match) continue;
        for (const language of config.languages) {
          if (!result[language]) result[language] = match.translations[language] ?? "";
        }
      }
      return result;
    }
    case "machine": {
      for (const language of config.languages) {
        result[language] = `[${config.machineEngine ?? "deepl"}] ${entry.entry}`;
      }
      return result;
    }
    case "file": {
      // 普通文件按稳定标识匹配 / 聚合文件按聚合字段匹配（Mock：可解析的固定映射表）。
      const fileSources = config.fileTab === "aggregate" ? MOCK_AGGREGATE_FILE : MOCK_PLAIN_FILE;
      const rawText = entry.entry.trim();
      const plainKey = rawText.replace(/^\[#\d+\]\s*/, "");
      const rawComment = entry.comment.trim();
      const baseComment = rawComment.replace(/\s*#\d+$/, "");
      const aggregateKey = `${plainKey}::${entry.tag.trim()}::${baseComment}`;
      for (const language of config.languages) {
        const table = fileSources[language];
        if (!table) continue;
        result[language] =
          config.fileTab === "aggregate" ? (table[aggregateKey] ?? "") : (table[plainKey] ?? "");
      }
      return result;
    }
    case "ai_rag": {
      // AI RAG（Mock）：先按 glossary 身份证精确命中，再用检索重排找到相似术语兜底，并附引用依据。
      for (const language of config.languages) {
        const key = `${language}::${JSON.stringify([entry.entry.trim(), entry.comment.trim()])}`;
        const exact = glossaryIndex?.get(key) ?? "";
        if (exact.trim()) {
          result[language] = exact;
          continue;
        }
        const candidates = [...(glossaryIndex?.entries() ?? [])]
          .filter(([entryKey]) => entryKey.startsWith(`${language}::`))
          .map(([entryKey, translation]) => {
            const parsed = JSON.parse(entryKey.slice(language.length + 2)) as [string, string];
            return { term: parsed[0], translation };
          })
          .filter(
            (item) =>
              item.term.includes(entry.entry) ||
              entry.entry.includes(item.term) ||
              item.term.toLowerCase().includes(entry.entry.toLowerCase())
          );
        result[language] = candidates[0]?.translation ?? `${entry.entry}`;
      }
      return result;
    }
    case "combo": {
      // 基于组合：按 conditions 顺序依次取首个非空来源（配置方案或自定义都走同一逻辑）。
      const sources = (config.comboConditions ?? [])
        .map((condition) => condition.source)
        .filter((sourceId) => sourceId !== "combo");
      for (const language of config.languages) {
        for (const sourceId of sources) {
          const sub = buildSourceTranslations(
            entry,
            { ...config, source: sourceId },
            productId,
            glossaryIndex
          );
          if (sub[language]?.trim()) {
            result[language] = sub[language];
            break;
          }
        }
      }
      return result;
    }
  }
}

function findProductSourceMatch(entry: EntryRecord, sourceProductId: string): EntryRecord | null {
  const candidates = listProductEntriesMerged(sourceProductId);
  if (candidates.length === 0) return null;
  const byId = candidates.find((item) => item.id === entry.id);
  if (byId) return byId;
  const identity = entryKeyOf(entry.productId, entry.id);
  void identity;
  const moduleName = getEntryModuleName(entry);
  const fileType = (entry.entrySource.split(".").pop() ?? "ts").toLowerCase();
  return (
    candidates.find(
      (item) =>
        item.entry === entry.entry &&
        item.tag === entry.tag &&
        item.comment === entry.comment &&
        getEntryModuleName(item) === moduleName &&
        (item.entrySource.split(".").pop() ?? "ts").toLowerCase() === fileType
    ) ?? null
  );
}

export { applyConflictResolutions };
