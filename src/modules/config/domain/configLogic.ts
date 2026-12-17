import {
  AutomationScripts,
  type Cadence,
  type ConfigCenterData,
  type ConfigDepartment,
  type ConfigTabId,
  type ConfigUser,
  DEFAULT_TIMEZONE,
  EMPTY_GRANT,
  MENU_TREE,
  type PermissionGrant,
  type ProductRepoInfo,
  type ProductRule,
  QUALITY_RULE_DEFINITIONS,
  qualityRuleDefinition,
  RULE_CONTENT_LEVEL_OPTIONS,
  RULE_LANGUAGE_LABELS,
  RULE_LANGUAGE_OPTIONS,
  RULE_SPACE_OPTIONS,
  type RuleMode,
  type RuleSeverity,
  type RuleTemplate,
  type TemplateRule,
  VECTOR_SCENE_KEYS,
  type VectorBase,
  type VectorScene,
} from "@/shared/contracts/configCenter";
import { listDepartments, listProductNodes, PRODUCT_TREE_SEED } from "@/shared/product-tree";

export interface GrantIntersection {
  grant: PermissionGrant;
  removedMenuIds: string[];
  removedFunctionItemIds: string[];
  removedProductIds: string[];
}

export function intersectGrants(user: PermissionGrant, dept: PermissionGrant): GrantIntersection {
  const menuIds = user.menuIds.filter((id) => dept.menuIds.includes(id));
  const functionItemIds = user.functionItemIds.filter((id) => dept.functionItemIds.includes(id));
  const productScopes = user.productScopes
    .map((scope) => {
      const deptScope = dept.productScopes.find((s) => s.departmentId === scope.departmentId);
      return {
        departmentId: scope.departmentId,
        productIds: scope.productIds.filter((p) => deptScope?.productIds.includes(p)),
      };
    })
    .filter((scope) => scope.productIds.length > 0);
  return {
    grant: { menuIds, functionItemIds, productScopes },
    removedMenuIds: user.menuIds.filter((id) => !menuIds.includes(id)),
    removedFunctionItemIds: user.functionItemIds.filter((id) => !functionItemIds.includes(id)),
    removedProductIds: user.productScopes.flatMap((scope) =>
      scope.productIds.filter((p) => !productScopes.some((s) => s.productIds.includes(p)))
    ),
  };
}

export function effectiveGrant(user: ConfigUser, dept: ConfigDepartment): PermissionGrant {
  return intersectGrants(user.grants, dept.grants).grant;
}

export interface ShrinkResult {
  users: ConfigUser[];
  pruned: Array<{
    userId: string;
    displayName: string;
    removedMenuIds: string[];
    removedFunctionItemIds: string[];
    removedProductIds: string[];
  }>;
}

export function pruneUserGrantsOnDeptShrink(
  dept: ConfigDepartment,
  users: readonly ConfigUser[]
): ShrinkResult {
  const pruned: ShrinkResult["pruned"] = [];
  const nextUsers = users.map((user) => {
    if (user.departmentId !== dept.id) return user;
    const { grant, removedMenuIds, removedFunctionItemIds, removedProductIds } = intersectGrants(
      user.grants,
      dept.grants
    );
    if (
      removedMenuIds.length > 0 ||
      removedFunctionItemIds.length > 0 ||
      removedProductIds.length > 0
    ) {
      pruned.push({
        userId: user.userId,
        displayName: user.displayName,
        removedMenuIds,
        removedFunctionItemIds,
        removedProductIds,
      });
    }
    return { ...user, grants: grant };
  });
  return { users: nextUsers, pruned };
}

export function isDepartmentReadOnly(dept: ConfigDepartment): boolean {
  return dept.readOnly;
}

export function isSuperAdminReadOnly(user: ConfigUser): boolean {
  return user.isSuperAdmin;
}

export function emptyGrant(): PermissionGrant {
  return { ...EMPTY_GRANT, menuIds: [], functionItemIds: [], productScopes: [] };
}

export function allMenusGrant(): PermissionGrant {
  return {
    menuIds: MENU_TREE.map((m) => m.id),
    functionItemIds: MENU_TREE.flatMap((m) => m.functionItems.map((f) => f.id)),
    productScopes: [],
  };
}

export function grantForDepartment(departmentId: string, productIds: string[]): PermissionGrant {
  return {
    menuIds: [...MENU_TREE.map((m) => m.id)],
    functionItemIds: MENU_TREE.flatMap((m) => m.functionItems.map((f) => f.id)),
    productScopes: [{ departmentId, productIds }],
  };
}

