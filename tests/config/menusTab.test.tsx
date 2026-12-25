import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { configCenterMockStore } from "@/modules/config/adapters/mockConfigAdapter";

function renderMenus(entry = "/config/menus") {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [entry] }));
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return { router, view };
}

describe("MenusTab simplified Nebula global menu management (INV-03..09)", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
    configCenterMockStore.reset();
    window.localStorage.removeItem("tm_menu_manage_columns");
  });

  it("renders top-level menu tabs, shows page row directly or directory children, and excludes enterprise clutter", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderMenus();

    const tablist = await screen.findByRole("tablist", { name: "顶级菜单" });
    const tabs = within(tablist).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent?.trim())).toEqual([
      "首页",
      "词条管理",
      "公共词条库",
      "配置管理",
    ]);

    // No project selector, API whitelist, YAML import/export, or platform-only column
    expect(screen.queryByText("白名单")).not.toBeInTheDocument();
    expect(screen.queryByText("仅平台显示")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "导入" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "导出" })).not.toBeInTheDocument();
    expect(screen.queryByText("请选择项目")).not.toBeInTheDocument();

    // Top-level page tab renders the page row itself so it can be edited/configured directly
    expect(screen.getByText("/dashboard")).toBeInTheDocument();

    // Switching to directory tab renders its children
    fireEvent.click(within(tablist).getByRole("tab", { name: "配置管理" }));
    expect(await screen.findByText("/config/users")).toBeInTheDocument();
    expect(screen.getByText("/config/menus")).toBeInTheDocument();
    expect(screen.getByText("/config/rules")).toBeInTheDocument();
    expect(screen.getByText("/config/environment")).toBeInTheDocument();
  });

  it("persists column visibility settings in localStorage", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const first = renderMenus();

    await screen.findByRole("button", { name: "列设置" });
    expect(screen.getByRole("columnheader", { name: "路由路径" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "列设置" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "显示列 路由路径" }));
    expect(screen.queryByRole("columnheader", { name: "路由路径" })).not.toBeInTheDocument();
    expect(window.localStorage.getItem("tm_menu_manage_columns")).toBeTruthy();

    first.view.unmount();
    queryClient.clear();

    renderMenus();
    await screen.findByRole("button", { name: "列设置" });
    expect(screen.queryByRole("columnheader", { name: "路由路径" })).not.toBeInTheDocument();
  });

  it("creates a page under a directory, validates duplicate routePath, and cascades hide lock", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderMenus();

    fireEvent.click(await screen.findByRole("button", { name: "新建菜单" }));
    const dialog = await screen.findByRole("dialog", { name: "新建菜单" });

    // Try duplicate routePath
    fireEvent.change(within(dialog).getByLabelText("菜单名称"), { target: { value: "重复页" } });
    fireEvent.change(within(dialog).getByLabelText("路由路径"), { target: { value: "/entries" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "保存" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("已存在");

    // Create valid top-level directory (hidden)
    fireEvent.change(within(dialog).getByLabelText("菜单名称"), { target: { value: "报表中心" } });
    fireEvent.click(within(dialog).getByRole("radio", { name: "目录" }));
    fireEvent.change(within(dialog).getByLabelText("路由路径"), { target: { value: "/reports" } });
    fireEvent.click(within(dialog).getByRole("switch", { name: "显示状态" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "保存" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "新建菜单" })).not.toBeInTheDocument();
    });
    expect(screen.getByRole("tab", { name: "报表中心" })).toBeInTheDocument();

    // Creating a child page under hidden directory locks visibility switch off
    fireEvent.click(screen.getByRole("button", { name: "新建菜单" }));
    const childDialog = await screen.findByRole("dialog", { name: "新建菜单" });
    const dirOption = configCenterMockStore.get().menus.find((m) => m.name === "报表中心");
    if (!dirOption) throw new Error("created dir missing");
    fireEvent.change(within(childDialog).getByLabelText("父级菜单"), {
      target: { value: dirOption.id },
    });
    const visSwitch = within(childDialog).getByRole("switch", { name: "显示状态" });
    expect(visSwitch).toBeDisabled();
    expect(visSwitch).toHaveAttribute("aria-checked", "false");
    expect(within(childDialog).getByText(/父节点已隐藏/)).toBeInTheDocument();
  });

  it("manages page functions without APIs and enforces unique perm codes", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderMenus();

    const tablist = await screen.findByRole("tablist", { name: "顶级菜单" });
    fireEvent.click(within(tablist).getByRole("tab", { name: "词条管理" }));
    fireEvent.click(await screen.findByRole("button", { name: /功能项/ }));

    const fnDialog = await screen.findByRole("dialog", { name: /功能项配置/ });
    expect(within(fnDialog).queryByText("API")).not.toBeInTheDocument();
    expect(within(fnDialog).getByText("entries:read")).toBeInTheDocument();

    // Create duplicate perm rejected
    fireEvent.click(within(fnDialog).getByRole("button", { name: "新建功能项" }));
    const formDialog = await screen.findByRole("dialog", { name: "新建功能项" });
    fireEvent.change(within(formDialog).getByLabelText("功能名称"), { target: { value: "再读" } });
    fireEvent.change(within(formDialog).getByLabelText("权限标识"), {
      target: { value: "entries:read" },
    });
    fireEvent.click(within(formDialog).getByRole("button", { name: "保存" }));
    expect(await within(formDialog).findByRole("alert")).toHaveTextContent("已存在");

    // Valid new function saved
    fireEvent.change(within(formDialog).getByLabelText("权限标识"), {
      target: { value: "entries:batch-export" },
    });
    fireEvent.click(within(formDialog).getByRole("button", { name: "保存" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "新建功能项" })).not.toBeInTheDocument();
    });
    expect(within(fnDialog).getByText("entries:batch-export")).toBeInTheDocument();
  });

  it("protects systemFixed menus and cascades deletion into user grants", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderMenus();

    // systemFixed delete buttons disabled on config directory children
    const tablist = await screen.findByRole("tablist", { name: "顶级菜单" });
    fireEvent.click(within(tablist).getByRole("tab", { name: "配置管理" }));
    const usersRow = (await screen.findByText("/config/users")).closest("tr");
    if (!usersRow) throw new Error("users row missing");
    expect(within(usersRow).getByRole("button", { name: "删除" })).toBeDisabled();

    // Delete non-fixed page 公共词条库 and verify user grants have zero dangling IDs
    fireEvent.click(within(tablist).getByRole("tab", { name: "公共词条库" }));
    const publicEntriesRow = (await screen.findByText("/public-entries")).closest("tr");
    if (!publicEntriesRow) throw new Error("public-entries row missing");
    fireEvent.click(within(publicEntriesRow).getByRole("button", { name: "删除" }));

    const confirmDialog = await screen.findByRole("dialog", { name: "确认删除菜单" });
    expect(within(confirmDialog).getByText(/受影响用户/)).toBeInTheDocument();
    fireEvent.click(within(confirmDialog).getByRole("button", { name: "确认删除" }));

    await waitFor(() => {
      expect(screen.queryByRole("tab", { name: "公共词条库" })).not.toBeInTheDocument();
    });
    const after = configCenterMockStore.get();
    expect(after.menus.some((m) => m.id === "public-entries")).toBe(false);
    expect(after.users.every((u) => !u.grants.menuIds.includes("public-entries"))).toBe(true);
    expect(
      after.users.every((u) => !u.grants.functionItemIds.includes("fn-public-entries-read"))
    ).toBe(true);
  });
});
