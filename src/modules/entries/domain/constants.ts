import type {
  AggregateFieldOption,
  EntryDiffStatus,
  EntryDiffStatusFilterValue,
  EntryIssueRuleFilterValue,
  EntryLanguageCode,
  EntryStatus,
  MachineTranslateEngine,
  PreTranslateFileTabId,
  PreTranslateSourceId,
  ReviewStatus,
  TranslateStatus,
} from "./types";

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

/** 每语种审核状态（三态）。 */
export const REVIEW_STATUS_OPTIONS: readonly { value: ReviewStatus; label: string }[] = [
  { value: "pending_review", label: "待审核" },
  { value: "approved", label: "审核通过" },
  { value: "rejected", label: "审核不通过" },
];

/** 每语种 Git 差异状态（4 个互斥原子态）。 */
export const DIFF_STATUS_OPTIONS: readonly { value: EntryDiffStatus; label: string }[] = [
  { value: "synced", label: "已同步" },
  { value: "committed", label: "已提交" },
  { value: "modified", label: "修改待提交" },
  { value: "conflict", label: "有冲突" },
];

/** 差异状态查询选项：4 原子态 + 全部 + 未同步的所有状态。 */
export const DIFF_STATUS_FILTER_OPTIONS: readonly {
  value: EntryDiffStatusFilterValue;
  label: string;
}[] = [
  ...DIFF_STATUS_OPTIONS,
  { value: "all", label: "全部" },
  { value: "unsynced", label: "未同步的所有状态" },
];

/** 历史单状态标签（兼容筛选与展示）。 */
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

/** 问题项筛选选项：任意问题项 + 7 类规则（顺序与规格一致）。 */
export const ISSUE_RULE_FILTER_OPTIONS: readonly {
  value: EntryIssueRuleFilterValue;
  label: string;
}[] = [
  { value: "any", label: "有任意问题项" },
  { value: "missing_translation", label: "缺少翻译" },
  { value: "consecutive_spaces", label: "连续空格" },
  { value: "placeholder_consistency", label: "占位符一致性" },
  { value: "display_anomalies", label: "显示异常字符" },
  { value: "language_purity", label: "翻译纯度" },
  { value: "entry_uniqueness", label: "词条唯一性" },
  { value: "entity_disambiguation", label: "实体消歧" },
];

export type FilterConditionKey =
  | "entry"
  | "language"
  | "issueRules"
  | "reviewStatus"
  | "diffStatus"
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
  { key: "issueRules", label: "问题项", defaultVisible: true },
  { key: "translate", label: "翻译结果", defaultVisible: true },
  { key: "diffStatus", label: "变更状态", defaultVisible: true },
  { key: "reviewStatus", label: "审核状态", defaultVisible: false },
  { key: "entryStatus", label: "词条状态", defaultVisible: false },
  { key: "tag", label: "tag", defaultVisible: false },
  { key: "entrySource", label: "词条来源", defaultVisible: false },
  { key: "maxByteLimit", label: "字节限制", defaultVisible: false },
  { key: "comment", label: "Comment", defaultVisible: false },
  { key: "diFileName", label: "辞典名称", defaultVisible: false },
  { key: "updater", label: "修改人", defaultVisible: false },
];

/**
 * 表格列：语种翻译列与语种审核状态列、差异状态列成对出现（Spec §3、C-03）。
 * 列 key 形如 `english`（翻译）、`review:english`（该语种审核状态）与 `diff:english`（该语种 Git 差异状态）。
 */
