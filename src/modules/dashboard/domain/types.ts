import type { EntryLanguageCode } from "@/modules/entries";

export type DashboardDataSource = "git" | "db";
export type DashboardCompletenessScope = "internal_zh" | "third_party";
export type DashboardIssueSeverity = "blocking" | "report_only";
export type DashboardIssueRuleId =
  "placeholder" | "abnormal_char" | "consecutive_space" | "purity" | "entity_disambiguation";
export type DashboardReviewStatusId = "pending_review" | "approved" | "rejected";
export type DashboardIssueSyncState = "synced" | "pending_sync";
export type DashboardIssueDimension = "completeness" | "credibility" | "review";
export interface DashboardHistoryRangeOption {
  id: string;
  label: string;
  isLatest: boolean;
  commitRange: string;
}
export interface DashboardBranchOption {
  name: string;
  isBoundBranch: boolean;
  syncState: string;
  aheadCount: number;
  behindCount: number;
  lastCommitHash: string;
  lastSyncedAt: string;
  ranges: readonly DashboardHistoryRangeOption[];
}
export interface DashboardLanguagePreview {
  language: string;
  label: string;
  translatedCount: number;
  totalCount: number;
  completionRate: number;
}
export interface DashboardCompletenessBreakdown {
  scope: DashboardCompletenessScope;
  label: string;
  subtitle: string;
  overallRate: number;
  totalEntries: number;
  missingEntries: number;
  coveredModules: number;
  totalModules: number;
  languages: readonly DashboardLanguagePreview[];
  translatedModules: readonly string[];
  untranslatedModules: readonly string[];
}
export interface DashboardCredibilityBucket {
  ruleId: DashboardIssueRuleId;
  label: string;
  severity: DashboardIssueSeverity;
  count: number;
  description: string;
}
export interface DashboardReviewBucket {
  statusId: DashboardReviewStatusId;
  label: string;
  count: number;
  description: string;
}
export interface DashboardFileIssueSummary {
  fileId: string;
  format: "ts" | "dic";
  fileName: string;
  relativePath: string;
  completenessScope: DashboardCompletenessScope;
  moduleName: string;
  totalIssues: number;
  blockingCount: number;
  reportOnlyCount: number;
  reviewIssueCount: number;
  pendingSyncCount: number;
}
export interface DashboardIssueRow {
  issueId: string;
  entryId: string | null;
  productId: string;
  format: "ts" | "dic";
  completenessScope: DashboardCompletenessScope;
  moduleName: string;
  fileName: string;
  relativePath: string;
  sourceText: string;
  attributes: string;
  tag: string;
  comment: string;
  locations: readonly string[];
  language: EntryLanguageCode;
  languageLabel: string;
  /** 缺项语种（语种代码）：审核详情一行可对应多个缺项语种，问题详情通常只有一个。 */
  missingLanguages?: readonly EntryLanguageCode[];
  translation: string;
  translations: Partial<Record<EntryLanguageCode, string>>;
  issueCategory: "eval" | "review";
  dimension: DashboardIssueDimension;
  ruleId?: DashboardIssueRuleId;
  reviewStatusId?: DashboardReviewStatusId;
  severity: DashboardIssueSeverity;
  ruleLabel: string;
  reason: string;
  syncState: DashboardIssueSyncState;
}
export interface DashboardJumpCapability {
  canJumpToEntries: boolean;
  disabledReason?: string;
}
export interface DashboardQualityQuery {
  productId: string;
  source: DashboardDataSource;
  branch?: string;
  rangeId?: string;
}
export interface DashboardQualitySnapshot {
  product: { id: string; name: string; path: string; entryCount: number };
  source: DashboardDataSource;
  branches: readonly DashboardBranchOption[];
  branch?: DashboardBranchOption;
  range?: DashboardHistoryRangeOption;
  isEmptyProduct: boolean;
  jumpCapability: DashboardJumpCapability;
  completeness: Record<DashboardCompletenessScope, DashboardCompletenessBreakdown>;
  /** 翻译完整度卡片顶部口径：全产品去重后的缺翻译词条数（两个范围取并集，不重复计数）。 */
  missingTranslationEntries: number;
  credibility: {
    blockingTotal: number;
    reportOnlyTotal: number;
    /** 命中可信度问题的去重词条数（问题详情中「词条数」的口径）。 */
    flaggedTotal: number;
    buckets: readonly DashboardCredibilityBucket[];
  };
  reviewSummary?: { total: number; buckets: readonly DashboardReviewBucket[] };
  files: readonly DashboardFileIssueSummary[];
  /** 问题详情数据源：仅完整性 + 可信度问题。 */
  issues: readonly DashboardIssueRow[];
  /** 审核详情数据源：DB 端逐词条的审核状态表，独立于问题详情。 */
  reviewDetails: readonly DashboardIssueRow[];
  note: string;
}
