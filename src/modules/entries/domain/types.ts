export type ProductTreeNodeKind = "company" | "department" | "classify" | "product" | "module";

export interface ProductTreeNode {
  id: string;
  name: string;
  kind: ProductTreeNodeKind;
  path: string;
  entryCount: number;
  moduleName?: string;
  children?: readonly ProductTreeNode[];
}

import type { EntryReviewLanguage } from "@/shared/contracts/entryReview";

export type EntryLanguageCode = EntryReviewLanguage;

export type EntryStatus = "active" | "disabled";

export type TranslateStatus =
  "translated" | "untranslated" | "pending_review" | "approved" | "rejected";

export interface EntryRecord {
  id: string;
  productId: string;
  key: string;
  entry: string;
  entryStatus: EntryStatus;
  translateStatus: TranslateStatus;
  tag: string;
  entrySource: string;
  diFileName: string;
  comment: string;
  maxByte: number;
  updater: string;
  updatedAt: string;
  translations: Record<EntryLanguageCode, string>;
  isDirty?: boolean;
}

export interface EntryEditablePatch {
  comment?: string;
  tag?: string;
  translateStatus?: TranslateStatus;
  translations?: Partial<Record<EntryLanguageCode, string>>;
}

export interface EntryQueryFilter {
  includeIds?: readonly string[];
  entry?: string;
  language?: EntryLanguageCode | "";
  translateStatus?: TranslateStatus | "";
  translate?: string;
  entryStatus?: EntryStatus | "";
  tag?: string;
  entrySource?: string;
  maxByteLimit?: number | null;
  comment?: string;
  diFileName?: string;
  moduleNames?: readonly string[];
  updater?: string;
  exactMatch?: boolean;
}

export interface EntryQueryParams {
  productId: string;
  filter: EntryQueryFilter;
  page: number;
  pageSize: number;
}

export interface EntryPageResult {
  items: EntryRecord[];
  total: number;
  page: number;
  pageSize: number;
  dirtyCount: number;
}

export type PreTranslateTabId = "glossary" | "file_update" | "aggregate_backfill";

export type ActionScope =
  | { kind: "single"; entryId: string; entryText: string }
  | { kind: "selection"; count: number; mode: "include" | "exclude" }
  | { kind: "filtered_all"; count: number };
