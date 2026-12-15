export type ConfigTabId =
  "permissions" | "rules" | "templates" | "automation" | "vectors" | "environment";

export interface ConfigTabSummary {
  id: ConfigTabId;
  label: string;
  description: string;
  count?: number;
}

export const CONFIG_TABS: readonly ConfigTabSummary[] = [
  {
    id: "permissions",
    label: "权限与路径",
    description: "部门权限上限、用户授权与仓库路径范围",
    count: 4,
  },
  {
    id: "rules",
    label: "产品规则",
    description: "按产品与分支维护规则及三维筛选条件",
    count: 8,
  },
  {
    id: "templates",
    label: "规则模板",
    description: "复用规则组合并向多个产品下发",
    count: 2,
  },
  {
    id: "automation",
    label: "夜间自动化",
    description: "配置术语检查、同步策略与前台让位",
    count: 2,
  },
  {
    id: "vectors",
    label: "向量基座与场景",
    description: "管理语种模型、检索参数与业务场景",
    count: 4,
  },
  {
    id: "environment",
    label: "环境配置",
    description: "开发调试、Mock 数据和体验身份",
  },
];
