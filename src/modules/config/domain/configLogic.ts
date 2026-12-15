import type {
  ConfigCenterData,
  ConfigPermission,
  ConfigProduct,
  ConfigSampleEntry,
  ProductRule,
  RuleTemplate,
} from "@/shared/contracts/configCenter";

export interface DepartmentPermissionUpdate {
  data: ConfigCenterData;
  affectedUsers: string[];
}

/** Update a department ceiling and immediately remove permissions it no longer grants. */
export function updateDepartmentPermissionCeiling(
  data: ConfigCenterData,
  departmentId: string,
  permission: ConfigPermission,
  allowed: boolean
): DepartmentPermissionUpdate {
  const department = data.departments.find((item) => item.id === departmentId);
  if (!department || department.readOnly) {
    return { data, affectedUsers: [] };
  }

  const ceiling = new Set(department.permissionCeiling);
  if (allowed) ceiling.add(permission);
  else ceiling.delete(permission);

  const departments = data.departments.map((item) =>
    item.id === departmentId ? { ...item, permissionCeiling: [...ceiling] } : item
  );
  const nextDepartment = departments.find((item) => item.id === departmentId);
  if (!nextDepartment) return { data, affectedUsers: [] };

  const affectedUsers: string[] = [];
  const users = data.users.map((user) => {
    if (user.departmentId !== departmentId) return user;
    const permissions = user.permissions.filter((item) =>
      nextDepartment.permissionCeiling.includes(item)
    );
    if (permissions.length !== user.permissions.length) affectedUsers.push(user.displayName);
    return { ...user, permissions };
  });

  return { data: { ...data, departments, users }, affectedUsers };
}

/** Apply a rule's three filters as an AND; empty dimensions deliberately match nothing. */
export function getRuleMatches(
  rule: ProductRule,
  sampleEntries: ConfigSampleEntry[]
): ConfigSampleEntry[] {
  if (!rule.spaces.length || !rule.contentLevels.length || !rule.languages.length) return [];

  return sampleEntries.filter(
    (entry) =>
      entry.productId === rule.productId &&
      rule.spaces.includes(entry.space) &&
      rule.contentLevels.includes(entry.contentLevel) &&
      rule.languages.includes(entry.language)
  );
}

export interface ProductRuleImportDiff {
  added: ProductRule[];
  changed: ProductRule[];
  unchanged: ProductRule[];
}

export function getProductRuleImportDiff(
  existingRules: ProductRule[],
  incomingRules: ProductRule[],
  productId: string
): ProductRuleImportDiff {
  const existingById = new Map(
    existingRules.filter((rule) => rule.productId === productId).map((rule) => [rule.id, rule])
  );
  const added: ProductRule[] = [];
  const changed: ProductRule[] = [];
  const unchanged: ProductRule[] = [];

  for (const rule of incomingRules.filter((item) => item.productId === productId)) {
    const existing = existingById.get(rule.id);
    if (!existing) {
      added.push(rule);
      continue;
    }
    if (JSON.stringify(existing) === JSON.stringify(rule)) unchanged.push(rule);
    else changed.push(rule);
  }

  return { added, changed, unchanged };
}

export function applyProductRuleImport(
  existingRules: ProductRule[],
  incomingRules: ProductRule[],
  productId: string
): ProductRule[] {
  const importedById = new Map(
    incomingRules.filter((rule) => rule.productId === productId).map((rule) => [rule.id, rule])
  );
  const importedMode = incomingRules.find((rule) => rule.productId === productId)?.mode;
  const merged = existingRules.map((rule) => {
    if (rule.productId !== productId) return rule;
    const imported = importedById.get(rule.id);
    return imported ?? (importedMode ? { ...rule, mode: importedMode } : rule);
  });
  const knownIds = new Set(existingRules.map((rule) => rule.id));
  return [
    ...merged,
    ...incomingRules.filter((rule) => rule.productId === productId && !knownIds.has(rule.id)),
  ];
}

export interface RuleTemplateApplyResult {
  rules: ProductRule[];
  appliedProductIds: string[];
  appliedRuleCount: number;
  missingRuleNumbers: number[];
}

/** Apply source-product rules selected by a template to each configured target product. */
export function applyRuleTemplate(
  rules: ProductRule[],
  template: RuleTemplate,
  sourceProductId: string,
  products: ConfigProduct[]
): RuleTemplateApplyResult {
  const sourceRules = new Map(
    rules.filter((rule) => rule.productId === sourceProductId).map((rule) => [rule.number, rule])
  );
  const nextRules = [...rules];
  const appliedProductIds: string[] = [];
  const missingRuleNumbers = new Set<number>();
  let appliedRuleCount = 0;

  for (const targetProductId of new Set(template.targetProductIds)) {
    const targetProduct = products.find((product) => product.id === targetProductId);
    if (!targetProduct) continue;

    const targetRules = nextRules.filter((rule) => rule.productId === targetProductId);
    const targetMode =
      targetRules[0]?.mode ?? sourceRules.values().next().value?.mode ?? "whitelist";
    let productRuleCount = 0;

    for (const number of new Set(template.ruleNumbers)) {
      const sourceRule = sourceRules.get(number);
      if (!sourceRule) {
        missingRuleNumbers.add(number);
        continue;
      }

      const existingIndex = nextRules.findIndex(
        (rule) => rule.productId === targetProductId && rule.number === number
      );
      const existingRule = existingIndex >= 0 ? nextRules[existingIndex] : undefined;
      const targetRule: ProductRule = {
        ...sourceRule,
        id: existingRule?.id ?? `${targetProductId}-rule-${number}`,
        productId: targetProductId,
        branch: targetProduct.branch,
        mode: targetMode,
        spaces: [...sourceRule.spaces],
        contentLevels: [...sourceRule.contentLevels],
        languages: [...sourceRule.languages],
      };

      if (existingIndex >= 0) nextRules[existingIndex] = targetRule;
      else nextRules.push(targetRule);
      productRuleCount += 1;
      appliedRuleCount += 1;
    }

    if (productRuleCount > 0) appliedProductIds.push(targetProductId);
  }

  return {
    rules: nextRules,
    appliedProductIds,
    appliedRuleCount,
    missingRuleNumbers: [...missingRuleNumbers],
  };
}
