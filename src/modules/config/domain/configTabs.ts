import { CONFIG_TABS, type ConfigTabId } from "./types";

export function getVisibleConfigTabs(isDevelopment: boolean) {
  return isDevelopment ? CONFIG_TABS : CONFIG_TABS.filter((tab) => tab.id !== "environment");
}

export function normalizeConfigTab(tab: ConfigTabId, isDevelopment: boolean): ConfigTabId {
  const visibleTabs = getVisibleConfigTabs(isDevelopment);
  return visibleTabs.some((item) => item.id === tab) ? tab : visibleTabs[0].id;
}
