export const SEED_LANGUAGES = ["zh-CN", "en-US", "ja-JP", "de-DE"] as const;
export type SupportedLanguage = (typeof SEED_LANGUAGES)[number];

export interface SeedDepartmentNode {
  id: string;
  name: string;
  kind: "department" | "product" | "module" | "common";
  path: string;
  children?: SeedDepartmentNode[];
}

export const SEED_PRODUCT_TREE: readonly SeedDepartmentNode[] = [
  {
    id: "dept-platform",
    name: "通用平台部",
    kind: "department",
    path: "思源宏瑞 / 通用平台部",
    children: [
      {
        id: "prod-develop",
        name: "develop",
        kind: "product",
        path: "思源宏瑞 / 通用平台部 / develop",
        children: [
          {
            id: "mod-auth",
            name: "认证中心",
            kind: "module",
            path: "思源宏瑞 / 通用平台部 / develop / 认证中心",
          },
          {
            id: "mod-alarm",
            name: "告警监控",
            kind: "module",
            path: "思源宏瑞 / 通用平台部 / develop / 告警监控",
          },
        ],
      },
      {
        id: "prod-mon-cn",
        name: "mon-cn-1.12.0",
        kind: "product",
        path: "思源宏瑞 / 通用平台部 / mon-cn-1.12.0",
      },
      {
        id: "prod-edge",
        name: "edge-gateway",
        kind: "product",
        path: "思源宏瑞 / 通用平台部 / edge-gateway",
      },
    ],
  },
  {
    id: "common-lib",
    name: "公共词条库",
    kind: "common",
    path: "公共词条库",
  },
];

export type SeedSyncState =
  "synced" | "upload" | "download" | "pending" | "conflict" | "running" | "stopping";

export interface SeedSyncBinding {
  id: string;
  productId: string;
  productName: string;
  productPath: string;
  departmentName?: string;
  remoteUrl: string;
  branch: string;
  branchUrl?: string;
  state: SeedSyncState;
  stableState?: "synced" | "upload" | "download" | "pending" | "conflict";
  operation?: "pull" | "push";
  taskId?: string;
  aheadCount: number;
  behindCount: number;
  syncBaseCommit?: string;
  localHeadCommit?: string;
  remoteHeadCommit?: string;
  workingTreeDirtyCount?: number;
  lastCommitHash: string;
  lastCommitMessage: string;
  lastSyncedAt: string;
  lastCheckedAt?: string;
  errorMessage?: string;
  locked?: boolean;
  createdBy?: string;
}

