import {
  type ConfigCenterData,
  type ProductRule,
  QUALITY_RULE_DEFINITIONS,
  qualityRuleDefinition,
  RULE_CONTENT_LEVEL_OPTIONS,
  RULE_LANGUAGE_LABELS,
  RULE_LANGUAGE_OPTIONS,
  RULE_SPACE_OPTIONS,
  type RuleMode,
  type RuleSeverity,
  type TemplateRule,
} from "@/shared/contracts/configCenter";
import { listProductNodes, PRODUCT_TREE_SEED } from "@/shared/product-tree";
import { makeSeedMenus } from "./menuLogic";
import { makeSeedUsers } from "./userPermLogic";

export {
  getVisibleConfigSections,
  normalizeLegacyConfigTab,
  resolveVisibleSection,
} from "./configTabs";

export function normalizeRuleModeForProduct(
  rules: readonly ProductRule[],
  productId: string,
  branch: string,
  mode: RuleMode
): ProductRule[] {
  return rules.map((r) => (r.productId === productId && r.branch === branch ? { ...r, mode } : r));
}

export function saveRuleWithProductMode(
  rules: readonly ProductRule[],
  draft: ProductRule
): ProductRule[] {
  const normalized = normalizeRuleModeForProduct(rules, draft.productId, draft.branch, draft.mode);
  return normalized.map((r) => (r.id === draft.id ? draft : r));
}

export type ImportMode = "overwrite" | "merge";
export interface ImportDiffRow {
  id: string;
  kind: "added" | "changed" | "removed";
  label: string;
}
export interface ImportPlan {
  mode: ImportMode;
  rows: ImportDiffRow[];
  needsConfirm: boolean;
}

export function buildRuleImportPlan(
  existing: readonly ProductRule[],
  incoming: readonly ProductRule[],
  mode: ImportMode
): ImportPlan {
  const rows: ImportDiffRow[] = [];
  for (const inc of incoming) {
    const cur = existing.find((r) => r.id === inc.id);
    if (!cur) rows.push({ id: inc.id, kind: "added", label: inc.name });
    else if (JSON.stringify(cur) !== JSON.stringify(inc))
      rows.push({ id: inc.id, kind: "changed", label: inc.name });
  }
  if (mode === "overwrite") {
    for (const cur of existing) {
      if (!incoming.some((r) => r.id === cur.id))
        rows.push({ id: cur.id, kind: "removed", label: cur.name });
    }
  }
  return { mode, rows, needsConfirm: true };
}

export function applyRuleImportPlan(
  existing: readonly ProductRule[],
  incoming: readonly ProductRule[],
  mode: ImportMode
): { ok: boolean; rules: ProductRule[]; error?: string } {
  const ids = incoming.map((r) => r.id);
  if (new Set(ids).size !== ids.length) {
    return { ok: false, rules: [...existing], error: "导入文件包含重复 id" };
  }
  if (mode === "overwrite") {
    return { ok: true, rules: [...incoming] };
  }
  const map = new Map(existing.map((r) => [r.id, r]));
  for (const r of incoming) map.set(r.id, r);
  return { ok: true, rules: Array.from(map.values()) };
}

const STRICT_RULE_PRODUCT_IDS = new Set<string>([
  "prod-develop",
  "prod-mon-cn-1120",
  "prod-cloud",
  "prod-overseas-all",
  "prod-gateway",
]);

const ALL_SPACES: string[] = [...RULE_SPACE_OPTIONS];
const ALL_CONTENT_LEVELS: string[] = [...RULE_CONTENT_LEVEL_OPTIONS];
const ALL_LANGUAGES: string[] = [...RULE_LANGUAGE_OPTIONS];

function rotate<T>(items: readonly T[], offset: number): T[] {
  if (items.length === 0) return [];
  const safeOffset = ((offset % items.length) + items.length) % items.length;
  return [...items.slice(safeOffset), ...items.slice(0, safeOffset)];
}

export function defaultRuleParameters(number: number): ProductRule["parameters"] {
  if (number === 5) return { purityThreshold: 0.3 };
  if (number === 7) return { maxBytes: 120 };
  return {};
}

export function makeRuleTemplate(
  number: number,
  id: string,
  overrides: Partial<Omit<TemplateRule, "id" | "number">> = {}
): TemplateRule {
  const definition = qualityRuleDefinition(number);
  if (!definition) {
    throw new Error(`未知规则类型：${number}`);
  }
  return {
    id,
    number,
    name: definition.name,
    description: definition.description,
    enabled: true,
    severity: definition.defaultSeverity,
    mode: "whitelist",
    spaces: [...ALL_SPACES],
    contentLevels: [...ALL_CONTENT_LEVELS],
    languages: [...ALL_LANGUAGES],
    parameters: defaultRuleParameters(number),
    ...overrides,
  };
}

