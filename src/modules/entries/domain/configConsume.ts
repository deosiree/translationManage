import type { EntryLanguageCode, QualityRuleSummary } from "./types";

/**
 * 配置中心只读消费（DP-07）：目标语种、0..7 规则摘要、entry.search_recommend 场景参数。
 * 词条页不修改这些配置，只消费；配置未提供时使用安全默认。
 */
export interface EntriesConfigView {
  targetLanguages: readonly EntryLanguageCode[];
  qualityRules: readonly QualityRuleSummary[];
  searchRecommend: {
    threshold: number;
    topK: number;
    hybridWeight: { vector: number; bm25: number };
    indexState: "UNINDEXED" | "BUILDING" | "READY" | "STALE" | "DEGRADED";
    timeoutMs: number;
  };
  comboSchemes: readonly string[];
}

export const DEFAULT_TARGET_LANGUAGES: readonly EntryLanguageCode[] = [
  "english",
  "russian",
  "spanish",
  "french",
];

export const DEFAULT_QUALITY_RULES: readonly QualityRuleSummary[] = [
  { id: 0, name: "文件结构", severity: "report" },
  { id: 1, name: "全部/部分缺译", severity: "report" },
  { id: 2, name: "占位符一致性", severity: "block" },
  { id: 3, name: "异常字符", severity: "block" },
  { id: 4, name: "连续空格", severity: "report" },
  { id: 5, name: "翻译纯度", severity: "report" },
  { id: 6, name: "词条唯一性/实体消歧", severity: "report" },
  { id: 7, name: "字符长度限制", severity: "report" },
];

export const DEFAULT_ENTRIES_CONFIG: EntriesConfigView = {
  targetLanguages: DEFAULT_TARGET_LANGUAGES,
  qualityRules: DEFAULT_QUALITY_RULES,
  searchRecommend: {
    threshold: 0.62,
    topK: 5,
    hybridWeight: { vector: 0.7, bm25: 0.3 },
    indexState: "READY",
    timeoutMs: 3000,
  },
  comboSchemes: ["术语库->develop", "术语库->mon-cn-1.12.0"],
};

let currentConfig: EntriesConfigView = {
  ...DEFAULT_ENTRIES_CONFIG,
  targetLanguages: [...DEFAULT_ENTRIES_CONFIG.targetLanguages],
  qualityRules: [...DEFAULT_ENTRIES_CONFIG.qualityRules],
  comboSchemes: [...DEFAULT_ENTRIES_CONFIG.comboSchemes],
};

export function getEntriesConfigView(): EntriesConfigView {
  return currentConfig;
}

/** 仅供测试/配置适配层注入（不持久化，不开新配置页面）。 */
export function setEntriesConfigViewForTests(next: Partial<EntriesConfigView>): void {
  currentConfig = { ...currentConfig, ...next };
}

export function resetEntriesConfigView(): void {
  currentConfig = {
    ...DEFAULT_ENTRIES_CONFIG,
    targetLanguages: [...DEFAULT_ENTRIES_CONFIG.targetLanguages],
    qualityRules: [...DEFAULT_ENTRIES_CONFIG.qualityRules],
    comboSchemes: [...DEFAULT_ENTRIES_CONFIG.comboSchemes],
  };
}

/** 规则 1「缺译」是否配置为 block：决定预翻译「空白」策略是否灰禁（AT-42）。 */
export function isMissingTranslationBlocking(rules = currentConfig.qualityRules): boolean {
  return rules.some((rule) => rule.id === 1 && rule.severity === "block");
}

export function ruleById(
  id: number,
  rules = currentConfig.qualityRules
): QualityRuleSummary | undefined {
  return rules.find((rule) => rule.id === id);
}