export function createSyncSeed(): SeedSyncBinding[] {
  return [
    {
      id: "bind-develop",
      productId: "prod-develop",
      productName: "develop",
      productPath: "思源宏瑞 / 通用平台部 / develop",
      departmentName: "通用平台部",
      remoteUrl: "git@10.17.196.23:platform/lang.git",
      branch: "develop",
      branchUrl: "http://10.17.196.23/platform/lang/-/tree/develop",
      state: "running",
      stableState: "upload",
      operation: "push",
      taskId: "sync-1068",
      aheadCount: 4,
      behindCount: 0,
      syncBaseCommit: "49a1c22",
      localHeadCommit: "7d2a9b1",
      remoteHeadCommit: "49a1c22",
      workingTreeDirtyCount: 0,
      lastCommitHash: "a81d42c",
      lastCommitMessage: "feat(i18n): 更新 develop 分支的通用平台词条",
      lastSyncedAt: "2026-12-14 08:28",
      lastCheckedAt: "2026-12-15 03:00",
      errorMessage: "流水线正在推送，本地提交 7d2a9b1 领先远端 4 条词条。",
      locked: true,
      createdBy: "admin",
    },
    {
      id: "bind-mon-cn",
      productId: "prod-mon-cn",
      productName: "mon-cn-1.12.0",
      productPath: "思源宏瑞 / 通用平台部 / mon-cn-1.12.0",
      departmentName: "通用平台部",
      remoteUrl: "git@10.17.196.23:platform/lang.git",
      branch: "mon-cn-1.12.1",
      branchUrl: "http://10.17.196.23/platform/lang/-/tree/mon-cn-1.12.1",
      state: "conflict",
      stableState: "conflict",
      operation: "pull",
      taskId: "sync-1067",
      aheadCount: 2,
      behindCount: 3,
      syncBaseCommit: "810bc33",
      localHeadCommit: "d4c19a2",
      remoteHeadCommit: "f5b90e1",
      workingTreeDirtyCount: 0,
      lastCommitHash: "f5b90e1",
      lastCommitMessage: "feat(i18n): 更新通用平台多语言状态提示",
      lastSyncedAt: "2026-12-13 16:10",
      lastCheckedAt: "2026-12-15 03:00",
      errorMessage: "本地与远端版本存在多文件词条冲突，需要逐项合并处理。",
      locked: true,
      createdBy: "admin",
    },
    {
      id: "bind-mapping-err",
      productId: "prod-mon-cn-195",
      productName: "mon-cn-1.9.5",
      productPath: "思源宏瑞 / 通用平台部 / mon-cn-1.9.5",
      departmentName: "通用平台部",
      remoteUrl: "git@10.17.196.23:platform/lang.git",
      branch: "mon-cn-1.9.5",
      branchUrl: "http://10.17.196.23/platform/lang/-/tree/mon-cn-1.9.5",
      state: "conflict",
      stableState: "conflict",
      operation: "pull",
      taskId: "sync-1066",
      aheadCount: 1,
      behindCount: 2,
      syncBaseCommit: "72a0b11",
      localHeadCommit: "93c4d12",
      remoteHeadCommit: "e19f02a",
      workingTreeDirtyCount: 0,
      lastCommitHash: "e19f02a",
      lastCommitMessage: "fix(i18n): 调整西班牙语 TS 声明",
      lastSyncedAt: "2026-12-13 11:20",
      lastCheckedAt: "2026-12-15 03:00",
      errorMessage: "检测到 TS 语种映射错误，已只读阻断合并，请先修正 GitLab 源文件。",
      locked: true,
      createdBy: "admin",
    },
    {
      id: "bind-develop-shared",
      productId: "prod-mon-620",
      productName: "6.2.0",
      productPath: "思源宏瑞 / 监控系统部 / 6.2.0",
      departmentName: "监控系统部",
      remoteUrl: "git@10.17.196.23:platform/lang.git",
      branch: "develop",
      branchUrl: "http://10.17.196.23/platform/lang/-/tree/develop",
      state: "upload",
      stableState: "upload",
      operation: "push",
      aheadCount: 2,
      behindCount: 0,
      syncBaseCommit: "49a1c22",
      localHeadCommit: "b21f7d0",
      remoteHeadCommit: "49a1c22",
      workingTreeDirtyCount: 0,
      lastCommitHash: "b21f7d0",
      lastCommitMessage: "docs(i18n): 补充监控 6.2.0 共享分支词条",
      lastSyncedAt: "2026-12-14 08:12",
      lastCheckedAt: "2026-12-15 03:00",
      errorMessage: "同仓库分支 develop 当前有活动流水线，发起同步将进入排队。",
      createdBy: "admin",
    },
    {
      id: "bind-pending",
      productId: "prod-toolbox",
      productName: "toolBox_develop版本",
      productPath: "思源宏瑞 / 通用平台部 / toolBox_develop版本",
      departmentName: "通用平台部",
      remoteUrl: "git@10.17.196.23:platform/toolbox-i18n.git",
      branch: "release/1.15",
      branchUrl: "http://10.17.196.23/platform/toolbox-i18n/-/tree/release/1.15",
      state: "pending",
      stableState: "pending",
      aheadCount: 0,
      behindCount: 0,
      syncBaseCommit: "7f4c821",
      localHeadCommit: "7f4c821",
      remoteHeadCommit: "7f4c821",
      workingTreeDirtyCount: 4,
      lastCommitHash: "7f4c821",
      lastCommitMessage: "feat(i18n): 更新诊断工具箱提示文案",
      lastSyncedAt: "2026-12-13 17:22",
      lastCheckedAt: "2026-12-15 03:00",
      errorMessage: "提交点未变，但 B 端工作区存在 4 条未提交修改。",
      createdBy: "translator",
    },
    {
      id: "bind-pull-fail",
      productId: "prod-cloud",
      productName: "云平台",
      productPath: "思源宏瑞 / 通用平台部 / 云平台",
      departmentName: "通用平台部",
      remoteUrl: "git@10.17.196.23:platform/cloud-i18n.git",
      branch: "main",
      branchUrl: "http://10.17.196.23/platform/cloud-i18n/-/tree/main",
      state: "download",
      stableState: "download",
      operation: "pull",
      taskId: "sync-1065",
      aheadCount: 0,
      behindCount: 5,
      syncBaseCommit: "2b1e0d8",
      localHeadCommit: "2b1e0d8",
      remoteHeadCommit: "8c4d19f",
      workingTreeDirtyCount: 0,
      lastCommitHash: "8c4d19f",
      lastCommitMessage: "chore(i18n): 同步云平台多语种错误码",
      lastSyncedAt: "2026-12-12 19:05",
      lastCheckedAt: "2026-12-15 03:00",
      errorMessage: "上次拉取因网络超时失败，可在执行队列点击重试。",
      createdBy: "admin",
    },
    {
      id: "bind-first-pull-preview",
      productId: "prod-cloud",
      productName: "云平台首次接入预览",
      productPath: "思源宏瑞 / 通用平台部 / 云平台首次接入预览",
      departmentName: "通用平台部",
      remoteUrl: "git@10.17.196.23:platform/cloud-i18n.git",
      branch: "preview/first-pull",
      branchUrl: "http://10.17.196.23/platform/cloud-i18n/-/tree/preview/first-pull",
      state: "running",
      stableState: "download",
      operation: "pull",
      taskId: "sync-1062",
      aheadCount: 0,
      behindCount: 4,
      syncBaseCommit: "0000000",
      localHeadCommit: "0000000",
      remoteHeadCommit: "b61e9a3",
      workingTreeDirtyCount: 0,
      lastCommitHash: "b61e9a3",
      lastCommitMessage: "chore(i18n): 云平台首次拉取预览",
      lastSyncedAt: "尚未完成首次写库",
      lastCheckedAt: "2026-12-16 08:40",
      errorMessage: "首次 Pull 已完成，等待确认写入 B 端分类。",
      locked: true,
      createdBy: "admin",
    },
    {
      id: "bind-edge",
      productId: "prod-edge",
      productName: "edge-gateway",
      productPath: "思源宏瑞 / 通用平台部 / edge-gateway",
      departmentName: "通用平台部",
      remoteUrl: "git@10.17.196.23:platform/edge-i18n.git",
      branch: "main",
      branchUrl: "http://10.17.196.23/platform/edge-i18n/-/tree/main",
      state: "synced",
      stableState: "synced",
      aheadCount: 0,
      behindCount: 0,
      syncBaseCommit: "c902a11",
      localHeadCommit: "c902a11",
      remoteHeadCommit: "c902a11",
      workingTreeDirtyCount: 0,
      lastCommitHash: "c902a11",
      lastCommitMessage: "chore(i18n): 完成发版前术语校对",
      lastSyncedAt: "2026-12-14 09:05",
      lastCheckedAt: "2026-12-15 03:00",
      createdBy: "admin",
    },
    {
      id: "bind-gateway",
      productId: "prod-gateway",
      productName: "网关机版（英俄法西）",
      productPath: "思源宏瑞 / 通用平台部 / 网关机版（英俄法西）",
      departmentName: "通用平台部",
      remoteUrl: "git@10.17.196.23:platform/gateway-i18n.git",
      branch: "release/3.1",
      branchUrl: "http://10.17.196.23/platform/gateway-i18n/-/tree/release/3.1",
      state: "upload",
      stableState: "upload",
      operation: "push",
      aheadCount: 3,
      behindCount: 0,
      syncBaseCommit: "51d0e9c",
      localHeadCommit: "aa7b204",
      remoteHeadCommit: "51d0e9c",
      workingTreeDirtyCount: 0,
      lastCommitHash: "aa7b204",
      lastCommitMessage: "feat(i18n): 补齐西语法语网关告警译文",
      lastSyncedAt: "2026-12-14 14:18",
      lastCheckedAt: "2026-12-15 03:00",
      createdBy: "admin",
    },
    {
      id: "bind-ems",
      productId: "prod-ems-overseas",
      productName: "储能EMS海外版",
      productPath: "思源宏瑞 / 监控系统部 / 储能EMS海外版",
      departmentName: "监控系统部",
      remoteUrl: "git@10.17.196.23:ems/ems-i18n.git",
      branch: "main",
      branchUrl: "http://10.17.196.23/ems/ems-i18n/-/tree/main",
      state: "synced",
      stableState: "synced",
      aheadCount: 0,
      behindCount: 0,
      syncBaseCommit: "d8f32a1",
      localHeadCommit: "d8f32a1",
      remoteHeadCommit: "d8f32a1",
      workingTreeDirtyCount: 0,
      lastCommitHash: "d8f32a1",
      lastCommitMessage: "feat(i18n): 完成储能 EMS 海外版首轮校对",
      lastSyncedAt: "2026-12-14 15:30",
      lastCheckedAt: "2026-12-15 03:00",
      createdBy: "admin",
    },
    {
      id: "bind-common",
      productId: "common-lib",
      productName: "公共词条库",
      productPath: "公共词条库",
      departmentName: "公共词条库",
      remoteUrl: "git@10.17.196.23:platform/common-dict.git",
      branch: "main",
      branchUrl: "http://10.17.196.23/platform/common-dict/-/tree/main",
      state: "download",
      stableState: "download",
      operation: "pull",
      aheadCount: 0,
      behindCount: 6,
      syncBaseCommit: "3a81e04",
      localHeadCommit: "3a81e04",
      remoteHeadCommit: "91e4f0b",
      workingTreeDirtyCount: 0,
      lastCommitHash: "91e4f0b",
      lastCommitMessage: "feat(common): 新增设备离线错误码译文",
      lastSyncedAt: "2026-12-12 11:40",
      lastCheckedAt: "2026-12-15 03:00",
      createdBy: "admin",
    },
  ];
}

