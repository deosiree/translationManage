import type { EntryLanguageCode, EntryStatus, TranslateStatus } from "./types";

export interface LanguageOption {
  code: EntryLanguageCode;
  label: string;
  shortLabel: string;
}

export const ENTRY_LANGUAGES: readonly LanguageOption[] = [
  { code: "english", label: "英文", shortLabel: "英" },
  { code: "russian", label: "俄文", shortLabel: "俄" },
  { code: "spanish", label: "西文", shortLabel: "西" },
  { code: "french", label: "法文", shortLabel: "法" },
  { code: "chinese", label: "中文", shortLabel: "中" },
];

export const TRANSLATE_STATUS_OPTIONS: readonly { value: TranslateStatus; label: string }[] = [
  { value: "translated", label: "已翻译" },
  { value: "untranslated", label: "未翻译" },
  { value: "pending_review", label: "待审核" },
  { value: "approved", label: "审核通过" },
  { value: "rejected", label: "审核不通过" },
];

export const ENTRY_STATUS_OPTIONS: readonly { value: EntryStatus; label: string }[] = [
  { value: "active", label: "正常" },
  { value: "disabled", label: "禁用" },
];

export type FilterConditionKey =
  | "entry"
  | "language"
  | "translateStatus"
  | "translate"
  | "entryStatus"
  | "tag"
  | "entrySource"
  | "maxByteLimit"
  | "comment"
  | "diFileName"
  | "updater";

export interface FilterConditionDef {
  key: FilterConditionKey;
  label: string;
  defaultVisible: boolean;
}

export const FILTER_CONDITION_DEFS: readonly FilterConditionDef[] = [
  { key: "entry", label: "词条", defaultVisible: true },
  { key: "language", label: "翻译语种", defaultVisible: true },
  { key: "translateStatus", label: "翻译状态", defaultVisible: true },
  { key: "translate", label: "翻译结果", defaultVisible: true },
  { key: "entryStatus", label: "词条状态", defaultVisible: true },
  { key: "tag", label: "tag", defaultVisible: false },
  { key: "entrySource", label: "词条来源", defaultVisible: false },
  { key: "maxByteLimit", label: "字节限制", defaultVisible: false },
  { key: "comment", label: "Comment", defaultVisible: false },
  { key: "diFileName", label: "辞典名称", defaultVisible: false },
  { key: "updater", label: "修改人", defaultVisible: false },
];

export type EntryColumnKey =
  | "index"
  | "entry"
  | "comment"
  | "english"
  | "russian"
  | "spanish"
  | "french"
  | "chinese"
  | "translateStatus"
  | "tag"
  | "entrySource"
  | "diFileName"
  | "updater"
  | "updatedAt";

export interface TableColumnDef {
  key: EntryColumnKey;
  label: string;
  defaultVisible: boolean;
  required?: boolean;
}

export const TABLE_COLUMN_DEFS: readonly TableColumnDef[] = [
  { key: "index", label: "序号", defaultVisible: true, required: true },
  { key: "entry", label: "词条", defaultVisible: true, required: true },
  { key: "comment", label: "Comment", defaultVisible: true },
  { key: "english", label: "英文翻译", defaultVisible: true },
  { key: "russian", label: "俄文翻译", defaultVisible: true },
  { key: "spanish", label: "西文翻译", defaultVisible: true },
  { key: "french", label: "法文翻译", defaultVisible: true },
  { key: "chinese", label: "中文翻译", defaultVisible: true },
  { key: "translateStatus", label: "翻译状态", defaultVisible: true },
  { key: "tag", label: "tag", defaultVisible: false },
  { key: "entrySource", label: "词条来源", defaultVisible: false },
  { key: "diFileName", label: "辞典名称", defaultVisible: false },
  { key: "updater", label: "修改人", defaultVisible: false },
  { key: "updatedAt", label: "修改时间", defaultVisible: false },
];

export const DEFAULT_VISIBLE_FILTER_KEYS: readonly FilterConditionKey[] =
  FILTER_CONDITION_DEFS.filter((d) => d.defaultVisible).map((d) => d.key);

export const DEFAULT_VISIBLE_COLUMN_KEYS: readonly EntryColumnKey[] = TABLE_COLUMN_DEFS.filter(
  (d) => d.defaultVisible || d.required
).map((d) => d.key);
