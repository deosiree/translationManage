import { z } from "zod";
import { GlossaryLanguageKeySchema } from "./glossary";

export const MENU_IDS = ["dashboard", "sync", "entries", "glossary", "config"] as const;
export const MenuIdSchema = z.enum(MENU_IDS);
export type MenuId = z.infer<typeof MenuIdSchema>;

export const FunctionItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  module: MenuIdSchema,
  action: z.string().min(1),
});
export type FunctionItem = z.infer<typeof FunctionItemSchema>;

export const MenuNodeSchema = z.object({
  id: MenuIdSchema,
  label: z.string().min(1),
  needsProduct: z.boolean(),
  functionItems: z.array(FunctionItemSchema).min(1),
});
export type MenuNode = z.infer<typeof MenuNodeSchema>;

export const PRODUCT_SCOPED_MENU_IDS: readonly MenuId[] = ["sync", "entries", "glossary"];

export const MENU_TREE: readonly MenuNode[] = [
  {
    id: "dashboard",
    label: "首页",
    needsProduct: false,
    functionItems: [{ id: "dashboard:read", label: "读", module: "dashboard", action: "读" }],
  },
  {
    id: "sync",
    label: "同步管理",
    needsProduct: true,
    functionItems: [
      { id: "sync:read", label: "读", module: "sync", action: "读" },
      { id: "sync:submit", label: "提交", module: "sync", action: "提交" },
      { id: "sync:push", label: "推送", module: "sync", action: "推送" },
      { id: "sync:conflict", label: "处理冲突", module: "sync", action: "处理冲突" },
      { id: "sync:terminate", label: "安全终止", module: "sync", action: "安全终止" },
      { id: "sync:unlock", label: "解锁", module: "sync", action: "解锁" },
    ],
  },
  {
    id: "entries",
    label: "词条管理",
    needsProduct: true,
    functionItems: [
      { id: "entries:read", label: "读", module: "entries", action: "读" },
      { id: "entries:write", label: "写", module: "entries", action: "写" },
      { id: "entries:review", label: "审核", module: "entries", action: "审核" },
      { id: "entries:vectorize", label: "向量化", module: "entries", action: "向量化" },
    ],
  },
  {
    id: "glossary",
    label: "术语库管理",
    needsProduct: true,
    functionItems: [
      { id: "glossary:read", label: "读", module: "glossary", action: "读" },
      { id: "glossary:write", label: "写", module: "glossary", action: "写" },
      { id: "glossary:vectorize", label: "向量化", module: "glossary", action: "向量化" },
    ],
  },
  {
    id: "config",
    label: "配置管理",
    needsProduct: false,
    functionItems: [
      { id: "config:read", label: "读", module: "config", action: "读" },
      {
        id: "config:permissions:write",
        label: "权限配置写",
        module: "config",
        action: "权限配置写",
      },
      { id: "config:rules:write", label: "规则配置写", module: "config", action: "规则配置写" },
      { id: "config:templates:write", label: "模板配置写", module: "config", action: "模板配置写" },
      {
        id: "config:automation:write",
        label: "自动化配置写",
        module: "config",
        action: "自动化配置写",
      },
      {
        id: "config:vectors:write",
        label: "向量化配置写",
        module: "config",
        action: "向量化配置写",
      },
    ],
  },
];

export const ProductScopeSchema = z.object({
  departmentId: z.string().min(1),
  productIds: z.array(z.string().min(1)),
});
export type ProductScope = z.infer<typeof ProductScopeSchema>;

export const PermissionGrantSchema = z.object({
  menuIds: z.array(MenuIdSchema),
  functionItemIds: z.array(z.string().min(1)),
  productScopes: z.array(ProductScopeSchema),
});
export type PermissionGrant = z.infer<typeof PermissionGrantSchema>;

export const EMPTY_GRANT: PermissionGrant = {
  menuIds: [],
  functionItemIds: [],
  productScopes: [],
};

