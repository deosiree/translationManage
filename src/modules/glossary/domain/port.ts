import type {
  EntryReviewApprovalResult,
  EntryReviewCandidate,
} from "@/shared/contracts/entryReview";
import type { CrossPageSelection } from "@/shared/selection/crossPageSelection";
import type {
  AcceptClusterCandidatePayload,
  ClusterDiscoveryState,
  CreateTokenTermPayload,
  EntryConflictFilter,
  EntryConflictPageResult,
  EntryConflictQueryParams,
  EntryTermFilter,
  EntryTermQueryParams,
  EntryTermRecord,
  GlossaryOverviewStats,
  GlossaryProductOption,
  PagedResult,
  QaActionResult,
  QaScopeNode,
  SimilarTermQueryParams,
  SimilarTermResult,
  TermRelationRecord,
  TokenConflictFilter,
  TokenConflictPageResult,
  TokenConflictQueryParams,
  TokenTermFilter,
  TokenTermQueryParams,
  TokenTermRecord,
  UpdateTokenTermPayload,
} from "./types";

export interface GlossaryScopeContext {
  userDepartment: string;
  canSwitchScope: boolean;
}

export interface GlossaryPort {
  getOverviewStats(scopeCtx: GlossaryScopeContext): Promise<GlossaryOverviewStats>;
  listProductOptions(): Promise<GlossaryProductOption[]>;
  getQaScopeTree(): Promise<QaScopeNode[]>;
  querySimilarEntryTerms(
    params: SimilarTermQueryParams,
    scope: GlossaryScopeContext
  ): Promise<SimilarTermResult<EntryTermRecord>[]>;
  querySimilarTokenTerms(
    params: SimilarTermQueryParams,
    scope: GlossaryScopeContext
  ): Promise<SimilarTermResult<TokenTermRecord>[]>;
  approveEntryTranslations(candidates: EntryReviewCandidate[]): Promise<EntryReviewApprovalResult>;

  // ① 词条 · 术语沉淀
  queryEntryTerms(params: EntryTermQueryParams): Promise<PagedResult<EntryTermRecord>>;
  updateEntryTermTranslate(id: string, translate: string): Promise<EntryTermRecord>;
  deleteEntryTerms(
    selection: CrossPageSelection,
    filter: EntryTermFilter,
    scopeCtx: GlossaryScopeContext
  ): Promise<{ deletedCount: number }>;
  listTermRelations(termId: string, kind: "entry" | "token"): Promise<TermRelationRecord[]>;
  // ② 词条 · 术语质检
  queryEntryConflicts(params: EntryConflictQueryParams): Promise<EntryConflictPageResult>;
  alignEntryConflictsToStandard(
    selection: CrossPageSelection,
    filter: EntryConflictFilter
  ): Promise<QaActionResult>;
  updateStandardFromEntryConflicts(
    selection: CrossPageSelection,
    filter: EntryConflictFilter
  ): Promise<QaActionResult>;
  rejectEntryConflicts(
    selection: CrossPageSelection,
    filter: EntryConflictFilter
  ): Promise<QaActionResult>;
  exemptEntryConflicts(
    selection: CrossPageSelection,
    filter: EntryConflictFilter,
    exempt: boolean
  ): Promise<QaActionResult>;
  tweakEntryConflict(conflictId: string, unifiedTranslate: string): Promise<QaActionResult>;

  // ③ 词元 · 术语沉淀
  queryTokenTerms(params: TokenTermQueryParams): Promise<PagedResult<TokenTermRecord>>;
  createTokenTerm(payload: CreateTokenTermPayload): Promise<TokenTermRecord>;
  updateTokenTerm(id: string, patch: UpdateTokenTermPayload): Promise<TokenTermRecord>;
  deleteTokenTerms(
    selection: CrossPageSelection,
    filter: TokenTermFilter,
    scopeCtx: GlossaryScopeContext
  ): Promise<{ deletedCount: number }>;
  getClusterDiscoveryState(): Promise<ClusterDiscoveryState>;
  runClusterDiscovery(
    scopeProductIds: string[],
    minFrequency: number
  ): Promise<ClusterDiscoveryState>;
  acceptClusterCandidate(payload: AcceptClusterCandidatePayload): Promise<TokenTermRecord>;
  ignoreClusterCandidate(candidateId: string): Promise<void>;

  // ④ 词元 · 术语质检
  queryTokenConflicts(params: TokenConflictQueryParams): Promise<TokenConflictPageResult>;
  calibrateTokenConflicts(
    selection: CrossPageSelection,
    filter: TokenConflictFilter
  ): Promise<QaActionResult>;
  acceptTokenVariants(
    selection: CrossPageSelection,
    filter: TokenConflictFilter
  ): Promise<QaActionResult>;
  rejectTokenConflicts(
    selection: CrossPageSelection,
    filter: TokenConflictFilter
  ): Promise<QaActionResult>;
  exemptTokenConflicts(
    selection: CrossPageSelection,
    filter: TokenConflictFilter,
    exempt: boolean
  ): Promise<QaActionResult>;
}
