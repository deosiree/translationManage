import type { ConfigSectionId } from "@/shared/contracts/configCenter";

export interface ConfigSectionMeta {
  id: ConfigSectionId;
  path: `/config/${ConfigSectionId}`;
  label: string;
  description: string;
}

export const CONFIG_SECTION_META: readonly ConfigSectionMeta[] = [
  {
    id: "users",
    path: "/config/users",
    label: "用户管理",
    description: "维护用户账号与菜单/功能权限",
  },
  {
    id: "menus",
    path: "/config/menus",
    label: "菜单管理",
    description: "维护全局菜单树与页面功能项",
  },
  {
    id: "rules",
    path: "/config/rules",
    label: "规则管理",
    description: "按产品维护 0–7 质量校验规则",
  },
  {
    id: "environment",
    path: "/config/environment",
    label: "环境管理",
    description: "Mock 开关、数据源与快捷身份",
  },
];

export function getVisibleConfigSections(isAdmin: boolean): ConfigSectionId[] {
  const base: ConfigSectionId[] = ["users", "menus", "rules"];
  return isAdmin ? [...base, "environment"] : base;
}

export function sectionLabel(section: ConfigSectionId): string {
  return CONFIG_SECTION_META.find((item) => item.id === section)?.label ?? section;
}

export function normalizeLegacyConfigTab(raw: unknown): ConfigSectionId | undefined {
  if (typeof raw !== "string") return undefined;
  const value = raw.trim();
  if (
    value === "users" ||
    value === "roles" ||
    value === "permissions" ||
    value === "templates" ||
    value === "automation" ||
    value === "vectors" ||
    value === "tasks" ||
    value === "dictionaries"
  ) {
    return "users";
  }
  if (value === "menus") return "menus";
  if (value === "rules") return "rules";
  if (value === "environment") return "environment";
  return undefined;
}

export function resolveVisibleSection(
  section: ConfigSectionId | undefined,
  isAdmin: boolean
): ConfigSectionId {
  const visible = getVisibleConfigSections(isAdmin);
  if (section && visible.includes(section)) return section;
  return visible[0];
}

export function resolveLegacyRedirectSection(
  search: { tab?: unknown; product?: unknown; from?: unknown },
  isAdmin: boolean
): ConfigSectionId {
  const normalized = normalizeLegacyConfigTab(search.tab);
  if (normalized) {
    return resolveVisibleSection(normalized, isAdmin);
  }
  const hasProduct = typeof search.product === "string" && search.product.trim().length > 0;
  if (hasProduct && search.from !== "sync") {
    return "rules";
  }
  return "users";
}

export type SubpageMode = "view" | "edit";
export interface ConfigSubpage {
  id: string;
  mode: SubpageMode;
}
