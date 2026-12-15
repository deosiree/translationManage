import type {
  EntryReviewApprovalResult,
  EntryReviewCandidate,
} from "@/shared/contracts/entryReview";
import type {
  EntryEditablePatch,
  EntryLanguageCode,
  EntryPageResult,
  EntryQueryParams,
  EntryRecord,
  ProductTreeNode,
  TranslateStatus,
} from "./types";

export interface EntriesPort {
  getProductTree(): Promise<ProductTreeNode[]>;
  getProductModules(productId: string): Promise<string[]>;
  queryEntries(params: EntryQueryParams): Promise<EntryPageResult>;
  updateEntryPatch(
    productId: string,
    entryId: string,
    patch: EntryEditablePatch
  ): Promise<EntryRecord>;
  markProductDirty(productId: string, entryIds: string[]): Promise<{ dirtyCount: number }>;
  preTranslateEntries(
    productId: string,
    entryIds: string[],
    languages: readonly EntryLanguageCode[],
    status: TranslateStatus
  ): Promise<{
    updatedCount: number;
    dirtyCount: number;
    conflicts: EntryReviewApprovalResult["conflicts"];
  }>;
  reviewEntryTranslations(
    candidates: readonly EntryReviewCandidate[],
    status: TranslateStatus
  ): Promise<EntryReviewApprovalResult>;
  commitProductChanges(
    productId: string,
    message?: string
  ): Promise<{ committedCount: number; commitHash: string }>;
}
