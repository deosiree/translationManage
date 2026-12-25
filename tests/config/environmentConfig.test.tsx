import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { configCenterMockStore } from "@/modules/config/adapters/mockConfigAdapter";
import { syncBindingsMockStore } from "@/modules/sync/adapters/mockSyncAdapter";

describe("modules/config environment section", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.getState().clearSession();
    queryClient.clear();
    configCenterMockStore.reset();
    window.localStorage.removeItem("tm_mock_agg_switch_delay_ms");
  });

  it("renders 环境管理 as last secondary nav item for super admin, defaults mock enabled, and supports reset & toggle", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/config/users"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    const subNav = await screen.findByRole("group", { name: "配置管理二级导航" });
    const links = within(subNav).getAllByRole("link");
    expect(links.map((el) => el.textContent)).toEqual([
      "用户管理",
      "菜单管理",
      "规则管理",
      "环境管理",
    ]);

    fireEvent.click(links[links.length - 1]);
    await waitFor(() => expect(router.state.location.pathname).toBe("/config/environment"));

    expect(screen.queryByLabelText("面包屑导航")).not.toBeInTheDocument();

    const mockSwitch = await screen.findByRole("switch", { name: "启用 Mock 模式" });
    expect(mockSwitch).toHaveAttribute("aria-checked", "true");
    const authSwitch = screen.getByRole("switch", { name: "启用 Mock 登录" });
    const initialAuth = authSwitch.getAttribute("aria-checked");
    fireEvent.click(authSwitch);
    expect(authSwitch).toHaveAttribute("aria-checked", initialAuth === "true" ? "false" : "true");
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        initialAuth === "true" ? "已关闭 Mock 登录" : "已开启 Mock 登录"
      );
    });
    fireEvent.click(authSwitch);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        initialAuth === "true" ? "已开启 Mock 登录" : "已关闭 Mock 登录"
      );
    });

    expect(screen.getByRole("button", { name: "重置全部 Mock 数据" })).toBeInTheDocument();
    expect(await screen.findByText("同步绑定数据")).toBeInTheDocument();
    expect(await screen.findByText("词条列表数据")).toBeInTheDocument();
    expect(screen.queryByText("术语库数据")).not.toBeInTheDocument();
    expect(screen.queryByText("术语库管理")).not.toBeInTheDocument();

    syncBindingsMockStore.set([]);
    expect(syncBindingsMockStore.get()).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "重置全部 Mock 数据" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("已重置全部 Mock 种子数据");
    });
    expect(syncBindingsMockStore.get().length).toBeGreaterThanOrEqual(4);

    fireEvent.click(mockSwitch);
    expect(mockSwitch).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByRole("button", { name: "重置全部 Mock 数据" })).not.toBeInTheDocument();
    expect(screen.getByText(/当前已关闭业务 Mock/)).toBeInTheDocument();

    fireEvent.click(mockSwitch);
    expect(mockSwitch).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: "重置全部 Mock 数据" })).toBeInTheDocument();

    const delaySelect = screen.getByLabelText("Mock 聚合加载时长") as HTMLSelectElement;
    expect(delaySelect.value).toBe("800");
    fireEvent.change(delaySelect, { target: { value: "1500" } });
    expect(delaySelect.value).toBe("1500");
    expect(window.localStorage.getItem("tm_mock_agg_switch_delay_ms")).toBe("1500");
    fireEvent.click(screen.getByRole("button", { name: "恢复默认" }));
    expect(delaySelect.value).toBe("800");
    expect(window.localStorage.getItem("tm_mock_agg_switch_delay_ms")).toBeNull();
  });

  it("redirects legacy /config?product=prod-develop&tab=environment to /config/environment with banner", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(
      createMemoryHistory({
        initialEntries: ["/config?product=prod-develop&tab=environment"],
      })
    );
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/config/environment");
    });
    expect(await screen.findByRole("switch", { name: "启用 Mock 模式" })).toBeInTheDocument();
    expect(screen.getByText("来自首页仪表盘 · 当前配置关注产品：develop")).toBeInTheDocument();
  });

  it("returns to the matching sync binding when opened from sync details", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(
      createMemoryHistory({
        initialEntries: ["/config?product=prod-develop&tab=roles&from=sync"],
      })
    );
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/config/users");
    });
    expect(await screen.findByText("来自同步管理 · 当前配置关注产品：develop")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "返回同步管理" }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/entries");
      expect(router.state.location.search).toMatchObject({ product: "develop" });
    });
  });

  it("hides 环境管理 from non-admin and redirects /config/environment to /config/users", async () => {
    await useAuthStore.getState().quickLogin("translator");
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ["/config/environment"] })
    );
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/config/users");
    });
    const subNav = await screen.findByRole("group", { name: "配置管理二级导航" });
    expect(within(subNav).queryByRole("link", { name: "环境管理" })).not.toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "启用 Mock 模式" })).not.toBeInTheDocument();
  });
});
