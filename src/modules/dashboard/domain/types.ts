import type { EntryLanguageCode, ProductTreeNode } from "@/modules/entries";
import type { BindingSyncState } from "@/modules/sync";

export type DashboardDataSource = "git" | "db";

export type DashboardCompletenessScope = "internal_zh" | "third_party";

export type DashboardIssueSeverity = "blocking" | "report_only";

export type DashboardIssueRuleId =
  | "placeholder"
  | "abnormal_char"
  | "consecutive_space"
  | "purity"
  | "entity_disambiguation"
  | "missing_translation";

export type DashboardReviewStatusId =
  "pending_review" | "mt_unreviewed" | "rejected" | "term_conflict";

export type DashboardIssueSyncState = "synced" | "pending_sync";

export interface DashboardHistoryRangeOption {
  id: string;
  label: string;
  isLatest: boolean;
  commitRange: string;
}

export interface DashboardBranchOption {
  name: string;
  isBoundBranch: boolean;
  syncState: BindingSyncState;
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
  tag: string;
  comment: string;
  locations: readonly string[];
  language: EntryLanguageCode;
  languageLabel: string;
  translation: string;
  issueCategory: "eval" | "review";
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
  product: {
    id: string;
    name: string;
    path: string;
    entryCount: number;
  };
  source: DashboardDataSource;
  branches: readonly DashboardBranchOption[];
  branch?: DashboardBranchOption;
  range?: DashboardHistoryRangeOption;
  isEmptyProduct: boolean;
  jumpCapability: DashboardJumpCapability;
  completeness: Record<DashboardCompletenessScope, DashboardCompletenessBreakdown>;
  credibility: {
    blockingTotal: number;
    reportOnlyTotal: number;
    buckets: readonly DashboardCredibilityBucket[];
  };
  /** 仅 DB 视角返回审核统计；Git 视角严格为 undefined，遵循状态分账红线 */
  reviewSummary?: {
    total: number;
    buckets: readonly DashboardReviewBucket[];
  };
  files: readonly DashboardFileIssueSummary[];
  issues: readonly DashboardIssueRow[];
  note: string;
}

export type DashboardProductTreeNode = ProductTreeNode;