export function makeProductRule(
  number: number,
  productId: string,
  branch: string,
  overrides: Partial<Omit<ProductRule, "id" | "productId" | "branch" | "number">> = {}
): ProductRule {
  const base = makeRuleTemplate(number, `rule-${productId}-${number}`, overrides);
  return { ...base, productId, branch };
}

export function makeSeedRules(): ProductRule[] {
  const products = listProductNodes();
  return products.flatMap((product, productIndex) => {
    const strict = STRICT_RULE_PRODUCT_IDS.has(product.id);
    const mode: RuleMode = product.id === "prod-toolbox" ? "blacklist" : "whitelist";
    const baseSpaces = rotate(RULE_SPACE_OPTIONS, productIndex).slice(0, 6);
    const baseLevels = rotate(RULE_CONTENT_LEVEL_OPTIONS, productIndex).slice(0, 5);
    return QUALITY_RULE_DEFINITIONS.map((definition) => {
      const severity: RuleSeverity =
        definition.number === 1 && strict ? "block" : definition.defaultSeverity;
      let spaces = baseSpaces;
      let contentLevels = baseLevels;
      if (definition.number === 4) {
        spaces = baseSpaces.filter((space) => space !== "鉴权");
        contentLevels = baseLevels.filter((level) => level !== "正文" && level !== "错误消息");
      }
      if (definition.number === 7) {
        contentLevels = baseLevels.filter((level) => level !== "正文");
      }
      if (spaces.length === 0) spaces = baseSpaces;
      if (contentLevels.length === 0) contentLevels = baseLevels;
      const parameters =
        definition.number === 5
          ? { purityThreshold: strict ? 0.2 : 0.3 }
          : definition.number === 7
            ? { maxBytes: strict ? 80 : 120 }
            : {};
      return makeProductRule(definition.number, product.id, product.name, {
        name: definition.name,
        description: definition.description,
        enabled: true,
        severity,
        mode,
        spaces: [...spaces],
        contentLevels: [...contentLevels],
        languages: [...ALL_LANGUAGES],
        parameters,
      });
    });
  });
}

const SAMPLE_ENTRY_TERMS = [
  "确认修改",
  "设备连接已断开，请检查网关状态",
  "检测到词条基线冲突，请先合并后再提交",
  "会话已过期，请重新登录",
  "母线实时电压采样超过上限",
  "启动失败，请检查配置文件",
  "操作成功",
  "正在同步词条",
  "无法连接到服务器",
  "新建模板",
  "搜索词条",
  "请选择目标语种",
];

export function makeSeedSampleEntries(): ConfigCenterData["sampleEntries"] {
  const products = listProductNodes();
  const entries: ConfigCenterData["sampleEntries"] = [];
  products.forEach((product, productIndex) => {
    RULE_SPACE_OPTIONS.forEach((space, spaceIndex) => {
      RULE_CONTENT_LEVEL_OPTIONS.forEach((contentLevel, levelIndex) => {
        RULE_LANGUAGE_OPTIONS.forEach((language, languageIndex) => {
          const termIndex =
            (productIndex + spaceIndex * 3 + levelIndex * 5 + languageIndex) %
            SAMPLE_ENTRY_TERMS.length;
          entries.push({
            id: `sample-${product.id}-${spaceIndex}-${levelIndex}-${languageIndex}`,
            term: `${SAMPLE_ENTRY_TERMS[termIndex]}（${space} · ${contentLevel}）`,
            productId: product.id,
            space,
            contentLevel,
            language,
          });
        });
      });
    });
  });
  return entries;
}

export function makeSeedConfigCenterData(): ConfigCenterData {
  const menus = makeSeedMenus();
  return {
    version: 3,
    archivedProductIds: ["prod-base-entries"],
    menus,
    users: makeSeedUsers(menus),
    rules: makeSeedRules(),
    sampleEntries: makeSeedSampleEntries(),
  };
}

export function productName(productId: string): string {
  const node = listProductNodes(PRODUCT_TREE_SEED).find((p) => p.id === productId);
  return node?.name ?? productId;
}

export function ruleLanguageLabel(language: string): string {
  const label = RULE_LANGUAGE_LABELS[language];
  return label ? `${label} (${language})` : language;
}

export { QUALITY_RULE_DEFINITIONS, qualityRuleDefinition };
