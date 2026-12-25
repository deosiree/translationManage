import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
    useAuthStore.getState().clearSession();
    queryClient.clear();
    configCenterMockStore.reset();
  });

  it("removes second-level left sidebar inside /config/* and renders 4 secondary nav items for super admin (INV-16)", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderApp("/config/users");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/config/users");
    });

    // No second-level sidebar or vertical tablist inside main content
    const main = await screen.findByRole("main");
    expect(within(main).queryByRole("tablist", { name: "配置中心主导航" })).not.toBeInTheDocument();
    expect(main.querySelector("aside")).not.toBeInTheDocument();

    // Primary sidebar preserves w-[120px] and exposes secondary nav group with 4 items
    const primaryNav = screen.getByLabelText("主功能导航");
    expect(primaryNav.parentElement).toHaveClass("w-[120px]");

    const subNav = screen.getByRole("group", { name: "配置管理二级导航" });
    const subLinks = within(subNav).getAllByRole("link");
    expect(subLinks.map((el) => el.textContent)).toEqual([
      "用户管理",
      "菜单管理",
      "规则管理",
      "环境管理",
    ]);

    // Collapse & re-expand secondary nav
    fireEvent.click(screen.getByRole("button", { name: "收起配置管理菜单" }));
    expect(screen.queryByRole("group", { name: "配置管理二级导航" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "展开配置管理菜单" }));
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

  it("hides 环境管理 from non-admin and redirects direct /config/environment access to /config/users (INV-18)", async () => {
    await useAuthStore.getState().quickLogin("translator");
    const { router } = renderApp("/config/environment");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/config/users");
    });

    const subNav = screen.getByRole("group", { name: "配置管理二级导航" });
    const subLinks = within(subNav).getAllByRole("link");
    expect(subLinks.map((el) => el.textContent)).toEqual(["用户管理", "菜单管理", "规则管理"]);
    expect(screen.queryByRole("switch", { name: "启用 Mock 模式" })).not.toBeInTheDocument();
  });
});
