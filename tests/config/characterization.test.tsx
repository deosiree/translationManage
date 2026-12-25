import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { configCenterMockStore } from "@/modules/config/adapters/mockConfigAdapter";
import { syncBindingsMockStore } from "@/modules/sync/adapters/mockSyncAdapter";

function renderApp(initialEntry: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [initialEntry] }));
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return { router, view };
}

describe("Phase 0 characterization: existing real behavior before refactor", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.getState().clearSession();
    queryClient.clear();
    configCenterMockStore.reset();
    window.localStorage.removeItem("tm_mock_agg_switch_delay_ms");
  });

  it("keeps glossary.cluster_qc readable in configCenterMockStore for glossary adapter", () => {
    const store = configCenterMockStore.get();
    const clusterScene = store.vectorScenes.find((scene) => scene.key === "glossary.cluster_qc");
    expect(clusterScene).toBeDefined();
    expect(clusterScene?.key).toBe("glossary.cluster_qc");
    if (clusterScene?.key === "glossary.cluster_qc") {
      expect(clusterScene.threshold).toBe(0.7);
      expect(clusterScene.clusterOptions).toEqual({
        useComment: true,
        useLanguage: true,
        languages: [],
        orphanRatioThreshold: 0.5,
      });
    }
  });

  it("supports rules list, edit subpage, dirty-leave dialog, and import CONFIRM", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config?tab=rules");

    expect(await screen.findByText(/共 \d+ 条规则/)).toBeInTheDocument();
    expect(screen.getByText("文件结构")).toBeInTheDocument();
    expect(screen.getByText("占位符一致性")).toBeInTheDocument();

    // Import requires CONFIRM
    fireEvent.click(screen.getByRole("button", { name: "导入" }));
    expect(screen.getByLabelText("导入确认输入")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "应用导入" }));
    expect(screen.getByLabelText("导入确认输入")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("导入确认输入"), { target: { value: "CONFIRM" } });
    fireEvent.click(screen.getByRole("button", { name: "应用导入" }));
    await waitFor(() => {
      expect(screen.queryByLabelText("导入确认输入")).not.toBeInTheDocument();
    });

    // Rule edit subpage + dirty-leave guard
    const editButtons = screen.getAllByRole("button", { name: "编辑" });
    fireEvent.click(editButtons[0]);
    expect(await screen.findByRole("heading", { name: /规则 · / })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "启用" }));
    fireEvent.click(screen.getByRole("button", { name: "返回列表" }));
    expect(await screen.findByRole("dialog", { name: "未保存确认" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "放弃" }));
    expect(await screen.findByText(/共 \d+ 条规则/)).toBeInTheDocument();
  });

  it("preserves environment panel capabilities and non-admin blocking", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config?tab=environment");

    const mockSwitch = await screen.findByRole("switch", { name: "启用 Mock 模式" });
    expect(mockSwitch).toHaveAttribute("aria-checked", "true");
    const authSwitch = screen.getByRole("switch", { name: "启用 Mock 登录" });
    const initialAuthChecked = authSwitch.getAttribute("aria-checked");
    fireEvent.click(authSwitch);
    expect(authSwitch).toHaveAttribute(
      "aria-checked",
      initialAuthChecked === "true" ? "false" : "true"
    );
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        initialAuthChecked === "true" ? "已关闭 Mock 登录" : "已开启 Mock 登录"
      );
    });
    expect(mockSwitch).toHaveAttribute("aria-checked", "true");
    fireEvent.click(authSwitch);
    expect(authSwitch).toHaveAttribute("aria-checked", initialAuthChecked);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        initialAuthChecked === "true" ? "已开启 Mock 登录" : "已关闭 Mock 登录"
      );
    });

    const delaySelect = screen.getByLabelText("Mock 聚合加载时长") as HTMLSelectElement;
    fireEvent.change(delaySelect, { target: { value: "1500" } });
    expect(window.localStorage.getItem("tm_mock_agg_switch_delay_ms")).toBe("1500");

    syncBindingsMockStore.set([]);
    fireEvent.click(screen.getByRole("button", { name: "重置全部 Mock 数据" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("已重置全部 Mock 种子数据");
    });
    expect(syncBindingsMockStore.get().length).toBeGreaterThanOrEqual(4);

    fireEvent.click(screen.getByRole("button", { name: "恢复默认" }));
    expect(window.localStorage.getItem("tm_mock_agg_switch_delay_ms")).toBeNull();

    // Non-admin cannot access environment panel
    useAuthStore.getState().clearSession();
    queryClient.clear();
    await useAuthStore.getState().quickLogin("translator");
    renderApp("/config?tab=environment");
    await waitFor(() => {
      expect(screen.queryByRole("switch", { name: "启用 Mock 模式" })).not.toBeInTheDocument();
    });
  });
});
