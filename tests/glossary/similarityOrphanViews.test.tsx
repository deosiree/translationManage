import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { EntrySedimentView } from "@/modules/glossary/components/EntrySedimentView";
import { OrphanCleanupView } from "@/modules/glossary/components/OrphanCleanupView";
import { SimilarityCheckView } from "@/modules/glossary/components/SimilarityCheckView";
import { TokenSedimentView } from "@/modules/glossary/components/TokenSedimentView";
import { resetAllMockStores } from "@/shared/mock/storage";

const scope = { userDepartment: "通用平台部", canSwitchScope: true };

describe("glossary v0.6 views", () => {
  afterEach(() => {
    queryClient.clear();
    resetAllMockStores();
  });

  it.each([
    ["entry", EntrySedimentView],
    ["token", TokenSedimentView],
  ] as const)(
    "keeps %s query mode consistent when threshold settings are cancelled",
    async (_kind, View) => {
      render(
        <QueryClientProvider client={queryClient}>
          <View
            userDepartment="通用平台部"
            canSwitchScope
            canDelete
            onMutated={async () => undefined}
          />
        </QueryClientProvider>
      );

      fireEvent.click(screen.getByRole("button", { name: "语义检索" }));
      let dialog = await screen.findByRole("dialog", { name: "语义检索范围" });
      fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
      expect(screen.getByRole("button", { name: "常规查询" })).toHaveAttribute(
        "aria-pressed",
        "true"
      );

      fireEvent.click(screen.getByRole("button", { name: "语义检索" }));
      dialog = await screen.findByRole("dialog", { name: "语义检索范围" });
      fireEvent.click(within(dialog).getByRole("button", { name: "确认并检索" }));
      await screen.findByText(/输入关键字按词条检索/);

      fireEvent.click(screen.getByRole("button", { name: "语义检索" }));
      dialog = await screen.findByRole("dialog", { name: "语义检索范围" });
      fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
      expect(screen.getByRole("button", { name: "语义检索" })).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      expect(screen.getByText(/输入关键字按词条检索/)).toBeInTheDocument();
    }
  );

  it("renders the B summary table and virtualizes the exact 1001-member cluster", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <SimilarityCheckView objectKind="entry" {...scope} />
      </QueryClientProvider>
    );

    expect(await screen.findByText(/仅展示成员数不少于 2 的簇/)).toBeInTheDocument();
    for (const label of ["重新聚类", "查询", "重置", "重置忽略"]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
    expect(screen.getByLabelText("聚类关键字")).toBeInTheDocument();
    expect(screen.getByLabelText("过滤词条")).toBeInTheDocument();
    expect(screen.getByLabelText("过滤翻译")).toBeInTheDocument();
    expect(screen.queryByLabelText(/阈值|Comment|语种检查/)).toBeNull();

    const largeRow = await waitFor(() => {
      const row = screen
        .getAllByRole("row")
        .find((candidate) => candidate.textContent?.includes("1,001 条"));
      if (!row) throw new Error("Expected the exact 1001-member cluster summary row");
      return row;
    });
    fireEvent.click(within(largeRow).getByRole("button", { name: "查看明细" }));

    const drawer = await screen.findByRole("dialog", { name: /聚类明细/ });
    expect(drawer).toHaveTextContent("总成员 1001 条");
    expect(drawer).toHaveTextContent("英文");
    expect(drawer).toHaveTextContent("类型：同实体候选");
    expect(drawer).toHaveTextContent("未引用：14 条");
    expect(drawer).toHaveTextContent("状态：待处理");
    expect(drawer).toHaveTextContent(/代表词条：/);
    expect(drawer).toHaveTextContent(/当前渲染 \d+ \/ 总成员 1001 行/);
    expect(largeRow).toHaveTextContent("英文");
    const memberList = within(drawer).getByRole("region", { name: "簇成员，共 1001 条" });
    const renderedMembers = within(memberList).getAllByRole("checkbox");
    expect(renderedMembers.length).toBeGreaterThan(0);
    expect(renderedMembers.length).toBeLessThan(40);

    const clusterSearch = within(drawer).getByRole("searchbox", { name: "簇内搜索" });
    fireEvent.change(clusterSearch, { target: { value: "ZXQ Cluster Variant Alpha" } });
    await screen.findByRole("region", { name: "簇成员，共 201 条" });
    expect(drawer).toHaveTextContent("当前过滤 201 / 查询命中 1001 条");

    fireEvent.change(clusterSearch, { target: { value: "" } });
    await screen.findByRole("region", { name: "簇成员，共 1001 条" });
    const bravoFilter = within(drawer).getByRole("button", { name: /ZXQ Cluster Variant Bravo/ });
    fireEvent.click(bravoFilter);
    const bravoMembers = await screen.findByRole("region", { name: "簇成员，共 200 条" });
    const setBaseline = within(bravoMembers).getAllByRole("button", { name: "设为基准" })[0];
    if (!setBaseline)
      throw new Error("Expected a non-baseline member in the Bravo translation group");
    fireEvent.click(setBaseline);
    expect(drawer).toHaveTextContent("拟合并基准（主词条）");
    expect(drawer).toHaveTextContent("ZXQ Cluster Variant Bravo");
    expect(drawer).toHaveTextContent("代表词条：超大簇工作台验收演示样例");

    fireEvent.click(bravoFilter);
    fireEvent.click(within(drawer).getByRole("checkbox", { name: "仅看与基准翻译不同" }));
    await screen.findByRole("region", { name: "簇成员，共 801 条" });
    expect(drawer).toHaveTextContent("当前过滤 801 / 查询命中 1001 条");
    fireEvent.click(within(drawer).getByRole("checkbox", { name: "仅看与基准翻译不同" }));
    await screen.findByRole("region", { name: "簇成员，共 1001 条" });

    const firstMember = within(
      within(drawer).getByRole("region", { name: "簇成员，共 1001 条" })
    ).getAllByRole("checkbox")[0];
    if (!firstMember) throw new Error("Expected a visible virtualized member row");
    fireEvent.click(firstMember);
    fireEvent.click(within(drawer).getByRole("button", { name: "移出本簇（已选 1 条）" }));
    expect(await screen.findByText(/总成员 1000 条/)).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole("button", { name: "关闭聚类明细抽屉" }));

    const filteredTerm = screen.getByLabelText("过滤翻译");
    fireEvent.change(filteredTerm, { target: { value: "ZXQ Cluster Variant Alpha" } });
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    await waitFor(() => {
      const row = screen
        .getAllByRole("row")
        .find((candidate) => candidate.textContent?.includes("1,000 条"));
      expect(row?.textContent).toMatch(/命中 \d+ 条/);
      expect(row?.textContent).not.toContain("命中 1,000 条");
    });

    fireEvent.click(screen.getByRole("button", { name: "重置" }));
    await waitFor(() => {
      const row = screen
        .getAllByRole("row")
        .find((candidate) => candidate.textContent?.includes("1,000 条"));
      expect(row?.textContent).toContain("命中 1,000 条");
    });

    const restoredRow = screen
      .getAllByRole("row")
      .find((candidate) => candidate.textContent?.includes("1,000 条"));
    if (!restoredRow) throw new Error("Expected the temporarily reduced cluster row");
    fireEvent.click(within(restoredRow).getByRole("button", { name: "查看明细" }));
    expect(await screen.findByRole("region", { name: "簇成员，共 1000 条" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "重新聚类" }));
    expect(
      await screen.findByText("已按配置管理规则重新聚类；此前忽略的簇仍保留忽略状态")
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getAllByRole("row").some((candidate) => candidate.textContent?.includes("1,001 条"))
      ).toBe(true);
    });
  });

  it("resets the virtual member scroll position after a translation filter changes the rows", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <SimilarityCheckView objectKind="entry" {...scope} />
      </QueryClientProvider>
    );

    const largeRow = await waitFor(() => {
      const row = screen
        .getAllByRole("row")
        .find((candidate) => candidate.textContent?.includes("1,001 条"));
      if (!row) throw new Error("Expected the exact 1001-member cluster summary row");
      return row;
    });
    fireEvent.click(within(largeRow).getByRole("button", { name: "查看明细" }));

    const drawer = await screen.findByRole("dialog", { name: /聚类明细/ });
    const memberList = within(drawer).getByRole("region", { name: "簇成员，共 1001 条" });
    Object.defineProperty(memberList, "scrollTop", {
      configurable: true,
      writable: true,
      value: 24000,
    });
    fireEvent.scroll(memberList);
    expect(memberList.scrollTop).toBe(24000);

    fireEvent.click(within(drawer).getByRole("button", { name: /ZXQ Cluster Variant Alpha/ }));
    const filteredList = await screen.findByRole("region", { name: "簇成员，共 201 条" });
    await waitFor(() => expect(filteredList.scrollTop).toBe(0));
    expect(drawer).toHaveTextContent("当前过滤 201 / 查询命中 1001 条");
  });

  it("restores ignored clusters only through the reset ignored action", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <SimilarityCheckView objectKind="entry" {...scope} />
      </QueryClientProvider>
    );

    const ignoreButton = await screen.findAllByRole("button", { name: /^已忽略：/ });
    const firstIgnoreButton = ignoreButton[0];
    if (!firstIgnoreButton) throw new Error("Expected a cluster ignore action");
    fireEvent.click(firstIgnoreButton);
    expect(await screen.findByText("已忽略该簇")).toBeInTheDocument();
    const resetButton = await screen.findByRole("button", { name: "重置忽略" });
    fireEvent.click(resetButton);
    expect(await screen.findByText("已恢复 1 个忽略簇，重新加入待处理队列")).toBeInTheDocument();
  });

  it("closes the orphan language picker with Escape and outside click", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <OrphanCleanupView {...scope} />
      </QueryClientProvider>
    );

    const languageButton = await screen.findByRole("button", { name: "语种" });
    fireEvent.click(languageButton);
    expect(screen.getByRole("listbox", { name: "语种" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("listbox", { name: "语种" })).toBeNull();

    fireEvent.click(languageButton);
    expect(screen.getByRole("listbox", { name: "语种" })).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("listbox", { name: "语种" })).toBeNull();
    const ratioLabel = screen.getByLabelText("占簇比例").closest("label");
    expect(ratioLabel).toHaveTextContent("空挂比例 ≥");
    const percentLabel = within(ratioLabel as HTMLElement).getByText("%");
    expect(percentLabel.parentElement).toHaveClass("flex");
  });

  it("orphan cleanup keeps confirmation for deleting glossary terms", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <OrphanCleanupView {...scope} />
      </QueryClientProvider>
    );

    expect(await screen.findByText("断路器分闸闭锁（旧）")).toBeInTheDocument();
    expect(screen.queryByText(/空挂判据/)).toBeNull();
    expect(screen.getByLabelText("词条")).toBeInTheDocument();
    expect(screen.getByLabelText("翻译")).toBeInTheDocument();
    expect(screen.getByLabelText("占簇比例")).toBeInTheDocument();
    expect(screen.getByLabelText("建议")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "保留" })).toBeNull();
    expect(screen.queryByRole("button", { name: "解除引用" })).toBeNull();
    expect(screen.getByRole("columnheader", { name: "操作" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "同簇证据" })).toBeNull();

    fireEvent.click(screen.getAllByRole("button", { name: "详情" })[0] as HTMLElement);
    expect(await screen.findByRole("dialog", { name: "空挂簇详情" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "聚合" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭空挂簇详情" }));

    const singletonTerm = await screen.findByText("孤词条（无相似）");
    const singletonRow = singletonTerm.closest("tr");
    if (!singletonRow) throw new Error("Expected the singleton orphan in a table row");
    fireEvent.click(within(singletonRow).getByRole("button", { name: "详情" }));
    const singletonDialog = await screen.findByRole("dialog", { name: "空挂簇详情" });
    expect(singletonDialog).toHaveTextContent("空挂簇详情（1 条 · 空挂 1 条）");
    expect(singletonDialog).toHaveTextContent("语种：英文");
    expect(singletonDialog).not.toHaveTextContent("english");
    expect(within(singletonDialog).getByText("孤词条（无相似）")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭空挂簇详情" }));

    fireEvent.click(screen.getAllByRole("button", { name: "删除" })[0] as HTMLElement);
    expect(await screen.findByRole("dialog", { name: "确认删除空挂术语" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }));
    expect(
      await screen.findByText("已删除空挂术语（术语库侧，未改动词条管理）")
    ).toBeInTheDocument();
  });
});