export const RULE_PRECHECK_DEBOUNCE_MS = 300;
export const RULE_PRECHECK_SAMPLE_LIMIT = 50;

export interface RulePrecheckResult {
  count: number;
  samples: ConfigCenterData["sampleEntries"];
  empty: boolean;
}

export function precheckRuleIntersection(
  rule: Pick<ProductRule, "spaces" | "contentLevels" | "languages" | "productId">,
  samples: ConfigCenterData["sampleEntries"],
  limit = RULE_PRECHECK_SAMPLE_LIMIT
): RulePrecheckResult {
  const matched = samples.filter(
    (s) =>
      s.productId === rule.productId &&
      rule.spaces.includes(s.space) &&
      rule.contentLevels.includes(s.contentLevel) &&
      rule.languages.includes(s.language)
  );
  return { count: matched.length, samples: matched.slice(0, limit), empty: matched.length === 0 };
}

export function canSaveRule(precheck: RulePrecheckResult): boolean {
  return !precheck.empty;
}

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

function sameRuleScope(a: ProductRule | TemplateRule, b: ProductRule | TemplateRule): boolean {
  const sorted = (items: readonly string[]) => [...items].sort().join("|");
  return (
    a.enabled === b.enabled &&
    a.severity === b.severity &&
    a.mode === b.mode &&
    a.parameters.maxBytes === b.parameters.maxBytes &&
    a.parameters.purityThreshold === b.parameters.purityThreshold &&
    sorted(a.spaces) === sorted(b.spaces) &&
    sorted(a.contentLevels) === sorted(b.contentLevels) &&
    sorted(a.languages) === sorted(b.languages)
  );
}

export function deriveTemplateUsage(
  templates: readonly RuleTemplate[],
  rules: readonly ProductRule[]
): RuleTemplate[] {
  const byProduct = new Map<string, ProductRule[]>();
  for (const rule of rules) {
    const list = byProduct.get(rule.productId) ?? [];
    list.push(rule);
    byProduct.set(rule.productId, list);
  }
  return templates.map((tpl) => {
    const selected = new Set<string>();
    if (tpl.rules.length > 0) {
      for (const [productId, productRules] of byProduct) {
        const matches = tpl.rules.every((templateRule) => {
          const productRule = productRules.find((r) => r.number === templateRule.number);
          return productRule ? sameRuleScope(productRule, templateRule) : false;
        });
        if (matches) selected.add(productId);
      }
    }
    return { ...tpl, selectedByProductIds: Array.from(selected) };
  });
}

export function applyTemplateToProductRules(
  rules: readonly ProductRule[],
  template: RuleTemplate,
  productId: string,
  branch: string
): ProductRule[] {
  const existingProduct = rules.filter((r) => r.productId === productId && r.branch === branch);
  const mode: RuleMode = existingProduct[0]?.mode ?? "whitelist";
  const tplRules: ProductRule[] = template.rules.map((rule) => ({
    ...rule,
    id: `rule-${productId}-${rule.number}`,
    productId,
    branch,
    mode,
    spaces: [...rule.spaces],
    contentLevels: [...rule.contentLevels],
    languages: [...rule.languages],
    parameters: { ...rule.parameters },
  }));
  const tplNumbers = new Set(template.rules.map((rule) => rule.number));
  const kept = rules
    .filter(
      (rule) =>
        !(rule.productId === productId && rule.branch === branch && tplNumbers.has(rule.number))
    )
    .map((rule) =>
      rule.productId === productId && rule.branch === branch ? { ...rule, mode } : rule
    );
  return [...kept, ...tplRules];
}

