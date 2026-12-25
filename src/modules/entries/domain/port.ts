import type {
  EntryReviewApprovalResult,
  EntryReviewCandidate,
} from "@/shared/contracts/entryReview";
import type {
  CommitOption,
  ConflictFileGroup,
  ConflictResolution,
} from "@/shared/contracts/workspace";
import type { ProductAggregationState } from "./aggregation";
import type { AutoImportPreviewResult } from "./importAutoDetect";
import type { EntryIssueReportRow } from "./issueReport";
import type {
  EntryContentSnapshot,
  EntryEditablePatch,
  EntryLanguageCode,
  EntryPageResult,
  EntryQueryFilter,
  EntryQueryParams,
  EntryRecord,
  PreTranslateConfig,
  PreTranslateStrategy,
  ProductTreeNode,
  ReviewStatus,
  SnapshotRebaselineResult,
} from "./types";

export interface ProductNodeMeta {
  branchUrl?: string;
  repoUrl?: string;
  branch?: string;
  languages?: readonly EntryLanguageCode[];
}

export interface PreTranslateOutcome {
  updatedCount: number;
  dirtyCount: number;
  conflicts: EntryReviewApprovalResult["conflicts"];
  /** 冲突明细（词条 + 来源/自身翻译），用于预览页内联解决。 */
  conflictItems?: {
    productId: string;
    entryId: string;
    language: EntryLanguageCode;
    entryText: string;
    tag: string;
    comment: string;
    sourceTranslation: string;
    selfTranslation: string;
  }[];
  /** 冲突条件下「保留空白 + 来源=自身」的条数（预览「将保持空白」）。 */
  keptBlankCount?: number;
}

export interface PreTranslateRequest {
  productIds: readonly string[];
  entryIds: readonly string[];
  languages: readonly EntryLanguageCode[];
  config: PreTranslateConfig;
  strategy: PreTranslateStrategy;
  status: ReviewStatus;
  /** 预览模式：只计算写入与冲突，不落库（预览阶段不改变任何数据）。 */
  dryRun?: boolean;
}

export interface ImportRow {
  line: number;
  productId?: string;
  entryId?: string;
  entryText?: string;
  comment?: string;
  language?: EntryLanguageCode;
  translation?: string;
  raw: string;
}

export interface ImportPreviewRow extends ImportRow {
  kind: "update" | "unmatched" | "duplicate" | "invalid" | "blocked";
  reason?: string;
  candidates?: string[];
}

export interface ImportResult {
  appliedCount: number;
  failedRows: ImportPreviewRow[];
  dirtyByProduct: Record<string, number>;
}

export interface EntryBatchPatch {
  entryId: string;
  patch: EntryEditablePatch;
}

export interface IssueReportSyncResult {
  entryCount: number;
  issueEntryCount: number;
}

export interface EntriesPort {
  getProductTree(): Promise<ProductTreeNode[]>;
  getProductModules(productId: string): Promise<string[]>;
  queryEntries(params: EntryQueryParams): Promise<EntryPageResult>;
  /** 多产品合并查询（DP-12）：按产品顺序拼接，每行携带 productId 与 sourceProductPath。 */
  queryMergedEntries(
    productIds: readonly string[],
    filter: EntryQueryFilter,
    page: number,
    pageSize: number
  ): Promise<EntryPageResult>;
  /** 仅写翻译内容（INV-04 白名单：非 translations 字段一律忽略）。 */
  updateEntryPatch(
    productId: string,
    entryId: string,
    patch: EntryEditablePatch
  ): Promise<EntryRecord>;
  /** 批量写翻译内容：一次写入并对受影响产品统一重算一次问题项。 */
  updateEntryPatches(
    productId: string,
    updates: readonly EntryBatchPatch[]
  ): Promise<EntryRecord[]>;
  /** 读取产品 CI 问题项报告行（预留真实 Excel 解析接入点）。 */
  loadIssueReportRows(productId: string): Promise<readonly EntryIssueReportRow[]>;
  /** 解析 CI 报告行并写回产品全部词条的问题项属性。 */
  syncIssueReportToEntries(
    productId: string,
    rows?: readonly EntryIssueReportRow[]
  ): Promise<IssueReportSyncResult>;
  /** 独立写审核状态（不计 dirtyCount，不改快照）。 */
  updateReviewStatuses(
    productId: string,
    entryIds: readonly string[],
    language: EntryLanguageCode,
    status: ReviewStatus
  ): Promise<{ updatedCount: number; dirtyCount: number }>;
  preTranslate(request: PreTranslateRequest): Promise<PreTranslateOutcome>;
  reviewEntryTranslations(
    candidates: readonly EntryReviewCandidate[],
    status: ReviewStatus
  ): Promise<EntryReviewApprovalResult>;
  /** 术语库审核不通过回写（INV-15）：只改审核态。 */
  writebackReviewStatus(
    productId: string,
    entryId: string,
    language: EntryLanguageCode,
    status: ReviewStatus
  ): Promise<void>;
  ensureSnapshot(productId: string): Promise<EntryContentSnapshot>;
  getSnapshot(productId: string): Promise<EntryContentSnapshot | null>;
  /** 此前是否建过快照：true 且 getSnapshot 为 null ⇒ 快照丢失，进入缺快照门禁。 */
  hasSeenSnapshot?(productId: string): boolean;
  rebaselineSnapshot(productId: string): Promise<SnapshotRebaselineResult>;
  previewImport(rows: readonly ImportRow[]): Promise<ImportPreviewRow[]>;
  previewAutoImport(content: string, fileName?: string): Promise<AutoImportPreviewResult>;
  importTranslations(rows: readonly ImportPreviewRow[]): Promise<ImportResult>;

