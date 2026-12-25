import type {
  ConfigMenuNode,
  ConfigUser,
  UserPermissionGrant,
} from "@/shared/contracts/configCenter";
import { collectDescendantIds, type MenuTreeNode, type ValidationResult } from "./menuLogic";

export interface PageFuncRatio {
  selected: number;
  total: number;
}

export interface FillSelectChainResult {
  menuIds: string[];
  skipCheckIds: Set<string>;
  gapIds: string[];
}

export interface UserPermSummary {
  summary: string;
  fullLabels: string[];
  totalMenus: number;
}

export function makeSeedUsers(menus: readonly ConfigMenuNode[]): ConfigUser[] {
  const allMenuIds = menus.filter((n) => n.type !== "function").map((n) => n.id);
  const allFuncIds = menus.filter((n) => n.type === "function").map((n) => n.id);
  const readFuncIds = menus
    .filter((n) => n.type === "function" && n.perm.endsWith(":read"))
    .map((n) => n.id);

  const translatorMenuIds = ["dashboard", "entries", "public-entries", "glossary"];
  const translatorFuncIds = menus
    .filter(
      (n) =>
        n.type === "function" &&
        n.parentId !== null &&
        translatorMenuIds.includes(n.parentId) &&
        (n.perm.endsWith(":read") || n.perm === "entries:edit")
    )
    .map((n) => n.id);

  return [
    {
      id: "u-admin",
      username: "admin",
      displayName: "系统管理员",
      department: "通用平台部",
      email: "admin@example.com",
      status: "active",
      isSuperAdmin: true,
      grants: { menuIds: allMenuIds, functionItemIds: allFuncIds },
    },
    {
      id: "u-lin",
      username: "lin.translator",
      displayName: "林译员",
      department: "翻译科",
      email: "lin@example.com",
      status: "active",
      isSuperAdmin: false,
      grants: { menuIds: translatorMenuIds, functionItemIds: translatorFuncIds },
    },
    {
      id: "u-audit",
      username: "test.auditor",
      displayName: "测试审计员",
      department: "测试科",
      email: "audit@example.com",
      status: "active",
      isSuperAdmin: false,
      grants: sanitizeUserMenuPerms(allMenuIds, readFuncIds, menus),
    },
    {
      id: "u-business",
      username: "chen.business",
      displayName: "陈业务",
      department: "通用平台部",
      email: "chen@example.com",
      status: "active",
      isSuperAdmin: false,
      grants: {
        menuIds: ["dashboard"],
        functionItemIds: menus
          .filter((n) => n.type === "function" && n.perm === "dashboard:read")
          .map((n) => n.id),
      },
    },
  ];
}

export function stripFunctionsToPageTree(nodes: readonly MenuTreeNode[]): MenuTreeNode[] {
  return nodes
    .filter((node) => node.type !== "function")
    .map((node) => ({
      ...node,
      children: stripFunctionsToPageTree(node.children),
    }));
}

export function buildPageFuncRatio(
  flatMenus: readonly ConfigMenuNode[],
  selectedFunctionIds: readonly string[]
): Record<string, PageFuncRatio> {
  const selectedSet = new Set(selectedFunctionIds);
  const ratio: Record<string, PageFuncRatio> = {};
  for (const node of flatMenus) {
    if (node.type === "page") {
      ratio[node.id] = { selected: 0, total: 0 };
    }
  }
  for (const node of flatMenus) {
    if (node.type !== "function" || !node.parentId) continue;
    const entry = ratio[node.parentId];
    if (!entry) continue;
    entry.total += 1;
    if (selectedSet.has(node.id)) entry.selected += 1;
  }
  return ratio;
}

export function fillSelectChain(
  rawMenuIds: readonly string[],
  rawFunctionIds: readonly string[],
  flatMenus: readonly ConfigMenuNode[]
): FillSelectChainResult {
  const byId = new Map(flatMenus.map((n) => [n.id, n]));
  const originalMenuSet = new Set(
    rawMenuIds.filter((id) => {
      const node = byId.get(id);
      return Boolean(node && node.type !== "function");
    })
  );
  const nextMenuSet = new Set(originalMenuSet);
  const gapIds: string[] = [];
  const skipCheckIds = new Set<string>();

  const addAncestors = (startId: string | null) => {
    const visited = new Set<string>();
    let currentId = startId;
    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const node = byId.get(currentId);
      if (!node || node.type === "function") break;
      if (!nextMenuSet.has(node.id)) {
        nextMenuSet.add(node.id);
        skipCheckIds.add(node.id);
        gapIds.push(node.id);
      }
      currentId = node.parentId;
    }
  };

  for (const funcId of rawFunctionIds) {
    const fn = byId.get(funcId);
    if (fn?.type === "function" && fn.parentId) {
      addAncestors(fn.parentId);
    }
  }
  for (const menuId of originalMenuSet) {
    const node = byId.get(menuId);
    if (node?.parentId) {
      addAncestors(node.parentId);
    }
  }

  return {
    menuIds: Array.from(nextMenuSet),
    skipCheckIds,
    gapIds,
  };
}

