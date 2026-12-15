import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";

describe("modules/entries workspace UX flow", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
  });

  it("supports cross-page select all, 3-tab pre-translate, conditional commit button, and sync navigation", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/entries"] }));

    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByText(/共 1001 条/)).toBeInTheDocument();
    expect(screen.getByLabelText("面包屑导航")).toHaveTextContent("develop");

    // Deprecated legacy buttons must not exist
    expect(screen.queryByRole("button", { name: /二级分类管理/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^新增$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /git推送/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /已选词条/ })).not.toBeInTheDocument();

    // Commit button must be hidden initially when no edits exist
    expect(screen.queryByRole("button", { name: /^提交/ })).not.toBeInTheDocument();

    // Cross-page select all across 1001 entries and persist across page 2
    const selectAllCheckbox = screen.getByLabelText("全选当前筛选的全部词条");
    fireEvent.click(selectAllCheckbox);
    expect(await screen.findByText(/已选 1001 条/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "下一页" }));
    expect(await screen.findByText(/第 2 \/ 51 页/)).toBeInTheDocument();

    const rowCheckboxes = screen
      .getAllByRole("checkbox")
      .filter((el) => el.getAttribute("aria-label")?.startsWith("选择词条 "));
    expect(rowCheckboxes.length).toBe(20);
    expect(rowCheckboxes[0]).toBeChecked();

    fireEvent.click(rowCheckboxes[0]);
    expect(await screen.findByText(/已选 1000 条/)).toBeInTheDocument();

    // Unified 3-tab Pre-Translate modal (batch and single)
    const preTranslateButton = screen.getAllByRole("button", { name: "预翻译" })[0];
    expect(preTranslateButton).toBeDefined();
    if (!preTranslateButton) return;
    await waitFor(() => expect(preTranslateButton).toBeEnabled());
    fireEvent.click(preTranslateButton);
    expect(await screen.findByRole("dialog", { name: "预翻译" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于术语库" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于文件（更新翻译）" })).toBeInTheDocument();
    const aggregateTab = screen.getByRole("tab", { name: "基于聚合文件（聚合回填）" });
    fireEvent.click(aggregateTab);
    expect(screen.getByText("聚合原始文件（送翻前）")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭预翻译弹窗" }));

    const singlePreTranslateButtons = screen.getAllByRole("button", { name: "预翻译" });
    // Index 0 is toolbar button, index 1+ are row action buttons
    fireEvent.click(singlePreTranslateButtons[1]);
    expect(await screen.findByText(/单条词条：/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭预翻译弹窗" }));

    // Inline edit triggers visible Commit button, then committing hides it and links to /sync
    const editButtons = screen.getAllByRole("button", { name: "编辑" });
    fireEvent.click(editButtons[0]);
    const enInput = screen.getByLabelText("编辑英文翻译");
    fireEvent.change(enInput, { target: { value: "Edited mock English" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    const commitBtn = await screen.findByRole("button", { name: "提交（1）" });
    fireEvent.click(commitBtn);

    expect(await screen.findByRole("dialog", { name: "提交冻结本地修改" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "确认提交冻结" }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /^提交/ })).not.toBeInTheDocument();
    });

    const goSyncLink = await screen.findByText("前往同步管理做 Git Diff →");
    fireEvent.click(goSyncLink);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/sync");
    });
    expect(await screen.findByPlaceholderText("搜索产品、路径、分支或提交...")).toHaveValue(
      "develop"
    );
  });

  it("switches to an empty product node cleanly", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/entries"] }));

    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    await screen.findByText(/共 1001 条/);
    fireEvent.click(screen.getByRole("button", { name: /云平台/ }));

    expect(await screen.findByText(/当前产品暂无匹配词条/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "预翻译" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "导出" })).toBeDisabled();
  });

  it("limits review controls to reviewers and keeps translators on pending review", async () => {
    await useAuthStore.getState().quickLogin("translator");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/entries"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByText(/共 1001 条/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "审核" })).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "预翻译" })[0]);
    expect(await screen.findByRole("dialog", { name: "预翻译" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "翻译后审核状态" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "预翻译" })).toHaveTextContent("待审核");
    fireEvent.click(screen.getByRole("button", { name: "关闭预翻译弹窗" }));
  });

  it("opens the review dialog for reviewers after selecting a table row", async () => {
    await useAuthStore.getState().quickLogin("reviewer");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/entries"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );
    expect(await screen.findByText(/共 1001 条/)).toBeInTheDocument();
    const reviewButton = screen.getByRole("button", { name: "审核" });
    expect(reviewButton).toBeDisabled();
    const firstEntryCheckbox = screen
      .getAllByRole("checkbox")
      .find((element) => element.getAttribute("aria-label")?.startsWith("选择词条 "));
    expect(firstEntryCheckbox).toBeDefined();
    if (!firstEntryCheckbox) return;
    fireEvent.click(firstEntryCheckbox);
    fireEvent.click(reviewButton);
    expect(await screen.findByRole("dialog", { name: "审核词条" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭审核弹窗" }));
  });

  it("preserves table selection when focusing another product and filters through tree modules", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/entries"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByText(/共 1001 条/)).toBeInTheDocument();
    const firstRow = screen
      .getAllByRole("checkbox")
      .find((element) => element.getAttribute("aria-label")?.startsWith("选择词条 "));
    expect(firstRow).toBeDefined();
    if (!firstRow) return;
    fireEvent.click(firstRow);
    expect(await screen.findByText(/已选 1 条/)).toBeInTheDocument();

    const focusedProduct = screen
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-label") === "mon-cn-1.12.0");
    expect(focusedProduct).toBeDefined();
    if (!focusedProduct) return;
    fireEvent.click(focusedProduct);
    expect(await screen.findByText(/共 1001 条/)).toBeInTheDocument();
    expect(await screen.findByText(/已选 1 条/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/选择产品/)).not.toBeInTheDocument();
    const modulesWithOneProductSelected = await screen.findAllByRole("button", {
      name: /模块 /,
    });
    expect(
      modulesWithOneProductSelected.some((row) =>
        row.getAttribute("aria-label")?.includes("mon-cn-1.12.0/")
      )
    ).toBe(false);

    await waitFor(() => {
      const firstVisibleRow = screen
        .getAllByRole("checkbox")
        .find((element) => element.getAttribute("aria-label")?.startsWith("选择词条 "));
      expect(firstVisibleRow).toBeDefined();
      expect(firstVisibleRow).not.toBeChecked();
    });
    const secondProductRow = screen
      .getAllByRole("checkbox")
      .find((element) => element.getAttribute("aria-label")?.startsWith("选择词条 "));
    expect(secondProductRow).toBeDefined();
    if (!secondProductRow) return;
    fireEvent.click(secondProductRow);
    expect(await screen.findByText(/已选 2 条（跨 2 个产品/)).toBeInTheDocument();

    const moduleRows = await screen.findAllByRole("button", { name: /模块 / });
    expect(moduleRows.length).toBeGreaterThan(0);
    const moduleRow = moduleRows.find((row) =>
      row.getAttribute("aria-label")?.includes("mon-cn-1.12.0/")
    );
    if (!moduleRow) return;
    fireEvent.click(moduleRow);
    expect(await screen.findByText(/共 20[01] 条/)).toBeInTheDocument();
    expect(await screen.findByText(/已选 2 条（跨 2 个产品/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "审核" }));
    expect(await screen.findByRole("dialog", { name: "审核词条" })).toHaveTextContent(
      "当前跨产品已选的 2 条词条"
    );
  });

  it("pre-translates the selected entry after the table filter changes", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/entries"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    await screen.findByText(/共 1001 条/);
    const firstEntryCheckbox = screen
      .getAllByRole("checkbox")
      .find((element) => element.getAttribute("aria-label")?.startsWith("选择词条 "));
    expect(firstEntryCheckbox).toBeDefined();
    if (!firstEntryCheckbox) return;
    fireEvent.click(firstEntryCheckbox);

    fireEvent.change(screen.getByPlaceholderText("输入词条或 Key"), {
      target: { value: "母线实时电压" },
    });
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    expect(await screen.findByText(/已选 1 条/)).toBeInTheDocument();

    const preTranslateButton = screen.getAllByRole("button", { name: "预翻译" })[0];
    expect(preTranslateButton).toBeDefined();
    if (!preTranslateButton) return;
    await waitFor(() => expect(preTranslateButton).toBeEnabled());
    fireEvent.click(preTranslateButton);
    expect(await screen.findByRole("dialog", { name: "预翻译" })).toHaveTextContent(
      "已勾选 1 条词条"
    );
    fireEvent.click(screen.getByRole("button", { name: "执行预翻译" }));
    expect(await screen.findByRole("status")).toHaveTextContent("共更新 1 条");
  });
});
