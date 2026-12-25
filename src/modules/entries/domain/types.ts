import type { EntryReviewLanguage } from "@/shared/contracts/entryReview";
import { ENTRY_TO_SHORT_LANG, type TranslationEntry } from "@/shared/contracts/workspace";
import type { TextSearchOptions } from "@/shared/utils/textPatternMatch";
import type { LocalTranslateSourceStep } from "./localTranslate";

export type {
  ProductTreeNode,
  ProductTreeNodeKind,
  ProductTreeNodeType,
} from "@/shared/product-tree";

export type EntryLanguageCode = EntryReviewLanguage;

export type EntryStatus = "active" | "disabled";

/** 内容完整度 + 历史单状态视图（兼容 glossary/dashboard 读取）。 */
export type TranslateStatus =
  "translated" | "untranslated" | "pending_review" | "approved" | "rejected";

/** 每语种审核状态（三态，独立于翻译内容，不计 dirtyCount）。 */
export type ReviewStatus = "pending_review" | "approved" | "rejected";

/** 每语种 Git 差异状态（4 个互斥原子态）。 */
export type EntryDiffStatus = "synced" | "committed" | "modified" | "conflict";

/** 差异状态筛选值：4 原子态 + 全部 + 未同步的所有状态。 */
export type EntryDiffStatusFilterValue = EntryDiffStatus | "all" | "unsynced";

/** 问题项规则 ID（与 CI 业务规则对齐，缺译统一归入 missing_translation）。 */
export type EntryIssueRuleId =
  | "missing_translation"
  | "language_purity"
  | "placeholder_consistency"
  | "display_anomalies"
  | "consecutive_spaces"
  | "entry_uniqueness"
  | "entity_disambiguation";

/** 问题项筛选值：任意问题项或具体规则。 */
export type EntryIssueRuleFilterValue = "any" | EntryIssueRuleId;

export interface EntryIssueItem {
  ruleId: EntryIssueRuleId;
  /** 中文规则名，如「缺少翻译」「连续空格」。 */
  ruleLabel: string;
  /** 不合格语种（固定顺序：英、俄、西、法、中）。 */
  languages: readonly EntryLanguageCode[];
  /** 问题原因（用于 tips）。 */
  reason: string;
}

export interface EntryRecord {
  id: string;
  productId: string;
  key: string;
  entry: string;
  entryStatus: EntryStatus;
  /** 历史兼容字段：等价于 reviewByLanguage.english（内容未翻译时为 untranslated）。 */
  translateStatus: TranslateStatus;
  /** 每语种审核状态：唯一事实源。 */
  reviewByLanguage: Record<EntryLanguageCode, ReviewStatus>;
  /** 每语种 Git 差异状态：唯一事实源（未绑定 Git 时全部为 synced）。 */
  diffStatusByLanguage?: Record<EntryLanguageCode, EntryDiffStatus>;
  tag: string;
  entrySource: string;
  diFileName: string;
  comment: string;
  maxByte: number;
  updater: string;
  updatedAt: string;
  translations: Record<EntryLanguageCode, string>;
  isDirty?: boolean;
  /** 本地已修改的语种列表（用于单元格高亮）。 */
  modifiedLangs?: readonly EntryLanguageCode[];
  /** 是否存在本地修改。 */
  isModified?: boolean;
  /** 是否存在未解决冲突。 */
  hasConflict?: boolean;
  /** 近似查询相似度得分（0 - 1），仅近似查询视图态携带。 */
  similarityScore?: number;
  /** 合并表格来源节点 id（产品树多选时用于行来源与分组）。 */
  sourceProductPath?: string;
  /** 词条问题项聚合（由 CI 报告导入或完整重算写回，默认空数组）。 */
  issueItems?: readonly EntryIssueItem[];
  /** 聚合态 Mock 持久化属性：同组词条 ID 列表。 */
  aggregateList?: readonly string[];
  /** 聚合态 Mock 持久化属性：同组词条聚合数量。 */
  aggregateCount?: number;
}

export function toTranslationEntry(record: EntryRecord): TranslationEntry {
  const translations: Record<string, string> = {};
  for (const [lang, value] of Object.entries(record.translations)) {
    const short = ENTRY_TO_SHORT_LANG[lang as EntryLanguageCode] ?? lang;
    translations[short] = value;
  }
  return {
    id: record.id,
    key: record.key,
    moduleId: `${record.productId}:module:${record.entrySource || record.diFileName || "default"}`,
    fileName: record.entrySource || record.diFileName,
    translations,
    modifiedLangs: (record.modifiedLangs ?? []).map((lang) => ENTRY_TO_SHORT_LANG[lang] ?? lang),
    isModified: Boolean(record.isModified),
    hasConflict: Boolean(record.hasConflict),
  };
}

/** 内容补丁：只允许 translations（INV-04 写白名单）。 */
export interface EntryEditablePatch {
  translations?: Partial<Record<EntryLanguageCode, string>>;
  /** 审核状态只能经独立接口写入；此处保留用于兼容外部调用，转换为语种审核态。 */
  reviewByLanguage?: Partial<Record<EntryLanguageCode, ReviewStatus>>;
  /** 兼容旧调用（等价于 english 语种审核态）。 */
  translateStatus?: TranslateStatus;
  /** 兼容旧调用（不改变任何字段）。 */
  comment?: string;
  tag?: string;
}

