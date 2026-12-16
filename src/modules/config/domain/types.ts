import type { EntryLanguageCode } from "@/modules/entries/domain/types";

export type ConfigTabId = "tasks" | "users" | "roles" | "dictionaries" | "environment";

export interface ConfigTabSummary {
  id: ConfigTabId;
  label: string;
  count?: number;
}

/**
 * 配置管理只读增量（INV-20 允许：只增字段/方法，不改既有语义）。
 * 词条页通过它只读消费：targetLanguages、0..7 规则摘要、组合方案、entry.search_recommend。
 */
export interface ConfigSummary {
  taskCount: number;
  userCount: number;
  roleCount: number;
  dictionaryCount: number;
  tabs: readonly ConfigTabSummary[];
  /** 词条页目标语种（未配置时词条页显示错误并禁用预翻译）。 */
  targetLanguages?: readonly EntryLanguageCode[];
  /** 0..7 质量规则摘要（block / report）。 */
  qualityRules?: readonly {
    id: number;
    name: string;
    severity: "block" | "report";
  }[];
  /** entry.search_recommend 场景参数。 */
  searchRecommend?: {
    threshold: number;
    topK: number;
    hybridWeight: { vector: number; bm25: number };
    indexState: "UNINDEXED" | "BUILDING" | "READY" | "STALE" | "DEGRADED";
    timeoutMs: number;
  };
  /** 术语库管理配置的组合方案（预翻译「基于组合」下拉）。 */
  comboSchemes?: readonly string[];
}
