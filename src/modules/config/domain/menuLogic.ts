import type { ConfigMenuNode, ConfigUser } from "@/shared/contracts/configCenter";

export interface MenuTreeNode extends ConfigMenuNode {
  children: MenuTreeNode[];
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

export interface CascadeDeleteImpact {
  removedMenuIds: string[];
  removedFunctionIds: string[];
  affectedUserIds: string[];
  blockedFixedIds: string[];
}

export interface DeleteMenusResult {
  ok: boolean;
  error?: string;
  menus: ConfigMenuNode[];
  users: ConfigUser[];
  impact: CascadeDeleteImpact;
}

const PERM_CODE_PATTERN = /^[a-z][a-z0-9:_-]*$/;

export function makeSeedMenus(): ConfigMenuNode[] {
  return [
    {
      id: "dashboard",
      parentId: null,
      name: "首页",
      type: "page",
      routePath: "/dashboard",
      perm: "",
      icon: "layout-dashboard",
      sort: 10,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-dashboard-read",
      parentId: "dashboard",
      name: "查看首页",
      type: "function",
      routePath: "",
      perm: "dashboard:read",
      icon: "",
      sort: 10,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "entries",
      parentId: null,
      name: "词条管理",
      type: "page",
      routePath: "/entries",
      perm: "",
      icon: "file-text",
      sort: 20,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-entries-read",
      parentId: "entries",
      name: "查看词条",
      type: "function",
      routePath: "",
      perm: "entries:read",
      icon: "",
      sort: 10,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-entries-edit",
      parentId: "entries",
      name: "编辑译文",
      type: "function",
      routePath: "",
      perm: "entries:edit",
      icon: "",
      sort: 20,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-entries-review",
      parentId: "entries",
      name: "审核词条",
      type: "function",
      routePath: "",
      perm: "entries:review",
      icon: "",
      sort: 30,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-entries-export",
      parentId: "entries",
      name: "导出词条",
      type: "function",
      routePath: "",
      perm: "entries:export",
      icon: "",
      sort: 40,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "public-entries",
      parentId: null,
      name: "公共词条库",
      type: "page",
      routePath: "/public-entries",
      perm: "",
      icon: "book-marked",
      sort: 30,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-public-entries-read",
      parentId: "public-entries",
      name: "查看公共词条",
      type: "function",
      routePath: "",
      perm: "public-entries:read",
      icon: "",
      sort: 10,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-public-entries-write",
      parentId: "public-entries",
      name: "维护公共词条",
      type: "function",
      routePath: "",
      perm: "public-entries:write",
      icon: "",
      sort: 20,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "glossary",
      parentId: null,
      name: "术语库管理",
      type: "page",
      routePath: "/glossary",
      perm: "",
      icon: "book-open",
      sort: 40,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-glossary-read",
      parentId: "glossary",
      name: "查看术语",
      type: "function",
      routePath: "",
      perm: "glossary:read",
      icon: "",
      sort: 10,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-glossary-write",
      parentId: "glossary",
      name: "维护术语",
      type: "function",
      routePath: "",
      perm: "glossary:write",
      icon: "",
      sort: 20,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-glossary-switch-scope",
      parentId: "glossary",
      name: "切换可见范围",
      type: "function",
      routePath: "",
      perm: "glossary:switchScope",
      icon: "",
      sort: 30,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-glossary-delete",
      parentId: "glossary",
      name: "删除术语",
      type: "function",
      routePath: "",
      perm: "glossary:delete",
      icon: "",
      sort: 40,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "config",
      parentId: null,
      name: "配置管理",
      type: "directory",
      routePath: "/config",
      perm: "",
      icon: "settings",
      sort: 50,
      isVisible: true,
      systemFixed: true,
    },
    {
      id: "config-users",
      parentId: "config",
      name: "用户管理",
      type: "page",
      routePath: "/config/users",
      perm: "",
      icon: "users",
      sort: 10,
      isVisible: true,
      systemFixed: true,
    },
    {
      id: "fn-config-users-read",
      parentId: "config-users",
      name: "查看用户",
      type: "function",
      routePath: "",
      perm: "config:users:read",
      icon: "",
      sort: 10,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-config-users-write",
      parentId: "config-users",
      name: "维护用户与授权",
      type: "function",
      routePath: "",
      perm: "config:users:write",
      icon: "",
      sort: 20,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "config-menus",
      parentId: "config",
      name: "菜单管理",
      type: "page",
      routePath: "/config/menus",
      perm: "",
      icon: "list-tree",
      sort: 20,
      isVisible: true,
      systemFixed: true,
    },
    {
      id: "fn-config-menus-read",
      parentId: "config-menus",
      name: "查看菜单",
      type: "function",
      routePath: "",
      perm: "config:menus:read",
      icon: "",
      sort: 10,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-config-menus-write",
      parentId: "config-menus",
      name: "维护菜单与功能项",
      type: "function",
      routePath: "",
      perm: "config:menus:write",
      icon: "",
      sort: 20,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "config-rules",
      parentId: "config",
      name: "规则管理",
      type: "page",
      routePath: "/config/rules",
      perm: "",
      icon: "list-checks",
      sort: 30,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-config-rules-read",
      parentId: "config-rules",
      name: "查看规则",
      type: "function",
      routePath: "",
      perm: "config:rules:read",
      icon: "",
      sort: 10,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-config-rules-write",
      parentId: "config-rules",
      name: "维护规则",
      type: "function",
      routePath: "",
      perm: "config:rules:write",
      icon: "",
      sort: 20,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "config-environment",
      parentId: "config",
      name: "环境管理",
      type: "page",
      routePath: "/config/environment",
      perm: "",
      icon: "settings-2",
      sort: 40,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-config-environment-read",
      parentId: "config-environment",
      name: "查看环境配置",
      type: "function",
      routePath: "",
      perm: "config:environment:read",
      icon: "",
      sort: 10,
      isVisible: true,
      systemFixed: false,
    },
    {
      id: "fn-config-environment-write",
      parentId: "config-environment",
      name: "修改环境配置",
      type: "function",
      routePath: "",
      perm: "config:environment:write",
      icon: "",
      sort: 20,
      isVisible: true,
      systemFixed: false,
    },
  ];
}

function compareMenuNodes(a: ConfigMenuNode, b: ConfigMenuNode): number {
  if (a.sort !== b.sort) return a.sort - b.sort;
  return a.id.localeCompare(b.id);
}

export function buildMenuTree(flat: readonly ConfigMenuNode[]): MenuTreeNode[] {
  const byId = new Map<string, MenuTreeNode>();
  for (const node of flat) {
    byId.set(node.id, { ...node, children: [] });
  }
  const roots: MenuTreeNode[] = [];
  for (const node of byId.values()) {
    if (node.parentId && byId.has(node.parentId)) {
      byId.get(node.parentId)?.children.push(node);
    } else if (!node.parentId && node.type !== "function") {
      roots.push(node);
    }
  }
  const sortRecursive = (list: MenuTreeNode[]) => {
    list.sort(compareMenuNodes);
    for (const item of list) sortRecursive(item.children);
  };
  sortRecursive(roots);
  return roots;
}

export function getTopLevelMenus(flat: readonly ConfigMenuNode[]): ConfigMenuNode[] {
  return flat
    .filter((node) => node.parentId === null && node.type !== "function")
    .sort(compareMenuNodes);
}

export function getPageFunctions(
  flat: readonly ConfigMenuNode[],
  pageId: string
): ConfigMenuNode[] {
  return flat
    .filter((node) => node.type === "function" && node.parentId === pageId)
    .sort(compareMenuNodes);
}

export function filterMenuTree(nodes: readonly MenuTreeNode[], keyword: string): MenuTreeNode[] {
  const q = keyword.trim().toLowerCase();
  if (!q) return [...nodes];
  const walk = (list: readonly MenuTreeNode[]): MenuTreeNode[] => {
    const out: MenuTreeNode[] = [];
    for (const node of list) {
      const selfHit =
        node.name.toLowerCase().includes(q) ||
        node.routePath.toLowerCase().includes(q) ||
        node.perm.toLowerCase().includes(q);
      const filteredChildren = walk(node.children);
      if (selfHit || filteredChildren.length > 0) {
        out.push({
          ...node,
          children: selfHit && filteredChildren.length === 0 ? node.children : filteredChildren,
        });
      }
    }
    return out;
  };
  return walk(nodes);
}

export function collectDescendantIds(flat: readonly ConfigMenuNode[], rootId: string): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const node of flat) {
    if (!node.parentId) continue;
    const list = childrenByParent.get(node.parentId) ?? [];
    list.push(node.id);
    childrenByParent.set(node.parentId, list);
  }
  const visited = new Set<string>();
  const stack = [...(childrenByParent.get(rootId) ?? [])];
  while (stack.length > 0) {
    const id = stack.pop();
    if (!id || visited.has(id)) continue;
    visited.add(id);
    for (const childId of childrenByParent.get(id) ?? []) {
      stack.push(childId);
    }
  }
  return visited;
}

