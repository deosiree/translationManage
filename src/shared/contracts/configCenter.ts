import { z } from "zod";

export const ConfigPermissionSchema = z.enum([
  "entries:read",
  "entries:edit",
  "entries:review",
  "sync:commit",
  "config:permissions:edit",
  "config:rules:edit",
  "config:automation:edit",
]);
export type ConfigPermission = z.infer<typeof ConfigPermissionSchema>;

export const ConfigDepartmentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  permissionCeiling: z.array(ConfigPermissionSchema),
  readOnly: z.boolean().default(false),
});
export type ConfigDepartment = z.infer<typeof ConfigDepartmentSchema>;

export const ConfigUserSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  departmentId: z.string().min(1),
  permissions: z.array(ConfigPermissionSchema),
  role: z.string().min(1),
});
export type ConfigUser = z.infer<typeof ConfigUserSchema>;

export const RepositoryPathMappingSchema = z.object({
  id: z.string().min(1),
  departmentId: z.string().min(1),
  repository: z.string().min(1),
  branch: z.string().min(1),
  path: z.string().min(1),
});

export const ConfigProductSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  branch: z.string().min(1),
  status: z.enum(["active", "archived"]),
});
export type ConfigProduct = z.infer<typeof ConfigProductSchema>;

export const RuleModeSchema = z.enum(["whitelist", "blacklist"]);
export type RuleMode = z.infer<typeof RuleModeSchema>;

export const ProductRuleSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  branch: z.string().min(1),
  number: z.number().int().min(0).max(7),
  name: z.string().min(1),
  enabled: z.boolean(),
  mode: RuleModeSchema,
  spaces: z.array(z.string()),
  contentLevels: z.array(z.string()),
  languages: z.array(z.string()),
});
export type ProductRule = z.infer<typeof ProductRuleSchema>;

export const RuleTemplateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  ruleNumbers: z.array(z.number().int().min(0).max(7)),
  targetProductIds: z.array(z.string()),
});
export type RuleTemplate = z.infer<typeof RuleTemplateSchema>;

export const NightlyAutomationSchema = z.object({
  productId: z.string().min(1),
  enabled: z.boolean(),
  glossaryCheck: z.object({
    enabled: z.boolean(),
    runAt: z.string().min(1),
    refreshIndex: z.boolean(),
  }),
  sync: z.object({
    enabled: z.boolean(),
    strategy: z.enum(["A", "B"]),
    runCi: z.boolean(),
    chunkSize: z.number().int().min(1),
    yieldAtCheckpoint: z.boolean(),
  }),
});
export type NightlyAutomation = z.infer<typeof NightlyAutomationSchema>;

export const VectorIndexStateSchema = z.enum(["READY", "STALE", "DEGRADED"]);
export type VectorIndexState = z.infer<typeof VectorIndexStateSchema>;

export const VectorSceneSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  enabled: z.boolean(),
  semanticWeight: z.number().min(0).max(1),
  topK: z.number().int().min(1).max(100),
  threshold: z.number().min(0).max(1),
  indexState: VectorIndexStateSchema,
  schemaJson: z.string().refine((value) => {
    try {
      JSON.parse(value);
      return true;
    } catch {
      return false;
    }
  }, "场景输入 Schema 必须是合法 JSON"),
});
export type VectorScene = z.infer<typeof VectorSceneSchema>;

export const ConfigSampleEntrySchema = z.object({
  id: z.string().min(1),
  term: z.string().min(1),
  productId: z.string().min(1),
  space: z.string().min(1),
  contentLevel: z.string().min(1),
  language: z.string().min(1),
});
export type ConfigSampleEntry = z.infer<typeof ConfigSampleEntrySchema>;

