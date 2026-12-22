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

describe("config center v2 six tabs", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
    configCenterMockStore.reset();
  });

  it("renders five business tabs plus environment for super admin under 超管 group", async () => {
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
    expect(screen.getByText("超管")).toBeInTheDocument();
    expect(screen.queryByText("开发")).not.toBeInTheDocument();
    expect(screen.getByText("部门树")).toBeInTheDocument();
  });

  it("opens the department edit subpage and returns through its page control", async () => {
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
    expect(screen.queryByText(/三维 AND 预检/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "添加条件" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "删除条件" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "复制条件" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "上移" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "下移" })).toBeInTheDocument();
    expect(screen.getByText("维度")).toBeInTheDocument();
    expect(screen.getByText("取值")).toBeInTheDocument();
    expect(screen.getByText("次序")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "条件维度 1" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "条件取值 1" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "条件维度 2" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "条件取值 2" })).toBeInTheDocument();
  });

  it("links permission menu, function-item, and product status trees", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config?tab=permissions");
    fireEvent.click(await screen.findByRole("button", { name: "部门配置" }));
    expect(await screen.findByText(/部门配置 · 通用平台部/)).toBeInTheDocument();
    expect(screen.getByText("产品状态树")).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "搜索产品树" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /词条管理/ }));
    expect(screen.getByRole("checkbox", { name: "功能项 审核" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "功能项 权限配置写" })).not.toBeInTheDocument();
    const productChecks = screen.getAllByRole("checkbox", { name: /^选择产品 / });
    expect(productChecks.length).toBeGreaterThan(0);
    expect(productChecks[0]).toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "菜单 词条管理" }));
    const productChecksAfter = screen.getAllByRole("checkbox", { name: /^选择产品 / });
    expect(productChecksAfter[0]).not.toBeChecked();
    expect(productChecksAfter[0]).toBeDisabled();
  });

  it("renders simplified list columns for rules, templates, and automation", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config?tab=rules");
    expect(await screen.findByText(/共 \d+ 条规则/)).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").map((item) => item.textContent)).toEqual([
      "名称",
      "启用",
      "等级",
      "操作",
    ]);
    fireEvent.click(screen.getByRole("tab", { name: "规则模板" }));
    expect(await screen.findAllByRole("row")).not.toHaveLength(0);
    expect(screen.getAllByRole("columnheader").map((item) => item.textContent)).toEqual([
      "名称",
      "规则数量",
      "产品数量",
      "操作",
    ]);
    fireEvent.click(screen.getByRole("tab", { name: "自动化" }));
    expect(await screen.findAllByRole("row")).not.toHaveLength(0);
    expect(screen.getAllByRole("columnheader").map((item) => item.textContent)).toEqual([
      "名称",
      "启用",
      "重复",
      "时间",
      "操作",
    ]);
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

  it("edits, saves, and reloads glossary cluster rules in the glossary.cluster_qc scene", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderApp("/config?tab=vectors&id=scene%3Aglossary.cluster_qc&mode=edit");

    expect(
      await screen.findByRole("heading", { name: "向量化场景 · 术语聚类质检" })
    ).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "最低相似度" })).toHaveValue(70);
    expect(screen.getByRole("spinbutton", { name: "空挂术语占比" })).toHaveValue(50);
    expect(screen.getByRole("switch", { name: "使用 Comment 上下文判别" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "按语种限制聚类" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "参与语种 英语" })).toBeInTheDocument();
    expect(screen.queryByRole("spinbutton", { name: "场景语义权重" })).not.toBeInTheDocument();
    expect(screen.queryByRole("spinbutton", { name: "场景关键词权重" })).not.toBeInTheDocument();
    expect(screen.queryByRole("spinbutton", { name: "场景TopK" })).not.toBeInTheDocument();
    expect(screen.queryByRole("spinbutton", { name: "场景阈值" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole("spinbutton", { name: "最低相似度" }), {
      target: { value: "82" },
    });
    fireEvent.change(screen.getByRole("spinbutton", { name: "空挂术语占比" }), {
      target: { value: "60" },
    });
    fireEvent.click(screen.getByRole("switch", { name: "使用 Comment 上下文判别" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "参与语种 英语" }));
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    const unsavedDialog = await screen.findByRole("dialog", { name: "未保存确认" });
    fireEvent.click(within(unsavedDialog).getByRole("button", { name: "保存" }));

    await waitFor(() => {
      expect(router.state.location.search.id).toBeUndefined();
      const savedScene = configCenterMockStore
        .get()
        .vectorScenes.find((scene) => scene.key === "glossary.cluster_qc");
      expect(savedScene).toMatchObject({
        threshold: 0.82,
        clusterOptions: {
          useComment: false,
          useLanguage: true,
          languages: ["english"],
          orphanRatioThreshold: 0.6,
        },
      });
    });

    fireEvent.click(screen.getByRole("tab", { name: "向量化术语库" }));
    const glossaryClusterRow = await screen.findByRole("row", { name: /术语聚类质检/ });
    fireEvent.click(within(glossaryClusterRow).getByRole("button", { name: "编辑" }));
    expect(await screen.findByRole("spinbutton", { name: "最低相似度" })).toHaveValue(82);
    expect(screen.getByRole("spinbutton", { name: "空挂术语占比" })).toHaveValue(60);
    expect(screen.getByRole("switch", { name: "使用 Comment 上下文判别" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "参与语种 英语" })).toBeChecked();
  });

  it("copies the glossary cluster scene to a valid custom scene without cluster-only options", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config?tab=vectors");
    fireEvent.click(await screen.findByRole("tab", { name: "向量化术语库" }));
    const sourceRow = await screen.findByRole("row", { name: /术语聚类质检/ });
    const originalOptions = structuredClone(
      configCenterMockStore.get().vectorScenes.find((scene) => scene.key === "glossary.cluster_qc")
        ?.clusterOptions
    );

    fireEvent.click(within(sourceRow).getByRole("checkbox", { name: "选择 术语聚类质检" }));
    fireEvent.click(screen.getByRole("button", { name: "拷贝" }));

    await waitFor(() => {
      const scenes = configCenterMockStore.get().vectorScenes;
      const source = scenes.find((scene) => scene.key === "glossary.cluster_qc");
      const copy = scenes.find((scene) => scene.key.startsWith("custom.copy.glossary.cluster_qc."));
      expect(copy).toBeDefined();
      expect(copy).not.toHaveProperty("clusterOptions");
      expect(source?.clusterOptions).toEqual(originalOptions);
    });
  });

  it("keeps generic retrieval parameters for non-cluster vector scenes", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config?tab=vectors&id=scene%3Aglossary.search_recommend&mode=edit");

    expect(
      await screen.findByRole("heading", { name: "向量化场景 · 术语相似推荐" })
    ).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "场景语义权重" })).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "场景关键词权重" })).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "场景TopK" })).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "场景阈值" })).toBeInTheDocument();
    expect(screen.queryByRole("spinbutton", { name: "最低相似度" })).not.toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "按语种限制聚类" })).not.toBeInTheDocument();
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
    expect(screen.queryByText(/按 key = value 一行一项维护运行参数/)).not.toBeInTheDocument();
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

  it("reuses rule list and opens a nested rule edit subpage from a template", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config?tab=templates&id=tpl:tpl-ui-baseline&mode=edit");
    expect(await screen.findByRole("heading", { name: /模板 · 界面文案基线/ })).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").map((item) => item.textContent)).toEqual([
      "名称",
      "启用",
      "等级",
      "操作",
    ]);
    fireEvent.click(screen.getAllByRole("button", { name: "编辑" })[0]);
    expect(await screen.findByRole("heading", { name: "规则 · 文件结构" })).toBeInTheDocument();
    expect(screen.queryByText(/三维 AND 预检/)).not.toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "严重级别" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "条件维度 1" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "条件取值 1" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "返回模板" }));
    expect(await screen.findByRole("heading", { name: /模板 · 界面文案基线/ })).toBeInTheDocument();
  });

  it("maps legacy roles tab to permissions", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderApp("/config?tab=roles&product=prod-develop&from=sync");
    expect(await screen.findByText("来自同步管理 · 当前配置关注产品：develop")).toBeInTheDocument();
    expect(router.state.location.search).toMatchObject({ tab: "permissions" });
  });

  it("shows environment tab for super admin via direct URL", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config?tab=environment");
    const environmentTab = await screen.findByRole("tab", { name: "环境配置" });
    expect(environmentTab).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByRole("switch", { name: "启用 Mock 模式" })).toBeInTheDocument();
    expect(screen.getByText("超管 · 环境与数据源")).toBeInTheDocument();
  });

  it("hides environment tab for non-admin and falls back to permissions on direct URL", async () => {
    await useAuthStore.getState().quickLogin("reviewer");
    renderApp("/config?tab=environment");
    const permissionsTab = await screen.findByRole("tab", { name: "权限配置" });
    expect(permissionsTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByRole("tab")).toHaveLength(5);
    expect(screen.queryByRole("tab", { name: "环境配置" })).not.toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "启用 Mock 模式" })).not.toBeInTheDocument();
    expect(screen.queryByText("超管")).not.toBeInTheDocument();
  });

  it("removes hardcoded read-only markers from testing department and allows editing its configured grants", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderApp("/config?tab=permissions");
    const testingNode = await screen.findByRole("treeitem", { name: /测试科/ });
    expect(testingNode).not.toHaveTextContent("只读");
    fireEvent.click(testingNode);
    expect(screen.queryByText("全局只读")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "部门配置" }));
    expect(await screen.findByText(/部门配置 · 测试科/)).toBeInTheDocument();
    expect(screen.queryByText(/测试科为全局只读部门/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "保存" })).toBeInTheDocument();
  });
});
