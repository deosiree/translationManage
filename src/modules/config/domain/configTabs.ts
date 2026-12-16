import type { ConfigTabId } from "@/shared/contracts/configCenter";
import { getVisibleConfigTabs, normalizeLegacyConfigTab, resolveVisibleTab } from "./configLogic";

export interface ConfigTabMeta {
  id: ConfigTabId;
  label: string;
}

export const CONFIG_TAB_META: readonly ConfigTabMeta[] = [
  { id: "permissions", label: "权限配置" },
  { id: "rules", label: "可信度规则配置" },
  { id: "templates", label: "规则模板配置" },
  { id: "automation", label: "自动化配置" },
  { id: "vectors", label: "向量化配置" },
  { id: "environment", label: "环境配置" },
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
