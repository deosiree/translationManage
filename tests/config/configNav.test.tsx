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

describe("config navigation & layout invariants (INV-16..18)", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.getState().clearSession();
    queryClient.clear();
    configCenterMockStore.reset();
    window.localStorage.removeItem("tm_sidebar_collapsed");
  });

  it("removes second-level left sidebar inside /config/* and renders expanded 220px hairline tree (INV-16)", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderApp("/config/users");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/config/users");
    });

    // No second-level sidebar or vertical tablist inside main content
    const main = await screen.findByRole("main");
    expect(within(main).queryByRole("tablist", { name: "配置中心主导航" })).not.toBeInTheDocument();
    expect(main.querySelector("aside")).not.toBeInTheDocument();

    // Primary sidebar defaults to expanded 220px and exposes 4 hairline secondary nav items
    const primaryNav = screen.getByLabelText("主功能导航");
    expect(primaryNav.parentElement).toHaveClass("w-[220px]");

    const subNav = screen.getByRole("group", { name: "配置管理二级导航" });
    expect(subNav).not.toHaveClass("bg-white/70");
    expect(subNav).toHaveClass("border-l");
    const subLinks = within(subNav).getAllByRole("link");
    expect(subLinks.map((el) => el.textContent)).toEqual([
      "用户管理",
      "菜单管理",
      "规则管理",
      "环境管理",
    ]);

    // Collapse & re-expand secondary tree (without aria-expanded attribute)
    const collapseTreeBtn = screen.getByRole("button", { name: "收起配置管理菜单" });
    expect(collapseTreeBtn).not.toHaveAttribute("aria-expanded");
    fireEvent.click(collapseTreeBtn);
    expect(screen.queryByRole("group", { name: "配置管理二级导航" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "展开配置管理菜单" }));
    expect(screen.getByRole("group", { name: "配置管理二级导航" })).toBeInTheDocument();
  });

  it("persists collapsed 64px icon rail with fixed flyout menu and keyboard dismiss", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderApp("/config/users");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/config/users");
    });

    // Collapse sidebar to 64px icon rail and persist preference
    fireEvent.click(screen.getByRole("button", { name: "收起侧栏" }));
    expect(window.localStorage.getItem("tm_sidebar_collapsed")).toBe("1");
    const primaryNav = screen.getByLabelText("主功能导航");
    expect(primaryNav.parentElement).toHaveClass("w-[64px]");

    const navLinks = primaryNav.querySelectorAll("a");
    expect(navLinks).toHaveLength(4);
    expect(navLinks[3]?.textContent).toBe("配置管理");
    expect(navLinks[3]).toHaveClass("active");

    // Open flyout on clicking collapsed 配置管理 icon
    fireEvent.click(navLinks[3]);
    const flyout = await screen.findByRole("menu", { name: "配置管理悬浮子菜单" });
    const items = within(flyout).getAllByRole("menuitem");
    expect(items).toHaveLength(4);
    expect(within(flyout).getByText("账号与简化 RBAC 权限")).toBeInTheDocument();
    expect(within(flyout).getByText("Mock 开关与数据源")).toBeInTheDocument();

    // Escape closes flyout
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu", { name: "配置管理悬浮子菜单" })).not.toBeInTheDocument();

    // Re-open flyout and navigate to 规则管理 -> auto closes flyout
    fireEvent.click(navLinks[3]);
    const reopened = await screen.findByRole("menu", { name: "配置管理悬浮子菜单" });
    fireEvent.click(within(reopened).getByRole("menuitem", { name: /规则管理/ }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/config/rules");
    });
    expect(screen.queryByRole("menu", { name: "配置管理悬浮子菜单" })).not.toBeInTheDocument();

    // Expand back to 220px and persist preference
    fireEvent.click(screen.getByRole("button", { name: "展开侧栏" }));
    expect(window.localStorage.getItem("tm_sidebar_collapsed")).toBe("0");
    expect(screen.getByLabelText("主功能导航").parentElement).toHaveClass("w-[220px]");
    expect(screen.getByRole("group", { name: "配置管理二级导航" })).toBeInTheDocument();
  });

  it("redirects legacy /config?tab=... URLs cleanly without 404 (INV-17)", async () => {
    await useAuthStore.getState().quickLogin("admin");

    const cases: Array<[string, string]> = [
      ["/config", "/config/users"],
      ["/config?tab=permissions", "/config/users"],
      ["/config?tab=roles", "/config/users"],
      ["/config?tab=users", "/config/users"],
      ["/config?tab=templates", "/config/users"],
      ["/config?tab=automation", "/config/users"],
      ["/config?tab=vectors", "/config/users"],
      ["/config?tab=tasks", "/config/users"],
      ["/config?tab=dictionaries", "/config/users"],
      ["/config?tab=menus", "/config/menus"],
      ["/config?tab=rules&product=prod-develop", "/config/rules"],
      ["/config?tab=environment", "/config/environment"],
      ["/config?product=prod-develop", "/config/rules"],
      ["/config?product=prod-develop&tab=roles&from=sync", "/config/users"],
    ];

    for (const [entry, expectedPath] of cases) {
      const { router, view } = renderApp(entry);
      await waitFor(() => {
        expect(router.state.location.pathname).toBe(expectedPath);
      });
      view.unmount();
      queryClient.clear();
    }
  });

  it("hides 环境管理 from non-admin in both expanded tree and collapsed flyout (INV-18)", async () => {
    await useAuthStore.getState().quickLogin("translator");
    const { router } = renderApp("/config/environment");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/config/users");
    });

    const subNav = screen.getByRole("group", { name: "配置管理二级导航" });
    const subLinks = within(subNav).getAllByRole("link");
    expect(subLinks.map((el) => el.textContent)).toEqual(["用户管理", "菜单管理", "规则管理"]);
    expect(screen.queryByRole("switch", { name: "启用 Mock 模式" })).not.toBeInTheDocument();

    // Collapse to 64px and verify flyout also hides 环境管理
    fireEvent.click(screen.getByRole("button", { name: "收起侧栏" }));
    const configLink = screen.getByLabelText("主功能导航").querySelectorAll("a")[3];
    fireEvent.click(configLink);
    const flyout = await screen.findByRole("menu", { name: "配置管理悬浮子菜单" });
    expect(within(flyout).getAllByRole("menuitem")).toHaveLength(3);
    expect(within(flyout).queryByText("环境管理")).not.toBeInTheDocument();
  });
});
