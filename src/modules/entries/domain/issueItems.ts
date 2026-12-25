import { ENTRY_LANGUAGES } from "./constants";
import type {
  EntryIssueItem,
  EntryIssueRuleFilterValue,
  EntryIssueRuleId,
  EntryLanguageCode,
} from "./types";

export const ISSUE_RULE_LABELS: Readonly<Record<EntryIssueRuleId, string>> = {
  missing_translation: "缺少翻译",
  language_purity: "翻译纯度",
  placeholder_consistency: "占位符一致性",
  display_anomalies: "显示异常字符",
  consecutive_spaces: "连续空格",
  entry_uniqueness: "词条唯一性",
  entity_disambiguation: "实体消歧",
};

/** CI 规则展示顺序：缺少翻译 → 翻译纯度 → 占位符一致性 → 显示异常字符 → 连续空格 → 词条唯一性 → 实体消歧。 */
export const ISSUE_RULE_ORDER: readonly EntryIssueRuleId[] = [
  "missing_translation",
  "language_purity",
  "placeholder_consistency",
  "display_anomalies",
  "consecutive_spaces",
  "entry_uniqueness",
  "entity_disambiguation",
];

const RULE_ORDER_INDEX = new Map<EntryIssueRuleId, number>(
  ISSUE_RULE_ORDER.map((ruleId, index) => [ruleId, index])
);

const LANGUAGE_ORDER_INDEX = new Map<EntryLanguageCode, number>(
  ENTRY_LANGUAGES.map((language, index) => [language.code, index])
);

const LANGUAGE_LABEL = new Map<EntryLanguageCode, string>(
  ENTRY_LANGUAGES.map((language) => [language.code, language.label])
);

function sortLanguages(languages: readonly EntryLanguageCode[]): EntryLanguageCode[] {
  return [...new Set(languages)].sort(
    (left, right) =>
      (LANGUAGE_ORDER_INDEX.get(left) ?? Number.MAX_SAFE_INTEGER) -
      (LANGUAGE_ORDER_INDEX.get(right) ?? Number.MAX_SAFE_INTEGER)
  );
}

/**
 * 合并同一 (ruleId, reason) 的问题项，语言按英/俄/西/法/中排序，
 * 并按 CI 规则顺序排序。
 */
export function mergeIssueItems(items: readonly EntryIssueItem[]): EntryIssueItem[] {
  const merged = new Map<string, EntryIssueItem>();
  for (const item of items) {
    const languages = sortLanguages(item.languages);
    if (languages.length === 0) continue;
    const key = `${item.ruleId}\u0000${item.reason}`;
    const existing = merged.get(key);
    if (existing) {
      merged.set(key, {
        ...existing,
        languages: sortLanguages([...existing.languages, ...languages]),
      });
    } else {
      merged.set(key, {
        ruleId: item.ruleId,
        ruleLabel: item.ruleLabel,
        languages,
        reason: item.reason,
      });
    }
  }
  return [...merged.values()].sort((left, right) => {
    const ruleDiff =
      (RULE_ORDER_INDEX.get(left.ruleId) ?? Number.MAX_SAFE_INTEGER) -
      (RULE_ORDER_INDEX.get(right.ruleId) ?? Number.MAX_SAFE_INTEGER);
    if (ruleDiff !== 0) return ruleDiff;
    const leftLang = LANGUAGE_ORDER_INDEX.get(left.languages[0] ?? "chinese") ?? 99;
    const rightLang = LANGUAGE_ORDER_INDEX.get(right.languages[0] ?? "chinese") ?? 99;
    if (leftLang !== rightLang) return leftLang - rightLang;
    return left.reason.localeCompare(right.reason);
  });
}

export function formatIssueItemSummary(item: EntryIssueItem): string {
  const languageText =
    item.languages.map((language) => LANGUAGE_LABEL.get(language) ?? language).join("、") || "全部";
  return `${languageText}：${item.ruleLabel}`;
}

export function formatIssueItemTooltip(item: EntryIssueItem): string {
  const summary = formatIssueItemSummary(item);
  return item.reason.trim().length > 0 ? `${summary}（${item.reason}）` : summary;
}

export function formatIssueItemsText(items: readonly EntryIssueItem[] | undefined): string {
  if (!items || items.length === 0) return "";
  return items.map(formatIssueItemSummary).join("\n");
}

export function formatIssueItemsTooltip(items: readonly EntryIssueItem[] | undefined): string {
  if (!items || items.length === 0) return "";
  return items.map(formatIssueItemTooltip).join("\n");
}

/**
 * 问题项筛选：同一条件内多选为 OR；any 命中任意问题项；
 * 若选择了翻译语种，则问题项语言必须与所选语种存在交集。
 */
export function matchesIssueRuleFilter(
  issueItems: readonly EntryIssueItem[] | undefined,
  selectedRules: readonly EntryIssueRuleFilterValue[],
  selectedLanguages: readonly EntryLanguageCode[] = []
): boolean {
  if (selectedRules.length === 0) return true;
  const items = issueItems ?? [];
  const languageSet = selectedLanguages.length > 0 ? new Set(selectedLanguages) : null;
  const scoped = languageSet
    ? items.filter((item) => item.languages.some((language) => languageSet.has(language)))
    : items;
  if (scoped.length === 0) return false;
  if (selectedRules.includes("any")) return true;
  return scoped.some((item) => selectedRules.includes(item.ruleId));
}
