import type { ConfigTabId } from "@/shared/contracts/configCenter";
import { getVisibleConfigTabs, normalizeLegacyConfigTab, resolveVisibleTab } from "./configLogic";

export type ConfigTabGroup = "governance" | "operations" | "development";

export type ConfigTabIcon =
  "shield" | "rules" | "templates" | "automation" | "vectors" | "environment";

export interface ConfigTabMeta {
  id: ConfigTabId;
  label: string;
  description: string;
  group: ConfigTabGroup;
  icon: ConfigTabIcon;
}

export const CONFIG_TAB_GROUPS: readonly { id: ConfigTabGroup; label: string }[] = [
  { id: "governance", label: "治理" },
  { id: "operations", label: "运行" },
  { id: "development", label: "开发" },
];

export const CONFIG_TAB_META: readonly ConfigTabMeta[] = [
  {
    id: "permissions",
    label: "权限配置",
    description: "部门与用户授权",
    group: "governance",
    icon: "shield",
  },
  {
    id: "rules",
    label: "可信度规则",
    description: "按产品维护质量门禁",
    group: "governance",
    icon: "rules",
  },
  {
    id: "templates",
    label: "规则模板",
    description: "复用规则组合",
    group: "governance",
    icon: "templates",
  },
  {
    id: "automation",
    label: "自动化",
    description: "定时任务与调度",
    group: "operations",
    icon: "automation",
  },
  {
    id: "vectors",
    label: "向量化",
    description: "基座与业务场景",
    group: "operations",
    icon: "vectors",
  },
  {
    id: "environment",
    label: "环境配置",
    description: "Mock 数据与数据源",
    group: "development",
    icon: "environment",
  },
];

export function tabLabel(tab: ConfigTabId): string {
  return CONFIG_TAB_META.find((t) => t.id === tab)?.label ?? tab;
}

export function resolveConfigSearchTab(raw: unknown, isDevelopment: boolean): ConfigTabId {
  const normalized = normalizeLegacyConfigTab(typeof raw === "string" ? raw : undefined);
  return resolveVisibleTab(normalized, isDevelopment);
}

export { getVisibleConfigTabs };

export type SubpageMode = "view" | "edit";
export interface ConfigSubpage {
  id: string;
  mode: SubpageMode;
}
