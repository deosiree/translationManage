import type { EntryReviewLanguage } from "@/shared/contracts/entryReview";
import type { TextSearchOptions } from "@/shared/utils/textPatternMatch";

export type PublicEntryLanguageCode = EntryReviewLanguage;

export type PublicEntryStatus = "active" | "disabled";

export interface PublicEntryRecord {
  id: string;
  entry: string;
  comment: string;
  translations: Record<PublicEntryLanguageCode, string>;
  entryStatus: PublicEntryStatus;
  tag: string;
  entrySource: string;
  diFileName: string;
  maxByte: number;
  updater: string;
  updatedAt: string;
}

export interface CreatePublicEntryPayload {
  entry: string;
  comment?: string;
  translations: Partial<Record<PublicEntryLanguageCode, string>>;
  entryStatus?: PublicEntryStatus;
  tag?: string;
  entrySource?: string;
  diFileName?: string;
  maxByte?: number;
  updater?: string;
}

export interface UpdatePublicEntryPayload {
  entry?: string;
  comment?: string;
  translations?: Partial<Record<PublicEntryLanguageCode, string>>;
  entryStatus?: PublicEntryStatus;
  tag?: string;
  entrySource?: string;
  diFileName?: string;
  maxByte?: number;
  updater?: string;
}

export type PublicEntryTextFilterField =
  "entry" | "comment" | "translate" | "tag" | "entrySource" | "diFileName" | "updater";

export interface PublicEntryFilter {
  entry?: string;
  comment?: string;
  languages?: readonly PublicEntryLanguageCode[];
  completenessList?: readonly ("complete" | "missing")[];
  translate?: string;
  entryStatuses?: readonly PublicEntryStatus[];
  tag?: string;
  entrySource?: string;
  diFileName?: string;
  maxByteLimit?: number | null;
  updater?: string;
  fieldSearchOptions?: Partial<Record<PublicEntryTextFilterField, TextSearchOptions>>;
}

export interface PublicEntryQueryParams {
  filter: PublicEntryFilter;
  page: number;
  pageSize: number;
}

export interface PublicEntryPageResult {
  items: PublicEntryRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export type PublicEntryImportAction = "new" | "update" | "invalid";

export interface PublicEntryImportPreviewItem {
  rowNumber: number;
  entry: string;
  comment: string;
  translations: Record<PublicEntryLanguageCode, string>;
  tag: string;
  entrySource: string;
  diFileName: string;
  maxByte?: number;
  entryStatus?: PublicEntryStatus;
  action: PublicEntryImportAction;
  existingId?: string;
  errorMessage?: string;
}

export interface PublicEntryImportPlan {
  fileName: string;
  fileError: string | null;
  totalRows: number;
  validCount: number;
  newCount: number;
  updateCount: number;
  invalidCount: number;
  items: PublicEntryImportPreviewItem[];
}

export interface PublicEntryImportResult {
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
}
