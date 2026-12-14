import type {
  EntryEditablePatch,
  EntryPageResult,
  EntryQueryParams,
  EntryRecord,
  ProductTreeNode,
} from "./types";

export interface EntriesPort {
  getProductTree(): Promise<ProductTreeNode[]>;
  queryEntries(params: EntryQueryParams): Promise<EntryPageResult>;
  updateEntryPatch(
    productId: string,
    entryId: string,
    patch: EntryEditablePatch
  ): Promise<EntryRecord>;
  markProductDirty(productId: string, entryIds: string[]): Promise<{ dirtyCount: number }>;
  commitProductChanges(
    productId: string,
    message?: string
  ): Promise<{ committedCount: number; commitHash: string }>;
}