export interface SeedEntryItem {
  id: string;
  key: string;
  productId: string;
  moduleName: string;
  zhCN: string;
  enUS: string;
  jaJP: string;
  status: "translated" | "pending" | "review";
  updatedAt: string;
}

export function createEntriesSeed(): SeedEntryItem[] {
  return [
    {
      id: "ent-1",
      key: "auth.login.title",
      productId: "prod-develop",
      moduleName: "认证中心",
      zhCN: "词条翻译工具",
      enUS: "Translation Management Tool",
      jaJP: "翻訳管理ツール",
      status: "translated",
      updatedAt: "2026-12-14 09:10",
    },
    {
      id: "ent-2",
      key: "alarm.device.offline",
      productId: "prod-develop",
      moduleName: "告警监控",
      zhCN: "设备连接已断开，请检查网关状态",
      enUS: "Device disconnected. Please check gateway status.",
      jaJP: "",
      status: "pending",
      updatedAt: "2026-12-13 18:20",
    },
    {
      id: "ent-3",
      key: "sync.conflict.blocked",
      productId: "prod-mon-cn",
      moduleName: "通用模块",
      zhCN: "存在未解决冲突，已禁止提交",
      enUS: "Unresolved conflicts detected; submission blocked.",
      jaJP: "未解決の競合があるため送信できません",
      status: "review",
      updatedAt: "2026-12-13 15:45",
    },
    {
      id: "ent-4",
      key: "common.action.confirm",
      productId: "common-lib",
      moduleName: "公共词条库",
      zhCN: "确认执行",
      enUS: "Confirm",
      jaJP: "確定",
      status: "translated",
      updatedAt: "2026-12-11 10:00",
    },
  ];
}

