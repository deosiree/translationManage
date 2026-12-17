import type {
  EntryReviewApprovalResult,
  EntryReviewCandidate,
} from "@/shared/contracts/entryReview";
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
  importTranslations(rows: readonly ImportPreviewRow[]): Promise<ImportResult>;
}
