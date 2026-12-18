import type { GlossaryLanguageKey } from "@/shared/contracts/glossary";

export type GlossaryViewMode =
  "overview" | "entry-sediment" | "entry-qa" | "token-sediment" | "token-qa";

export type GlossaryQaTab = "conflicts" | "similarity" | "orphan";
export type SedimentQueryMode = "exact" | "similar";

export type GlossaryLanguage = GlossaryLanguageKey;
export type GlossaryQaLanguage = "english" | "russian" | "spanish" | "french";

export type GlossaryScope =
  | "通用平台部"
  | "测试部"
  | "监控系统部"
  | "装置开发部"
  | "人工智能部"
  | "柔性输电系统部"
  | "公共库";

export type GlossaryScopeFilter = GlossaryScope | "";

export interface GlossaryProductOption {
  id: string;
  name: string;
  path: string;
  entryCount: number;
}

export interface PagedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Standard entry-level glossary term (always approved; no translateStatus field). */
export interface EntryTermRecord {
  id: string;
  term: string;
  translate: string;
  language: GlossaryLanguage;
  visibleScope: GlossaryScope;
  reviewer: string;
  referenceCount: number;
  /** 部门内所有产品（含归档）引用数合计；0 表示部门空挂。 */
  deptReferenceCount?: number;
  comment: string;
  updatedAt: string;
}

export interface EntryTermFilter {
  keyword?: string;
  comment?: string;
  language?: GlossaryLanguage | "";
  visibleScope?: GlossaryScopeFilter;
}

export interface EntryTermQueryParams {
  filter: EntryTermFilter;
  page: number;
  pageSize: number;
  userDepartment: string;
  canSwitchScope: boolean;
}

export interface SimilarTermQueryParams {
  keyword: string;
  /** 查询语种范围；空字符串表示全部语种。 */
  language: GlossaryLanguage | "";
  threshold: number;
  comment?: string;
  visibleScope?: GlossaryScopeFilter;
  modules?: string[];
  /** 对比字段：词条原文、Comment，或指定语种的翻译文本。 */
  field?: SimilarTermQueryField;
}

export interface SimilarTermResult<T> {
  term: T;
  similarity: number;
}

/** 6-column read-only relation record linking a term/token to product entries. */
export interface TermRelationRecord {
  id: string;
  productName: string;
  category: string;
  entry: string;
  entryStatus: "启用" | "停用";
  translate: string;
  source: string;
  dictionaryName: string;
  version: string;
  tag: string;
  creator: string;
  createdAt: string;
}

export interface EntryConflictItem {
  id: string;
  productId: string;
  productName: string;
  entryId: string;
  term: string;
  comment: string;
  source: string;
  language: GlossaryQaLanguage;
  productTranslate: string;
  standardTermId: string;
  standardTranslate: string;
  referenceCount: number;
  translateStatus: "pending_review" | "rejected";
  exempt: boolean;
  exemptReason?: string;
  module?: string;
  tag?: string;
  dictionaryName?: string;
  version?: string;
  updater?: string;
  updatedAt?: string;
}

export interface ConflictGroupMeta {
  groupKey: string;
  groupIndex: number;
  groupSize: number;
}

export type GroupedEntryConflictItem = EntryConflictItem & ConflictGroupMeta;

export interface EntryConflictFilter {
  productId: string;
  productIds?: string[];
  language: GlossaryQaLanguage;
  keyword?: string;
  view: "pending" | "exempt";
  translateStatusFilter?: "" | "pending_review" | "rejected";
  moduleIds?: string[];
  selectedIds?: string[];
  excludedIds?: string[];
}

export interface EntryConflictQueryParams {
  filter: EntryConflictFilter;
  page: number;
  pageSize: number;
}

export interface EntryConflictPageResult extends PagedResult<GroupedEntryConflictItem> {
  groupTotal: number;
  pendingCount: number;
  exemptCount: number;
  weeklyAutoResolvedCount: number;
  syncedToEntriesCount: number;
}

export interface TokenTermRecord {
  id: string;
  token: string;
  standardTranslate: string;
  forbiddenTranslates: string[];
  allowedVariants: string[];
  language: GlossaryLanguage;
  domain: string;
  comment: string;
  visibleScope: GlossaryScope;
  referenceCount: number;
  deptReferenceCount?: number;
  updatedAt: string;
}

export interface TokenTermFilter {
  keyword?: string;
  comment?: string;
  language?: GlossaryLanguage | "";
  modules?: string[];
  visibleScope?: GlossaryScopeFilter;
}

export interface TokenTermQueryParams {
  filter: TokenTermFilter;
  page: number;
  pageSize: number;
  userDepartment: string;
  canSwitchScope: boolean;
}

export interface CreateTokenTermPayload {
  token: string;
  standardTranslate: string;
  forbiddenTranslates: string[];
  language: GlossaryLanguage;
  domain: string;
  comment?: string;
  visibleScope: GlossaryScope;
}

export interface UpdateTokenTermPayload {
  standardTranslate?: string;
  forbiddenTranslates?: string[];
  domain?: string;
}

export interface ClusterLanguageCandidate {
  translate: string;
  count: number;
}

export interface ClusterCandidateItem {
  id: string;
  token: string;
  productCount: number;
  occurrenceCount: number;
  examples: string[];
  similarExistingToken?: {
    id: string;
    token: string;
    standardTranslate: string;
  };
  languageOptions: Record<GlossaryQaLanguage, ClusterLanguageCandidate[]>;
  status: "pending" | "accepted" | "ignored";
}

export interface ClusterSnapshotMeta {
  lastRunAt: string;
  scannedProductCount: number;
  scannedEntryCount: number;
  pendingCandidateCount: number;
  runCount: number;
}

