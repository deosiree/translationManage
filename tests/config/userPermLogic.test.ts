import { describe, expect, it } from "vitest";
import { buildMenuTree, makeSeedMenus } from "@/modules/config/domain/menuLogic";
import {
  applyMenuToggle,
  applyScopeFunctionSelection,
  applyScopeMenuSelection,
  buildPageFuncRatio,
  canDeleteUsers,
  canDisableUser,
  canRevokeSuperAdmin,
  countEnabledSuperAdmins,
  fillSelectChain,
  makeSeedUsers,
  sanitizeUserMenuPerms,
  stripFunctionsToPageTree,
  summarizeUserPermissions,
  validateUserDraft,
} from "@/modules/config/domain/userPermLogic";

describe("userPermLogic pure domain engine (INV-10..15)", () => {
  it("strips function nodes from left permission tree and computes (x/y) ratios (INV-10)", () => {
    const menus = makeSeedMenus();
    const pageTree = stripFunctionsToPageTree(buildMenuTree(menus));
    const walk = (nodes: typeof pageTree) => {
      for (const n of nodes) {
        expect(n.type).not.toBe("function");
        walk(n.children);
      }
    };
    walk(pageTree);

    const entriesFuncs = menus.filter((m) => m.parentId === "entries" && m.type === "function");
    const ratios = buildPageFuncRatio(menus, [entriesFuncs[0].id]);
    expect(ratios.entries).toEqual({ selected: 1, total: entriesFuncs.length });
    expect(ratios.dashboard.selected).toBe(0);
    expect(ratios.dashboard.total).toBeGreaterThanOrEqual(1);
  });

  it("fills missing ancestor chain and marks gapIds without auto-selecting sibling functions (INV-11)", () => {
    const menus = makeSeedMenus();
    const rulesFuncs = menus.filter((m) => m.parentId === "config-rules" && m.type === "function");
    const readFunc = rulesFuncs[0].id;

    // Function selected, parent page config-rules and ancestor dir config missing
    const filled = fillSelectChain([], [readFunc], menus);
    expect(filled.menuIds).toContain("config-rules");
    expect(filled.menuIds).toContain("config");
    expect(filled.gapIds).toContain("config-rules");
    expect(filled.gapIds).toContain("config");
    expect(filled.skipCheckIds.has("config-rules")).toBe(true);
    expect(filled.skipCheckIds.has("config")).toBe(true);

    // Function list itself is NOT expanded to sibling functions by fillSelectChain
    const sanitized = sanitizeUserMenuPerms(filled.menuIds, [readFunc], menus);
    expect(sanitized.functionItemIds).toEqual([readFunc]);
    expect(sanitized.menuIds).toContain("config-rules");
    expect(sanitized.menuIds).toContain("config");
  });

  it("cascades page/dir check and uncheck to functions and supports scoped bulk ops (INV-12)", () => {
    const menus = makeSeedMenus();
    const entriesFuncIds = menus
      .filter((m) => m.parentId === "entries" && m.type === "function")
      .map((m) => m.id);

    // Check page -> selects page + all its functions
    const checked = applyMenuToggle([], [], "entries", true, menus);
    expect(checked.menuIds).toContain("entries");
    for (const id of entriesFuncIds) {
      expect(checked.functionItemIds).toContain(id);
    }

    // Check child page inside directory -> auto-selects ancestor directory
    const childChecked = applyMenuToggle(
      checked.menuIds,
      checked.functionItemIds,
      "config-rules",
      true,
      menus
    );
    expect(childChecked.menuIds).toContain("config");
    expect(childChecked.menuIds).toContain("config-rules");

    // Uncheck page -> clears its functions
    const unchecked = applyMenuToggle(
      checked.menuIds,
      checked.functionItemIds,
      "entries",
      false,
      menus
    );
    expect(unchecked.menuIds).not.toContain("entries");
    expect(unchecked.functionItemIds).toEqual([]);

    // Scoped menu select-all/clear leaves outside selections intact
    const scoped = applyScopeMenuSelection(
      checked.menuIds,
      checked.functionItemIds,
      ["dashboard"],
      true,
      menus
    );
    expect(scoped.menuIds).toContain("entries");
    expect(scoped.menuIds).toContain("dashboard");

    const scopedCleared = applyScopeMenuSelection(
      scoped.menuIds,
      scoped.functionItemIds,
      ["dashboard"],
      false,
      menus
    );
    expect(scopedCleared.menuIds).not.toContain("dashboard");
    expect(scopedCleared.menuIds).toContain("entries");

    // Scoped function selection leaves outside functions intact
    const fnAdded = applyScopeFunctionSelection(entriesFuncIds, ["fn-dashboard-read"], true);
    expect(fnAdded).toContain("fn-dashboard-read");
    expect(fnAdded).toContain(entriesFuncIds[0]);
    const fnCleared = applyScopeFunctionSelection(fnAdded, ["fn-dashboard-read"], false);
    expect(fnCleared).not.toContain("fn-dashboard-read");
    expect(fnCleared).toContain(entriesFuncIds[0]);

    // Regression (Audit Major #1): scoped selection containing an ancestor directory
    // from keyword filtering MUST NOT leak to hidden sibling pages under that directory
    const dirScopedSelect = applyScopeMenuSelection(
      [],
      [],
      ["config", "config-users"],
      true,
      menus
    );
    expect(dirScopedSelect.menuIds).toContain("config");
    expect(dirScopedSelect.menuIds).toContain("config-users");
    expect(dirScopedSelect.menuIds).not.toContain("config-menus");
    expect(dirScopedSelect.menuIds).not.toContain("config-rules");
    expect(dirScopedSelect.menuIds).not.toContain("config-environment");

    const bothUsersAndMenus = applyMenuToggle(
      applyMenuToggle([], [], "config-users", true, menus).menuIds,
      applyMenuToggle([], [], "config-users", true, menus).functionItemIds,
      "config-menus",
      true,
      menus
    );
    const dirScopedClear = applyScopeMenuSelection(
      bothUsersAndMenus.menuIds,
      bothUsersAndMenus.functionItemIds,
      ["config", "config-users"],
      false,
      menus
    );
    expect(dirScopedClear.menuIds).not.toContain("config-users");
    expect(dirScopedClear.menuIds).toContain("config-menus");
    expect(dirScopedClear.menuIds).toContain("config");
  });

  it("sanitizes ghost IDs, fills missing ancestors, and drops orphan functions (INV-13)", () => {
    const menus = makeSeedMenus();
    const cleaned = sanitizeUserMenuPerms(
      ["config-rules", "ghost-menu"],
      ["fn-entries-read", "ghost-fn"],
      menus
    );
    expect(cleaned.menuIds).toContain("config");
    expect(cleaned.menuIds).toContain("config-rules");
    expect(cleaned.menuIds).not.toContain("ghost-menu");
    expect(cleaned.functionItemIds).not.toContain("ghost-fn");
    // entries page is NOT checked, so fn-entries-read is orphan and must be dropped
    expect(cleaned.functionItemIds).not.toContain("fn-entries-read");
  });

  it("protects the last active super admin from disable, delete, or revoke (INV-14)", () => {
    const menus = makeSeedMenus();
    const users = makeSeedUsers(menus);
    expect(countEnabledSuperAdmins(users)).toBe(1);
    expect(canDisableUser(users, "u-admin")).toBe(false);
    expect(canRevokeSuperAdmin(users, "u-admin")).toBe(false);
    expect(canDeleteUsers(users, ["u-admin"])).toBe(false);
    expect(canDisableUser(users, "u-lin")).toBe(true);
    expect(canDeleteUsers(users, ["u-lin"])).toBe(true);

    // With two active super admins, operations on one are allowed
    const twoAdmins = users.map((u) => (u.id === "u-lin" ? { ...u, isSuperAdmin: true } : u));
    expect(countEnabledSuperAdmins(twoAdmins)).toBe(2);
    expect(canDisableUser(twoAdmins, "u-admin")).toBe(true);
    expect(canRevokeSuperAdmin(twoAdmins, "u-admin")).toBe(true);
    expect(canDeleteUsers(twoAdmins, ["u-admin"])).toBe(true);
    // Still cannot delete BOTH at once
    expect(canDeleteUsers(twoAdmins, ["u-admin", "u-lin"])).toBe(false);
  });

  it("validates required user fields and case-insensitive unique username (INV-15)", () => {
    const menus = makeSeedMenus();
    const users = makeSeedUsers(menus);

    const dup = validateUserDraft(
      users,
      {
        id: "u-new",
        username: "ADMIN",
        displayName: "重复账号",
        department: "通用平台部",
        email: "",
        status: "active",
        isSuperAdmin: false,
        grants: { menuIds: [], functionItemIds: [] },
      },
      "create"
    );
    expect(dup.ok).toBe(false);
    expect(dup.errors.join(" ")).toContain("账号");

    const ok = validateUserDraft(
      users,
      {
        id: "u-new",
        username: "zhangsan",
        displayName: "张三",
        department: "翻译科",
        email: "zs@example.com",
        status: "active",
        isSuperAdmin: false,
        grants: { menuIds: ["dashboard"], functionItemIds: ["fn-dashboard-read"] },
      },
      "create"
    );
    expect(ok.ok).toBe(true);

    const summary = summarizeUserPermissions(users[0], menus);
    expect(summary.summary).toContain("全部");
  });
});
