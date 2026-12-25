import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { configCenterMockStore } from "@/modules/config/adapters/mockConfigAdapter";

function renderApp(initialEntry: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [initialEntry] }));
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return { router, view };
}

describe("config center simplified 4-section integration", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.getState().clearSession();
    queryClient.clear();
    configCenterMockStore.reset();
  });

  it("links Menu Management to User Management live and cascade-prunes deleted menus", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderApp("/config/menus");

    // 1. Create a new top-level page menu "审计日志"
    fireEvent.click(await screen.findByRole("button", { name: "新建菜单" }));
    const menuDialog = await screen.findByRole("dialog", { name: "新建菜单" });
    fireEvent.change(within(menuDialog).getByLabelText("菜单名称"), {
      target: { value: "审计日志" },
    });
    fireEvent.change(within(menuDialog).getByLabelText("路由路径"), {
      target: { value: "/audit-logs" },
    });
    fireEvent.click(within(menuDialog).getByRole("button", { name: "保存" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "新建菜单" })).not.toBeInTheDocument();
    });

    // 2. Add a function item "导出日志" under "审计日志"
    fireEvent.click(await screen.findByRole("button", { name: /功能项/ }));
    const fnDialog = await screen.findByRole("dialog", { name: /功能项配置 · 审计日志/ });
    fireEvent.click(within(fnDialog).getByRole("button", { name: "新建功能项" }));
    const fnForm = await screen.findByRole("dialog", { name: "新建功能项" });
    fireEvent.change(within(fnForm).getByLabelText("功能名称"), {
      target: { value: "导出日志" },
    });
    fireEvent.change(within(fnForm).getByLabelText("权限标识"), {
      target: { value: "audit:export" },
    });
    fireEvent.click(within(fnForm).getByRole("button", { name: "保存" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "新建功能项" })).not.toBeInTheDocument();
    });
    fireEvent.click(within(fnDialog).getByRole("button", { name: "关闭" }));

    // 3. Navigate via sidebar secondary nav to 用户管理 and grant the new menu+function to 陈业务
    const subNav = screen.getByRole("group", { name: "配置管理二级导航" });
    fireEvent.click(within(subNav).getByRole("link", { name: "用户管理" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/config/users"));

    const chenRow = (await screen.findByText("陈业务")).closest("tr");
    if (!chenRow) throw new Error("chen row missing");
    fireEvent.click(within(chenRow).getByRole("button", { name: "菜单权限" }));
    const userDialog = await screen.findByRole("dialog", { name: /编辑用户 · 陈业务/ });
    fireEvent.click(within(userDialog).getByRole("button", { name: /审计日志/ }));
    fireEvent.click(within(userDialog).getByRole("checkbox", { name: "菜单 审计日志" }));
    expect(within(userDialog).getByRole("checkbox", { name: "导出日志" })).toBeChecked();
    fireEvent.click(within(userDialog).getByRole("button", { name: "保存" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /编辑用户/ })).not.toBeInTheDocument();
    });

    const createdMenu = configCenterMockStore.get().menus.find((m) => m.name === "审计日志");
    const createdFn = configCenterMockStore.get().menus.find((m) => m.perm === "audit:export");
    if (!createdMenu || !createdFn) throw new Error("created menu/fn missing");
    expect(
      configCenterMockStore.get().users.find((u) => u.id === "u-business")?.grants.menuIds
    ).toContain(createdMenu.id);
    expect(
      configCenterMockStore.get().users.find((u) => u.id === "u-business")?.grants.functionItemIds
    ).toContain(createdFn.id);

    // 4. Delete "审计日志" in 菜单管理 and confirm user grants are cascade-pruned
    fireEvent.click(within(subNav).getByRole("link", { name: "菜单管理" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/config/menus"));
    const tablist = await screen.findByRole("tablist", { name: "顶级菜单" });
    fireEvent.click(within(tablist).getByRole("tab", { name: "审计日志" }));
    const row = (await screen.findByText("/audit-logs")).closest("tr");
    if (!row) throw new Error("audit row missing");
    fireEvent.click(within(row).getByRole("button", { name: "删除" }));
    const confirmDialog = await screen.findByRole("dialog", { name: "确认删除菜单" });
    fireEvent.click(within(confirmDialog).getByRole("button", { name: "确认删除" }));
    await waitFor(() => {
      expect(screen.queryByRole("tab", { name: "审计日志" })).not.toBeInTheDocument();
    });

    const finalState = configCenterMockStore.get();
    expect(
      finalState.users.find((u) => u.id === "u-business")?.grants.menuIds.includes(createdMenu.id)
    ).toBe(false);
    expect(
      finalState.users
        .find((u) => u.id === "u-business")
        ?.grants.functionItemIds.includes(createdFn.id)
    ).toBe(false);
  });

  it("focuses product in /config/rules without template selector and guards dirty leave", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config/rules?product=prod-toolbox");

    expect(await screen.findByText("名单类型 黑名单")).toBeInTheDocument();
    expect(screen.queryByLabelText("选用模板")).not.toBeInTheDocument();
    expect(screen.queryByText("从模板应用…")).not.toBeInTheDocument();

    const { view } = renderApp("/config/rules?id=rule:rule-prod-develop-0&mode=edit");
    expect(await screen.findByRole("heading", { name: "规则 · 文件结构" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "启用" }));
    fireEvent.click(screen.getByRole("button", { name: "返回列表" }));
    expect(await screen.findByRole("dialog", { name: "未保存确认" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.getByRole("heading", { name: "规则 · 文件结构" })).toBeInTheDocument();
    view.unmount();
  });

  it("enforces super-admin gating on /config/environment", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const adminView = renderApp("/config/environment");
    expect(await screen.findByRole("switch", { name: "启用 Mock 模式" })).toBeInTheDocument();
    adminView.view.unmount();
    cleanup();
    queryClient.clear();

    await useAuthStore.getState().quickLogin("translator");
    const userView = renderApp("/config/environment");
    await waitFor(() => {
      expect(userView.router.state.location.pathname).toBe("/config/users");
    });
    expect(screen.queryByRole("switch", { name: "启用 Mock 模式" })).not.toBeInTheDocument();
  });
});