export const ConfigCenterDataSchema = z
  .object({
    departments: z.array(ConfigDepartmentSchema),
    users: z.array(ConfigUserSchema),
    pathMappings: z.array(RepositoryPathMappingSchema),
    products: z.array(ConfigProductSchema),
    rules: z.array(ProductRuleSchema),
    templates: z.array(RuleTemplateSchema),
    automation: z.array(NightlyAutomationSchema),
    vectorBase: z.object({
      model: z.string().min(1),
      semanticWeight: z.number().min(0).max(1),
      keywordWeight: z.number().min(0).max(1),
      topK: z.number().int().min(1).max(100),
      timeoutMs: z.number().int().min(1),
      indexState: VectorIndexStateSchema,
    }),
    scenes: z.array(VectorSceneSchema),
    sampleEntries: z.array(ConfigSampleEntrySchema),
    simulateMirrorFailure: z.boolean().default(false),
  })
  .superRefine((data, context) => {
    if (Math.abs(data.vectorBase.semanticWeight + data.vectorBase.keywordWeight - 1) > 0.001) {
      context.addIssue({
        code: "custom",
        path: ["vectorBase"],
        message: "语义权重与关键词权重之和必须为 1",
      });
    }

    const sceneKeys = new Set<string>();
    for (const [index, scene] of data.scenes.entries()) {
      if (sceneKeys.has(scene.key)) {
        context.addIssue({
          code: "custom",
          path: ["scenes", index, "key"],
          message: `scene_key 重复：${scene.key}`,
        });
      }
      sceneKeys.add(scene.key);
    }

    const departments = new Map(data.departments.map((department) => [department.id, department]));
    for (const [index, mapping] of data.pathMappings.entries()) {
      if (!departments.has(mapping.departmentId)) {
        context.addIssue({
          code: "custom",
          path: ["pathMappings", index, "departmentId"],
          message: "仓库路径映射必须绑定已配置的部门",
        });
      }
    }
    for (const [index, user] of data.users.entries()) {
      const department = departments.get(user.departmentId);
      if (!department) {
        context.addIssue({
          code: "custom",
          path: ["users", index, "departmentId"],
          message: "用户必须属于已配置的部门",
        });
        continue;
      }
      if (
        department.readOnly &&
        user.permissions.some((permission) => permission !== "entries:read")
      ) {
        context.addIssue({
          code: "custom",
          path: ["users", index, "permissions"],
          message: "只读部门用户不能持有写权限",
        });
      }
      if (
        user.permissions.some((permission) => !department.permissionCeiling.includes(permission))
      ) {
        context.addIssue({
          code: "custom",
          path: ["users", index, "permissions"],
          message: "用户权限不能超出部门上限",
        });
      }
    }

    const products = new Map(data.products.map((product) => [product.id, product]));
    const ruleGroups = new Map<string, ProductRule[]>();
    for (const [index, rule] of data.rules.entries()) {
      const product = products.get(rule.productId);
      if (!product) {
        context.addIssue({
          code: "custom",
          path: ["rules", index, "productId"],
          message: "规则必须绑定已配置的产品",
        });
        continue;
      }
      if (rule.branch !== product.branch) {
        context.addIssue({
          code: "custom",
          path: ["rules", index, "branch"],
          message: "规则分支必须与产品分支一致",
        });
      }
      if (
        rule.enabled &&
        !data.sampleEntries.some(
          (entry) =>
            entry.productId === rule.productId &&
            rule.spaces.includes(entry.space) &&
            rule.contentLevels.includes(entry.contentLevel) &&
            rule.languages.includes(entry.language)
        )
      ) {
        context.addIssue({
          code: "custom",
          path: ["rules", index],
          message: `规则 ${rule.number} 的空间、内容和语种 AND 交集为空`,
        });
      }
      const groupKey = `${rule.productId}:${rule.branch}`;
      ruleGroups.set(groupKey, [...(ruleGroups.get(groupKey) ?? []), rule]);
    }

    for (const [groupKey, rules] of ruleGroups) {
      const numbers = rules.map((rule) => rule.number);
      if (new Set(numbers).size !== numbers.length) {
        context.addIssue({
          code: "custom",
          path: ["rules"],
          message: `产品分支 ${groupKey} 存在重复规则编号`,
        });
      }
      if (new Set(rules.map((rule) => rule.mode)).size > 1) {
        context.addIssue({
          code: "custom",
          path: ["rules"],
          message: `产品分支 ${groupKey} 不能同时使用白名单和黑名单`,
        });
      }
    }

    const targetProductIds = new Set(data.products.map((product) => product.id));
    for (const [index, template] of data.templates.entries()) {
      if (template.targetProductIds.some((id) => !targetProductIds.has(id))) {
        context.addIssue({
          code: "custom",
          path: ["templates", index, "targetProductIds"],
          message: "模板下发范围必须选择已配置的产品",
        });
      }
    }

    for (const [index, automation] of data.automation.entries()) {
      const product = products.get(automation.productId);
      if (!product) {
        context.addIssue({
          code: "custom",
          path: ["automation", index, "productId"],
          message: "夜间自动化必须绑定已配置的产品",
        });
      } else if (product.status === "archived" && automation.enabled) {
        context.addIssue({
          code: "custom",
          path: ["automation", index, "enabled"],
          message: "已归档产品不能启用夜间自动化",
        });
      }
    }

    const sceneKeysInData = new Set(data.scenes.map((scene) => scene.key));
    for (const sceneKey of BUILT_IN_SCENE_KEYS) {
      if (!sceneKeysInData.has(sceneKey)) {
        context.addIssue({
          code: "custom",
          path: ["scenes"],
          message: `缺少内置 scene_key：${sceneKey}`,
        });
      }
    }
  });
export type ConfigCenterData = z.infer<typeof ConfigCenterDataSchema>;

export const CONFIG_PERMISSION_LABELS: Readonly<Record<ConfigPermission, string>> = {
  "entries:read": "查看词条",
  "entries:edit": "编辑词条",
  "entries:review": "审校词条",
  "sync:commit": "提交同步",
  "config:permissions:edit": "编辑权限与路径",
  "config:rules:edit": "编辑产品规则",
  "config:automation:edit": "编辑夜间自动化",
};

export const BUILT_IN_SCENE_KEYS = [
  "entry.search_recommend",
  "glossary.search_recommend",
  "glossary.cluster_qc",
  "dashboard.ci_guard_disambiguation",
] as const;
