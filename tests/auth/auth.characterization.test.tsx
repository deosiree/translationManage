import { describe, expect, it } from "vitest";
import { MockAuthAdapter } from "@/modules/auth/adapters/mockAuthAdapter";

describe("auth mock presets characterization", () => {
  const adapter = new MockAuthAdapter();

  it("locks legacy presets so existing modules keep their permissions", async () => {
    const admin = (await adapter.quickLogin("admin")).user;
    expect(admin.department).toBe("通用平台部");
    expect(admin.roleNames).toEqual(["系统管理员"]);
    expect(admin.isAdmin).toBe(true);
    expect(admin.permissions).toEqual([
      "entries:read",
      "entries:edit",
      "entries:review",
      "glossary:switchScope",
      "glossary:delete",
      "sync:read",
      "sync:execute",
      "sync:conflict",
      "sync:terminate",
    ]);

    const reviewer = (await adapter.quickLogin("reviewer")).user;
    expect(reviewer.department).toBe("测试部");
    expect(reviewer.roleNames).toEqual(["术语审核员"]);
    expect(reviewer.isAdmin).toBe(false);
    expect(reviewer.permissions).toEqual([
      "entries:read",
      "entries:review",
      "glossary:switchScope",
      "sync:read",
      "sync:conflict",
    ]);

    const translator = (await adapter.quickLogin("translator")).user;
    expect(translator.department).toBe("通用平台部");
    expect(translator.roleNames).toEqual(["翻译员"]);
    expect(translator.isAdmin).toBe(false);
    expect(translator.permissions).toEqual([
      "entries:read",
      "entries:edit",
      "sync:read",
      "sync:execute",
    ]);
    expect((await adapter.quickLogin("translator")).menus.length).toBe(5);
  });

  it("adds businessUser and readOnlyAuditor presets with empty permissions", async () => {
    const business = (await adapter.quickLogin("businessUser")).user;
    expect(business.displayName).toBe("普通业务用户");
    expect(business.permissions).toEqual([]);
    expect(business.isAdmin).toBe(false);

    const auditor = (await adapter.quickLogin("readOnlyAuditor")).user;
    expect(auditor.displayName).toBe("测试科只读审计员");
    expect(auditor.department).toBe("测试科");
    expect(auditor.permissions).toEqual([]);
    expect(auditor.isAdmin).toBe(false);
  });

  it("keeps noperm login with empty menus", async () => {
    const noperm = await adapter.login({ username: "noperm", password: "123" });
    expect(noperm.menus).toEqual([]);
    expect(noperm.user.permissions).toEqual([]);
  });
});