export function getValidParentOptions(
  flat: readonly ConfigMenuNode[],
  editingId?: string
): ConfigMenuNode[] {
  const excluded = new Set<string>();
  if (editingId) {
    excluded.add(editingId);
    for (const id of collectDescendantIds(flat, editingId)) {
      excluded.add(id);
    }
  }
  return flat
    .filter((node) => node.type === "directory" && !excluded.has(node.id))
    .sort(compareMenuNodes);
}

export function isHiddenByAncestor(
  flat: readonly ConfigMenuNode[],
  parentId: string | null
): boolean {
  if (!parentId) return false;
  const byId = new Map(flat.map((node) => [node.id, node]));
  const visited = new Set<string>();
  let currentId: string | null = parentId;
  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const current = byId.get(currentId);
    if (!current) return false;
    if (!current.isVisible) return true;
    currentId = current.parentId;
  }
  return false;
}

export function validateMenuNodeDraft(
  flat: readonly ConfigMenuNode[],
  draft: ConfigMenuNode,
  mode: "create" | "edit"
): ValidationResult {
  const errors: string[] = [];
  const name = draft.name.trim();
  const routePath = draft.routePath.trim();
  const perm = draft.perm.trim();
  const byId = new Map(flat.map((n) => [n.id, n]));
  const existing = mode === "edit" ? byId.get(draft.id) : undefined;

  if (!name) {
    errors.push("请填写名称");
  }
  if (mode === "create" && byId.has(draft.id)) {
    errors.push("节点 ID 已存在");
  }
  if (existing?.systemFixed) {
    if (draft.type !== existing.type) {
      errors.push("系统固定菜单不允许修改节点类型");
    }
    if (!draft.isVisible) {
      errors.push("系统固定菜单不允许隐藏");
    }
    if (draft.parentId !== existing.parentId) {
      errors.push("系统固定菜单不允许调整父级");
    }
  }

  if (mode === "edit" && !draft.isVisible) {
    const hasFixedDescendant = Array.from(collectDescendantIds(flat, draft.id)).some(
      (id) => byId.get(id)?.systemFixed
    );
    if (hasFixedDescendant) {
      errors.push("包含系统固定子菜单，不允许隐藏");
    }
  }

  if (draft.type === "directory" || draft.type === "page") {
    if (!routePath?.startsWith("/")) {
      errors.push("路由路径必填且必须以 / 开头");
    } else {
      const dup = flat.some(
        (node) =>
          (node.type === "directory" || node.type === "page") &&
          node.id !== draft.id &&
          node.routePath.trim() === routePath
      );
      if (dup) {
        errors.push(`路由路径「${routePath}」已存在，全局必须唯一`);
      }
    }

    if (draft.parentId) {
      const parent = byId.get(draft.parentId);
      if (!parent) {
        errors.push("父级菜单不存在");
      } else if (parent.type !== "directory") {
        errors.push("目录或页面只能挂载在目录节点下");
      }
      if (mode === "edit") {
        const descendants = collectDescendantIds(flat, draft.id);
        if (draft.parentId === draft.id || descendants.has(draft.parentId)) {
          errors.push("不能将自身或后代节点设为父级（会产生循环引用）");
        }
      }
    }
  } else {
    if (!draft.parentId) {
      errors.push("功能项必须挂载在所属页面下");
    } else {
      const parent = byId.get(draft.parentId);
      if (parent?.type !== "page") {
        errors.push("功能项只能挂载在页面节点下");
      }
    }
    if (!perm) {
      errors.push("请填写权限标识");
    } else if (!PERM_CODE_PATTERN.test(perm)) {
      errors.push("权限标识仅支持小写字母、数字、冒号、下划线与连字符，且须以字母开头");
    } else {
      const dup = flat.some(
        (node) => node.type === "function" && node.id !== draft.id && node.perm.trim() === perm
      );
      if (dup) {
        errors.push(`权限标识「${perm}」已存在，全局必须唯一`);
      }
    }
  }

  if (draft.isVisible && draft.parentId && isHiddenByAncestor(flat, draft.parentId)) {
    errors.push("父节点已隐藏，子节点不能单独设为显示");
  }

  return { ok: errors.length === 0, errors };
}

