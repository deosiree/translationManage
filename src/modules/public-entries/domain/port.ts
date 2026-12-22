import type {
  CreatePublicEntryPayload,
  PublicEntryFilter,
  PublicEntryImportPlan,
  PublicEntryImportResult,
  PublicEntryPageResult,
  PublicEntryQueryParams,
  PublicEntryRecord,
  UpdatePublicEntryPayload,
} from "./types";

export interface PublicEntriesExportRequest {
  selectedIds?: readonly string[];
  filter: PublicEntryFilter;
}

export interface PublicEntriesPort {
  queryEntries(params: PublicEntryQueryParams): Promise<PublicEntryPageResult>;
  createEntry(payload: CreatePublicEntryPayload): Promise<PublicEntryRecord>;
  updateEntry(id: string, patch: UpdatePublicEntryPayload): Promise<PublicEntryRecord>;
  deleteEntries(ids: readonly string[]): Promise<{ deletedCount: number }>;
  exportEntriesCsvBytes(request: PublicEntriesExportRequest): Promise<Uint8Array>;
  previewImportFromBytes(bytes: Uint8Array, fileName: string): Promise<PublicEntryImportPlan>;
  applyImportPlan(plan: PublicEntryImportPlan, updater: string): Promise<PublicEntryImportResult>;
  buildTemplateCsvBytes(): Uint8Array;
}