/** 批量编辑的一次保存操作：将同一组译文补丁应用到一组词条（单行/聚合组）。 */
export interface EntryBatchEditOperation {
  entries: readonly EntryRecord[];
  translations: Partial<Record<EntryLanguageCode, string>>;
}

export type EntryTextFilterField =
  "entry" | "translate" | "tag" | "entrySource" | "comment" | "diFileName" | "updater";

export interface EntryQueryFilter {
  includeIds?: readonly string[];
  entry?: string;
  language?: EntryLanguageCode | "";
  languages?: readonly EntryLanguageCode[];
  translateStatus?: TranslateStatus | "";
  reviewStatus?: ReviewStatus | "";
  reviewStatuses?: readonly ReviewStatus[];
  translate?: string;
  issueRules?: readonly EntryIssueRuleFilterValue[];
  entryStatus?: EntryStatus | "";
  entryStatuses?: readonly EntryStatus[];
  tag?: string;
  entrySource?: string;
  maxByteLimit?: number | null;
  comment?: string;
  diFileName?: string;
  moduleNames?: readonly string[];
  updater?: string;
  exactMatch?: boolean;
  caseSensitive?: boolean;
  wholeWord?: boolean;
  useRegex?: boolean;
  fieldSearchOptions?: Partial<Record<EntryTextFilterField, TextSearchOptions>>;
  diffStatus?: EntryDiffStatusFilterValue | "";
  diffStatuses?: readonly EntryDiffStatusFilterValue[];
  similarQuery?: boolean;
}

export interface EntryQueryParams {
  productId: string;
  filter: EntryQueryFilter;
  page: number;
  pageSize: number;
}

export interface EntryPageResult {
  items: EntryRecord[];
  total: number;
  page: number;
  pageSize: number;
  dirtyCount: number;
}

/** 预翻译来源入口（新本地翻译使用 public_entries / product / machine 优先级组合）。 */
export type PreTranslateSourceId =
  "public_entries" | "glossary" | "file" | "product" | "machine" | "combo" | "ai_rag";

/** 基于文件的二级 Tab。 */
export type PreTranslateFileTabId = "plain" | "aggregate";

export type PreTranslateTabId = PreTranslateSourceId;

export type PreTranslateConflictPolicy = "source" | "self";

export type PreTranslateBlankPolicy = "keep_blank" | "fill_non_blank";

export type MachineTranslateEngine =
  "deepl" | "youdao" | "baidu" | "google" | "local" | "aggregate_priority";

export interface PreTranslateComboCondition {
  id: string;
  source: PreTranslateSourceId;
  config: Record<string, string>;
}

export interface PreTranslateStrategy {
  conflictPolicy: PreTranslateConflictPolicy;
  blankPolicy: PreTranslateBlankPolicy;
}

export interface PreTranslateConfig {
  source: PreTranslateSourceId;
  fileTab?: PreTranslateFileTabId;
  languages: readonly EntryLanguageCode[];
  productSourceIds?: readonly string[];
  machineEngine?: MachineTranslateEngine;
  comboScheme?: string;
  comboConditions?: readonly PreTranslateComboCondition[];
  /** 本地翻译优先级步骤（公共词条库 / 具体产品 / 机翻）。 */
  localSteps?: readonly LocalTranslateSourceStep[];
  strategy: PreTranslateStrategy;
  status: ReviewStatus;
}

export type ActionScope =
  | { kind: "single"; entryId: string; entryText: string }
  | { kind: "selection"; count: number; mode: "include" | "exclude" }
  | { kind: "filtered_all"; count: number };

/** 聚合配置：可选任意表格列，默认「词条 + Tag + Comment」，每次从默认开始。 */
export interface AggregateFieldOption {
  key: string;
  label: string;
}

export interface AggregateConfig {
  fields: readonly string[];
}

/** 内容快照：内容投影哈希 + 抓取时间 + 行级投影（重拉全量 hash 比对用）。 */
export interface EntryContentSnapshot {
  snapshotId: string;
  productId: string;
  createdAt: string;
  entryCount: number;
  /** 行级内容投影哈希：entryId → sha256(productId:id:lang:trim(text) 排序拼接)。 */
  rowHashes?: Record<string, string>;
}

/** 缺快照重拉后的基线对比结果。 */
export interface SnapshotRebaselineResult {
  snapshot: EntryContentSnapshot;
  dirtyEntryIds: readonly string[];
  dirtyCount: number;
}

/** 质量规则 0..7 摘要（只读消费配置）。 */
export interface QualityRuleSummary {
  id: number;
  name: string;
  severity: "block" | "report";
}

export interface QualityRuleHit {
  ruleId: number;
  ruleName: string;
  severity: "block" | "report";
  language: EntryLanguageCode;
  entryId: string;
  productId: string;
  message: string;
}

/** 相似度推荐索引状态。 */
export type SimilarityIndexState = "UNINDEXED" | "BUILDING" | "READY" | "STALE" | "DEGRADED";

export interface SimilarityCandidate {
  term: string;
  translation: string;
  similarity: number;
  matchedFragment: string;
  entryId?: string;
  glossaryTermId?: string;
}

export interface SimilarityResult {
  state: SimilarityIndexState;
  degraded: boolean;
  candidates: SimilarityCandidate[];
  threshold: number;
  topK: number;
}
