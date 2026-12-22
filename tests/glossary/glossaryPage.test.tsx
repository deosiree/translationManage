import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { entriesMockStore } from "@/modules/entries/adapters/mockEntriesAdapter";
import { getGlossaryPort } from "@/modules/glossary/adapters";
import { getGlossaryProductOptions } from "@/modules/glossary/adapters/glossaryGenerator";
import { EntryQaView } from "@/modules/glossary/components/EntryQaView";
import { EntrySedimentView } from "@/modules/glossary/components/EntrySedimentView";
import { TokenQaView } from "@/modules/glossary/components/TokenQaView";
import { TokenSedimentView } from "@/modules/glossary/components/TokenSedimentView";
import { GLOSSARY_ARCHIVED_TOOLTIP } from "@/modules/glossary/domain/constants";
import { resetAllMockStores } from "@/shared/mock/storage";

async function findCollapsedQaGroupButton(): Promise<HTMLButtonElement> {
  return await waitFor(() => {
    const button = screen
      .getAllByRole("button")
      .find((candidate) => candidate.getAttribute("aria-expanded") === "false");
    if (!(button instanceof HTMLButtonElement)) {
      throw new Error("Expected a collapsed QA entity row");
    }
    return button;
  });
}

describe("modules/glossary 2x2 workspace & UX flow", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAuthStore.getState().clearSession();
    queryClient.clear();
    resetAllMockStores();
  });

  it("renders 2x2 overview cards and enforces RBAC capabilities (switchScope & delete)", async () => {
    // 1) Normal translator: no switchScope, no delete
    await useAuthStore.getState().quickLogin("translator");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/glossary"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByText("词条 · 术语沉淀")).toBeInTheDocument();
    expect(screen.queryByLabelText("面包屑导航")).not.toBeInTheDocument();
    expect(screen.getByText("词条 · 术语质检")).toBeInTheDocument();
    expect(screen.getByText("词元 · 术语沉淀")).toBeInTheDocument();
    expect(screen.getByText("词元 · 术语质检")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /词条 · 术语沉淀/ }));
    expect(await screen.findByText("断路器分闸闭锁")).toBeInTheDocument();
    expect(screen.queryByLabelText("面包屑导航")).not.toBeInTheDocument();

    expect(screen.queryByLabelText("可见范围")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^删除/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "翻译状态" })).not.toBeInTheDocument();
    expect(screen.queryByText(/校验类型/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /列设置/ })).not.toBeInTheDocument();

    // Switch to reviewer via store: sees 可见范围, still no 删除
    await useAuthStore.getState().quickLogin("reviewer");
    expect(await screen.findByLabelText("可见范围")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^删除/ })).not.toBeInTheDocument();

    // Switch to admin: sees both 可见范围 and 删除
    await useAuthStore.getState().quickLogin("admin");
    expect(await screen.findByRole("button", { name: /删除（0）/ })).toBeInTheDocument();
  });

  it("supports inline edit, 6-column relation modal, and input-gated similarity recommendations", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ["/glossary?view=entry-sediment"] })
    );
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByText("断路器分闸闭锁")).toBeInTheDocument();

    // 6-column relation modal
    fireEvent.click(screen.getByRole("button", { name: "详情(27)" }));
    const dialog = await screen.findByRole("dialog", { name: "关联词条详情" });
    expect(await screen.findByText("产品 / 分类")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("版本 / Tag");
    fireEvent.click(screen.getByRole("button", { name: "关闭关联词条弹窗" }));

    expect(screen.queryByRole("tab", { name: /待审核词条/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "关键字" }), {
      target: { value: "断路器分闸闭锁" },
    });
    fireEvent.click(screen.getByRole("button", { name: "语义检索" }));
    const thresholdDialog = await screen.findByRole("dialog", { name: "语义检索范围" });
    fireEvent.click(within(thresholdDialog).getByRole("button", { name: "确认并检索" }));
    expect(await screen.findByText("标准词条")).toBeInTheDocument();
    expect(await screen.findAllByText(/断路器分闸闭锁/)).not.toHaveLength(0);

    const similarEntryQuery = vi.spyOn(getGlossaryPort(), "querySimilarEntryTerms");
    fireEvent.change(screen.getByRole("searchbox", { name: "关键字" }), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText("Comment"), {
      target: { value: "开关控制闭锁逻辑" },
    });
    fireEvent.click(screen.getByRole("button", { name: "语义检索" }));
    const commentThresholdDialog = await screen.findByRole("dialog", { name: "语义检索范围" });
    fireEvent.click(within(commentThresholdDialog).getByRole("button", { name: "确认并检索" }));
    await waitFor(() =>
      expect(similarEntryQuery).toHaveBeenLastCalledWith(
        expect.objectContaining({
          keyword: "开关控制闭锁逻辑",
          field: "comment",
        }),
        expect.anything()
      )
    );
  });

  async function selectQaProduct(productId: string) {
    const dialog = await screen.findByRole("dialog", { name: "质检范围选择" });
    const scopeTree = await getGlossaryPort().getQaScopeTree();
    const product = scopeTree
      .flatMap((company) => company.children ?? [])
      .flatMap((department) => department.children ?? [])
      .find((node) => node.id === productId);
    if (!product) throw new Error(`Expected the ${productId} QA scope node`);
    fireEvent.change(within(dialog).getByLabelText("搜索质检范围"), {
      target: { value: product.name },
    });
    const productLabel = (await within(dialog).findByText(product.name)).closest("label");
    if (!productLabel) throw new Error("Expected the QA product tree label");
    fireEvent.click(within(productLabel).getByRole("checkbox"));
    fireEvent.click(within(dialog).getByRole("button", { name: "应用范围" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "质检范围选择" })).not.toBeInTheDocument()
    );
  }

  async function confirmQaProductPicker() {
    await selectQaProduct("prod-develop");
  }

  it("keeps QA navigation usable while the local product picker is open and never queries a fallback product", async () => {
    const adapter = getGlossaryPort();
    const queryEntryConflicts = vi.spyOn(adapter, "queryEntryConflicts");
    render(
      <QueryClientProvider client={queryClient}>
        <EntryQaView
          productOptions={getGlossaryProductOptions()}
          userDepartment="通用平台部"
          canSwitchScope
          onMutated={async () => undefined}
        />
      </QueryClientProvider>
    );

    expect(await screen.findByRole("dialog", { name: "质检范围选择" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "质检范围选择" })).not.toBeInTheDocument()
    );
    expect(screen.getByText("请先选择质检产品以查看异译冲突")).toBeInTheDocument();
    expect(queryEntryConflicts).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("tab", { name: "聚类查重" }));
    expect(await screen.findByRole("button", { name: "重新聚类" })).toBeInTheDocument();
    expect(queryEntryConflicts).not.toHaveBeenCalled();
  });

  it("disables entries writes for archived products while keeping glossary updates available", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <EntryQaView
          productOptions={getGlossaryProductOptions()}
          userDepartment="通用平台部"
          canSwitchScope
          onMutated={async () => undefined}
        />
      </QueryClientProvider>
    );

    await selectQaProduct("prod-mon-cn-195");
    const collapsedGroup = await findCollapsedQaGroupButton();
    fireEvent.click(collapsedGroup);
    const variant = await screen.findAllByRole("checkbox", { name: /选择翻译/ });
    if (!variant[0]) throw new Error("Expected an archived product conflict variant");
    fireEvent.click(variant[0]);

    const rejectButtons = screen.getAllByRole("button", { name: /不通过/ });
    expect(rejectButtons.length).toBeGreaterThan(0);
    for (const button of rejectButtons) {
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute("title", GLOSSARY_ARCHIVED_TOOLTIP);
    }

    const entriesWrites = await screen.findAllByRole("button", { name: /以 术语 翻译为准/ });
    expect(entriesWrites.length).toBeGreaterThan(0);
    for (const button of entriesWrites) {
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute("title", GLOSSARY_ARCHIVED_TOOLTIP);
    }
    const glossaryWrites = screen.getAllByRole("button", { name: /以 产品 翻译为准/ });
    expect(glossaryWrites.some((button) => !button.hasAttribute("disabled"))).toBe(true);
    for (const button of screen.getAllByRole("button", { name: "修改" })) {
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute("title", GLOSSARY_ARCHIVED_TOOLTIP);
    }
  });

  it("disables token calibration for archived products while keeping glossary variants editable", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <TokenQaView
          productOptions={getGlossaryProductOptions()}
          userDepartment="通用平台部"
          canSwitchScope
          onMutated={async () => undefined}
        />
      </QueryClientProvider>
    );

    await selectQaProduct("prod-mon-cn-195");
    const collapsedGroup = await findCollapsedQaGroupButton();
    fireEvent.click(collapsedGroup);
    const variant = await screen.findAllByRole("checkbox", { name: /选择词元翻译/ });
    if (!variant[0]) throw new Error("Expected an archived product token variant");
    fireEvent.click(variant[0]);

    const rejectButtons = screen.getAllByRole("button", { name: /不通过/ });
    expect(rejectButtons.length).toBeGreaterThan(0);
    for (const button of rejectButtons) {
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute("title", GLOSSARY_ARCHIVED_TOOLTIP);
    }

    const calibrations = screen.getAllByRole("button", { name: /按词元校准/ });
    expect(calibrations.length).toBeGreaterThan(0);
    for (const button of calibrations) {
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute("title", GLOSSARY_ARCHIVED_TOOLTIP);
    }
    const glossaryWrites = screen.getAllByRole("button", { name: /以 产品 翻译为准/ });
    expect(glossaryWrites.some((button) => !button.hasAttribute("disabled"))).toBe(true);
  });

  it("shows semantic retrieval input state after confirming with an empty entry filter", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <EntrySedimentView
          userDepartment="通用平台部"
          canSwitchScope
          canDelete
          onMutated={async () => undefined}
        />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "语义检索" }));
    const dialog = await screen.findByRole("dialog", { name: "语义检索范围" });
    fireEvent.click(within(dialog).getByRole("button", { name: "确认并检索" }));

    expect(await screen.findByText(/输入关键字按词条检索/)).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "词条" })).not.toBeInTheDocument();
  });

  it("shows semantic retrieval input state after confirming with an empty token filter", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <TokenSedimentView
          userDepartment="通用平台部"
          canSwitchScope
          canDelete
          onMutated={async () => undefined}
        />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "语义检索" }));
    const dialog = await screen.findByRole("dialog", { name: "语义检索范围" });
    fireEvent.click(within(dialog).getByRole("button", { name: "确认并检索" }));

    expect(await screen.findByText(/输入关键字按词条检索/)).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "词元" })).not.toBeInTheDocument();
  });

  it("supports cross-page align auto-resolution and jump to /entries?product=...", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ["/glossary?view=entry-qa"] })
    );
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    await confirmQaProductPicker();
    expect(await screen.findByRole("button", { name: /待消警（1008）/ })).toBeInTheDocument();
    const collapsedEntryGroup = await findCollapsedQaGroupButton();
    expect(collapsedEntryGroup).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(collapsedEntryGroup);
    expect(collapsedEntryGroup).toHaveAttribute("aria-expanded", "true");
    expect((await screen.findAllByRole("button", { name: /详情\(\d+\)/ })).length).toBeGreaterThan(
      0
    );

    expect(screen.getAllByRole("button", { name: "以 产品 翻译为准" }).length).toBeGreaterThan(1);
    expect(screen.getAllByRole("button", { name: "以 术语 翻译为准" }).length).toBeGreaterThan(1);

    // Check first row and align -> auto-resolves & reveals entries link
    const rowBoxes = screen
      .getAllByRole("checkbox")
      .filter((el) => el.getAttribute("aria-label")?.startsWith("选择翻译 "));
    fireEvent.click(rowBoxes[0]);
    const alignAction = screen.getAllByRole("button", { name: /以 术语 翻译为准/ })[0];
    if (!alignAction) throw new Error("Expected the batch align action");
    fireEvent.click(alignAction);

    expect(await screen.findByRole("button", { name: /待消警（1007）/ })).toBeInTheDocument();
    const jumpLink = await screen.findByText(/已回流 1 条至词条管理待提交/);
    expect(entriesMockStore.get().dirtyByProduct["prod-develop"]).toHaveLength(1);
    fireEvent.click(jumpLink);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/entries");
    });
    await screen.findByRole("button", { name: "导出" }, { timeout: 5000 });
    expect(screen.queryByText(/未提交改动|本地已修改/)).not.toBeInTheDocument();
    await waitFor(() => {
      expect(document.querySelectorAll('tr[data-entry-modified="true"]').length).toBeGreaterThan(0);
    });
  });

  it("updates the only-selected QA filter when a preselected row is unchecked", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <EntryQaView
          productOptions={getGlossaryProductOptions()}
          userDepartment="通用平台部"
          canSwitchScope
          initialSelectedIds={["ec-prod-develop-en-0001"]}
          initialProductIds={["prod-develop"]}
          initialOnlySelected
          onMutated={async () => undefined}
        />
      </QueryClientProvider>
    );

    const onlySelectedCheckbox = await screen.findByRole("checkbox", { name: "仅显示已选" });
    expect(onlySelectedCheckbox).toBeChecked();
    const collapsedGroup = await findCollapsedQaGroupButton();
    fireEvent.click(collapsedGroup);
    const selectedVariant = await screen.findByRole("checkbox", {
      name: /选择翻译/,
    });
    fireEvent.click(selectedVariant);

    expect(await screen.findByText(/当前产品该语种暂无待消警冲突/)).toBeInTheDocument();
    expect(onlySelectedCheckbox).toBeChecked();
  });

  it("counts exclude-mode selections once when only displaying selected QA rows", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <EntryQaView
          productOptions={getGlossaryProductOptions()}
          userDepartment="通用平台部"
          canSwitchScope
          onMutated={async () => undefined}
        />
      </QueryClientProvider>
    );

    await confirmQaProductPicker();
    expect(await screen.findByRole("button", { name: /待消警（1008）/ })).toBeInTheDocument();
    const headerCheckbox = await screen.findByRole("checkbox", {
      name: "全选当前筛选词条冲突",
    });
    fireEvent.click(headerCheckbox);
    const collapsedGroup = await findCollapsedQaGroupButton();
    fireEvent.click(collapsedGroup);
    const selectedVariant = (await screen.findAllByRole("checkbox", { name: /选择翻译/ }))[0];
    expect(selectedVariant).toBeDefined();
    if (!selectedVariant) return;
    fireEvent.click(selectedVariant);

    const onlySelectedCheckbox = screen.getByRole("checkbox", { name: "仅显示已选" });
    fireEvent.click(onlySelectedCheckbox);

    expect(await screen.findByRole("button", { name: "不通过（1007）" })).toBeInTheDocument();
    expect(headerCheckbox).toBeChecked();

    await waitFor(() => expect(headerCheckbox).toBeEnabled());
    fireEvent.click(headerCheckbox);
    expect(await screen.findByRole("button", { name: "不通过（0）" })).toBeInTheDocument();
    expect(
      await screen.findByText("当前产品该语种暂无待消警冲突（已对齐与一致项自动消警）")
    ).toBeInTheDocument();
  });

  it("supports manual cluster discovery, 光字牌 disambiguation, and collapsed token QA groups", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ["/glossary?view=token-sediment"] })
    );
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByRole("tab", { name: /术语查询/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "新增词元" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /候选挖掘/ }));

    const openEval = await screen.findAllByRole("button", { name: "评估" });
    fireEvent.click(openEval[0] as HTMLElement);
    expect(await screen.findByText(/评估候选词元：光字牌/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "确认新增" }));
    expect(
      await screen.findByText(/已完成消歧并新增词元「光字牌 → Annunciator」/)
    ).toBeInTheDocument();

    // Switch to 词元质检 using top sub-nav toggle
    fireEvent.click(screen.getByRole("button", { name: "术语质检" }));
    await confirmQaProductPicker();
    expect(screen.queryByText(/→ Annunciator（15）/)).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "翻译状态" })).not.toBeInTheDocument();
    const collapsedTokenGroup = await findCollapsedQaGroupButton();
    expect(collapsedTokenGroup).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(collapsedTokenGroup);
    expect(collapsedTokenGroup).toHaveAttribute("aria-expanded", "true");
    expect((await screen.findAllByRole("button", { name: /详情\(\d+\)/ })).length).toBeGreaterThan(
      0
    );
    expect(
      (await screen.findAllByRole("button", { name: "以 术语 翻译为准" })).length
    ).toBeGreaterThan(0);
  });

  it("filters token QA to include and exclude selections and clears them without selection drift", async () => {
    const adapter = getGlossaryPort();
    const queryTokenConflicts = adapter.queryTokenConflicts.bind(adapter);
    const baseline = await queryTokenConflicts({
      filter: { productId: "prod-develop", language: "english", view: "pending" },
      page: 1,
      pageSize: 20,
    });
    const queriedFilters: Array<{
      selectedIds?: string[];
      excludedIds?: string[];
    }> = [];
    const fullTotal = baseline.total;
    let selectedTotal = 0;
    vi.spyOn(adapter, "queryTokenConflicts").mockImplementation(async (params) => {
      queriedFilters.push(params.filter);
      const result = await queryTokenConflicts(params);
      if (params.filter.selectedIds || params.filter.excludedIds) selectedTotal = result.total;
      return result;
    });

    render(
      <QueryClientProvider client={queryClient}>
        <TokenQaView
          productOptions={getGlossaryProductOptions()}
          userDepartment="通用平台部"
          canSwitchScope
          onMutated={async () => undefined}
        />
      </QueryClientProvider>
    );
    await confirmQaProductPicker();

    const headerCheckbox = await screen.findByRole("checkbox", {
      name: "全选当前筛选词元冲突",
    });
    const onlySelectedCheckbox = screen.getByRole("checkbox", { name: "仅显示已选" });
    let collapsedGroup = await findCollapsedQaGroupButton();
    fireEvent.click(collapsedGroup);
    let variantCheckbox = (await screen.findAllByRole("checkbox", { name: /选择词元翻译/ }))[0];
    expect(variantCheckbox).toBeDefined();
    if (!variantCheckbox) throw new Error("Expected a token translation checkbox");
    fireEvent.click(variantCheckbox);

    fireEvent.click(onlySelectedCheckbox);
    await waitFor(() => expect(queriedFilters.at(-1)?.selectedIds?.length).toBeGreaterThan(0));
    expect(onlySelectedCheckbox).toBeChecked();
    expect(selectedTotal).toBeGreaterThan(0);

    variantCheckbox = (await screen.findAllByRole("checkbox", { name: /选择词元翻译/ }))[0];
    expect(variantCheckbox).toBeDefined();
    if (!variantCheckbox) throw new Error("Expected a selected token translation checkbox");
    fireEvent.click(variantCheckbox);
    await waitFor(() => expect(queriedFilters.at(-1)?.selectedIds).toEqual([]));
    expect(await screen.findByText("当前产品暂无待校准词元告警")).toBeInTheDocument();
    expect(onlySelectedCheckbox).toBeChecked();

    fireEvent.click(onlySelectedCheckbox);
    expect(fullTotal).toBeGreaterThan(0);
    fireEvent.click(headerCheckbox);
    expect(headerCheckbox).toBeChecked();
    fireEvent.click(onlySelectedCheckbox);
    await waitFor(() => expect(queriedFilters.at(-1)?.excludedIds).toEqual([]));
    expect(onlySelectedCheckbox).toBeChecked();

    collapsedGroup = await findCollapsedQaGroupButton();
    fireEvent.click(collapsedGroup);
    variantCheckbox = (await screen.findAllByRole("checkbox", { name: /选择词元翻译/ }))[0];
    expect(variantCheckbox).toBeDefined();
    if (!variantCheckbox) throw new Error("Expected an included token translation checkbox");
    fireEvent.click(variantCheckbox);
    await waitFor(() => expect(queriedFilters.at(-1)?.excludedIds?.length).toBeGreaterThan(0));
    expect(selectedTotal).toBeLessThan(fullTotal);
    expect(headerCheckbox).toBeChecked();

    fireEvent.click(headerCheckbox);
    expect(onlySelectedCheckbox).not.toBeChecked();
    expect(await screen.findByRole("button", { name: "不通过（0）" })).toBeInTheDocument();
  });

  it("uses the adapter-clamped token QA page for the footer and previous-page target", async () => {
    const adapter = getGlossaryPort();
    const queryTokenConflicts = adapter.queryTokenConflicts.bind(adapter);
    const requestedPages: number[] = [];
    let groupTotal = 41;
    vi.spyOn(adapter, "queryTokenConflicts").mockImplementation(async (params) => {
      requestedPages.push(params.page);
      if (params.page >= 3) groupTotal = 21;
      const result = await queryTokenConflicts({ ...params, page: 1 });
      return {
        ...result,
        groupTotal,
        page: Math.min(params.page, Math.ceil(groupTotal / params.pageSize)),
      };
    });

    render(
      <QueryClientProvider client={queryClient}>
        <TokenQaView
          productOptions={getGlossaryProductOptions()}
          userDepartment="通用平台部"
          canSwitchScope
          onMutated={async () => undefined}
        />
      </QueryClientProvider>
    );
    await confirmQaProductPicker();

    await waitFor(() => expect(requestedPages).toContain(1));
    await waitFor(() =>
      expect(screen.getByText(/第 \d+ \/ \d+ 页/)).toHaveTextContent("第 1 / 3 页")
    );
    fireEvent.click(screen.getByRole("button", { name: "下一页" }));
    expect(await screen.findByText("第 2 / 3 页")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "下一页" }));

    expect(await screen.findByText("第 2 / 2 页")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "下一页" })).toBeDisabled();
    expect(requestedPages).toContain(3);

    fireEvent.click(screen.getByRole("button", { name: "上一页" }));
    expect(await screen.findByText("第 1 / 3 页")).toBeInTheDocument();
  });
});
