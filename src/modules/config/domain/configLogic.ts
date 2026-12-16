import {
  AutomationScripts,
  type Cadence,
  type ConfigCenterData,
  type ConfigDepartment,
  type ConfigTabId,
  type ConfigUser,
  EMPTY_GRANT,
  MENU_TREE,
  type PermissionGrant,
  type ProductRepoInfo,
  type ProductRule,
  type RuleMode,
  type RuleTemplate,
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

export function deriveTemplateUsage(
  templates: readonly RuleTemplate[],
  rules: readonly ProductRule[]
): RuleTemplate[] {
  return templates.map((tpl) => {
    const selected = new Set<string>();
    for (const rule of rules) {
      if (tpl.ruleNumbers.includes(rule.number)) {
        selected.add(rule.productId);
      }
    }
    return { ...tpl, selectedByProductIds: Array.from(selected) };
  });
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

export function validateAutomationTask(
  task: {
    scriptId: string;
    productIds: string[];
    params: { key: string; value: string }[];
    time?: string;
  },
  archivedProductIds: readonly string[] = []
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const script = AutomationScripts.find((s) => s.id === task.scriptId);
  if (!script) errors.push("未知脚本");
  const keys = task.params.map((p) => p.key.trim()).filter(Boolean);
  if (new Set(keys).size !== keys.length) errors.push("参数 key 重复");
  if (task.time !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(task.time)) {
    errors.push("执行时间必须是 HH:mm");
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

export function makeSeedRules(): ProductRule[] {
  const products = listProductNodes().slice(0, 6);
  const spaces = ["界面", "告警", "设置"];
  const contentLevels = ["按钮", "提示语", "标题"];
  const languages = ["zh-CN", "en-US", "ja-JP", "de-DE"];
  return products.map((p, pi) => ({
    id: `rule-${p.id}-0`,
    productId: p.id,
    branch: p.name,
    number: pi % 8,
    name: `规则 ${pi % 8}`,
    description: `${p.name} 基础可信度规则`,
    enabled: true,
    mode: "whitelist",
    spaces: [spaces[pi % spaces.length]],
    contentLevels: [contentLevels[pi % contentLevels.length]],
    languages: [languages[pi % languages.length]],
  }));
}

export function makeSeedTemplates(): RuleTemplate[] {
  return [
    {
      id: "tpl-ui-basic",
      name: "界面基础模板",
      description: "覆盖界面类基础词条",
      ruleNumbers: [0, 1],
      rules: [
        {
          id: "tpl-rule-0",
          number: 0,
          name: "规则 0",
          description: "界面规则",
          enabled: true,
          mode: "whitelist",
          spaces: ["界面"],
          contentLevels: ["按钮"],
          languages: ["zh-CN"],
        },
      ],
    },
  ];
}

export function makeSeedTasks(): ConfigCenterData["tasks"] {
  return [
    {
      id: "task-glossary-nightly",
      name: "夜间术语检查",
      description: "只写术语检查与索引派生状态",
      enabled: true,
      scriptId: "script-glossary-check",
      productIds: [],
      cadence: "daily",
      time: "02:00",
      params: [{ key: "batch", value: "50" }],
    },
    {
      id: "task-sync-nightly",
      name: "夜间同步兜底",
      description: "仅对活跃产品执行同步与兜底提交",
      enabled: true,
      scriptId: "script-sync-fallback",
      productIds: ["prod-develop"],
      cadence: "daily",
      time: "03:00",
      params: [
        { key: "strategy", value: "A" },
        { key: "chunk", value: "20" },
      ],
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

export function makeSeedSampleEntries(): ConfigCenterData["sampleEntries"] {
  const products = listProductNodes().slice(0, 6);
  const spaces = ["界面", "告警", "设置"];
  const contentLevels = ["按钮", "提示语", "标题"];
  const languages = ["zh-CN", "en-US", "ja-JP", "de-DE"];
  const entries: ConfigCenterData["sampleEntries"] = [];
  for (const p of products) {
    for (let i = 0; i < 12; i += 1) {
      entries.push({
        id: `sample-${p.id}-${i}`,
        term: `词条 ${i}`,
        productId: p.id,
        space: spaces[i % spaces.length],
        contentLevel: contentLevels[i % contentLevels.length],
        language: languages[i % languages.length],
      });
    }
  }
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

export function cadenceLabel(cadence: Cadence): string {
  return cadence === "daily"
    ? "每天"
    : cadence === "weekly"
      ? "每周"
      : cadence === "monthly"
        ? "每月"
        : "一次性";
}
