import { z } from "zod";
import { GlossaryLanguageKeySchema } from "./glossary";

// ---------------------------------------------------------------------------
// 1. Global Dynamic Menu Tree (Nebula simplified — no apis, no projectId,
//    no isSystemOnly, no multi-language object)
// ---------------------------------------------------------------------------

export const CONFIG_MENU_NODE_TYPES = ["directory", "page", "function"] as const;
export const ConfigMenuNodeTypeSchema = z.enum(CONFIG_MENU_NODE_TYPES);
export type ConfigMenuNodeType = z.infer<typeof ConfigMenuNodeTypeSchema>;

export const ConfigMenuNodeSchema = z
  .object({
    id: z.string().min(1),
    parentId: z.string().min(1).nullable().default(null),
    name: z.string().trim().min(1, "菜单名称不能为空"),
    type: ConfigMenuNodeTypeSchema,
    routePath: z.string().trim().default(""),
    perm: z.string().trim().default(""),
    icon: z.string().trim().default(""),
    sort: z.number().int().min(0).default(0),
    isVisible: z.boolean().default(true),
    systemFixed: z.boolean().default(false),
  })
  .strict()
  .superRefine((node, ctx) => {
    if (node.type === "directory" || node.type === "page") {
      if (!node.routePath?.startsWith("/")) {
        ctx.addIssue({
          code: "custom",
          path: ["routePath"],
          message: "目录或页面节点必须填写以 / 开头的路由路径",
        });
      }
    } else {
      if (!node.parentId) {
        ctx.addIssue({
          code: "custom",
          path: ["parentId"],
          message: "功能项必须挂载在所属页面下",
        });
      }
      if (!node.perm) {
        ctx.addIssue({
          code: "custom",
          path: ["perm"],
          message: "功能项必须填写权限标识",
        });
      }
    }
  });
export type ConfigMenuNode = z.infer<typeof ConfigMenuNodeSchema>;

// ---------------------------------------------------------------------------
// 2. Simplified 2D RBAC User Model (one user = one role; no dept ceiling,
//    no productScopes)
// ---------------------------------------------------------------------------

export const UserStatusSchema = z.enum(["active", "disabled"]);
export type UserStatus = z.infer<typeof UserStatusSchema>;

export const UserPermissionGrantSchema = z
  .object({
    menuIds: z.array(z.string().min(1)),
    functionItemIds: z.array(z.string().min(1)),
  })
  .strict();
export type UserPermissionGrant = z.infer<typeof UserPermissionGrantSchema>;

export const EMPTY_USER_GRANT: UserPermissionGrant = {
  menuIds: [],
  functionItemIds: [],
};

export const ConfigUserSchema = z
  .object({
    id: z.string().min(1),
    username: z.string().trim().min(1, "登录账号不能为空"),
    displayName: z.string().trim().min(1, "用户姓名不能为空"),
    department: z.string().trim().default(""),
    email: z.string().trim().default(""),
    status: UserStatusSchema.default("active"),
    isSuperAdmin: z.boolean().default(false),
    grants: UserPermissionGrantSchema,
  })
  .strict();
export type ConfigUser = z.infer<typeof ConfigUserSchema>;

// ---------------------------------------------------------------------------
// 3. Product Quality Rules (0..7)
// ---------------------------------------------------------------------------

export const RuleModeSchema = z.enum(["whitelist", "blacklist"]);
export type RuleMode = z.infer<typeof RuleModeSchema>;

export const RuleSeveritySchema = z.enum(["block", "report"]);
export type RuleSeverity = z.infer<typeof RuleSeveritySchema>;

export const RuleParametersSchema = z.object({
  maxBytes: z.number().int().min(1).optional(),
  purityThreshold: z.number().min(0).max(1).optional(),
});
export type RuleParameters = z.infer<typeof RuleParametersSchema>;

export const RULE_NUMBERS: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7];

export interface QualityRuleDefinition {
  number: number;
  name: string;
  description: string;
  defaultSeverity: RuleSeverity;
  category: "结构" | "完整性" | "一致性" | "可读性" | "长度";
}