export const ConfigDepartmentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  companyName: z.string().min(1),
  grants: PermissionGrantSchema,
});
export type ConfigDepartment = z.infer<typeof ConfigDepartmentSchema>;

export const ConfigUserSchema = z.object({
  userId: z.string().min(1),
  displayName: z.string().min(1),
  departmentId: z.string().min(1),
  gitlabAccount: z.string().min(1),
  isSuperAdmin: z.boolean().default(false),
  grants: PermissionGrantSchema,
});
export type ConfigUser = z.infer<typeof ConfigUserSchema>;

export const ProductRepoInfoSchema = z.object({
  productId: z.string().min(1),
  repository: z.string().min(1),
  branch: z.string().min(1),
  path: z.string().min(1),
  mapped: z.boolean(),
});
export type ProductRepoInfo = z.infer<typeof ProductRepoInfoSchema>;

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

export const RuleTemplateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(""),
  ruleNumbers: z.array(z.number().int().min(0).max(7)),
  rules: z.array(ProductRuleSchema.omit({ productId: true, branch: true })),
  selectedByProductIds: z.array(z.string()).optional(),
});
export type RuleTemplate = z.infer<typeof RuleTemplateSchema>;
export type TemplateRule = RuleTemplate["rules"][number];

export const AutomationScriptSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  needsProduct: z.boolean(),
  channel: z.enum(["glossary-check", "sync"]),
});
export type AutomationScript = z.infer<typeof AutomationScriptSchema>;

export const AutomationScripts: readonly AutomationScript[] = [
  {
    id: "script-glossary-check",
    label: "术语检查和索引",
    needsProduct: false,
    channel: "glossary-check",
  },
  { id: "script-sync-fallback", label: "同步和兜底提交", needsProduct: true, channel: "sync" },
];

export const CadenceSchema = z.enum(["daily", "weekday", "weekly", "monthly", "custom"]);
export type Cadence = z.infer<typeof CadenceSchema>;

export const DEFAULT_TIMEZONE = "Asia/Shanghai";

export const AutomationTaskSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(""),
  enabled: z.boolean(),
  scriptId: z.string().min(1),
  productIds: z.array(z.string()),
  cadence: CadenceSchema,
  weekday: z.number().int().min(1).max(7).optional(),
  monthDay: z.number().int().min(1).max(31).optional(),
  customSchedule: z.string().default(""),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "时间必须是 HH:mm"),
  timezone: z.string().min(1).default(DEFAULT_TIMEZONE),
  params: z.array(z.object({ key: z.string(), value: z.string() })),
});
export type AutomationTask = z.infer<typeof AutomationTaskSchema>;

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

export const ConfigTabsSchema = z.enum([
  "permissions",
  "rules",
  "templates",
  "automation",
  "vectors",
  "environment",
]);
export type ConfigTabId = z.infer<typeof ConfigTabsSchema>;

export const ConfigCenterDataSchema = z.object({
  version: z.literal(2),
  archivedProductIds: z.array(z.string()).default([]),
  departments: z.array(ConfigDepartmentSchema),
  users: z.array(ConfigUserSchema),
  productRepoInfos: z.array(ProductRepoInfoSchema),
  rules: z.array(ProductRuleSchema),
  templates: z.array(RuleTemplateSchema),
  tasks: z.array(AutomationTaskSchema),
  vectorBase: VectorBaseSchema,
  vectorScenes: z.array(VectorSceneSchema),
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
});
export type ConfigCenterData = z.infer<typeof ConfigCenterDataSchema>;

export const CONFIG_PERMISSION_LABELS: Readonly<Record<string, string>> = {
  "config:read": "配置读",
  "config:permissions:write": "权限配置写",
  "config:rules:write": "规则配置写",
  "config:templates:write": "模板配置写",
  "config:automation:write": "自动化配置写",
  "config:vectors:write": "向量化配置写",
};