export interface SeedGlossaryItem {
  id: string;
  term: string;
  enUS: string;
  jaJP: string;
  category: string;
  status: "approved" | "draft";
  referenceCount: number;
  formatIssue?: string;
}

export function createGlossarySeed(): SeedGlossaryItem[] {
  return [
    {
      id: "term-1",
      term: "同步基线",
      enUS: "Sync Baseline",
      jaJP: "同期ベースライン",
      category: "流水线",
      status: "approved",
      referenceCount: 14,
    },
    {
      id: "term-2",
      term: "网关",
      enUS: "Gateway",
      jaJP: "ゲートウェイ",
      category: "基础设施",
      status: "approved",
      referenceCount: 28,
    },
    {
      id: "term-3",
      term: "空挂术语示例",
      enUS: "Orphan Term",
      jaJP: "",
      category: "待治理",
      status: "draft",
      referenceCount: 0,
      formatIssue: "缺少日文译文",
    },
  ];
}

export interface SeedConfigSummary {
  taskCount: number;
  userCount: number;
  roleCount: number;
  dictionaryCount: number;
  tabs: readonly {
    id: "tasks" | "users" | "roles" | "dictionaries" | "environment";
    label: string;
    count?: number;
  }[];
}

export function createConfigSeed(): SeedConfigSummary {
  return {
    taskCount: 6,
    userCount: 12,
    roleCount: 5,
    dictionaryCount: 3,
    tabs: [
      { id: "tasks", label: "任务管理", count: 6 },
      { id: "users", label: "用户管理", count: 12 },
      { id: "roles", label: "角色管理", count: 5 },
      { id: "dictionaries", label: "辞典管理", count: 3 },
      { id: "environment", label: "环境配置" },
    ],
  };
}
