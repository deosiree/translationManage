import { describe, expect, it } from "vitest";
import {
  buildMenuTree,
  collectCascadeDeleteImpact,
  deleteMenusAndPruneUsers,
  filterMenuTree,
  getPageFunctions,
  getTopLevelMenus,
  getValidParentOptions,
  isHiddenByAncestor,
  makeSeedMenus,
  upsertMenuNode,
  validateMenuNodeDraft,
} from "@/modules/config/domain/menuLogic";
import { makeSeedUsers } from "@/modules/config/domain/userPermLogic";
import type { ConfigMenuNode } from "@/shared/contracts/configCenter";

describe("menuLogic pure domain engine (INV-03..09)", () => {
  it("seeds real workspace menus with top-level pages and config directory", () => {
    const menus = makeSeedMenus();
    const top = getTopLevelMenus(menus);
    expect(top.map((m) => m.id)).toEqual([
      "dashboard",
      "entries",
      "public-entries",
      "glossary",
      "config",
    ]);
    const tree = buildMenuTree(menus);
    const configDir = tree.find((n) => n.id === "config");
    expect(configDir?.type).toBe("directory");
    expect(configDir?.systemFixed).toBe(true);
    expect(configDir?.children.map((c) => c.id)).toEqual([
      "config-users",
      "config-menus",
      "config-rules",
      "config-environment",
    ]);
    const entryFuncs = getPageFunctions(menus, "entries");
    expect(entryFuncs.length).toBeGreaterThanOrEqual(4);
    expect(entryFuncs.every((f) => f.type === "function" && f.parentId === "entries")).toBe(true);
    expect(entryFuncs.every((f) => !("apis" in f))).toBe(true);
  });

  it("enforces valid parent types and excludes self+descendants from parent options (INV-03, INV-04)", () => {
    const menus = makeSeedMenus();
    const customDir: ConfigMenuNode = {
      id: "dir-parent",
      parentId: null,
      name: "父目录",
      type: "directory",
      routePath: "/parent",
      perm: "",
      icon: "",
      sort: 60,
      isVisible: true,
      systemFixed: false,
    };
    const childDir: ConfigMenuNode = {
      id: "dir-child",
      parentId: "dir-parent",
      name: "子目录",
      type: "directory",
      routePath: "/parent/child",
      perm: "",
      icon: "",
      sort: 10,
      isVisible: true,
      systemFixed: false,
    };
    const all = [...menus, customDir, childDir];

    const validForParent = getValidParentOptions(all, "dir-parent");
    expect(validForParent.some((n) => n.id === "dir-parent")).toBe(false);
    expect(validForParent.some((n) => n.id === "dir-child")).toBe(false);
    expect(validForParent.every((n) => n.type === "directory")).toBe(true);

    // Reject cycle
    const cycleErr = validateMenuNodeDraft(all, { ...customDir, parentId: "dir-child" }, "edit");
    expect(cycleErr.ok).toBe(false);
    expect(cycleErr.errors.join(" ")).toContain("循环");

    // Reject function under directory
    const funcUnderDir = validateMenuNodeDraft(
      all,
      {
        id: "fn-bad",
        parentId: "dir-parent",
        name: "错误功能项",
        type: "function",
        routePath: "",
        perm: "bad:func",
        icon: "",
        sort: 1,
        isVisible: true,
        systemFixed: false,
      },
      "create"
    );
    expect(funcUnderDir.ok).toBe(false);

    // Reject page under page
    const pageUnderPage = validateMenuNodeDraft(
      all,
      {
        id: "pg-bad",
        parentId: "entries",
        name: "错误子页面",
        type: "page",
        routePath: "/entries/sub",
        perm: "",
        icon: "",
        sort: 1,
        isVisible: true,
        systemFixed: false,
      },
      "create"
    );
    expect(pageUnderPage.ok).toBe(false);
  });

  it("enforces global routePath uniqueness and perm uniqueness (INV-05, INV-06)", () => {
    const menus = makeSeedMenus();

    const dupRoute = validateMenuNodeDraft(
      menus,
      {
        id: "dup-entries",
        parentId: null,
        name: "重复词条",
        type: "page",
        routePath: "/entries",
        perm: "",
        icon: "",
        sort: 99,
        isVisible: true,
        systemFixed: false,
      },
      "create"
    );
    expect(dupRoute.ok).toBe(false);
    expect(dupRoute.errors.join(" ")).toContain("路由");

    // Editing self keeps own route valid
    const entries = menus.find((m) => m.id === "entries");
    if (!entries) throw new Error("seed entries missing");
    expect(validateMenuNodeDraft(menus, entries, "edit").ok).toBe(true);

    // Duplicate perm rejected
    const dupPerm = validateMenuNodeDraft(
      menus,
      {
        id: "fn-dup",
        parentId: "entries",
        name: "重复读取",
        type: "function",
        routePath: "",
        perm: "entries:read",
        icon: "",
        sort: 99,
        isVisible: true,
        systemFixed: false,
      },
      "create"
    );
    expect(dupPerm.ok).toBe(false);
    expect(dupPerm.errors.join(" ")).toContain("标识");
  });

  it("cascades hide lock to descendants and prevents unhiding under hidden parent (INV-07)", () => {
    const menus = makeSeedMenus();
    const dir: ConfigMenuNode = {
      id: "dir-reports",
      parentId: null,
      name: "报表中心",
      type: "directory",
      routePath: "/reports",
      perm: "",
      icon: "",
      sort: 80,
      isVisible: true,
      systemFixed: false,
    };
    const page: ConfigMenuNode = {
      id: "page-daily",
      parentId: "dir-reports",
      name: "日报",
      type: "page",
      routePath: "/reports/daily",
      perm: "",
      icon: "",
      sort: 10,
      isVisible: true,
      systemFixed: false,
    };
    const fn: ConfigMenuNode = {
      id: "fn-daily-read",
      parentId: "page-daily",
      name: "查看",
      type: "function",
      routePath: "",
      perm: "reports:daily:read",
      icon: "",
      sort: 1,
      isVisible: true,
      systemFixed: false,
    };
    let next = upsertMenuNode(menus, dir);
    next = upsertMenuNode(next, page);
    next = upsertMenuNode(next, fn);

    // Hide parent cascades to page and function
    next = upsertMenuNode(next, { ...dir, isVisible: false });
    expect(next.find((m) => m.id === "page-daily")?.isVisible).toBe(false);
    expect(next.find((m) => m.id === "fn-daily-read")?.isVisible).toBe(false);
    expect(isHiddenByAncestor(next, "dir-reports")).toBe(true);

    // Cannot unhide child while ancestor is hidden
    const unhideErr = validateMenuNodeDraft(next, { ...page, isVisible: true }, "edit");
    expect(unhideErr.ok).toBe(false);
  });

  it("protects systemFixed menus from delete, hide, or type change (INV-08)", () => {
    const menus = makeSeedMenus();
    const users = makeSeedUsers(menus);
    const configDir = menus.find((m) => m.id === "config");
    if (!configDir) throw new Error("config seed missing");

    expect(validateMenuNodeDraft(menus, { ...configDir, isVisible: false }, "edit").ok).toBe(false);
    expect(validateMenuNodeDraft(menus, { ...configDir, type: "page" }, "edit").ok).toBe(false);

    const impact = collectCascadeDeleteImpact(menus, users, ["config"]);
    expect(impact.blockedFixedIds.length).toBeGreaterThan(0);

    const del = deleteMenusAndPruneUsers(menus, users, ["config-users"]);
    expect(del.ok).toBe(false);

    // Regression (Audit Major #2): cannot reparent systemFixed child pages or hide a parent containing them
    const configUsers = menus.find((m) => m.id === "config-users");
    if (!configUsers) throw new Error("config-users seed missing");
    const customDir: ConfigMenuNode = {
      id: "dir-custom",
      parentId: null,
      name: "自定义目录",
      type: "directory",
      routePath: "/custom-dir",
      perm: "",
      icon: "",
      sort: 99,
      isVisible: true,
      systemFixed: false,
    };
    const withCustom = upsertMenuNode(menus, customDir);
    expect(
      validateMenuNodeDraft(withCustom, { ...configUsers, parentId: "dir-custom" }, "edit").ok
    ).toBe(false);
    expect(validateMenuNodeDraft(menus, { ...configDir, isVisible: false }, "edit").ok).toBe(false);
  });

  it("deletes non-fixed menu/descendants and prunes user grants with zero dangling IDs (INV-09)", () => {
    const menus = makeSeedMenus();
    const users = makeSeedUsers(menus);
    const impact = collectCascadeDeleteImpact(menus, users, ["entries"]);
    expect(impact.removedMenuIds).toContain("entries");
    expect(impact.removedFunctionIds.length).toBeGreaterThan(0);
    expect(impact.affectedUserIds.length).toBeGreaterThan(0);

    const result = deleteMenusAndPruneUsers(menus, users, ["entries"]);
    expect(result.ok).toBe(true);
    expect(result.menus.some((m) => m.id === "entries")).toBe(false);
    expect(result.menus.some((m) => m.parentId === "entries")).toBe(false);

    const validMenuIds = new Set(
      result.menus.filter((m) => m.type !== "function").map((m) => m.id)
    );
    const validFuncIds = new Set(
      result.menus.filter((m) => m.type === "function").map((m) => m.id)
    );
    for (const user of result.users) {
      expect(user.grants.menuIds.every((id) => validMenuIds.has(id))).toBe(true);
      expect(user.grants.functionItemIds.every((id) => validFuncIds.has(id))).toBe(true);
    }
  });

  it("filters menu tree by keyword keeping ancestor path", () => {
    const tree = buildMenuTree(makeSeedMenus());
    const filtered = filterMenuTree(tree, "规则管理");
    expect(filtered.length).toBe(1);
    expect(filtered[0].id).toBe("config");
    expect(filtered[0].children.map((c) => c.id)).toEqual(["config-rules"]);
  });
});
