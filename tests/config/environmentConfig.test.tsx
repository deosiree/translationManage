import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { configMockStore } from "@/modules/config/adapters/mockConfigAdapter";
import { syncBindingsMockStore } from "@/modules/sync/adapters/mockSyncAdapter";
import { RUNTIME_CONFIG_STORAGE_KEY, useRuntimeConfigStore } from "@/shared/config/runtimeConfig";

function renderConfigPage() {
  const router = createAppRouter(createMemoryHistory({ initialEntries: ["/config"] }));
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}

describe("modules/config center", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    useRuntimeConfigStore.getState().resetRuntimeConfig();
    window.localStorage.removeItem(RUNTIME_CONFIG_STORAGE_KEY);
    configMockStore.reset();
    queryClient.clear();
  });

  it("renders five business tabs and the development environment panel", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderConfigPage();

    const tabs = await screen.findAllByRole("tab");
    expect(tabs).toHaveLength(6);
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "权限与路径4",
      "产品规则8",
      "规则模板2",
      "夜间自动化2",
      "向量基座与场景4",
      "环境配置",
    ]);
    expect(await screen.findByText("权限与仓库路径")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "环境配置" }));
    expect(screen.getByLabelText("面包屑导航")).toHaveTextContent("环境配置");
    expect(screen.getByRole("switch", { name: "启用 Mock 模式" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "启用 Mock 快捷登录" })).toBeInTheDocument();
    expect(await screen.findByText("同步绑定数据")).toBeInTheDocument();
    expect(await screen.findByText("词条列表数据")).toBeInTheDocument();
    expect(await screen.findByText("术语库数据")).toBeInTheDocument();
  });

  it("keeps restored defaults as an unsaved draft until the user saves", async () => {
    await useAuthStore.getState().quickLogin("admin");
    configMockStore.set({ ...configMockStore.get(), simulateMirrorFailure: true });
    renderConfigPage();

    fireEvent.click(await screen.findByRole("button", { name: "恢复默认草稿" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "已载入默认 Mock；点击保存后写入本地配置 Store。"
    );
    expect(configMockStore.get().simulateMirrorFailure).toBe(true);
    expect(screen.getByRole("button", { name: "保存全部配置" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "保存全部配置" }));
    await waitFor(() => expect(configMockStore.get().simulateMirrorFailure).toBe(false));
  });

  it("dispatches selected template rules to target products as an unsaved draft", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderConfigPage();
    fireEvent.click(await screen.findByRole("tab", { name: /规则模板/ }));

    const sourceRule = configMockStore
      .get()
      .rules.find((rule) => rule.productId === "atlas" && rule.number === 0);
    const originalTargetLanguages = configMockStore
      .get()
      .rules.find((rule) => rule.productId === "orion" && rule.number === 0)?.languages;
    expect(sourceRule).toBeDefined();
    expect(originalTargetLanguages).toBeDefined();
    if (!sourceRule || !originalTargetLanguages) return;

    fireEvent.click(screen.getByLabelText("模板 template-ui-review 下发 星图"));
    fireEvent.click(screen.getByLabelText("模板 template-ui-review 下发 猎户"));
    fireEvent.click(screen.getAllByRole("button", { name: "下发到所选产品" })[0]);

    expect(await screen.findByRole("status")).toHaveTextContent(
      "已将 4 条规则应用到 猎户 的本地草稿"
    );
    expect(
      configMockStore.get().rules.find((rule) => rule.productId === "orion" && rule.number === 0)
        ?.languages
    ).toEqual(originalTargetLanguages);

    fireEvent.click(screen.getByRole("button", { name: "保存全部配置" }));
    await waitFor(() => {
      expect(
        configMockStore.get().rules.find((rule) => rule.productId === "orion" && rule.number === 0)
          ?.languages
      ).toEqual(sourceRule.languages);
    });
  });

  it("shows conflict pause and checkpoint recovery in the automation mock", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderConfigPage();
    fireEvent.click(await screen.findByRole("tab", { name: /夜间自动化/ }));

    fireEvent.click(screen.getByRole("button", { name: "模拟冲突挂起" }));
    expect(
      await screen.findByText("同步任务已挂起 · 当前分片检查点已保存 · 未改译文或执行 Git 提交。")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "解除模拟冲突" }));
    expect(
      screen.queryByText("同步任务已挂起 · 当前分片检查点已保存 · 未改译文或执行 Git 提交。")
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText("演示冲突已解除；任务可从已保存的检查点续跑。")
    ).toBeInTheDocument();
  });

  it("keeps business Mock and Mock Auth independent and switches to a read-only identity", async () => {
    await useAuthStore.getState().quickLogin("admin");
    useRuntimeConfigStore.getState().setMockAuthEnabled(true);
    renderConfigPage();
    fireEvent.click(await screen.findByRole("tab", { name: "环境配置" }));

    const businessMockSwitch = screen.getByRole("switch", { name: "启用 Mock 模式" });
    const authMockSwitch = screen.getByRole("switch", { name: "启用 Mock 快捷登录" });
    await act(async () => {
      fireEvent.click(businessMockSwitch);
      await Promise.resolve();
    });
    expect(businessMockSwitch).toHaveAttribute("aria-checked", "false");
    expect(authMockSwitch).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: "切为测试科只读" })).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "切为测试科只读" }));
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(useAuthStore.getState().user?.department).toBe("测试科");
    });
    expect(useAuthStore.getState().user?.permissions).toEqual([]);
    expect(await screen.findByText("测试科只读审计员")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(authMockSwitch);
      await Promise.resolve();
    });
    expect(authMockSwitch).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByRole("button", { name: "切为测试科只读" })).not.toBeInTheDocument();
  });

  it("keeps whole-store and single-store reset tools available when business Mock is enabled", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderConfigPage();
    fireEvent.click(await screen.findByRole("tab", { name: "环境配置" }));

    const mockSwitch = screen.getByRole("switch", { name: "启用 Mock 模式" });
    expect(mockSwitch).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: "重置全部 Mock 数据" })).toBeInTheDocument();

    syncBindingsMockStore.set([]);
    expect(syncBindingsMockStore.get()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "重置全部 Mock 数据" }));
    expect(await screen.findByRole("status")).toHaveTextContent("已重置全部 Mock 种子数据");
    expect(syncBindingsMockStore.get().length).toBeGreaterThanOrEqual(4);

    fireEvent.click(mockSwitch);
    expect(mockSwitch).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByRole("button", { name: "重置全部 Mock 数据" })).not.toBeInTheDocument();
    expect(screen.getByText(/当前已关闭业务 Mock/)).toBeInTheDocument();
  });

  it("previews product rules and requires CONFIRM before applying stable-id changes", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderConfigPage();
    fireEvent.click(await screen.findByRole("tab", { name: /产品规则/ }));

    const rule = configMockStore.get().rules.find((item) => item.id === "atlas-rule-0");
    expect(rule).toBeDefined();
    if (!rule) return;
    fireEvent.change(screen.getByLabelText("导入规则 JSON"), {
      target: { value: JSON.stringify([{ ...rule, name: "导入后规则名称" }]) },
    });
    fireEvent.click(screen.getByRole("button", { name: "预览导入差异" }));
    expect(await screen.findByText(/新增 0 条，修改 1 条，\s*未变化 0 条/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "确认应用" })).toBeDisabled();

    fireEvent.change(screen.getByLabelText("导入确认"), { target: { value: "CONFIRM" } });
    fireEvent.click(screen.getByRole("button", { name: "确认应用" }));
    expect(
      await screen.findByText("导入差异已应用至本地草稿。请保存以更新 Mock 数据。")
    ).toBeInTheDocument();
    expect(configMockStore.get().rules.find((item) => item.id === "atlas-rule-0")?.name).toBe(
      rule.name
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "保存全部配置" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "保存全部配置" }));
    await waitFor(() => {
      expect(configMockStore.get().rules.find((item) => item.id === "atlas-rule-0")?.name).toBe(
        "导入后规则名称"
      );
    });
  });

  it("blocks saving a rule configuration when the three-dimensional preview is empty", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderConfigPage();
    fireEvent.click(await screen.findByRole("tab", { name: /产品规则/ }));
    fireEvent.change(screen.getByLabelText("规则 0 名称"), {
      target: { value: "需要验证空集的规则" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "空间" }), {
      target: { value: "interface" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "语种" }), {
      target: { value: "zh_CN" },
    });

    await waitFor(
      () => {
        expect(screen.getByRole("button", { name: "保存全部配置" })).toBeDisabled();
        expect(screen.getByText("命中 0 条 / 三维 AND")).toBeInTheDocument();
      },
      { timeout: 1500 }
    );
    expect(configMockStore.get().rules.find((item) => item.id === "atlas-rule-0")?.name).not.toBe(
      "需要验证空集的规则"
    );
  });

  it("shows simulated mirror failure and allows a separate local retry", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderConfigPage();
    fireEvent.click(await screen.findByRole("tab", { name: /产品规则/ }));
    await screen.findByText(/命中 \d+ 条 \/ 三维 AND/);
    fireEvent.click(screen.getByLabelText("模拟 Git 镜像失败"));
    fireEvent.click(screen.getByRole("button", { name: "保存全部配置" }));

    expect(await screen.findByText(/镜像模拟失败/)).toBeInTheDocument();
    expect(configMockStore.get().simulateMirrorFailure).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "重试镜像" }));
    await waitFor(() => expect(configMockStore.get().simulateMirrorFailure).toBe(false));
    expect(await screen.findByText(/未执行真实远端写入/)).toBeInTheDocument();
  });

  it("can reset one registered mock store", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderConfigPage();
    fireEvent.click(await screen.findByRole("tab", { name: "环境配置" }));

    const configRow = (await screen.findByText("配置中心数据")).closest("tr");
    expect(configRow).not.toBeNull();
    if (!configRow) return;
    const customized = structuredClone(configMockStore.get());
    const firstUser = customized.users[0];
    if (!firstUser) return;
    customized.users[0] = { ...firstUser, displayName: "本地变更" };
    configMockStore.set(customized);
    fireEvent.click(within(configRow).getByRole("button", { name: "重置" }));
    expect(configMockStore.get().users[0]?.displayName).toBe("系统管理员");
  });
});