function collectNodeAndDescendantMenus(
  rootId: string,
  flatMenus: readonly ConfigMenuNode[]
): { menuIds: string[]; funcIds: string[] } {
  const byId = new Map(flatMenus.map((n) => [n.id, n]));
  const root = byId.get(rootId);
  if (!root || root.type === "function") {
    return { menuIds: [], funcIds: [] };
  }
  const ids = [rootId, ...collectDescendantIds(flatMenus, rootId)];
  const menuIds: string[] = [];
  const funcIds: string[] = [];
  for (const id of ids) {
    const node = byId.get(id);
    if (!node) continue;
    if (node.type === "function") funcIds.push(id);
    else menuIds.push(id);
  }
  return { menuIds, funcIds };
}

export function applyMenuToggle(
  currentMenuIds: readonly string[],
  currentFuncIds: readonly string[],
  nodeId: string,
  checked: boolean,
  flatMenus: readonly ConfigMenuNode[]
): UserPermissionGrant {
  const byId = new Map(flatMenus.map((n) => [n.id, n]));
  const target = byId.get(nodeId);
  if (!target || target.type === "function") {
    return { menuIds: [...currentMenuIds], functionItemIds: [...currentFuncIds] };
  }
  const sub = collectNodeAndDescendantMenus(nodeId, flatMenus);
  const nextMenuSet = new Set(currentMenuIds);
  const nextFuncSet = new Set(currentFuncIds);

  if (checked) {
    for (const id of sub.menuIds) nextMenuSet.add(id);
    for (const id of sub.funcIds) nextFuncSet.add(id);
    // Ensure ancestors are also selected
    let parentId = target.parentId;
    const visited = new Set<string>();
    while (parentId && !visited.has(parentId)) {
      visited.add(parentId);
      const parent = byId.get(parentId);
      if (!parent || parent.type === "function") break;
      nextMenuSet.add(parent.id);
      parentId = parent.parentId;
    }
  } else {
    for (const id of sub.menuIds) nextMenuSet.delete(id);
    for (const id of sub.funcIds) nextFuncSet.delete(id);
  }

  return {
    menuIds: Array.from(nextMenuSet),
    functionItemIds: Array.from(nextFuncSet),
  };
}

export function applyScopeMenuSelection(
  currentMenuIds: readonly string[],
  currentFuncIds: readonly string[],
  scopeMenuIds: readonly string[],
  selectAll: boolean,
  flatMenus: readonly ConfigMenuNode[]
): UserPermissionGrant {
  const byId = new Map(flatMenus.map((n) => [n.id, n]));
  const scopeSet = new Set(
    scopeMenuIds.filter((id) => {
      const node = byId.get(id);
      return Boolean(node && node.type !== "function");
    })
  );
  const nextMenuSet = new Set(currentMenuIds);
  const nextFuncSet = new Set(currentFuncIds);

  if (selectAll) {
    // Only add nodes explicitly visible in scopeMenuIds (plus their ancestor directories)
    // and functions belonging to pages explicitly in scopeMenuIds.
    for (const id of scopeSet) {
      const node = byId.get(id);
      if (!node) continue;
      nextMenuSet.add(id);
      let parentId = node.parentId;
      const visited = new Set<string>();
      while (parentId && !visited.has(parentId)) {
        visited.add(parentId);
        const parent = byId.get(parentId);
        if (!parent || parent.type === "function") break;
        nextMenuSet.add(parent.id);
        parentId = parent.parentId;
      }
      if (node.type === "page") {
        for (const candidate of flatMenus) {
          if (candidate.type === "function" && candidate.parentId === node.id) {
            nextFuncSet.add(candidate.id);
          }
        }
      }
    }
  } else {
    // Remove only pages explicitly in scopeMenuIds (and their functions), then remove
    // directories in scopeMenuIds that no longer have any checked child menus remaining.
    for (const id of scopeSet) {
      const node = byId.get(id);
      if (node?.type === "page") {
        nextMenuSet.delete(id);
        for (const candidate of flatMenus) {
          if (candidate.type === "function" && candidate.parentId === node.id) {
            nextFuncSet.delete(candidate.id);
          }
        }
      }
    }
    const remainingDirs = Array.from(scopeSet)
      .filter((id) => byId.get(id)?.type === "directory")
      .sort((a, b) => {
        const depth = (nodeId: string) => {
          let count = 0;
          let cur = byId.get(nodeId)?.parentId ?? null;
          const seen = new Set<string>();
          while (cur && !seen.has(cur)) {
            seen.add(cur);
            count += 1;
            cur = byId.get(cur)?.parentId ?? null;
          }
          return count;
        };
        return depth(b) - depth(a);
      });
    for (const dirId of remainingDirs) {
      const hasCheckedChild = Array.from(collectDescendantIds(flatMenus, dirId)).some((childId) => {
        const child = byId.get(childId);
        return Boolean(child && child.type !== "function" && nextMenuSet.has(childId));
      });
      if (!hasCheckedChild) {
        nextMenuSet.delete(dirId);
      }
    }
  }

  return {
    menuIds: Array.from(nextMenuSet),
    functionItemIds: Array.from(nextFuncSet),
  };
}

