import { BUILT_IN_SCENE_KEYS, type ConfigCenterData } from "@/shared/contracts/configCenter";

const RULE_NAMES = [
  "不参与翻译的字段",
  "已验证译文保护",
  "占位符校验",
  "词条长度限制",
  "语种格式校验",
  "黑名单检查",
  "术语一致性检查",
  "上下文缺失提示",
] as const;

const products = ["atlas", "orion", "legacy"] as const;
const spaces = ["core", "interface", "network"] as const;
const contentLevels = ["word", "phrase", "sentence"] as const;
const languages = ["en_US", "ru_RU", "zh_CN"] as const;
const sampleEntries = products.flatMap((productId) =>
  spaces.flatMap((space) =>
    contentLevels.flatMap((contentLevel) =>
      languages.map((language) => {
        const index =
          products.indexOf(productId) * spaces.length * contentLevels.length * languages.length +
          spaces.indexOf(space) * contentLevels.length * languages.length +
          contentLevels.indexOf(contentLevel) * languages.length +
          languages.indexOf(language);
        return {
          id: `entry-${index + 1}`,
          term: ["Save", "Network timeout", "Access denied", "Player profile"][index % 4],
          productId,
          space,
          contentLevel,
          language,
        };
      })
    )
  )
);

export function createConfigCenterSeed(): ConfigCenterData {
  return {
    departments: [
      {
        id: "platform",
        name: "通用平台部",
        permissionCeiling: [
          "entries:read",
          "entries:edit",
          "entries:review",
          "sync:commit",
          "config:permissions:edit",
          "config:rules:edit",
          "config:automation:edit",
        ],
        readOnly: false,
      },
      {
        id: "translation",
        name: "翻译科",
        permissionCeiling: ["entries:read", "entries:edit", "entries:review"],
        readOnly: false,
      },
      {
        id: "business",
        name: "业务部门",
        permissionCeiling: ["entries:read", "entries:edit"],
        readOnly: false,
      },
      {
        id: "testing",
        name: "测试科",
        permissionCeiling: ["entries:read"],
        readOnly: true,
      },
    ],
    users: [
      {
        id: "user-admin",
        displayName: "系统管理员",
        departmentId: "platform",
        role: "系统管理员",
        permissions: [
          "entries:read",
          "entries:edit",
          "entries:review",
          "sync:commit",
          "config:permissions:edit",
          "config:rules:edit",
          "config:automation:edit",
        ],
      },
      {
        id: "user-lin",
        displayName: "林译员",
        departmentId: "translation",
        role: "译员",
        permissions: ["entries:read", "entries:edit"],
      },
      {
        id: "user-reviewer",
        displayName: "周审校",
        departmentId: "translation",
        role: "审校员",
        permissions: ["entries:read", "entries:edit", "entries:review"],
      },
      {
        id: "user-business",
        displayName: "陈业务",
        departmentId: "business",
        role: "普通业务用户",
        permissions: ["entries:read", "entries:edit"],
      },
      {
        id: "user-audit",
        displayName: "测试审计员",
        departmentId: "testing",
        role: "只读审计员",
        permissions: ["entries:read"],
      },
    ],
    pathMappings: [
      {
        id: "path-translation",
        departmentId: "translation",
        repository: "translation/catalogs",
        branch: "main",
        path: "products/**/locales/**",
      },
      {
        id: "path-business",
        departmentId: "business",
        repository: "translation/catalogs",
        branch: "release/*",
        path: "products/*/locale/**",
      },
    ],
    products: [
      { id: "atlas", name: "星图", branch: "main", status: "active" },
      { id: "orion", name: "猎户", branch: "develop", status: "active" },
      { id: "legacy", name: "旧版客户端", branch: "release", status: "archived" },
    ],
    rules: [
      ...["atlas", "orion", "legacy"].flatMap((productId, productIndex) =>
        RULE_NAMES.map((name, number) => ({
          id: `${productId}-rule-${number}`,
          productId,
          branch: productId === "atlas" ? "main" : productId === "orion" ? "develop" : "release",
          number,
          name,
          enabled: number < 5,
          mode: "whitelist" as const,
          spaces: number % 2 === 0 ? ["core", "interface"] : ["network"],
          contentLevels: number < 3 ? ["word", "phrase"] : ["sentence"],
          languages: productIndex === 1 ? ["ru_RU", "zh_CN"] : ["en_US", "ru_RU"],
        }))
      ),
    ],
    templates: [
      {
        id: "template-ui-review",
        name: "界面文案审校",
        description: "面向按钮、提示和菜单等短文本。",
        ruleNumbers: [0, 1, 2, 4],
        targetProductIds: ["atlas"],
      },
      {
        id: "template-release-check",
        name: "发版前检查",
        description: "在发版前检查占位符、语种格式和术语。",
        ruleNumbers: [2, 4, 5, 6, 7],
        targetProductIds: ["atlas", "orion"],
      },
    ],
    automation: [
      {
        productId: "atlas",
        enabled: true,
        glossaryCheck: { enabled: true, runAt: "02:00", refreshIndex: true },
        sync: {
          enabled: true,
          strategy: "A",
          runCi: true,
          chunkSize: 200,
          yieldAtCheckpoint: true,
        },
      },
      {
        productId: "orion",
        enabled: true,
        glossaryCheck: { enabled: true, runAt: "02:30", refreshIndex: true },
        sync: {
          enabled: false,
          strategy: "B",
          runCi: false,
          chunkSize: 100,
          yieldAtCheckpoint: true,
        },
      },
      {
        productId: "legacy",
        enabled: false,
        glossaryCheck: { enabled: false, runAt: "03:00", refreshIndex: false },
        sync: {
          enabled: false,
          strategy: "A",
          runCi: false,
          chunkSize: 100,
          yieldAtCheckpoint: true,
        },
      },
    ],
    vectorBase: {
      model: "multilingual-e5-base-v2",
      semanticWeight: 0.65,
      keywordWeight: 0.35,
      topK: 10,
      timeoutMs: 3000,
      indexState: "READY",
    },
    scenes: BUILT_IN_SCENE_KEYS.map((key, index) => ({
      key,
      label: ["词条相似推荐", "术语相似推荐", "术语聚类质检", "首页异译护栏"][index] ?? key,
      enabled: true,
      semanticWeight: 0.65,
      topK: 10,
      threshold: [0.78, 0.82, 0.86, 0.9][index] ?? 0.8,
      indexState: "READY",
      schemaJson: '{"query":"string","productId":"string"}',
    })),
    sampleEntries,
    simulateMirrorFailure: false,
  };
}