/** 与翻译审核 Demo 对齐的 0–7 规则定义；number 仅作为稳定内部键，不在界面展示。 */
export const QUALITY_RULE_DEFINITIONS: readonly QualityRuleDefinition[] = [
  {
    number: 0,
    name: "文件结构",
    description: "校验源文件列结构、空行、重复 key 与非法转义，避免导入后词典结构损坏。",
    defaultSeverity: "report",
    category: "结构",
  },
  {
    number: 1,
    name: "全部/部分缺译",
    description: "检测英文基准缺译或目标语种为空；严格产品可配置为阻断。",
    defaultSeverity: "report",
    category: "完整性",
  },
  {
    number: 2,
    name: "占位符一致性",
    description: "比对源文与译文中的 {name}、$" + "{name}、%s 等占位符集合，防止运行时格式化异常。",
    defaultSeverity: "block",
    category: "一致性",
  },
  {
    number: 3,
    name: "异常字符",
    description: "检测控制字符、零宽字符与不可见 BOM 等异常字符。",
    defaultSeverity: "block",
    category: "可读性",
  },
  {
    number: 4,
    name: "连续空格",
    description: "检测译文中的连续空格，避免界面文案排版异常。",
    defaultSeverity: "report",
    category: "可读性",
  },
  {
    number: 5,
    name: "翻译纯度",
    description: "非中文语种中中文字符占比超过阈值时给出提示，用于发现漏译。",
    defaultSeverity: "report",
    category: "可读性",
  },
  {
    number: 6,
    name: "词条唯一性/实体消歧",
    description: "发现重复源词条或同一实体多译，提示人工消歧。",
    defaultSeverity: "report",
    category: "一致性",
  },
  {
    number: 7,
    name: "字符长度限制",
    description: "按词条 maxByte 校验 UTF-8 字节数，超出界面长度限制时提示。",
    defaultSeverity: "report",
    category: "长度",
  },
];

export function qualityRuleDefinition(number: number): QualityRuleDefinition | undefined {
  return QUALITY_RULE_DEFINITIONS.find((definition) => definition.number === number);
}

export const RULE_SPACE_OPTIONS = [
  "界面",
  "告警",
  "设置",
  "菜单",
  "同步",
  "鉴权",
  "术语库",
  "首页",
] as const;

export const RULE_CONTENT_LEVEL_OPTIONS = [
  "按钮",
  "提示语",
  "标题",
  "正文",
  "菜单项",
  "表头",
  "错误消息",
] as const;

export const RULE_LANGUAGE_OPTIONS = ["en-US", "ru-RU", "es-ES", "fr-FR"] as const;

export const RULE_LANGUAGE_LABELS: Readonly<Record<string, string>> = {
  "en-US": "英语",
  "ru-RU": "俄语",
  "es-ES": "西班牙语",
  "fr-FR": "法语",
  "zh-CN": "中文",
  "ja-JP": "日语",
  "de-DE": "德语",
};

export const ProductRuleSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  branch: z.string().min(1),
  number: z.number().int().min(0).max(7),
  name: z.string().min(1),
  description: z.string().default(""),
  enabled: z.boolean(),
  severity: RuleSeveritySchema.default("report"),
  mode: RuleModeSchema,
  spaces: z.array(z.string()),
  contentLevels: z.array(z.string()),
  languages: z.array(z.string()),
  parameters: RuleParametersSchema.default({}),
});
export type ProductRule = z.infer<typeof ProductRuleSchema>;
export type TemplateRule = Omit<ProductRule, "productId" | "branch">;

// ---------------------------------------------------------------------------
// 4. Legacy Read-Only Compatibility Slice for glossary module (INV-01)
//    NOT rendered in /config UI; kept strictly so mockGlossaryAdapter and
//    tests/glossary/* remain intact until Issue #28 removes glossary.
// ---------------------------------------------------------------------------

export const VectorIndexStateSchema = z.enum([
  "UNINDEXED",
  "INDEXING",
  "READY",
  "STALE",
  "DEGRADED",
]);
export type VectorIndexState = z.infer<typeof VectorIndexStateSchema>;

export const VECTOR_SCENE_KEYS = [
  "entry.search_recommend",
  "glossary.search_recommend",
  "glossary.cluster_qc",
  "dashboard.ci_guard_disambiguation",
] as const;
export const VectorSceneKeySchema = z.string().min(1);
export type VectorSceneKey = z.infer<typeof VectorSceneKeySchema>;

export const VECTOR_GROUPS = ["entries", "glossary", "review"] as const;
export const VectorGroupSchema = z.enum(VECTOR_GROUPS);
export type VectorGroup = z.infer<typeof VectorGroupSchema>;