  // Issue #26: 产品树增改、Git 同步、极简二元冲突解决与历史版本比对
  createDirectoryNode(parentId: string, name: string): Promise<ProductTreeNode[]>;
  createProductNode(
    parentId: string,
    name: string,
    isGitBound: boolean,
    meta?: ProductNodeMeta
  ): Promise<{ tree: ProductTreeNode[]; createdProductId: string }>;
  editTreeNode(
    nodeId: string,
    patch: { name: string; isGitBound?: boolean } & ProductNodeMeta
  ): Promise<ProductTreeNode[]>;
  pullFromGit(productId: string): Promise<{ message: string; updatedCount: number }>;
  commitToGit(productId: string, message: string, author: string): Promise<CommitOption>;
  pushToGit(productId: string): Promise<{ message: string }>;
  syncWithGit(productId: string): Promise<{
    message: string;
    hasConflicts: boolean;
    conflictCount: number;
  }>;
  getGitSyncState(productId: string): Promise<ProductGitSyncState>;
  getConflictGroups(productId: string, moduleName?: string): Promise<ConflictFileGroup[]>;
  resolveConflictItem(
    productId: string,
    fileId: string,
    entryId: string,
    lang: string,
    resolution: Exclude<ConflictResolution, "unresolved">
  ): Promise<ConflictFileGroup[]>;
  resolveConflictFile(
    productId: string,
    fileId: string,
    resolution: Exclude<ConflictResolution, "unresolved">
  ): Promise<ConflictFileGroup[]>;
  resolveConflictItems(
    productId: string,
    targets: readonly { fileId: string; entryId: string; lang: string }[],
    resolution: Exclude<ConflictResolution, "unresolved">
  ): Promise<ConflictFileGroup[]>;
  pushHistoryDiff(
    productId: string,
    commitHash?: string,
    moduleName?: string
  ): Promise<{ message: string }>;
  getHistoryDiff(
    productId: string,
    commitHash?: string,
    moduleName?: string
  ): Promise<EntriesHistoryDiffResult>;
  getGitVersionDiff(
    productId: string,
    baseCommitHash?: string,
    targetCommitHash?: string,
    moduleName?: string
  ): Promise<GitVersionDiffResult>;
  getPendingCommitChanges(productId: string): Promise<PendingCommitValidationResult>;

  // Issue #3 追评重构：轻量 Mock 持久化聚合态
  getProductAggregation(productId: string): Promise<ProductAggregationState | null>;
  setProductAggregation(productId: string, aggregated: boolean): Promise<ProductAggregationState>;
}

export interface PendingCommitChangeItem {
  entryId: string;
  entry: string;
  comment: string;
  entrySource: string;
  language: EntryLanguageCode;
  beforeValue: string;
  afterValue: string;
  issueLabels: string[];
}

export interface PendingCommitValidationResult {
  productId: string;
  isGitBound: boolean;
  hasChanges: boolean;
  changes: PendingCommitChangeItem[];
  blockingErrorCount: number;
  summaryMessage: string;
}

export interface GitVersionDiffItem {
  id: string;
  entryId: string;
  key: string;
  entry: string;
  tag: string;
  comment: string;
  entrySource: string;
  language: EntryLanguageCode;
  lang: string;
  changeType: "added" | "modified" | "deleted";
  baseVersionTranslation: string;
  targetVersionTranslation: string;
}

export interface GitVersionDiffResult {
  productId: string;
  productName: string;
  isGitBound: boolean;
  branch: string;
  commits: CommitOption[];
  baseCommit: CommitOption | null;
  targetCommit: CommitOption | null;
  items: GitVersionDiffItem[];
}

export interface ProductGitSyncState {
  isGitBound: boolean;
  aheadCount: number;
  behindCount: number;
  conflictCount: number;
  modifiedCount: number;
}

export interface EntriesHistoryDiffItem {
  id: string;
  entryId: string;
  key: string;
  moduleName: string;
  sourceText: string;
  /** 语种中文标签（用于导出与兼容展示）。 */
  language: string;
  /** 短语种码（与冲突视图字段对齐，如 en/ru）。 */
  lang?: string;
  tag?: string;
  comment?: string;
  entrySource?: string;
  changeType: "added" | "modified" | "deleted";
  baseTranslation: string;
  currentTranslation: string;
  /** 该历史差异对应冲突记录（仅未解决冲突在历史视图显示「冲突」）。 */
  isConflict?: boolean;
  resolution?: ConflictResolution;
}

export interface EntriesHistoryDiffResult {
  productId: string;
  productName: string;
  isGitBound: boolean;
  branch: string;
  commits: CommitOption[];
  selectedCommit: CommitOption | null;
  items: EntriesHistoryDiffItem[];
  /** 当前范围未解决冲突数（历史视图只读反映冲突解决状态）。 */
  unresolvedConflictCount: number;
  /** 当前产品已提交未推送数量（用于历史视图「推送」按钮显隐）。 */
  aheadCount: number;
}