export function applyScopeFunctionSelection(
  currentFuncIds: readonly string[],
  scopeFuncIds: readonly string[],
  selectAll: boolean
): string[] {
  const next = new Set(currentFuncIds);
  for (const id of scopeFuncIds) {
    if (selectAll) next.add(id);
    else next.delete(id);
  }
  return Array.from(next);
}

export function sanitizeUserMenuPerms(
  rawMenuIds: readonly string[],
  rawFuncIds: readonly string[],
  flatMenus: readonly ConfigMenuNode[]
): UserPermissionGrant {
  const byId = new Map(flatMenus.map((n) => [n.id, n]));
  const validMenus = new Set(
    rawMenuIds.filter((id) => {
      const node = byId.get(id);
      return Boolean(node && node.type !== "function");
    })
  );
  // Fill missing ancestors for checked menus
  for (const id of Array.from(validMenus)) {
    let parentId = byId.get(id)?.parentId ?? null;
    const visited = new Set<string>();
    while (parentId && !visited.has(parentId)) {
      visited.add(parentId);
      const parent = byId.get(parentId);
      if (!parent || parent.type === "function") break;
      validMenus.add(parent.id);
      parentId = parent.parentId;
    }
  }
  // Drop unknown functions and orphan functions whose parent page is not selected
  const validFuncs = new Set(
    rawFuncIds.filter((id) => {
      const fn = byId.get(id);
      return Boolean(fn && fn.type === "function" && fn.parentId && validMenus.has(fn.parentId));
    })
  );
  return {
    menuIds: Array.from(validMenus),
    functionItemIds: Array.from(validFuncs),
  };
}

export function countEnabledSuperAdmins(users: readonly ConfigUser[]): number {
  return users.filter((u) => u.isSuperAdmin && u.status === "active").length;
}

export function canDisableUser(users: readonly ConfigUser[], userId: string): boolean {
  const target = users.find((u) => u.id === userId);
  if (!target) return false;
  if (!target.isSuperAdmin || target.status !== "active") return true;
  return countEnabledSuperAdmins(users) > 1;
}

export function canRevokeSuperAdmin(users: readonly ConfigUser[], userId: string): boolean {
  const target = users.find((u) => u.id === userId);
  if (!target) return false;
  if (!target.isSuperAdmin || target.status !== "active") return true;
  return countEnabledSuperAdmins(users) > 1;
}

export function canDeleteUsers(users: readonly ConfigUser[], userIds: readonly string[]): boolean {
  const targetSet = new Set(userIds);
  const remainingActiveAdmins = users.filter(
    (u) => !targetSet.has(u.id) && u.isSuperAdmin && u.status === "active"
  ).length;
  return remainingActiveAdmins >= 1;
}

export function validateUserDraft(
  users: readonly ConfigUser[],
  draft: ConfigUser,
  mode: "create" | "edit"
): ValidationResult {
  const errors: string[] = [];
  const username = draft.username.trim();
  const displayName = draft.displayName.trim();

  if (!displayName) errors.push("请填写用户姓名");
  if (!username) {
    errors.push("请填写登录账号");
  } else {
    const dup = users.some(
      (u) => u.id !== draft.id && u.username.trim().toLowerCase() === username.toLowerCase()
    );
    if (dup) errors.push(`登录账号「${username}」已存在`);
  }

  if (mode === "edit") {
    const existing = users.find((u) => u.id === draft.id);
    if (existing?.isSuperAdmin && existing.status === "active") {
      if (draft.status !== "active" && !canDisableUser(users, existing.id)) {
        errors.push("至少保留一名启用中的超级管理员，不能停用");
      }
      if (!draft.isSuperAdmin && !canRevokeSuperAdmin(users, existing.id)) {
        errors.push("至少保留一名启用中的超级管理员，不能取消超管");
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

export function summarizeUserPermissions(
  user: ConfigUser,
  flatMenus: readonly ConfigMenuNode[]
): UserPermSummary {
  if (user.isSuperAdmin) {
    return {
      summary: "超级管理员（全部菜单与功能）",
      fullLabels: ["全部菜单与功能"],
      totalMenus: 0,
    };
  }
  const byId = new Map(flatMenus.map((n) => [n.id, n]));
  const ratio = buildPageFuncRatio(flatMenus, user.grants.functionItemIds);
  const pages = user.grants.menuIds
    .map((id) => byId.get(id))
    .filter((node): node is ConfigMenuNode => Boolean(node && node.type === "page"));
  if (pages.length === 0) {
    return { summary: "未分配权限", fullLabels: [], totalMenus: 0 };
  }
  const fullLabels = pages.map((page) => {
    const r = ratio[page.id];
    return r && r.total > 0 ? `${page.name} (${r.selected}/${r.total})` : page.name;
  });
  const summary =
    fullLabels.length > 3
      ? `${fullLabels.slice(0, 3).join("、")} 等 ${fullLabels.length} 项`
      : fullLabels.join("、");
  return { summary, fullLabels, totalMenus: pages.length };
}