export const VectorWeightsSchema = z
  .object({
    semanticWeight: z.number().min(0).max(1),
    keywordWeight: z.number().min(0).max(1),
  })
  .refine((w) => Math.abs(w.semanticWeight + w.keywordWeight - 1) <= 0.001, {
    message: "语义权重与关键词权重之和必须为 1",
  });
export type VectorWeights = z.infer<typeof VectorWeightsSchema>;

export const VectorBaseSchema = z
  .object({
    id: z.literal("vector-base"),
    name: z.string().min(1),
    model: z.string().min(1),
    semanticWeight: z.number().min(0).max(1),
    keywordWeight: z.number().min(0).max(1),
    topK: z.number().int().min(1).max(100),
    timeoutMs: z.number().int().min(1),
    indexState: VectorIndexStateSchema,
  })
  .refine((base) => Math.abs(base.semanticWeight + base.keywordWeight - 1) <= 0.001, {
    message: "基座语义权重与关键词权重之和必须为 1",
  });
export type VectorBase = z.infer<typeof VectorBaseSchema>;

const VectorSceneFields = {
  key: VectorSceneKeySchema,
  label: z.string().min(1),
  description: z.string().default(""),
  enabled: z.boolean(),
  weights: VectorWeightsSchema,
  topK: z.number().int().min(1).max(100),
  threshold: z.number().min(0).max(1),
  indexState: VectorIndexStateSchema,
  group: VectorGroupSchema,
  productId: z.string().optional(),
};

export const GLOSSARY_CLUSTER_OPTIONS_DEFAULT = {
  useComment: true,
  useLanguage: true,
  languages: [],
  orphanRatioThreshold: 0.5,
};

export const GlossaryClusterOptionsSchema = z.object({
  useComment: z.boolean().default(GLOSSARY_CLUSTER_OPTIONS_DEFAULT.useComment),
  useLanguage: z.boolean().default(GLOSSARY_CLUSTER_OPTIONS_DEFAULT.useLanguage),
  languages: z.array(GlossaryLanguageKeySchema).default([]),
  orphanRatioThreshold: z.number().min(0).max(1).default(0.5),
});
export type GlossaryClusterOptions = z.infer<typeof GlossaryClusterOptionsSchema>;

const GlossaryClusterQcSceneSchema = z
  .object({
    ...VectorSceneFields,
    key: z.literal("glossary.cluster_qc"),
    clusterOptions: GlossaryClusterOptionsSchema.default(GLOSSARY_CLUSTER_OPTIONS_DEFAULT),
  })
  .strict();

const OtherVectorSceneSchema = z
  .object({
    ...VectorSceneFields,
    key: z.union([
      z.literal("entry.search_recommend"),
      z.literal("glossary.search_recommend"),
      z.literal("dashboard.ci_guard_disambiguation"),
      z.custom<`custom.${string}`>(
        (value): value is `custom.${string}` =>
          typeof value === "string" && value.startsWith("custom."),
        { message: "自定义向量场景 key 必须以 custom. 开头" }
      ),
    ]),
  })
  .strict();

export const VectorSceneSchema = z.union([GlossaryClusterQcSceneSchema, OtherVectorSceneSchema]);
export type VectorScene = z.infer<typeof VectorSceneSchema>;

// ---------------------------------------------------------------------------
// 5. Config Center Sections (4 modules) & Root Payload (v3)
// ---------------------------------------------------------------------------

export const CONFIG_SECTION_IDS = ["users", "menus", "rules", "environment"] as const;
export const ConfigSectionIdSchema = z.enum(CONFIG_SECTION_IDS);
export type ConfigSectionId = z.infer<typeof ConfigSectionIdSchema>;
/** Alias retained for minimal import churn across routes/adapters. */
export type ConfigTabId = ConfigSectionId;

export const ConfigCenterDataSchema = z.object({
  version: z.literal(3),
  archivedProductIds: z.array(z.string()).default([]),
  menus: z.array(ConfigMenuNodeSchema),
  users: z.array(ConfigUserSchema),
  rules: z.array(ProductRuleSchema),
  sampleEntries: z.array(
    z.object({
      id: z.string().min(1),
      term: z.string().min(1),
      productId: z.string().min(1),
      space: z.string().min(1),
      contentLevel: z.string().min(1),
      language: z.string().min(1),
    })
  ),
  vectorScenes: z.array(VectorSceneSchema),
});
export type ConfigCenterData = z.infer<typeof ConfigCenterDataSchema>;
