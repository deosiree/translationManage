import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { getDashboardPort } from "@/modules/dashboard/adapters";

function renderAt(path = "/dashboard") {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  return {
    router,
    ...render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    ),
  };
}
async function ready() {
  await screen.findByRole("heading", { name: "翻译完整度" });
  await screen.findByLabelText("选择产品");
  await screen.findByRole("heading", { name: "翻译完整度" });
}
describe("dashboard quality workspace", () => {
  afterEach(() => {
    act(() => cleanup());
    useAuthStore.getState().clearSession();
    queryClient.clear();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  it("uses the locked dashboard layout and three top selectors without a product tree or issue panel", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt();
    await ready();
    expect(screen.queryByLabelText("面包屑导航")).not.toBeInTheDocument();
    expect(screen.getByLabelText("选择产品")).toBeInTheDocument();
    expect(screen.getByLabelText("选择数据源")).toBeInTheDocument();
    expect(screen.getByLabelText("选择历史版本")).toHaveValue("git-latest");
    expect(screen.getByRole("button", { name: "收起概览" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /规则配置与模板/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /前往同步管理/ })).toBeInTheDocument();
    expect(screen.getByText("翻译可信度")).toBeInTheDocument();
    expect(screen.queryByText("产品状态树")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "翻译完整度" }).closest("section")).toHaveClass(
      "h-full",
      "flex"
    );
    // 首页问题明细表格整体移除
    expect(screen.queryByRole("tablist", { name: "详情页签" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "问题详情" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "审核详情" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "规则" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "词条" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "审核状态" })).not.toBeInTheDocument();
    expect(screen.queryByText("词条 / 问题")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "词条" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "导出" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "去词条管理修复" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "清空已选" })).not.toBeInTheDocument();
  });
  it("switches products, source defaults and URL versions; DB history excludes Git latest", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderAt();
    await ready();
    fireEvent.change(screen.getByLabelText("选择产品"), { target: { value: "prod-mon-cn-1120" } });
    await waitFor(() => expect(router.state.location.search.product).toBe("prod-mon-cn-1120"));
    expect(router.state.location.search.version).toBe("git-latest");
    await waitFor(() => expect(screen.getByLabelText("选择产品")).toHaveValue("prod-mon-cn-1120"));
    await waitFor(() => expect(screen.getByRole("button", { name: "DB 端" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "DB 端" }));
    await waitFor(() => expect(router.state.location.search.version).toBe("db-unpushed"));
    const dbSelect = await screen.findByLabelText("选择历史版本");
    expect(within(dbSelect).queryByText(/a94f2c1/)).not.toBeInTheDocument();
    expect(within(dbSelect).getByRole("option", { name: /未推送提交/ })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "审核状态" })).toBeInTheDocument();
  });
  it("shows positive rates and translated/total details on the completeness card", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt("/dashboard?product=prod-develop&source=db");
    await ready();
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "db",
    });
    const card = screen.getByRole("heading", { name: "翻译完整度" }).closest("section");
    if (!card) throw new Error("Expected the completeness card");
    const current = snapshot.completeness.internal_zh;
    const translated = current.totalEntries - snapshot.missingTranslationEntries;
    expect(snapshot.missingTranslationEntries).toBe(17);
    // 卡片头部大号正向百分比 + 「翻译 X / 总数」
    expect(
      within(card).getByText(`${current.overallRate.toFixed(1)}%`, { selector: "strong" })
    ).toBeInTheDocument();
    expect(
      within(card).getByText(`翻译 ${translated} / ${current.totalEntries}`)
    ).toBeInTheDocument();
    // 总体 + 各语种每行都是正向百分比 + 悬浮「翻译 / 总数」
    const bars = within(card).getAllByRole("progressbar");
    expect(bars).toHaveLength(current.languages.length + 1);
    for (const bar of bars) {
      const title = bar.closest("[title]")?.getAttribute("title") ?? "";
      expect(title).toMatch(/^翻译 \d+ \/ \d+$/);
      expect(bar.getAttribute("aria-label")).toContain(title);
      expect(bar.firstElementChild?.getAttribute("style")).toMatch(/width: [\d.]+%/);
    }
    // 不再出现旧的「待翻」负向文案
    expect(within(card).queryByText(/待翻/)).not.toBeInTheDocument();
    // 语种列表是独立滚动容器，语种增多时撑不高卡片
    const list = within(card).getAllByRole("progressbar")[1]?.closest("div.overflow-y-auto");
    expect(list).toBeTruthy();
    expect(list).toHaveClass("overflow-y-auto", "h-[4.75rem]");
  });
  it("keeps the review buckets aligned with the total entry count", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt("/dashboard?product=prod-develop&source=db");
    await ready();
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "db",
    });
    const card = screen.getByRole("heading", { name: "审核状态" }).closest("section");
    if (!card) throw new Error("Expected the review status card");
    const buckets = snapshot.reviewSummary?.buckets ?? [];
    const total = snapshot.product.entryCount;
    expect(buckets.reduce((sum, item) => sum + item.count, 0)).toBe(total);
    const approved = buckets.find((item) => item.statusId === "approved")?.count ?? 0;
    // 头部大号通过率 + 「通过 X / 总数」
    expect(
      within(card).getByText(`${((approved * 100) / total).toFixed(1)}%`, { selector: "strong" })
    ).toBeInTheDocument();
    expect(within(card).getByText(`通过 ${approved} / ${total}`)).toBeInTheDocument();
    // 三桶各自显示正向百分比
    for (const bucket of buckets) {
      const cell = within(card).getByTitle(new RegExp(`^${bucket.label}：${bucket.count} / `));
      expect(cell).toHaveTextContent(String(bucket.count));
      expect(cell).toHaveTextContent(`${((bucket.count * 100) / total).toFixed(1)}%`);
    }
    // 旧的「总词条 / 通过率」副标题已移除
    expect(within(card).queryByText(/总词条|通过率/)).not.toBeInTheDocument();
    // 顺序固定为 待审核 → 审核不通过 → 审核通过：卡片、百分比、底部小字都一致
    const grid = within(card).getByTitle(/^待审核：/).parentElement;
    if (!grid) throw new Error("Expected the review bucket grid");
    const cells = Array.from(grid.children).map((cell) => cell.textContent ?? "");
    expect(cells[0]).toContain("待审核");
    expect(cells[1]).toContain("审核不通过");
    expect(cells[2]).toContain("审核通过");
    const legend = within(card).getByText(/待审核 \d/).parentElement;
    if (!legend) throw new Error("Expected the review legend");
    expect(Array.from(legend.children).map((item) => item.textContent ?? "")).toEqual([
      expect.stringMatching(/^待审核 /),
      expect.stringMatching(/^审核不通过 /),
      expect.stringMatching(/^审核通过 /),
    ]);
    // 分段条也按同一顺序排列
    const stack = within(card).getAllByTitle(/^待审核 \d+$/)[0]?.parentElement;
    if (!stack) throw new Error("Expected the review stack bar");
    expect(Array.from(stack.children).map((item) => item.getAttribute("title"))).toEqual([
      expect.stringMatching(/^待审核 /),
      expect.stringMatching(/^审核不通过 /),
      expect.stringMatching(/^审核通过 /),
    ]);
  });
  it("uses deduplicated group totals on the credibility card", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt("/dashboard?product=prod-develop&source=db");
    await ready();
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "db",
    });
    const card = screen.getByRole("heading", { name: "翻译可信度" }).closest("section");
    if (!card) throw new Error("Expected the credibility card");
    expect(snapshot.credibility.blockingTotal).toBe(50);
    expect(snapshot.credibility.reportOnlyTotal).toBe(34);
    // 分组头用去重词条口径（50 / 34），不是按规则桶求和（51 / 35）
    expect(within(card).getByText("阻断项").textContent).toContain("阻断项");
    expect(within(card).getByText("阻断项").parentElement?.textContent).toContain("50");
    expect(within(card).getByText("仅报告项").parentElement?.textContent).toContain("34");
    expect(within(card).getByText("阻断项").parentElement?.textContent).not.toContain("51");
  });
  it("shows review rows with multi-language gaps, and approves carry none", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "db",
    });
    const multi = snapshot.reviewDetails.filter((row) => (row.missingLanguages?.length ?? 0) > 1);
    expect(multi).toHaveLength(143);
    const approved = snapshot.reviewDetails.filter((row) => row.reviewStatusId === "approved");
    expect(approved).toHaveLength(286);
    expect(approved.every((row) => (row.missingLanguages?.length ?? 0) === 0)).toBe(true);
    expect(approved.every((row) => row.reason === "已完成审核")).toBe(true);
    // 审核详情默认勾选待审核 + 审核不通过 = 715
    const defaultRows = snapshot.reviewDetails.filter((row) => row.reviewStatusId !== "approved");
    expect(defaultRows).toHaveLength(715);
  });
  it("shows Git-side completeness and credibility values", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt("/dashboard?product=prod-develop&source=git");
    await ready();
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "git",
    });
    expect(snapshot.missingTranslationEntries).toBe(18);
    expect(snapshot.completeness.internal_zh.missingEntries).toBe(18);
    expect(snapshot.completeness.internal_zh.overallRate).toBe(98.2);
    expect(snapshot.credibility.flaggedTotal).toBe(90);
    expect(snapshot.credibility.blockingTotal).toBe(58);
    expect(snapshot.credibility.reportOnlyTotal).toBe(39);
    const completenessCard = screen.getByRole("heading", { name: "翻译完整度" }).closest("section");
    if (!completenessCard) throw new Error("Expected the completeness card");
    expect(within(completenessCard).getByText("98.2%", { selector: "strong" })).toBeInTheDocument();
    expect(within(completenessCard).getByText("翻译 983 / 1001")).toBeInTheDocument();
    const credibilityCard = screen.getByRole("heading", { name: "翻译可信度" }).closest("section");
    if (!credibilityCard) throw new Error("Expected the credibility card");
    expect(within(credibilityCard).getByText("91.0%", { selector: "strong" })).toBeInTheDocument();
    expect(within(credibilityCard).getByText("可信 911 / 1001")).toBeInTheDocument();
    // Git 端没有审核状态卡片
    expect(screen.queryByRole("heading", { name: "审核状态" })).not.toBeInTheDocument();
  });
  it("shows positive credibility rates without the removed subtitle", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt("/dashboard?product=prod-develop&source=db");
    await ready();
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "db",
    });
    const card = screen.getByRole("heading", { name: "翻译可信度" }).closest("section");
    if (!card) throw new Error("Expected the credibility card");
    const total = snapshot.product.entryCount;
    const flagged = snapshot.credibility.flaggedTotal;
    const trusted = total - flagged;
    expect(
      within(card).getByText(`${((trusted * 100) / total).toFixed(1)}%`, { selector: "strong" })
    ).toBeInTheDocument();
    expect(within(card).getByText(`可信 ${trusted} / ${total}`)).toBeInTheDocument();
    for (const bucket of snapshot.credibility.buckets) {
      const row = within(card).getByTitle(new RegExp(`^${bucket.description}：${bucket.count} / `));
      expect(row).toHaveTextContent(`${((bucket.count * 100) / total).toFixed(1)}%`);
    }
    expect(within(card).queryByText(/命中问题词条占全部词条比例/)).not.toBeInTheDocument();
    expect(within(card).queryByText(/74 项/)).not.toBeInTheDocument();
  });
  it("blocks pending sync rows and keeps the empty cloud product available", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderAt();
    await ready();
    fireEvent.change(screen.getByLabelText("选择产品"), { target: { value: "prod-cloud" } });
    await waitFor(() => expect(router.state.location.search.product).toBe("prod-cloud"));
    expect(await screen.findByText("产品「云平台」暂无词条", { exact: true })).toBeInTheDocument();
  });
  it("keeps issue counts and review buckets consistent with snapshot rows", async () => {
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "db",
    });
    expect(snapshot.issues.length).toBeGreaterThanOrEqual(90);
    // 不变量：没翻译 + 不可信 = 问题词条总数（两个维度词条集合互斥且无遗漏）
    const keyOf = (row: (typeof snapshot.issues)[number]) =>
      row.entryId ?? `${row.productId}::${row.fileName}::${row.sourceText}`;
    const compEntries = new Set(
      snapshot.issues.filter((row) => row.dimension === "completeness").map(keyOf)
    );
    const credEntries = new Set(
      snapshot.issues.filter((row) => row.dimension === "credibility").map(keyOf)
    );
    expect([...compEntries].filter((id) => credEntries.has(id))).toHaveLength(0);
    expect(new Set(snapshot.issues.map(keyOf)).size).toBe(compEntries.size + credEntries.size);
    expect(credEntries.size).toBe(snapshot.credibility.flaggedTotal);
    expect(snapshot.issues.every((row) => row.dimension !== "review")).toBe(true);
    expect(
      new Set(snapshot.issues.flatMap((row) => (row.entryId ? [row.entryId] : []))).size
    ).toBeGreaterThan(60);
    const issueRowsByEntry = new Map<string, (typeof snapshot.issues)[number][]>();
    for (const row of snapshot.issues) {
      if (!row.entryId) continue;
      const matching = issueRowsByEntry.get(row.entryId) ?? [];
      matching.push(row);
      issueRowsByEntry.set(row.entryId, matching);
    }
    const duplicateEntryGroups = Array.from(issueRowsByEntry.values()).filter(
      (rows) => new Set(rows.map((row) => row.issueId)).size > 1
    );
    expect(duplicateEntryGroups.length).toBeGreaterThan(1);
    expect(
      duplicateEntryGroups.some((rows) => new Set(rows.map((row) => row.ruleLabel)).size > 1)
    ).toBe(true);
    const reviewBuckets = snapshot.reviewSummary?.buckets ?? [];
    expect(snapshot.reviewSummary?.total).toBe(snapshot.product.entryCount);
    expect(reviewBuckets.reduce((sum, item) => sum + item.count, 0)).toBe(
      snapshot.product.entryCount
    );
    for (const bucket of reviewBuckets) {
      expect(bucket.count).toBeGreaterThan(0);
      // 审核详情是独立表，逐词条落桶，与审核桶合计一致
      const bucketRows = snapshot.reviewDetails.filter(
        (row) => row.dimension === "review" && row.reviewStatusId === bucket.statusId
      );
      expect(bucketRows.length).toBe(bucket.count);
    }
    const git = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "git",
    });
    const olderGit = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "git",
      rangeId: "hist-v24",
    });
    expect(git.reviewSummary).toBeUndefined();
    expect(git.issues.filter((row) => row.syncState === "pending_sync")).toHaveLength(8);
    expect(git.completeness.internal_zh.overallRate).not.toBe(
      olderGit.completeness.internal_zh.overallRate
    );
    expect(git.completeness.internal_zh.languages[0]?.completionRate).not.toBe(
      olderGit.completeness.internal_zh.languages[0]?.completionRate
    );
  });
});