export type EntryColumnKey =
  | "index"
  | "comment"
  | "entry"
  | "english"
  | "russian"
  | "spanish"
  | "french"
  | "chinese"
  | "issueItems"
  | `review:${EntryLanguageCode}`
  | `diff:${EntryLanguageCode}`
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
  { key: "comment", label: "Comment", defaultVisible: true },
  { key: "entry", label: "词条", defaultVisible: true, required: true },
  { key: "english", label: "英文翻译", defaultVisible: true },
  { key: "russian", label: "俄文翻译", defaultVisible: true },
  { key: "spanish", label: "西文翻译", defaultVisible: true },
  { key: "french", label: "法文翻译", defaultVisible: true },
  { key: "chinese", label: "中文翻译", defaultVisible: true },
  { key: "issueItems", label: "问题项", defaultVisible: true },
  { key: "review:english", label: "英文审核状态", defaultVisible: false },
  { key: "diff:english", label: "英文变更状态", defaultVisible: false },
  { key: "review:russian", label: "俄文审核状态", defaultVisible: false },
  { key: "diff:russian", label: "俄文变更状态", defaultVisible: false },
  { key: "review:spanish", label: "西文审核状态", defaultVisible: false },
  { key: "diff:spanish", label: "西文变更状态", defaultVisible: false },
  { key: "review:french", label: "法文审核状态", defaultVisible: false },
  { key: "diff:french", label: "法文变更状态", defaultVisible: false },
  { key: "review:chinese", label: "中文审核状态", defaultVisible: false },
  { key: "diff:chinese", label: "中文变更状态", defaultVisible: false },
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

/** 预翻译五来源一级入口（FR-04）。 */
export const PRETRANSLATE_SOURCES: readonly {
  id: PreTranslateSourceId;
  label: string;
  hint: string;
}[] = [
  { id: "glossary", label: "基于术语库", hint: "按术语库身份证（词条 + Comment）命中" },
  {
    id: "file",
    label: "基于文件",
    hint: "普通文件按稳定标识匹配 / 聚合文件按聚合字段匹配",
  },
  { id: "product", label: "基于产品", hint: "优先 DB ID，其次词条身份证" },
  { id: "machine", label: "基于机翻", hint: "单选机翻方式" },
  { id: "combo", label: "基于组合", hint: "自定义或配置管理的组合方案" },
  {
    id: "ai_rag",
    label: "基于 AI（网页协作）",
    hint: "全链路方案选型与成本权衡（5 步递进演示）+ 6,542 条确定性清洗校验工作台",
  },
];

export const PRETRANSLATE_FILE_TABS: readonly { id: PreTranslateFileTabId; label: string }[] = [
  { id: "plain", label: "普通文件" },
  { id: "aggregate", label: "聚合文件" },
];

export const MACHINE_ENGINES: readonly { id: MachineTranslateEngine; label: string }[] = [
  { id: "deepl", label: "DeepL" },
  { id: "youdao", label: "有道" },
  { id: "baidu", label: "百度" },
  { id: "google", label: "Google" },
  { id: "local", label: "本地模型" },
  { id: "aggregate_priority", label: "综合优先级" },
];

/** 预翻译冲突/空白策略。 */
export const CONFLICT_POLICY_OPTIONS = [
  { value: "source", label: "来源" },
  { value: "self", label: "自身" },
] as const;

export const BLANK_POLICY_OPTIONS = [
  { value: "keep_blank", label: "保留空白" },
  { value: "fill_non_blank", label: "用非空白填充" },
] as const;

/** 聚合默认字段「词条 + Tag + Comment」，每次打开都从默认开始、不记忆。 */
export const DEFAULT_AGGREGATE_FIELD_KEYS: readonly string[] = ["entry", "tag", "comment"];

export const AGGREGATE_FIELD_OPTIONS: readonly AggregateFieldOption[] = TABLE_COLUMN_DEFS.filter(
  (def) => def.key !== "index"
).map((def) => ({
  key: def.key,
  label: def.label,
}));

export const SNAPSHOT_MISSING_MESSAGE =
  "当前产品缺少内容快照，操作区已临时禁用。是否要重新拉取并创建快照？";

export const SNAPSHOT_REBASELINE_MESSAGE = "重新拉取完成并已做全量 hash 比较";

export const VALIDATION_FAILED_EXPORT_NAME = "校验失败行.xlsx";

export const QUALITY_RULE_NAMES: readonly string[] = [
  "文件结构",
  "全部/部分缺译",
  "占位符一致性",
  "异常字符",
  "连续空格",
  "翻译纯度",
  "词条唯一性/实体消歧",
  "字符长度限制",
];