export function upsertMenuNode(
  flat: readonly ConfigMenuNode[],
  node: ConfigMenuNode
): ConfigMenuNode[] {
  const normalized: ConfigMenuNode = {
    ...node,
    name: node.name.trim(),
    routePath: node.type === "function" ? "" : node.routePath.trim(),
    perm: node.type === "function" ? node.perm.trim() : "",
    icon: node.type === "function" ? "" : node.icon.trim(),
  };
  const exists = flat.some((item) => item.id === normalized.id);
  const next = exists
    ? flat.map((item) => (item.id === normalized.id ? normalized : item))
    : [...flat, normalized];
  if (!normalized.isVisible) {
    const descendants = collectDescendantIds(next, normalized.id);
    if (descendants.size > 0) {
      return next.map((item) =>
        descendants.has(item.id) && !item.systemFixed ? { ...item, isVisible: false } : item
      );
    }
  }
  return next;
}

export function collectCascadeDeleteImpact(
  flat: readonly ConfigMenuNode[],
  users: readonly ConfigUser[],
  targetIds: readonly string[]
): CascadeDeleteImpact {
  const byId = new Map(flat.map((node) => [node.id, node]));
  const toRemove = new Set<string>();
  for (const id of targetIds) {
    if (!byId.has(id)) continue;
    toRemove.add(id);
    for (const desc of collectDescendantIds(flat, id)) {
      toRemove.add(desc);
    }
  }
  const removedMenuIds: string[] = [];
  const removedFunctionIds: string[] = [];
  const blockedFixedIds: string[] = [];
  for (const id of toRemove) {
    const node = byId.get(id);
    if (!node) continue;
    if (node.systemFixed) {
      blockedFixedIds.push(id);
    }
    if (node.type === "function") {
      removedFunctionIds.push(id);
    } else {
      removedMenuIds.push(id);
    }
  }
  const removedMenuSet = new Set(removedMenuIds);
  const removedFuncSet = new Set(removedFunctionIds);
  const affectedUserIds = users
    .filter(
      (user) =>
        user.grants.menuIds.some((id) => removedMenuSet.has(id)) ||
        user.grants.functionItemIds.some((id) => removedFuncSet.has(id))
    )
    .map((user) => user.id);
  return { removedMenuIds, removedFunctionIds, affectedUserIds, blockedFixedIds };
}

export function deleteMenusAndPruneUsers(
  flat: readonly ConfigMenuNode[],
  users: readonly ConfigUser[],
  targetIds: readonly string[]
): DeleteMenusResult {
  const impact = collectCascadeDeleteImpact(flat, users, targetIds);
  if (impact.blockedFixedIds.length > 0) {
    return {
      ok: false,
      error: "包含系统固定菜单或其子项，禁止删除",
      menus: [...flat],
      users: [...users],
      impact,
    };
  }
  const removeSet = new Set([...impact.removedMenuIds, ...impact.removedFunctionIds]);
  if (removeSet.size === 0) {
    return { ok: true, menus: [...flat], users: [...users], impact };
  }
  const nextMenus = flat.filter((node) => !removeSet.has(node.id));
  const nextUsers = users.map((user) => ({
    ...user,
    grants: {
      menuIds: user.grants.menuIds.filter((id) => !removeSet.has(id)),
      functionItemIds: user.grants.functionItemIds.filter((id) => !removeSet.has(id)),
    },
  }));
  return { ok: true, menus: nextMenus, users: nextUsers, impact };
}
