import type { PublicEntryLanguageCode, PublicEntryStatus } from "./types";

export interface PublicEntryLanguageOption {
  code: PublicEntryLanguageCode;
  label: string;
  shortLabel: string;
}

export const PUBLIC_ENTRY_LANGUAGES: readonly PublicEntryLanguageOption[] = [
  { code: "english", label: "英文", shortLabel: "en" },
  { code: "russian", label: "俄文", shortLabel: "ru" },
  { code: "spanish", label: "西文", shortLabel: "es" },
  { code: "french", label: "法文", shortLabel: "fr" },
  { code: "chinese", label: "中文", shortLabel: "zh" },
];

export const PUBLIC_ENTRY_STATUS_OPTIONS: readonly {
  value: PublicEntryStatus;
  label: string;
}[] = [
  { value: "active", label: "正常" },
  { value: "disabled", label: "禁用" },
];

export const PUBLIC_ENTRY_COMPLETENESS_OPTIONS: readonly {
  value: "complete" | "missing";
  label: string;
}[] = [
  { value: "complete", label: "完整" },
  { value: "missing", label: "缺失" },
];

export type PublicEntryFilterConditionKey =
  | "entry"
  | "language"
  | "completeness"
  | "translate"
  | "comment"
  | "entryStatus"
  | "tag"
  | "entrySource"
  | "maxByteLimit"
  | "diFileName"
  | "updater";

export interface PublicEntryFilterConditionDef {
  key: PublicEntryFilterConditionKey;
  label: string;
  defaultVisible: boolean;
}

export const PUBLIC_ENTRY_FILTER_CONDITION_DEFS: readonly PublicEntryFilterConditionDef[] = [
  { key: "entry", label: "词条", defaultVisible: true },
  { key: "language", label: "翻译语种", defaultVisible: true },
  { key: "completeness", label: "完整度", defaultVisible: true },
  { key: "translate", label: "翻译结果", defaultVisible: true },
  { key: "comment", label: "Comment", defaultVisible: false },
  { key: "entryStatus", label: "词条状态", defaultVisible: false },
  { key: "tag", label: "tag", defaultVisible: false },
  { key: "entrySource", label: "词条来源", defaultVisible: false },
  { key: "maxByteLimit", label: "字节限制", defaultVisible: false },
  { key: "diFileName", label: "辞典名称", defaultVisible: false },
  { key: "updater", label: "修改人", defaultVisible: false },
];

export const DEFAULT_PUBLIC_ENTRY_FILTER_KEYS: readonly PublicEntryFilterConditionKey[] =
  PUBLIC_ENTRY_FILTER_CONDITION_DEFS.filter((def) => def.defaultVisible).map((def) => def.key);

export type PublicEntryColumnKey =
  | "index"
  | "comment"
  | "entry"
  | PublicEntryLanguageCode
  | "entryStatus"
  | "tag"
  | "entrySource"
  | "diFileName"
  | "maxByte"
  | "updater"
  | "updatedAt";

export interface PublicEntryTableColumnDef {
  key: PublicEntryColumnKey;
  label: string;
  defaultVisible: boolean;
  required?: boolean;
}

export const PUBLIC_ENTRY_TABLE_COLUMN_DEFS: readonly PublicEntryTableColumnDef[] = [
  { key: "index", label: "序号", defaultVisible: true, required: true },
  { key: "comment", label: "Comment", defaultVisible: true },
  { key: "entry", label: "词条", defaultVisible: true, required: true },
  { key: "english", label: "英文翻译", defaultVisible: true },
  { key: "russian", label: "俄文翻译", defaultVisible: true },
  { key: "spanish", label: "西文翻译", defaultVisible: true },
  { key: "french", label: "法文翻译", defaultVisible: true },
  { key: "chinese", label: "中文翻译", defaultVisible: true },
  { key: "entryStatus", label: "词条状态", defaultVisible: false },
  { key: "tag", label: "tag", defaultVisible: false },
  { key: "entrySource", label: "词条来源", defaultVisible: false },
  { key: "diFileName", label: "辞典名称", defaultVisible: false },
  { key: "maxByte", label: "字节限制", defaultVisible: false },
  { key: "updater", label: "修改人", defaultVisible: false },
  { key: "updatedAt", label: "修改时间", defaultVisible: false },
];

export const DEFAULT_PUBLIC_ENTRY_COLUMN_KEYS: readonly PublicEntryColumnKey[] =
  PUBLIC_ENTRY_TABLE_COLUMN_DEFS.filter((def) => def.defaultVisible || def.required).map(
    (def) => def.key
  );

export const PUBLIC_ENTRY_CSV_HEADERS = [
  "词条",
  "Comment",
  "英文翻译",
  "俄文翻译",
  "西文翻译",
  "法文翻译",
  "中文翻译",
  "tag",
  "词条来源",
  "辞典名称",
  "字节限制",
  "词条状态",
] as const;

export const DEFAULT_PUBLIC_ENTRY_MAX_BYTE = 128;

export const PUBLIC_ENTRY_STATUS_LABELS: Record<PublicEntryStatus, string> = {
  active: "正常",
  disabled: "禁用",
};
