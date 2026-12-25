import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { syncBindingsMockStore } from "@/modules/sync/adapters/mockSyncAdapter";

describe("modules/config environment tab", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
  });

  it("renders 环境配置 as last tab, defaults mock enabled, and supports reset & toggle", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/config"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    const tabs = await screen.findAllByRole("tab");
    expect(tabs[tabs.length - 1]).toHaveTextContent("环境配置");
    expect(screen.getByText("超管")).toBeInTheDocument();

    fireEvent.click(tabs[tabs.length - 1]);

    expect(screen.queryByLabelText("面包屑导航")).not.toBeInTheDocument();

    const mockSwitch = await screen.findByRole("switch", { name: "启用 Mock 模式" });
    expect(mockSwitch).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: "重置全部 Mock 数据" })).toBeInTheDocument();
    expect(await screen.findByText("同步绑定数据")).toBeInTheDocument();
    expect(await screen.findByText("词条列表数据")).toBeInTheDocument();
    expect(screen.queryByText("术语库数据")).not.toBeInTheDocument();
    expect(screen.queryByText("术语库管理")).not.toBeInTheDocument();

    syncBindingsMockStore.set([]);
    expect(syncBindingsMockStore.get()).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "重置全部 Mock 数据" }));
    expect(await screen.findByRole("status")).toHaveTextContent("已重置全部 Mock 种子数据");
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

  it("initializes the selected tab from validated route search", async () => {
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

    expect(await screen.findByRole("tab", { name: /环境配置/ })).toHaveAttribute(
      "aria-selected",
      "true"
    );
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

    expect(await screen.findByText("来自同步管理 · 当前配置关注产品：develop")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "返回同步管理" }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/entries");
      expect(router.state.location.search).toMatchObject({ product: "develop" });
    });
  });
});