export interface ClusterDiscoveryState {
  snapshot: ClusterSnapshotMeta;
  candidates: ClusterCandidateItem[];
}

export interface AcceptClusterCandidatePayload {
  candidateId: string;
  entityResolution: "new_token" | "merge_synonym";
  selectedTranslates: Record<GlossaryQaLanguage, string>;
  addRejectedToForbidden: boolean;
  visibleScope: GlossaryScope;
  domain: string;
}

export interface TokenConflictItem {
  id: string;
  productId: string;
  productName: string;
  entryId: string;
  tokenId: string;
  token: string;
  standardTranslate: string;
  forbiddenWord: string;
  term: string;
  comment: string;
  source: string;
  language: GlossaryQaLanguage;
  productTranslate: string;
  previewTranslate: string;
  translateStatus: "pending_review" | "rejected";
  exempt: boolean;
}

export type GroupedTokenConflictItem = TokenConflictItem & ConflictGroupMeta;

export interface TokenClusterBucket {
  tokenId: string;
  token: string;
  standardTranslate: string;
  count: number;
}

export interface TokenConflictFilter {
  productId: string;
  productIds?: string[];
  language: GlossaryQaLanguage;
  tokenId?: string;
  keyword?: string;
  view: "pending" | "exempt";
  moduleIds?: string[];
  selectedIds?: string[];
  excludedIds?: string[];
}

export interface QaScopeNode {
  id: string;
  name: string;
  kind: "company" | "department" | "product" | "module";
  children?: QaScopeNode[];
}

export interface TokenConflictQueryParams {
  filter: TokenConflictFilter;
  page: number;
  pageSize: number;
}

export interface TokenConflictPageResult extends PagedResult<GroupedTokenConflictItem> {
  groupTotal: number;
  pendingCount: number;
  exemptCount: number;
  buckets: TokenClusterBucket[];
  weeklyAutoResolvedCount: number;
  syncedToEntriesCount: number;
}

export interface GlossaryOverviewStats {
  entryTermCount: number;
  entryConflictPendingCount: number;
  tokenTermCount: number;
  clusterPendingCount: number;
  tokenConflictPendingCount: number;
  weeklyAutoResolvedCount: number;
  syncedToEntriesTotal: number;
}

export interface QaActionResult {
  affectedCount: number;
  syncedToEntriesCount?: number;
  productId?: string;
}

// ── v0.3: 相似检查 / 空挂清理 / 销警多产品树与归档 ─────────────────────────

export type SimilarityScene = "glossary.search_recommend" | "glossary.cluster_qc";
export type SimilarityObjectKind = "entry" | "token";
/** 词条原文、Comment，或某一目标语种的翻译文本。 */
export type SimilarityField = "term" | GlossaryLanguage;
export type SimilarTermQueryField = "term" | "comment" | GlossaryLanguage;
export type SimilaritySignalType = "same_entity" | "ambiguous" | "unrelated";
export type SimilarityDisposition = "merge" | "distinguish" | "ignore";

export interface SimilarityCandidate {
  id: string;
  sourceId: string;
  sourceText: string;
  sourceTranslate: string;
  candidateId: string;
  candidateText: string;
  candidateTranslate: string;
  language: GlossaryLanguage;
  termSimilarity: number;
  translateSimilarity: number;
  signalType: SimilaritySignalType;
  status: "pending" | SimilarityDisposition;
}

export interface SimilarityQueryParams {
  scene: SimilarityScene;
  /** 对象：词条 or 词元。 */
  objectKind: SimilarityObjectKind;
  /** 对比字段：词条原文，或某个目标语种的翻译。 */
  field: SimilarityField;
  keyword?: string;
  threshold?: number;
  topK?: number;
}

export type OrphanSuggestion = "delete_suggested" | "keep_suggested";
export type OrphanDisposition = "keep" | "release" | "delete";

export interface OrphanThresholds {
  ratio: number;
}

export interface OrphanTermRecord {
  id: string;
  term: string;
  translate: string;
  comment: string;
  language: GlossaryLanguage;
  visibleScope: GlossaryScope;
  referenceCount: number;
  clusterId: string;
  clusterTotal: number;
  orphanCount: number;
  orphanRatio: number;
  suggestion: OrphanSuggestion;
  status: "pending" | OrphanDisposition;
  similarTerms: Array<{ id: string; term: string; translate: string; similarity: number }>;
}

export interface OrphanCleanupState {
  items: OrphanTermRecord[];
  thresholds: OrphanThresholds;
}

// ── v0.5 全库聚类（相似检查 / 空挂清理共用的单一事实源）────────────────────

export interface SimilarityClusterMember {
  id: string;
  text: string;
  translate: string;
  language: GlossaryLanguage;
  comment: string;
  referenceCount: number;
}

export interface SimilarityCluster {
  id: string;
  language: GlossaryLanguage;
  languages: GlossaryLanguage[];
  members: SimilarityClusterMember[];
  signalType: SimilaritySignalType;
  orphanCount: number;
  totalCount: number;
  orphanRatio: number;
  suggestion: OrphanSuggestion | null;
  status: "pending" | SimilarityDisposition;
  /** IDs of members matching the latest result filter; full cluster membership is preserved. */
  matchedMemberIds?: string[];
  matchedMemberCount?: number;
}

export interface TermClusterQueryParams {
  objectKind: SimilarityObjectKind;
  /** Filters the already built clusters; it never changes cluster membership. */
  filter: {
    keyword?: string;
    term?: string;
    translate?: string;
  };
  /** Includes singleton clusters for orphan detail views; normal cluster lists omit them. */
  includeSingletons?: boolean;
}

export interface ArchivedProductInfo {
  id: string;
  name: string;
  path: string;
}
