import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { ConfigWorkspace } from "@/modules/config/pages/ConfigPage";

function renderApp(initialEntry: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [initialEntry] }));
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return { router, view };
}

describe("config center v2 six tabs", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
  });

  it("renders five business tabs plus environment in DEV", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config");
    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((t) => t.getAttribute("aria-label"))).toEqual([
      "权限配置",
      "可信度规则",
      "规则模板",
      "自动化",
      "向量化",
      "环境配置",
    ]);
    expect(screen.getByText("部门树")).toBeInTheDocument();
  });

  it("opens the department edit subpage and returns through the breadcrumb", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderApp("/config");
    fireEvent.click(await screen.findByRole("button", { name: "部门配置" }));
    await waitFor(() => {
      expect(screen.getByText(/部门配置 · 通用平台部/)).toBeInTheDocument();
    });
    expect(router.state.location.search).toMatchObject({ tab: "permissions", mode: "edit" });
    fireEvent.click(screen.getByRole("button", { name: "返回列表" }));
    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({ tab: "permissions" });
      expect(router.state.location.search.id).toBeUndefined();
    });
  });

  it("opens a rule edit subpage via deep-link search params", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderApp("/config?tab=rules&id=rule:rule-prod-develop-0&mode=edit");
    expect(await screen.findByRole("heading", { name: "规则 · 文件结构" })).toBeInTheDocument();
    expect(router.state.location.search).toMatchObject({ tab: "rules", mode: "edit" });
    expect(screen.getAllByText(/三维 AND 预检/).length).toBeGreaterThan(0);
  });

  it("shows dirty-leave dialog and supports cancel", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config?tab=automation&id=task:task-glossary-nightly&mode=edit");
    expect(await screen.findByText(/自动化任务 · 夜间术语检查/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "启用" }));
    fireEvent.click(screen.getByRole("tab", { name: "权限配置" }));
    expect(await screen.findByRole("dialog", { name: "未保存确认" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.getByText(/自动化任务 · 夜间术语检查/)).toBeInTheDocument();
  });

  it("shows templates and vectors tabs content", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config?tab=templates");
    expect(await screen.findByRole("button", { name: "新建" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "向量化" }));
    expect(await screen.findByRole("tab", { name: "向量化基座" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "向量化词条" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "向量化术语库" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "向量化翻译审查" })).toBeInTheDocument();
  });

  it("opens the create-task subpage immediately without persisting a blank task", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderApp("/config?tab=automation");
    expect(await screen.findAllByRole("row")).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "新建" }));
    expect(await screen.findByText("自动化任务 · 新建任务")).toBeInTheDocument();
    expect(router.state.location.search).toMatchObject({
      tab: "automation",
      id: "task:new",
      mode: "edit",
    });
    fireEvent.click(screen.getByRole("button", { name: "返回列表" }));
    expect(await screen.findAllByRole("row")).toHaveLength(5);
  });

  it("supports searchable multi-select, ChatGPT-style schedule, and compact KV params in task edit", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config?tab=automation&id=task:task-sync-nightly&mode=edit");
    expect(await screen.findByText(/自动化任务 · 夜间同步兜底/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("combobox", { name: "目标产品" }));
    const search = await screen.findByRole("textbox", { name: "搜索 目标产品" });
    fireEvent.change(search, { target: { value: "develop" } });
    expect(screen.getAllByRole("option", { name: /develop/ }).length).toBeGreaterThan(0);
    fireEvent.keyDown(search, { key: "Escape" });

    fireEvent.click(screen.getByRole("combobox", { name: "重复" }));
    fireEvent.click(await screen.findByRole("option", { name: /每周/ }));
    expect(screen.getByRole("combobox", { name: "每周执行日" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "时区" })).toHaveTextContent("Asia/Shanghai");

    const deleteButtonsBefore = screen.queryAllByRole("button", { name: /删除参数/ }).length;
    fireEvent.click(screen.getByRole("button", { name: "添加参数" }));
    const deleteButtonsAfterAdd = screen.getAllByRole("button", { name: /删除参数/ });
    expect(deleteButtonsAfterAdd.length).toBe(deleteButtonsBefore + 1);
    fireEvent.click(deleteButtonsAfterAdd[deleteButtonsAfterAdd.length - 1]);
    expect(screen.queryAllByRole("button", { name: /删除参数/ }).length).toBe(deleteButtonsBefore);
  });

  it("lets users configure concrete details for every template rule", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config?tab=templates&id=tpl:tpl-ui-baseline&mode=edit");
    expect(await screen.findByText(/模板 · 界面文案基线/)).toBeInTheDocument();
    expect(screen.getAllByRole("radiogroup", { name: "严重级别" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("combobox", { name: "空间维度" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("combobox", { name: "语种维度" }).length).toBeGreaterThan(0);
  });

  it("maps legacy roles tab to permissions", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderApp("/config?tab=roles&product=prod-develop&from=sync");
    expect(await screen.findByText("来自同步管理 · 当前配置关注产品：develop")).toBeInTheDocument();
    expect(router.state.location.search).toMatchObject({ tab: "permissions" });
  });

  it("forces environment tab off without DEV and still renders business tabs", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const rootRoute = createRootRoute();
    const configRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/config",
      component: () => <ConfigWorkspace isDevelopment={false} />,
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([configRoute]),
      history: createMemoryHistory({ initialEntries: ["/config?tab=environment"] }),
    });
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );
    expect(await screen.findByRole("tab", { name: "权限配置" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "环境配置" })).not.toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "启用 Mock 模式" })).not.toBeInTheDocument();
  });
});
