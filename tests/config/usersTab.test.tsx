import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { configCenterMockStore } from "@/modules/config/adapters/mockConfigAdapter";

function renderUsers(entry = "/config/users") {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [entry] }));
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return { router, view };
}

describe("UsersTab simplified 2D RBAC management (INV-10..15)", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.getState().clearSession();
    queryClient.clear();
    configCenterMockStore.reset();
  });

  it("renders user list without dept ceiling/product scope and supports filtering & expand summary", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderUsers();

    expect(await screen.findByText("启用超管 1 人")).toBeInTheDocument();
    const table = await screen.findByRole("table");
    expect(within(table).getByText("系统管理员")).toBeInTheDocument();
    expect(within(table).getByText("林译员")).toBeInTheDocument();
    expect(within(table).getByText("测试审计员")).toBeInTheDocument();
    expect(within(table).getByText("陈业务")).toBeInTheDocument();

    // No product scope or dept tree ceiling clutter
    expect(screen.queryByText("产品状态树")).not.toBeInTheDocument();
    expect(screen.queryByText("部门树")).not.toBeInTheDocument();

    // Expand summary for a user with > 3 pages
    const auditRow = within(table).getByText("测试审计员").closest("tr");
    if (!auditRow) throw new Error("audit row missing");
    fireEvent.click(within(auditRow).getByRole("button", { name: "展开" }));
    expect(within(auditRow).getByRole("button", { name: "收起" })).toBeInTheDocument();

    // Keyword filter
    fireEvent.change(screen.getByLabelText("搜索用户"), { target: { value: "chen.business" } });
    expect(screen.getByText("陈业务")).toBeInTheDocument();
    expect(screen.queryByText("林译员")).not.toBeInTheDocument();
  });

  it("protects the last active super admin from disable, revoke, or delete (INV-14)", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderUsers();

    const table = await screen.findByRole("table");
    const adminRow = within(table).getByText("系统管理员").closest("tr");
    if (!adminRow) throw new Error("admin row missing");
    expect(within(adminRow).getByRole("button", { name: "取消超管" })).toBeDisabled();
    expect(within(adminRow).getByRole("button", { name: "停用" })).toBeDisabled();
    expect(within(adminRow).getByRole("button", { name: "删除" })).toBeDisabled();
    expect(within(adminRow).getByRole("checkbox", { name: "选择用户 系统管理员" })).toBeDisabled();
  });

  it("opens directly on 菜单权限 tab, reflects dynamic menu changes, shows (x/y) ratios, and enforces toggle cascade", async () => {
    // Inject a brand new custom page + function directly into store to verify live sync
    configCenterMockStore.update((current) => ({
      ...current,
      menus: [
        ...current.menus,
        {
          id: "custom-report",
          parentId: null,
          name: "质量报表",
          type: "page",
          routePath: "/quality-report",
          perm: "",
          icon: "file-text",
          sort: 90,
          isVisible: true,
          systemFixed: false,
        },
        {
          id: "fn-quality-report-read",
          parentId: "custom-report",
          name: "查看报表",
          type: "function",
          routePath: "",
          perm: "report:read",
          icon: "",
          sort: 10,
          isVisible: true,
          systemFixed: false,
        },
      ],
    }));

    queryClient.clear();
    await useAuthStore.getState().quickLogin("admin");
    renderUsers();

    const chenRow = (await screen.findByText("陈业务")).closest("tr");
    if (!chenRow) throw new Error("chen row missing");
    fireEvent.click(within(chenRow).getByRole("button", { name: "菜单权限" }));

    const dialog = await screen.findByRole("dialog", { name: /编辑用户/ });
    expect(within(dialog).getByRole("tab", { name: "菜单权限" })).toHaveAttribute(
      "aria-selected",
      "true"
    );

    // Dynamic menu appears immediately in permission tree
    expect(within(dialog).getByText("质量报表")).toBeInTheDocument();

    // Unchecked page disables right-side function list
    fireEvent.click(within(dialog).getByRole("button", { name: /质量报表/ }));
    expect(within(dialog).getByText(/请先在左侧勾选该页面/)).toBeInTheDocument();
    expect(within(dialog).getByRole("checkbox", { name: "查看报表" })).toBeDisabled();

    // Checking the page selects it and auto-checks its functions, ratio becomes (1/1)
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "菜单 质量报表" }));
    expect(within(dialog).getByRole("checkbox", { name: "查看报表" })).toBeChecked();
    const reportBtn = within(dialog).getByRole("button", { name: /质量报表/ });
    expect(within(reportBtn).getByText("(1/1)")).toBeInTheDocument();

    // Save persists sanitized grants
    fireEvent.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /编辑用户/ })).not.toBeInTheDocument();
    });
    const updated = configCenterMockStore.get().users.find((u) => u.id === "u-business");
    expect(updated?.grants.menuIds).toContain("custom-report");
    expect(updated?.grants.functionItemIds).toContain("fn-quality-report-read");
  });

  it("shows blue 补链 badge when ancestor is missing without auto-selecting sibling functions (INV-11)", async () => {
    // Seed a broken chain on u-business: only fn-config-rules-read, missing config & config-rules
    configCenterMockStore.update((current) => ({
      ...current,
      users: current.users.map((u) =>
        u.id === "u-business"
          ? {
              ...u,
              grants: {
                menuIds: ["dashboard"],
                functionItemIds: ["fn-dashboard-read", "fn-config-rules-read"],
              },
            }
          : u
      ),
    }));

    queryClient.clear();
    await useAuthStore.getState().quickLogin("admin");
    renderUsers();

    const chenRow = (await screen.findByText("陈业务")).closest("tr");
    if (!chenRow) throw new Error("chen row missing");
    fireEvent.click(within(chenRow).getByRole("button", { name: "菜单权限" }));

    const dialog = await screen.findByRole("dialog", { name: /编辑用户/ });
    // Gap badges displayed for auto-filled config & config-rules
    expect(within(dialog).getAllByText("补链").length).toBeGreaterThanOrEqual(2);

    // Inspect config-rules: read checked, write NOT auto-checked!
    fireEvent.click(within(dialog).getByRole("button", { name: /规则管理/ }));
    expect(within(dialog).getByRole("checkbox", { name: "查看规则" })).toBeChecked();
    expect(within(dialog).getByRole("checkbox", { name: "维护规则" })).not.toBeChecked();
  });

  it("creates a new user and validates duplicate username case-insensitively (INV-15)", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderUsers();

    fireEvent.click(await screen.findByRole("button", { name: "新建用户" }));
    const dialog = await screen.findByRole("dialog", { name: "新建用户" });

    fireEvent.change(within(dialog).getByLabelText("姓名"), { target: { value: "新成员" } });
    fireEvent.change(within(dialog).getByLabelText("登录账号"), { target: { value: "ADMIN" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "保存" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("已存在");

    fireEvent.change(within(dialog).getByLabelText("登录账号"), { target: { value: "wangwu" } });
    fireEvent.change(within(dialog).getByLabelText("所属部门"), { target: { value: "翻译科" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "保存" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "新建用户" })).not.toBeInTheDocument();
    });
    expect(screen.getByText("新成员")).toBeInTheDocument();
    expect(screen.getByText("wangwu")).toBeInTheDocument();
  });

  it("locks permission trees for super admins and supports scoped select-all/clear (INV-12, INV-14)", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderUsers();

    // Super admin sees locked notice
    const table = await screen.findByRole("table");
    const adminRow = within(table).getByText("系统管理员").closest("tr");
    if (!adminRow) throw new Error("admin row missing");
    fireEvent.click(within(adminRow).getByRole("button", { name: "菜单权限" }));
    const adminDialog = await screen.findByRole("dialog", { name: /编辑用户/ });
    expect(within(adminDialog).getByText(/超级管理员默认拥有全部权限/)).toBeInTheDocument();
    fireEvent.click(within(adminDialog).getByRole("button", { name: "关闭" }));

    // Scoped menu select-all on normal user
    const chenRow = (await screen.findByText("陈业务")).closest("tr");
    if (!chenRow) throw new Error("chen row missing");
    fireEvent.click(within(chenRow).getByRole("button", { name: "菜单权限" }));
    const userDialog = await screen.findByRole("dialog", { name: /编辑用户/ });
    fireEvent.change(within(userDialog).getByLabelText("搜索菜单权限"), {
      target: { value: "公共词条库" },
    });
    const leftPane = within(userDialog).getByRole("region", { name: "菜单权限树" });
    fireEvent.click(within(leftPane).getByRole("button", { name: "全选" }));
    expect(within(leftPane).getByRole("checkbox", { name: "菜单 公共词条库" })).toBeChecked();

    // Clearing search confirms dashboard was NOT lost
    fireEvent.change(within(userDialog).getByLabelText("搜索菜单权限"), {
      target: { value: "" },
    });
    expect(within(leftPane).getByRole("checkbox", { name: "菜单 首页" })).toBeChecked();
  });
});