export function nextCopyName(baseName: string, existingNames: readonly string[]): string {
  const match = baseName.match(/^(.*?)(?:\((\d+)\))?$/);
  const stem = (match?.[1] ?? baseName).trim();
  let index = 1;
  while (existingNames.includes(`${stem} (${index})`)) {
    index += 1;
  }
  return `${stem} (${index})`;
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

export function buildTemplateImportPlan(
  existingTpl: RuleTemplate,
  incoming: RuleTemplate,
  mode: ImportMode
): ImportPlan {
  const rows: ImportDiffRow[] = [];
  const existingById = new Map(existingTpl.rules.map((r) => [r.id, r]));
  for (const r of incoming.rules) {
    const cur = existingById.get(r.id);
    if (!cur) rows.push({ id: r.id, kind: "added", label: r.name });
    else if (JSON.stringify(cur) !== JSON.stringify(r))
      rows.push({ id: r.id, kind: "changed", label: r.name });
  }
  if (mode === "overwrite") {
    for (const r of existingTpl.rules) {
      if (!incoming.rules.some((x) => x.id === r.id))
        rows.push({ id: r.id, kind: "removed", label: r.name });
    }
  }
  return { mode, rows, needsConfirm: true };
}

export function applyTemplateImport(
  existingTpl: RuleTemplate,
  incoming: RuleTemplate,
  mode: ImportMode,
  confirmText: string
): { ok: boolean; template: RuleTemplate; error?: string } {
  if (confirmText.trim().toUpperCase() !== "CONFIRM") {
    return { ok: false, template: existingTpl, error: "请输入 CONFIRM 确认导入" };
  }
  const mergedRules =
    mode === "overwrite"
      ? [...incoming.rules]
      : mergeTemplateRules(existingTpl.rules, incoming.rules);
  const ruleIds = mergedRules.map((r) => r.id);
  if (new Set(ruleIds).size !== ruleIds.length) {
    return { ok: false, template: existingTpl, error: "导入文件包含重复 id" };
  }
  return {
    ok: true,
    template: {
      ...existingTpl,
      rules: mergedRules,
      ruleNumbers: mergedRules.map((r) => r.number).sort((a, b) => a - b),
    },
  };
}

function mergeTemplateRules(
  existing: readonly RuleTemplate["rules"][number][],
  incoming: readonly RuleTemplate["rules"][number][]
): RuleTemplate["rules"] {
  const map = new Map(existing.map((r) => [r.id, r]));
  for (const r of incoming) map.set(r.id, r);
  return Array.from(map.values());
}

export interface AutomationTaskValidationInput {
  name?: string;
  scriptId: string;
  productIds: string[];
  params: { key: string; value: string }[];
  cadence?: Cadence;
  weekday?: number;
  monthDay?: number;
  customSchedule?: string;
  time?: string;
  timezone?: string;
}

export function validateAutomationTask(
  task: AutomationTaskValidationInput,
  archivedProductIds: readonly string[] = []
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (task.name !== undefined && task.name.trim().length === 0) {
    errors.push("请填写任务名称");
  }
  const script = AutomationScripts.find((s) => s.id === task.scriptId);
  if (!script) errors.push("未知脚本");
  const keys = task.params.map((p) => p.key.trim()).filter(Boolean);
  if (new Set(keys).size !== keys.length) errors.push("参数 key 重复");
  if (task.time !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(task.time)) {
    errors.push("执行时间必须是 HH:mm");
  }
  if (task.timezone !== undefined && task.timezone.trim().length === 0) {
    errors.push("请选择时区");
  }
  if (
    task.cadence === "weekly" &&
    (task.weekday === undefined || task.weekday < 1 || task.weekday > 7)
  ) {
    errors.push("请选择每周执行日");
  }
  if (
    task.cadence === "monthly" &&
    (task.monthDay === undefined || task.monthDay < 1 || task.monthDay > 31)
  ) {
    errors.push("每月执行日必须在 1–31 之间");
  }
  if (task.cadence === "custom" && !task.customSchedule?.trim()) {
    errors.push("请填写自定义重复规则");
  }
  if (script?.needsProduct && task.productIds.length === 0) errors.push("该脚本需要至少一个产品");
  if (script?.channel === "sync" && task.productIds.some((id) => archivedProductIds.includes(id))) {
    errors.push("通道二仅允许活跃产品，不能选择归档产品");
  }
  return { ok: errors.length === 0, errors };
}

export function filterTasksByChannel(tasks: readonly ConfigCenterData["tasks"][number][]) {
  return {
    glossaryCheck: tasks.filter(
      (t) => AutomationScripts.find((s) => s.id === t.scriptId)?.channel === "glossary-check"
    ),
    sync: tasks.filter(
      (t) => AutomationScripts.find((s) => s.id === t.scriptId)?.channel === "sync"
    ),
  };
}

export function applyVectorModelChange(
  base: VectorBase,
  scenes: readonly VectorScene[],
  model: string
): {
  base: VectorBase;
  scenes: VectorScene[];
} {
  return {
    base: { ...base, model },
    scenes: scenes.map((s) => ({ ...s, indexState: s.enabled ? "STALE" : s.indexState })),
  };
}

export function applyVectorTimeout(
  scenes: readonly VectorScene[],
  mode: "timeout" | "recover"
): VectorScene[] {
  return scenes.map((s) => ({
    ...s,
    indexState:
      mode === "timeout"
        ? s.enabled
          ? "DEGRADED"
          : s.indexState
        : s.indexState === "DEGRADED"
          ? "READY"
          : s.indexState,
  }));
}

export function validateVectorWeights(semanticWeight: number, keywordWeight: number): boolean {
  return (
    semanticWeight >= 0 &&
    semanticWeight <= 1 &&
    keywordWeight >= 0 &&
    keywordWeight <= 1 &&
    Math.abs(semanticWeight + keywordWeight - 1) <= 0.001
  );
}

export function isFixedSceneKey(key: string): boolean {
  return (VECTOR_SCENE_KEYS as readonly string[]).includes(key);
}

export function canDeleteVectorScene(scene: VectorScene): boolean {
  return !isFixedSceneKey(scene.key);
}

export function vectorGroupScenes(scenes: readonly VectorScene[]) {
  return {
    entries: scenes.filter((s) => s.group === "entries"),
    glossary: scenes.filter((s) => s.group === "glossary"),
    review: scenes.filter((s) => s.group === "review"),
  };
}

export function normalizeLegacyConfigTab(tab: unknown): ConfigTabId | undefined {
  if (tab === "roles" || tab === "users") return "permissions";
  if (tab === "tasks") return "automation";
  if (tab === "dictionaries") return "templates";
  if (tab === "environment") return "environment";
  if (
    tab === "permissions" ||
    tab === "rules" ||
    tab === "templates" ||
    tab === "automation" ||
    tab === "vectors"
  ) {
    return tab;
  }
  return undefined;
}

export function getVisibleConfigTabs(isDevelopment: boolean): ConfigTabId[] {
  const base: ConfigTabId[] = ["permissions", "rules", "templates", "automation", "vectors"];
  return isDevelopment ? [...base, "environment"] : base;
}

export function resolveVisibleTab(
  tab: ConfigTabId | undefined,
  isDevelopment: boolean
): ConfigTabId {
  const visible = getVisibleConfigTabs(isDevelopment);
  if (tab && visible.includes(tab)) return tab;
  return visible[0];
}

export function makeSeedDepartments(): ConfigDepartment[] {
  const depts = listDepartments();
  const products = listProductNodes().map((p) => p.id);
  return depts.map((d) => ({
    id: d.id,
    name: d.name,
    companyName: d.companyName,
    readOnly: d.readOnly,
    grants: d.readOnly ? emptyGrant() : grantForDepartment(d.id, products),
  }));
}

export function makeSeedUsers(departments: readonly ConfigDepartment[]): ConfigUser[] {
  const platform = departments.find((d) => d.id === "dept-platform") ?? departments[0];
  const translation = departments.find((d) => d.id === "dept-translation") ?? departments[0];
  const testing = departments.find((d) => d.id === "dept-testing") ?? departments[0];
  const productIds = listProductNodes().map((p) => p.id);
  return [
    {
      userId: "u-admin",
      displayName: "系统管理员",
      departmentId: platform.id,
      gitlabAccount: "admin",
      isSuperAdmin: true,
      grants: allMenusGrant(),
    },
    {
      userId: "u-lin",
      displayName: "林译员",
      departmentId: translation.id,
      gitlabAccount: "lin.translator",
      isSuperAdmin: false,
      grants: {
        menuIds: ["dashboard", "entries", "glossary"],
        functionItemIds: ["dashboard:read", "entries:read", "entries:write", "glossary:read"],
        productScopes: [{ departmentId: translation.id, productIds }],
      },
    },
    {
      userId: "u-audit",
      displayName: "测试审计员",
      departmentId: testing.id,
      gitlabAccount: "test.auditor",
      isSuperAdmin: false,
      grants: emptyGrant(),
    },
    {
      userId: "u-business",
      displayName: "陈业务",
      departmentId: platform.id,
      gitlabAccount: "chen.business",
      isSuperAdmin: false,
      grants: {
        menuIds: ["dashboard"],
        functionItemIds: ["dashboard:read"],
        productScopes: [],
      },
    },
  ];
}

export function makeSeedProductRepoInfos(): ProductRepoInfo[] {
  return listProductNodes().map((p, i) => ({
    productId: p.id,
    repository:
      i % 3 === 0
        ? "git@10.17.196.23:platform/lang.git"
        : i % 3 === 1
          ? "git@10.17.196.23:monitor/lang.git"
          : "git@10.17.196.23:device/lang.git",
    branch:
      p.name
        .toLowerCase()
        .replace(/[^a-z0-9.]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "") || `branch-${i}`,
    path: p.path,
    mapped: i % 4 !== 3,
  }));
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

export function makeTemplateRule(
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
  const base = makeTemplateRule(number, `rule-${productId}-${number}`, overrides);
  return { ...base, productId, branch };
}

export function buildTemplateRuleNumbers(rules: readonly TemplateRule[]): number[] {
  return Array.from(new Set(rules.map((rule) => rule.number))).sort((a, b) => a - b);
}

export function validateTemplateDraft(template: RuleTemplate): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!template.name.trim()) errors.push("请填写模板名称");
  if (template.rules.length === 0) errors.push("模板至少需要一条规则");
  const seen = new Set<number>();
  for (const rule of template.rules) {
    const label =
      rule.name.trim() || qualityRuleDefinition(rule.number)?.name || `规则 ${rule.number}`;
    if (!rule.name.trim()) errors.push(`${label}：请填写规则名称`);
    if (seen.has(rule.number)) errors.push(`${label}：规则重复`);
    seen.add(rule.number);
    if (rule.spaces.length === 0) errors.push(`${label}：至少选择一个空间维度`);
    if (rule.contentLevels.length === 0) errors.push(`${label}：至少选择一个内容层级`);
    if (rule.languages.length === 0) errors.push(`${label}：至少选择一个语种`);
    if (rule.number === 5) {
      const threshold = rule.parameters.purityThreshold;
      if (threshold === undefined || Number.isNaN(threshold) || threshold < 0 || threshold > 1) {
        errors.push(`${label}：中文占比阈值必须在 0–1 之间`);
      }
    }
    if (rule.number === 7) {
      const maxBytes = rule.parameters.maxBytes;
      if (maxBytes === undefined || !Number.isInteger(maxBytes) || maxBytes < 1) {
        errors.push(`${label}：最大字节数必须为正整数`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

export function normalizeTemplateDraft(template: RuleTemplate): RuleTemplate {
  const rules = template.rules.map((rule) => ({
    ...rule,
    name: rule.name.trim(),
    description: rule.description.trim(),
    spaces: [...rule.spaces],
    contentLevels: [...rule.contentLevels],
    languages: [...rule.languages],
    parameters: { ...rule.parameters },
  }));
  return {
    id: template.id,
    name: template.name.trim(),
    description: template.description.trim(),
    ruleNumbers: buildTemplateRuleNumbers(rules),
    rules,
  };
}

const TEMPLATE_MATCH_PRODUCT: Readonly<Record<string, string>> = {
  "prod-mon-620": "tpl-minimal",
  "prod-ems-overseas": "tpl-terminology",
  "prod-ai-vision": "tpl-ui-baseline",
  "prod-bzt": "tpl-alarm-strict",
};

export function makeSeedRules(): ProductRule[] {
  const products = listProductNodes();
  const templates = makeSeedTemplates();
  return products.flatMap((product, productIndex) => {
    const strict = STRICT_RULE_PRODUCT_IDS.has(product.id);
    const mode: RuleMode = product.id === "prod-toolbox" ? "blacklist" : "whitelist";
    const baseSpaces = rotate(RULE_SPACE_OPTIONS, productIndex).slice(0, 6);
    const baseLevels = rotate(RULE_CONTENT_LEVEL_OPTIONS, productIndex).slice(0, 5);
    const matchedTemplate = templates.find((tpl) => tpl.id === TEMPLATE_MATCH_PRODUCT[product.id]);
    return QUALITY_RULE_DEFINITIONS.map((definition) => {
      const severity: RuleSeverity =
        definition.number === 1 && strict ? "block" : definition.defaultSeverity;
      let spaces = baseSpaces;
      let contentLevels = baseLevels;
      if (definition.number === 4) {
        spaces = baseSpaces.filter((space) => space !== "术语库" && space !== "鉴权");
        contentLevels = baseLevels.filter((level) => level !== "正文" && level !== "错误消息");
      }
      if (definition.number === 7) {
        spaces = baseSpaces.filter((space) => space !== "术语库");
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
      const baseRule = makeProductRule(definition.number, product.id, product.name, {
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
      const templateRule = matchedTemplate?.rules.find((rule) => rule.number === definition.number);
      if (!templateRule) return baseRule;
      return {
        ...baseRule,
        name: templateRule.name,
        description: templateRule.description,
        enabled: templateRule.enabled,
        severity: templateRule.severity,
        mode,
        spaces: [...templateRule.spaces],
        contentLevels: [...templateRule.contentLevels],
        languages: [...templateRule.languages],
        parameters: { ...templateRule.parameters },
      };
    });
  });
}

export function makeSeedTemplates(): RuleTemplate[] {
  const uiSpaces = ["界面", "菜单", "设置"];
  const uiLevels = ["按钮", "标题", "提示语", "表头"];
  const alertSpaces = ["告警"];
  const alertLevels = ["标题", "提示语", "错误消息"];

  const uiBaselineRules: TemplateRule[] = [
    makeTemplateRule(0, "tpl-ui-baseline-rule-0", {
      severity: "report",
      spaces: [...ALL_SPACES],
      contentLevels: [...ALL_CONTENT_LEVELS],
    }),
    makeTemplateRule(1, "tpl-ui-baseline-rule-1", {
      severity: "report",
      spaces: uiSpaces,
      contentLevels: uiLevels,
    }),
    makeTemplateRule(2, "tpl-ui-baseline-rule-2", {
      severity: "block",
      spaces: uiSpaces,
      contentLevels: uiLevels,
    }),
    makeTemplateRule(3, "tpl-ui-baseline-rule-3", {
      severity: "block",
      spaces: uiSpaces,
      contentLevels: uiLevels,
    }),
    makeTemplateRule(4, "tpl-ui-baseline-rule-4", {
      severity: "report",
      spaces: uiSpaces,
      contentLevels: uiLevels,
    }),
    makeTemplateRule(5, "tpl-ui-baseline-rule-5", {
      severity: "report",
      spaces: uiSpaces,
      contentLevels: uiLevels,
      parameters: { purityThreshold: 0.3 },
    }),
    makeTemplateRule(7, "tpl-ui-baseline-rule-7", {
      severity: "report",
      spaces: uiSpaces,
      contentLevels: uiLevels,
      parameters: { maxBytes: 120 },
    }),
  ];

  const alarmStrictRules: TemplateRule[] = [
    makeTemplateRule(0, "tpl-alarm-strict-rule-0", {
      severity: "report",
      spaces: [...ALL_SPACES],
      contentLevels: [...ALL_CONTENT_LEVELS],
    }),
    makeTemplateRule(1, "tpl-alarm-strict-rule-1", {
      severity: "block",
      spaces: alertSpaces,
      contentLevels: alertLevels,
    }),
    makeTemplateRule(2, "tpl-alarm-strict-rule-2", {
      severity: "block",
      spaces: alertSpaces,
      contentLevels: alertLevels,
    }),
    makeTemplateRule(3, "tpl-alarm-strict-rule-3", {
      severity: "block",
      spaces: alertSpaces,
      contentLevels: alertLevels,
    }),
    makeTemplateRule(4, "tpl-alarm-strict-rule-4", {
      severity: "report",
      spaces: alertSpaces,
      contentLevels: alertLevels,
    }),
    makeTemplateRule(5, "tpl-alarm-strict-rule-5", {
      severity: "report",
      spaces: alertSpaces,
      contentLevels: alertLevels,
      parameters: { purityThreshold: 0.2 },
    }),
    makeTemplateRule(7, "tpl-alarm-strict-rule-7", {
      severity: "report",
      spaces: alertSpaces,
      contentLevels: alertLevels,
      parameters: { maxBytes: 80 },
    }),
  ];

  const terminologyRules: TemplateRule[] = [
    makeTemplateRule(1, "tpl-terminology-rule-1", {
      severity: "report",
      spaces: [...ALL_SPACES],
      contentLevels: [...ALL_CONTENT_LEVELS],
    }),
    makeTemplateRule(4, "tpl-terminology-rule-4", {
      severity: "report",
      spaces: [...ALL_SPACES],
      contentLevels: [...ALL_CONTENT_LEVELS],
    }),
    makeTemplateRule(5, "tpl-terminology-rule-5", {
      severity: "report",
      spaces: [...ALL_SPACES],
      contentLevels: [...ALL_CONTENT_LEVELS],
      parameters: { purityThreshold: 0.3 },
    }),
    makeTemplateRule(6, "tpl-terminology-rule-6", {
      severity: "report",
      spaces: [...ALL_SPACES],
      contentLevels: [...ALL_CONTENT_LEVELS],
    }),
  ];

  const minimalRules: TemplateRule[] = [
    makeTemplateRule(2, "tpl-minimal-rule-2", {
      severity: "block",
      spaces: [...ALL_SPACES],
      contentLevels: [...ALL_CONTENT_LEVELS],
    }),
    makeTemplateRule(3, "tpl-minimal-rule-3", {
      severity: "block",
      spaces: [...ALL_SPACES],
      contentLevels: [...ALL_CONTENT_LEVELS],
    }),
    makeTemplateRule(7, "tpl-minimal-rule-7", {
      severity: "report",
      spaces: [...ALL_SPACES],
      contentLevels: [...ALL_CONTENT_LEVELS],
      parameters: { maxBytes: 120 },
    }),
  ];

  return [
    {
      id: "tpl-ui-baseline",
      name: "界面文案基线",
      description: "适用于界面、菜单与设置类文案；阻断占位符与异常字符，其余问题提示处理。",
      ruleNumbers: buildTemplateRuleNumbers(uiBaselineRules),
      rules: uiBaselineRules,
    },
    {
      id: "tpl-alarm-strict",
      name: "告警与错误消息（严格）",
      description: "告警与错误消息必须完整且占位符一致；缺译、异常字符与超出长度上限均阻断。",
      ruleNumbers: buildTemplateRuleNumbers(alarmStrictRules),
      rules: alarmStrictRules,
    },
    {
      id: "tpl-terminology",
      name: "术语与实体消歧",
      description: "用于术语库与翻译审查场景；重点关注缺译、翻译纯度、连续空格与词条唯一性。",
      ruleNumbers: buildTemplateRuleNumbers(terminologyRules),
      rules: terminologyRules,
    },
    {
      id: "tpl-minimal",
      name: "轻量发布门禁",
      description: "仅保留占位符、异常字符与字符长度校验，适合快速迭代产品。",
      ruleNumbers: buildTemplateRuleNumbers(minimalRules),
      rules: minimalRules,
    },
  ];
}

export function makeNewTaskDraft(): ConfigCenterData["tasks"][number] {
  return {
    id: "",
    name: "",
    description: "",
    enabled: true,
    scriptId: "script-glossary-check",
    productIds: [],
    cadence: "daily",
    weekday: 1,
    monthDay: 1,
    customSchedule: "",
    time: "02:00",
    timezone: DEFAULT_TIMEZONE,
    params: [],
  };
}

export function makeSeedTasks(): ConfigCenterData["tasks"] {
  return [
    {
      id: "task-glossary-nightly",
      name: "夜间术语检查",
      description: "只写术语检查与索引派生状态，不改译文、不提交。",
      enabled: true,
      scriptId: "script-glossary-check",
      productIds: [],
      cadence: "daily",
      weekday: 1,
      monthDay: 1,
      customSchedule: "",
      time: "02:00",
      timezone: DEFAULT_TIMEZONE,
      params: [{ key: "batch", value: "50" }],
    },
    {
      id: "task-sync-nightly",
      name: "夜间同步兜底",
      description: "仅对活跃产品执行同步与兜底提交，冲突时挂起。",
      enabled: true,
      scriptId: "script-sync-fallback",
      productIds: ["prod-develop"],
      cadence: "daily",
      weekday: 1,
      monthDay: 1,
      customSchedule: "",
      time: "03:00",
      timezone: DEFAULT_TIMEZONE,
      params: [
        { key: "strategy", value: "A" },
        { key: "chunk", value: "20" },
      ],
    },
    {
      id: "task-glossary-weekly",
      name: "周一全量术语检查",
      description: "每周一凌晨执行全量术语检查与索引刷新。",
      enabled: true,
      scriptId: "script-glossary-check",
      productIds: [],
      cadence: "weekly",
      weekday: 1,
      monthDay: 1,
      customSchedule: "",
      time: "02:30",
      timezone: DEFAULT_TIMEZONE,
      params: [{ key: "scope", value: "all" }],
    },
    {
      id: "task-sync-monthly",
      name: "月度同步巡检",
      description: "每月对监控产品执行一次同步巡检与兜底提交。",
      enabled: false,
      scriptId: "script-sync-fallback",
      productIds: ["prod-mon-cn-1120"],
      cadence: "monthly",
      weekday: 1,
      monthDay: 1,
      customSchedule: "",
      time: "04:00",
      timezone: DEFAULT_TIMEZONE,
      params: [],
    },
  ];
}

export function makeSeedVectorBase(): VectorBase {
  return {
    id: "vector-base",
    name: "全局向量基座",
    model: "bge-m3",
    semanticWeight: 0.7,
    keywordWeight: 0.3,
    topK: 20,
    timeoutMs: 3000,
    indexState: "READY",
  };
}

export function makeSeedVectorScenes(): VectorScene[] {
  return [
    {
      key: VECTOR_SCENE_KEYS[0],
      label: "词条相似推荐",
      description: "词条管理相似译文推荐",
      enabled: true,
      weights: { semanticWeight: 0.7, keywordWeight: 0.3 },
      topK: 10,
      threshold: 0.6,
      indexState: "READY",
      group: "entries",
    },
    {
      key: VECTOR_SCENE_KEYS[1],
      label: "术语相似推荐",
      description: "术语库相似术语推荐",
      enabled: true,
      weights: { semanticWeight: 0.8, keywordWeight: 0.2 },
      topK: 10,
      threshold: 0.65,
      indexState: "READY",
      group: "glossary",
    },
    {
      key: VECTOR_SCENE_KEYS[2],
      label: "术语聚类质检",
      description: "术语库聚类质检",
      enabled: true,
      weights: { semanticWeight: 0.75, keywordWeight: 0.25 },
      topK: 15,
      threshold: 0.7,
      indexState: "READY",
      group: "glossary",
    },
    {
      key: VECTOR_SCENE_KEYS[3],
      label: "首页 CI 护栏消歧",
      description: "首页相似异译护栏",
      enabled: true,
      weights: { semanticWeight: 0.6, keywordWeight: 0.4 },
      topK: 8,
      threshold: 0.55,
      indexState: "READY",
      group: "review",
    },
  ];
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
  "搜索术语",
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
  const departments = makeSeedDepartments();
  return {
    version: 2,
    archivedProductIds: ["prod-base-entries"],
    departments,
    users: makeSeedUsers(departments),
    productRepoInfos: makeSeedProductRepoInfos(),
    rules: makeSeedRules(),
    templates: makeSeedTemplates(),
    tasks: makeSeedTasks(),
    vectorBase: makeSeedVectorBase(),
    vectorScenes: makeSeedVectorScenes(),
    sampleEntries: makeSeedSampleEntries(),
  };
}

export function findRuleProducts(
  rules: readonly ProductRule[]
): Array<{ productId: string; branch: string }> {
  const seen = new Set<string>();
  const out: Array<{ productId: string; branch: string }> = [];
  for (const r of rules) {
    const key = `${r.productId}::${r.branch}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ productId: r.productId, branch: r.branch });
    }
  }
  return out;
}

export function productName(productId: string): string {
  const node = listProductNodes(PRODUCT_TREE_SEED).find((p) => p.id === productId);
  return node?.name ?? productId;
}

export const CADENCE_OPTIONS: readonly { value: Cadence; label: string; hint: string }[] = [
  { value: "daily", label: "每天", hint: "每日固定时间执行" },
  { value: "weekday", label: "工作日", hint: "周一至周五执行" },
  { value: "weekly", label: "每周", hint: "每周指定一天执行" },
  { value: "monthly", label: "每月", hint: "每月指定日期执行" },
  { value: "custom", label: "自定义", hint: "用文字描述执行频率" },
];

export const WEEKDAY_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 1, label: "周一" },
  { value: 2, label: "周二" },
  { value: 3, label: "周三" },
  { value: 4, label: "周四" },
  { value: 5, label: "周五" },
  { value: 6, label: "周六" },
  { value: 7, label: "周日" },
];

export const TIMEZONE_OPTIONS: readonly { value: string; label: string; offset: string }[] = [
  { value: "Asia/Shanghai", label: "Asia/Shanghai", offset: "UTC+08:00" },
  { value: "Asia/Tokyo", label: "Asia/Tokyo", offset: "UTC+09:00" },
  { value: "UTC", label: "UTC", offset: "UTC+00:00" },
  { value: "Europe/London", label: "Europe/London", offset: "UTC+00:00" },
  { value: "America/New_York", label: "America/New_York", offset: "UTC-05:00" },
];

export function cadenceLabel(cadence: Cadence): string {
  return CADENCE_OPTIONS.find((option) => option.value === cadence)?.label ?? cadence;
}

export function weekdayLabel(weekday: number): string {
  return WEEKDAY_OPTIONS.find((option) => option.value === weekday)?.label ?? `周${weekday}`;
}

export function timezoneLabel(timezone: string): string {
  const option = TIMEZONE_OPTIONS.find((item) => item.value === timezone);
  return option ? `${option.label} (${option.offset})` : timezone;
}

export function describeSchedule(
  task: Pick<
    ConfigCenterData["tasks"][number],
    "cadence" | "time" | "weekday" | "monthDay" | "customSchedule" | "timezone"
  >
): string {
  const repeat =
    task.cadence === "daily"
      ? "每天"
      : task.cadence === "weekday"
        ? "工作日"
        : task.cadence === "weekly"
          ? `每${weekdayLabel(task.weekday ?? 1)}`
          : task.cadence === "monthly"
            ? `每月 ${task.monthDay ?? 1} 日`
            : task.customSchedule?.trim() || "自定义";
  return `${repeat} · ${task.time} · ${task.timezone}`;
}

export function ruleLanguageLabel(language: string): string {
  const label = RULE_LANGUAGE_LABELS[language];
  return label ? `${label} (${language})` : language;
}

export { QUALITY_RULE_DEFINITIONS, qualityRuleDefinition };
