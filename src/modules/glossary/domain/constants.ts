import type {
  AlertActionPolicy,
  ConflictGroupMeta,
  GlossaryLanguage,
  GlossaryQaLanguage,
  GlossaryScope,
  OrphanThresholds,
  SimilarityScene,
} from "./types";

/** v0.3 fixed scene keys — glossary consumes 2 existing keys, never adds one. */
export const GLOSSARY_SIMILARITY_SCENE_KEYS: Readonly<Record<SimilarityScene, SimilarityScene>> = {
  "glossary.search_recommend": "glossary.search_recommend",
  "glossary.cluster_qc": "glossary.cluster_qc",
};

export const SIMILARITY_HIGH_THRESHOLD = 70;
export const SIMILARITY_DEFAULT_TOP_K = 10;
export const SIMILARITY_DEFAULT_THRESHOLD = 60;

export const ORPHAN_DEFAULT_RATIO = 0.5;
export const ORPHAN_DEFAULT_THRESHOLDS: OrphanThresholds = { ratio: ORPHAN_DEFAULT_RATIO };

/** Archived products are glossary-local only; they stay visible/selectable but read-only. */
export const ARCHIVED_PRODUCT_IDS: ReadonlySet<string> = new Set(["prod-mon-cn-195"]);

export const GLOSSARY_ARCHIVED_TOOLTIP = "销警仅修改术语库侧，词条侧请到词条管理处理";

export function resolveSimilarityScene(mode: "entry" | "translation"): SimilarityScene {
  return mode === "translation" ? "glossary.cluster_qc" : "glossary.search_recommend";
}

export function suggestOrphanByRatio(
  orphanCount: number,
  totalCount: number,
  ratio: number = ORPHAN_DEFAULT_RATIO
): "delete_suggested" | "keep_suggested" {
  if (totalCount <= 0 || orphanCount <= 0) return "keep_suggested";
  return orphanCount / totalCount < ratio ? "delete_suggested" : "keep_suggested";
}

export function buildAlertActionPolicy(archived: boolean): AlertActionPolicy[] {
  return [
    { key: "product_to_glossary", label: "以产品为准（更新术语库）", enabled: true },
    { key: "view_history", label: "查看历史告警", enabled: true },
    { key: "resolve_glossary_side", label: "销警（术语库侧）", enabled: true },
    {
      key: "standard_to_entries",
      label: "以术语翻译为准（回写词条）",
      enabled: false,
      tooltip: GLOSSARY_ARCHIVED_TOOLTIP,
    },
    {
      key: "edit_entry",
      label: "编辑词条",
      enabled: false,
      tooltip: GLOSSARY_ARCHIVED_TOOLTIP,
    },
    {
      key: "trigger_sync",
      label: "触发同步/推送",
      enabled: false,
      tooltip: archived ? "归档产品不可编辑词条、不可触发同步" : GLOSSARY_ARCHIVED_TOOLTIP,
    },
  ];
}

export const GLOSSARY_LANGUAGES: readonly { value: GlossaryLanguage; label: string }[] = [
  { value: "english", label: "英文" },
  { value: "russian", label: "俄文" },
  { value: "spanish", label: "西文" },
  { value: "french", label: "法文" },
  { value: "chinese", label: "中文" },
];

export const GLOSSARY_QA_LANGUAGES: readonly { value: GlossaryQaLanguage; label: string }[] = [
  { value: "english", label: "英文 (EN)" },
  { value: "russian", label: "俄文 (RU)" },
  { value: "spanish", label: "西文 (ES)" },
  { value: "french", label: "法文 (FR)" },
];

export const GLOSSARY_SCOPES: readonly GlossaryScope[] = [
  "通用平台部",
  "测试部",
  "监控系统部",
  "装置开发部",
  "人工智能部",
  "柔性输电系统部",
  "公共库",
];

export const TOKEN_DOMAINS: readonly string[] = [
  "开关控制",
  "保护逻辑",
  "定值管理",
  "自动控制",
  "告警信号",
  "通讯运维",
];

export const LANGUAGE_LABELS: Record<GlossaryLanguage, string> = {
  english: "英文",
  russian: "俄文",
  spanish: "西文",
  french: "法文",
  chinese: "中文",
};

export function normalizeGlossaryScope(department: string | undefined): GlossaryScope {
  const found = GLOSSARY_SCOPES.find((item) => item === department);
  return found ?? "通用平台部";
}

/**
 * Sort QA conflict records lexicographically by (term + comment) so same-(term, comment)
 * translations stay grouped together cleanly.
 */
export function sortAndGroupConflicts<T extends { term: string; comment: string }>(
  items: readonly T[],
  getEntityKey: (item: T) => string = (item) => JSON.stringify([item.term, item.comment])
): Array<T & ConflictGroupMeta> {
  const sorted = [...items].sort((a, b) => {
    const termCmp = a.term.localeCompare(b.term, "zh-Hans-CN");
    if (termCmp !== 0) {
      return termCmp;
    }
    return a.comment.localeCompare(b.comment, "zh-Hans-CN");
  });

  const sizeMap = new Map<string, number>();
  for (const item of sorted) {
    const key = getEntityKey(item);
    sizeMap.set(key, (sizeMap.get(key) ?? 0) + 1);
  }

  const indexMap = new Map<string, number>();
  return sorted.map((item) => {
    const groupKey = getEntityKey(item);
    const currentIndex = indexMap.get(groupKey) ?? 0;
    indexMap.set(groupKey, currentIndex + 1);
    return {
      ...item,
      groupKey,
      groupIndex: currentIndex,
      groupSize: sizeMap.get(groupKey) ?? 1,
    };
  });
}

export interface WordDiffPart {
  id: string;
  text: string;
  changed: boolean;
}

/** Compute lightweight token-level diff segments between two translations. */
export function computeWordDiff(
  leftText: string,
  rightText: string
): { leftParts: WordDiffPart[]; rightParts: WordDiffPart[] } {
  const leftTokens = leftText.split(/(\s+)/);
  const rightTokens = rightText.split(/(\s+)/);
  const leftWordSet = new Set(
    leftTokens.map((t) => t.trim().toLowerCase()).filter((t) => t.length > 0)
  );
  const rightWordSet = new Set(
    rightTokens.map((t) => t.trim().toLowerCase()).filter((t) => t.length > 0)
  );

  const leftParts: WordDiffPart[] = leftTokens.map((token, idx) => ({
    id: `l-${idx}-${token}`,
    text: token,
    changed: token.trim().length > 0 && !rightWordSet.has(token.trim().toLowerCase()),
  }));
  const rightParts: WordDiffPart[] = rightTokens.map((token, idx) => ({
    id: `r-${idx}-${token}`,
    text: token,
    changed: token.trim().length > 0 && !leftWordSet.has(token.trim().toLowerCase()),
  }));

  return { leftParts, rightParts };
}
