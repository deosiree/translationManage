import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { getDashboardPort } from "@/modules/dashboard/adapters";
import { resolveEntriesJumpSearch } from "@/shared/contracts/dashboardJump";
import { useBreadcrumbStore } from "@/shared/layout/breadcrumbStore";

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
  await screen.findByRole("tab", { name: "问题详情" });
}
describe("dashboard quality workspace", () => {
  afterEach(() => {
    act(() => cleanup());
    useAuthStore.getState().clearSession();
    useBreadcrumbStore.getState().setSubLabel(null);
    queryClient.clear();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  it("uses the locked dashboard layout and three top selectors without a product tree", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt();
    await ready();
    expect(screen.getByLabelText("选择产品")).toBeInTheDocument();
    expect(screen.getByLabelText("选择数据源")).toBeInTheDocument();
    expect(screen.getByLabelText("选择历史版本")).toHaveValue("git-latest");
    expect(screen.getByRole("button", { name: "检查维度" })).toHaveTextContent("全部（2项）");
    expect(screen.getByRole("tab", { name: "问题详情" })).toHaveAttribute("aria-selected", "true");
    // Git 端没有审核状态数据：审核详情页签保留渲染但置灰禁用
    expect(screen.getByRole("tab", { name: "审核详情" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "审核详情" })).toBeDisabled();
    expect(screen.getByText("翻译可信度")).toBeInTheDocument();
    expect(screen.queryByText("产品状态树")).not.toBeInTheDocument();
    expect(screen.queryByText(/Git 交付态|DB 编辑态|Eval #1|点击规则项/)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "翻译完整度" }).closest("section")).toHaveClass(
      "h-full",
      "flex"
    );
    expect(screen.queryByRole("columnheader", { name: "审核状态" })).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "规则" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "词条" })).toBeInTheDocument();
    expect(screen.getByText("模块", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("词条 / 问题")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "词条" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "清空已选" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "导出" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "去词条管理修复" })).toBeDisabled();
    expect(screen.getByText(/第 1 \/ \d+ 页/)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "20 条/页" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "上一页" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "下一页" })).toBeEnabled();
    expect(screen.queryByText("全选当前筛选全部可跳项")).not.toBeInTheDocument();
  });
  it("ignores legacy preferences and shows per-tab filters and columns", async () => {
    await useAuthStore.getState().quickLogin("admin");
    window.localStorage.setItem("tm_dashboard_filter_prefs_v2", JSON.stringify(["source", "tag"]));
    window.localStorage.setItem("tm_dashboard_col_prefs_v2", JSON.stringify(["format", "rule"]));
    renderAt("/dashboard?product=prod-develop&source=db");
    await ready();
    // 问题详情：有检查维度/规则/缺项语言，无审核状态
    for (const label of ["检查维度", "语种", "规则", "缺项语言"])
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "审核状态" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "缺项语言" })).toHaveTextContent("不限");
    expect(screen.getByRole("columnheader", { name: "规则" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "语种" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "审核状态" })).not.toBeInTheDocument();
    // 审核详情：有审核状态与缺项语种，无检查维度/规则/问题原因
    fireEvent.click(screen.getByRole("tab", { name: "审核详情" }));
    expect(screen.getByRole("button", { name: "审核状态" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "缺项语种" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "检查维度" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "规则" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "缺项语言" })).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "审核状态" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "规则" })).not.toBeInTheDocument();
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
    fireEvent.click(screen.getByRole("tab", { name: "审核详情" }));
    expect(screen.getByRole("columnheader", { name: "审核状态" })).toBeInTheDocument();
    expect(screen.getAllByText("待审核").length).toBeGreaterThan(0);
  });
  it("filters dimensions and languages and updates module totals", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "检查维度" }));
    const dimensionMenu = screen.getByLabelText("搜索检查维度").parentElement;
    expect(dimensionMenu).toBeTruthy();
    fireEvent.click(within(dimensionMenu as HTMLElement).getByLabelText("全选检查维度"));
    expect(within(dimensionMenu as HTMLElement).getByLabelText("全选检查维度")).not.toBeChecked();
    fireEvent.click(within(dimensionMenu as HTMLElement).getByLabelText("全选检查维度"));
    fireEvent.click(screen.getByRole("button", { name: "语种" }));
    fireEvent.change(screen.getByLabelText("搜索语种"), { target: { value: "俄" } });
    expect(screen.getByText("俄文", { selector: "label" })).toBeInTheDocument();
    expect(screen.queryByText("英文", { selector: "label" })).not.toBeInTheDocument();
    fireEvent.click(
      within(screen.getByLabelText("搜索语种").parentElement as HTMLElement).getByLabelText(
        "全选语种"
      )
    );
    expect(screen.getByRole("tab", { name: "问题详情" })).toHaveAttribute("aria-selected", "true");
  });
  it("searches and multi-selects rule and DB review values with real select-all state", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt("/dashboard?source=db");
    await ready();
    expect(screen.getByRole("button", { name: "检查维度" })).toHaveTextContent("全部（2项）");
    fireEvent.click(screen.getByRole("button", { name: "规则" }));
    fireEvent.change(screen.getByLabelText("搜索规则"), { target: { value: "占位符" } });
    expect(screen.getByText("占位符不一致", { selector: "label" })).toBeInTheDocument();
    expect(screen.queryByText("实体消歧", { selector: "label" })).not.toBeInTheDocument();
    // 审核状态筛选只在审核详情页签
    fireEvent.click(screen.getByRole("tab", { name: "审核详情" }));
    fireEvent.click(screen.getByRole("button", { name: "审核状态" }));
    fireEvent.change(screen.getByLabelText("搜索审核状态"), { target: { value: "通过" } });
    const statusMenu = screen.getByLabelText("搜索审核状态").parentElement;
    expect(
      within(statusMenu as HTMLElement).getByText("审核通过", { selector: "label" })
    ).toBeInTheDocument();
    const all = within(statusMenu as HTMLElement).getByLabelText("全选审核状态");
    // 默认只勾「待审核 + 审核不通过」，搜索「通过」后可见项只有审核通过 → 未全选
    expect(all).not.toBeChecked();
    fireEvent.click(all);
    expect(all).toBeChecked();
    fireEvent.click(all);
    expect(all).not.toBeChecked();
    expect(screen.getByRole("columnheader", { name: "审核状态" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "规则" })).not.toBeInTheDocument();
  });
  it("shows optional filter conditions and persists column display choices", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "展示条件" }));
    expect(screen.getByText("问题原因", { selector: "label" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("问题原因", { selector: "label" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "展示条件" }));
    fireEvent.mouseDown(screen.getByRole("heading", { name: "翻译完整度" }));
    expect(screen.queryByText("问题原因", { selector: "label" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "展示条件" }));
    fireEvent.click(screen.getByLabelText("comment", { selector: "input[type=checkbox]" }));
    fireEvent.click(screen.getByLabelText("全部定位", { selector: "input[type=checkbox]" }));
    expect(screen.getByRole("textbox", { name: "comment" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "全部定位" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "展示条件" }));
    fireEvent.click(screen.getByRole("button", { name: "列设置" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("checkbox", { name: "comment" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "列设置" }));
    fireEvent.mouseDown(screen.getByRole("heading", { name: "翻译完整度" }));
    expect(screen.queryByRole("checkbox", { name: "comment" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "列设置" }));
    const reopenedCommentColumn = screen.getByRole("checkbox", { name: "comment" });
    fireEvent.click(reopenedCommentColumn);
    expect(window.localStorage.getItem("tm_dashboard_col_prefs_v5_issue")).toContain("comment");
    expect(window.localStorage.getItem("tm_dashboard_filter_prefs_v5_issue")).toContain("comment");
    fireEvent.change(screen.getByRole("textbox", { name: "comment" }), {
      target: { value: "告警" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "全部定位" }), {
      target: { value: "missing-location" },
    });
    expect(screen.getByRole("tablist", { name: "详情页签" }).closest("header")).toHaveTextContent(
      "0 词条 / 0 问题"
    );
  });
  it("filters missing languages and reasons and keeps the language column visible", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt();
    await ready();
    expect(screen.getByRole("columnheader", { name: "语种" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "缺项语言" }));
    const missingMenu = screen.getByLabelText("搜索缺项语言").parentElement;
    if (!missingMenu) throw new Error("Missing-language options are unavailable");
    fireEvent.click(within(missingMenu).getByText("英文", { selector: "label" }));
    const filteredRows = screen.getAllByRole("row").slice(1);
    expect(filteredRows.length).toBeGreaterThan(0);
    for (const row of filteredRows) {
      expect(within(row).getByText("完整性")).toBeInTheDocument();
      expect(within(row).getAllByText("英文").length).toBeGreaterThan(0);
    }
    fireEvent.click(screen.getByRole("button", { name: "清空缺项语言" }));
    expect(screen.getAllByRole("row").length).toBeGreaterThan(filteredRows.length);
    fireEvent.click(screen.getByRole("button", { name: "展示条件" }));
    fireEvent.click(screen.getByLabelText("问题原因", { selector: "input[type=checkbox]" }));
    fireEvent.change(screen.getByRole("textbox", { name: "问题原因" }), {
      target: { value: "no-matching-reason" },
    });
    expect(screen.getByRole("tablist", { name: "详情页签" }).closest("header")).toHaveTextContent(
      "0 词条 / 0 问题"
    );
  });
  it("paginates rows, gates historical jumps, and keeps CSV enabled", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt();
    await ready();
    expect(screen.getAllByRole("row")).toHaveLength(21);
    fireEvent.click(screen.getByRole("button", { name: "下一页" }));
    expect(screen.getByText(/第 2 \/ \d+ 页/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("选择历史版本"), { target: { value: "hist-v25" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("历史版本仅支持导出");
    expect(screen.getByRole("button", { name: "去词条管理修复" })).toBeDisabled();
    const historicalRow = screen.getAllByRole("checkbox", { name: /选择问题词条/ })[0];
    if (!historicalRow) throw new Error("Expected a historical issue row");
    fireEvent.click(historicalRow);
    expect(screen.getByRole("button", { name: "导出" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "去词条管理修复" })).toBeDisabled();
  });
  it("deduplicates selected issue rows by entry ID and reports CSV export", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt();
    await ready();
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "git",
    });
    const groups = new Map<string, (typeof snapshot.issues)[number][]>();
    for (const row of snapshot.issues) {
      if (!row.entryId) continue;
      groups.set(row.entryId, [...(groups.get(row.entryId) ?? []), row]);
    }
    const sourceText = Array.from(groups.values()).find((rows) => rows.length > 1)?.[0]?.sourceText;
    if (!sourceText) throw new Error("Expected a duplicated entry in dashboard issues");
    fireEvent.change(screen.getByRole("textbox", { name: "词条" }), {
      target: { value: sourceText },
    });
    fireEvent.click(screen.getByLabelText("精确匹配"));
    const checks = await screen.findAllByRole("checkbox", {
      name: `选择问题词条 ${sourceText}`,
    });
    const firstCheck = checks[0];
    const secondCheck = checks[1];
    if (!firstCheck || !secondCheck)
      throw new Error("Expected two issue rows for a duplicated entry");
    fireEvent.click(firstCheck);
    expect(screen.getByRole("button", { name: "清空已选" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "全选当前筛选的全部问题" })).toHaveProperty(
      "indeterminate",
      true
    );
    fireEvent.click(secondCheck);
    expect(screen.getByText("已选 1 词条 / 2 问题")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "导出" }));
    expect(screen.getByRole("status")).toHaveTextContent("已导出 1 词条（2 问题）到");
    fireEvent.click(screen.getByRole("button", { name: "清空已选" }));
    expect(screen.getByRole("button", { name: "导出" })).toBeDisabled();
    expect(screen.queryByText(/已选 \d+ 词条 \/ \d+ 问题/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭导出提示" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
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
  it("keeps selection per tab and only clears the current tab", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt("/dashboard?product=prod-develop&source=db");
    await ready();
    // 问题详情勾 1 条
    fireEvent.click(screen.getAllByRole("checkbox", { name: /选择问题词条/ })[0] as HTMLElement);
    expect(screen.getByText(/已选 1 词条/)).toBeInTheDocument();
    // 切审核详情：不显示问题详情的已选；勾 1 条并清空
    fireEvent.click(screen.getByRole("tab", { name: "审核详情" }));
    expect(screen.queryByText(/已选 1 词条/)).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("checkbox", { name: /选择问题词条/ })[0] as HTMLElement);
    expect(screen.getByText(/已选 1 词条/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "清空已选" }));
    expect(screen.queryByText(/已选 \d+ 词条/)).not.toBeInTheDocument();
    // 切回问题详情：原选中仍保留
    fireEvent.click(screen.getByRole("tab", { name: "问题详情" }));
    expect(screen.getByText(/已选 1 词条/)).toBeInTheDocument();
  });
  it("removes the scope filter from the review tab", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt("/dashboard?product=prod-develop&source=db");
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "展示条件" }));
    expect(screen.getByText("词条范围", { selector: "label" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByRole("tab", { name: "审核详情" }));
    fireEvent.click(screen.getByRole("button", { name: "展示条件" }));
    expect(screen.queryByText("词条范围", { selector: "label" })).not.toBeInTheDocument();
  });
  it("shows the review-tab export message without the problem count", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt("/dashboard?product=prod-develop&source=db");
    await ready();
    fireEvent.click(screen.getByRole("tab", { name: "审核详情" }));
    fireEvent.click(screen.getAllByRole("checkbox", { name: /选择问题词条/ })[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "导出" }));
    expect(screen.getByRole("status")).toHaveTextContent(/^已导出 1 词条到 /);
    expect(screen.getByRole("status")).not.toHaveTextContent("问题");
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
  it("accumulates selection across modules instead of scoping it to the current module", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt();
    await ready();
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "git",
    });
    const firstModule = snapshot.issues[0]?.moduleName ?? "";
    const aside = screen.getByText("词条 / 问题").closest("aside");
    if (!aside) throw new Error("Expected the module sidebar");
    const moduleButtons = within(aside).getAllByRole("button");
    const otherModuleButton = moduleButtons.find(
      (button) =>
        button.textContent !== null &&
        !button.textContent.startsWith("全部模块") &&
        !button.textContent.startsWith(firstModule)
    );
    if (!otherModuleButton) throw new Error("Expected a module other than the first row module");
    const otherModuleName =
      otherModuleButton.textContent?.replace(/\d+ 词条(?: \/ \d+ 问题)?$/, "") ?? "";

    const firstRowCheckbox = screen.getAllByRole("checkbox", { name: /选择问题词条/ })[0];
    if (!firstRowCheckbox) throw new Error("Expected an issue row checkbox");
    fireEvent.click(firstRowCheckbox);
    expect(screen.getByText(/已选 1 词条 \/ 1 问题/)).toBeInTheDocument();

    fireEvent.click(otherModuleButton);
    // 切换模块后全局已选不丢，只额外提示当前视图命中数
    expect(screen.getByText(/已选 1 词条 \/ 1 问题/)).toBeInTheDocument();
    expect(screen.getByText(/当前视图 0/)).toBeInTheDocument();
    const moduleRowCheckbox = screen.getAllByRole("checkbox", { name: /选择问题词条/ })[0];
    if (!moduleRowCheckbox) throw new Error("Expected a row in the other module");
    fireEvent.click(moduleRowCheckbox);
    expect(screen.getByText(/已选 2 词条 \/ 2 问题/)).toBeInTheDocument();
    expect(screen.getByText(/当前视图 1/)).toBeInTheDocument();
    const pillTitle = screen.getByTitle(/跨模块已选：/);
    expect(pillTitle.getAttribute("title")).toContain(firstModule);
    expect(pillTitle.getAttribute("title")).toContain(otherModuleName.trim());

    const allModulesButton = moduleButtons[0];
    if (!allModulesButton) throw new Error("Expected the all-modules button");
    fireEvent.click(allModulesButton);
    expect(screen.getByText(/已选 2 词条 \/ 2 问题/)).toBeInTheDocument();
    expect(screen.queryByText(/当前视图/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "清空已选" }));
    expect(screen.queryByText(/已选 \d+ 词条 \/ \d+ 问题/)).not.toBeInTheDocument();
  });
  it("allows selecting pending sync rows for export while disabling entry navigation", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt();
    await ready();
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "git",
    });
    const pending = snapshot.issues.find((row) => row.syncState === "pending_sync");
    if (!pending) throw new Error("Expected a pending sync issue");
    fireEvent.change(screen.getByLabelText("DB 同步状态"), {
      target: { value: "pending_sync" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "词条" }), {
      target: { value: pending.sourceText },
    });
    fireEvent.click(screen.getByLabelText("精确匹配"));
    const pendingCheckbox = (
      await screen.findAllByRole("checkbox", {
        name: `选择问题词条 ${pending.sourceText}`,
      })
    )[0];
    if (!pendingCheckbox) throw new Error("Expected a pending sync issue checkbox");
    expect(pendingCheckbox).toBeEnabled();
    fireEvent.click(pendingCheckbox);
    expect(screen.getByRole("button", { name: "导出" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "去词条管理修复" })).toBeDisabled();
    expect(screen.getByText("所选均为待同步项，请先去同步管理")).toBeInTheDocument();
  });
  it("skips pending rows when navigating a mixed selection", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderAt();
    await ready();
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "git",
    });
    const pending = snapshot.issues.find((row) => row.syncState === "pending_sync");
    const synced = snapshot.issues.find(
      (row) => row.syncState === "synced" && row.entryId && row.sourceText !== pending?.sourceText
    );
    if (!pending || !synced?.entryId) throw new Error("Expected pending and synced issue rows");

    const syncFilter = screen.getByLabelText("DB 同步状态");
    const sourceFilter = screen.getByRole("textbox", { name: "词条" });
    fireEvent.change(syncFilter, { target: { value: "pending_sync" } });
    fireEvent.change(sourceFilter, { target: { value: pending.sourceText } });
    fireEvent.click(screen.getByLabelText("精确匹配"));
    const pendingCheckbox = (
      await screen.findAllByRole("checkbox", {
        name: `选择问题词条 ${pending.sourceText}`,
      })
    )[0];
    if (!pendingCheckbox) throw new Error("Expected a pending issue checkbox");
    fireEvent.click(pendingCheckbox);

    fireEvent.change(syncFilter, { target: { value: "synced" } });
    fireEvent.change(sourceFilter, { target: { value: synced.sourceText } });
    const syncedCheckbox = (
      await screen.findAllByRole("checkbox", {
        name: `选择问题词条 ${synced.sourceText}`,
      })
    )[0];
    if (!syncedCheckbox) throw new Error("Expected a synced issue checkbox");
    fireEvent.click(syncedCheckbox);
    fireEvent.change(syncFilter, { target: { value: "" } });
    fireEvent.change(sourceFilter, { target: { value: "" } });
    fireEvent.click(screen.getByLabelText("精确匹配"));
    expect(screen.getByText("已选 2 词条 / 2 问题")).toBeInTheDocument();
    expect(screen.getByText("含 1 条待同步，跳转将自动跳过")).toBeInTheDocument();
    const jump = screen.getByRole("button", { name: "去词条管理修复" });
    expect(jump).toBeEnabled();
    fireEvent.click(jump);
    await waitFor(() => expect(router.state.location.pathname).toBe("/entries"));
    expect(resolveEntriesJumpSearch(router.state.location.search).entryIds).toEqual([
      synced.entryId,
    ]);
  });
  it("selects more than 50 unique real entry IDs through a selection reference", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderAt();
    await ready();
    fireEvent.click(screen.getByRole("checkbox", { name: "全选当前筛选的全部问题" }));
    const jump = screen.getByRole("button", { name: "去词条管理修复" });
    const selectedCount = Number(
      screen.getByText(/已选 \d+ 词条 \/ \d+ 问题/).textContent?.match(/已选 (\d+) 词条/)?.[1] ?? 0
    );
    expect(selectedCount).toBeGreaterThan(50);
    fireEvent.click(jump);
    await waitFor(() => expect(router.state.location.pathname).toBe("/entries"));
    expect(router.state.location.search.selectionRef).toMatch(/^tm_dashboard_jump_/);
    expect(router.state.location.search.selectedIds).toBeUndefined();
  });
  it("blocks pending sync rows and keeps the empty cloud product available", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderAt();
    await ready();
    expect(screen.getAllByText("待同步").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: /去同步管理/ }).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText("选择产品"), { target: { value: "prod-cloud" } });
    await waitFor(() => expect(router.state.location.search.product).toBe("prod-cloud"));
    expect(await screen.findByText("产品「云平台」暂无词条", { exact: true })).toBeInTheDocument();
  });
  it("switches between problem and review tabs with independent filters and per-tab columns", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt("/dashboard?product=prod-develop&source=db");
    await ready();
    const headerCount = () =>
      screen
        .getByRole("tablist", { name: "详情页签" })
        .closest("header")
        ?.querySelector(".tabular-nums")?.textContent ?? "";
    // 问题详情：词条 + 问题
    expect(headerCount()).toMatch(/\d+ 词条 \/ \d+ 问题/);
    expect(screen.getByRole("columnheader", { name: "检查维度" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "审核状态" })).not.toBeInTheDocument();
    // 审核详情：只有词条数，无问题数
    fireEvent.click(screen.getByRole("tab", { name: "审核详情" }));
    expect(headerCount()).toMatch(/^\d+ 词条$/);
    expect(headerCount()).not.toContain("问题");
    expect(screen.getByRole("columnheader", { name: "审核状态" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "检查维度" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "审核状态" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "检查维度" })).not.toBeInTheDocument();
    // 审核详情默认只勾「待审核 + 审核不通过」
    expect(headerCount()).toMatch(/^715 词条$/);
    fireEvent.click(screen.getByRole("button", { name: "审核状态" }));
    const menu = screen.getByLabelText("搜索审核状态").parentElement as HTMLElement;
    expect(within(menu).getByText("审核通过", { selector: "label" })).toBeInTheDocument();
    // 只看「审核不通过」
    fireEvent.click(within(menu).getByText("待审核", { selector: "label" }));
    expect(headerCount()).toMatch(/^143 词条$/);
    // 补回默认两项
    fireEvent.click(within(menu).getByText("待审核", { selector: "label" }));
    fireEvent.click(within(menu).getByText("审核通过", { selector: "label" }));
    fireEvent.click(within(menu).getByText("审核通过", { selector: "label" }));
    // 切回问题详情，条件互不串
    fireEvent.click(screen.getByRole("tab", { name: "问题详情" }));
    expect(screen.getByRole("button", { name: "检查维度" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "审核状态" })).not.toBeInTheDocument();
    expect(headerCount()).toMatch(/\d+ 词条 \/ \d+ 问题/);
    // 问题详情只选「完整性」时不显示问题数
    fireEvent.click(screen.getByRole("button", { name: "检查维度" }));
    const dimMenu = screen.getByLabelText("搜索检查维度").parentElement as HTMLElement;
    fireEvent.click(within(dimMenu).getByText("可信度", { selector: "label" }));
    expect(headerCount()).toMatch(/^\d+ 词条$/);
    expect(headerCount()).not.toContain("问题");
    expect(screen.queryByText("词条 / 问题")).not.toBeInTheDocument();
    const asideHeader = screen.getByText("模块", { selector: "span" }).parentElement;
    expect(asideHeader?.textContent).toContain("词条");
    // 列设置按页签独立保存
    fireEvent.click(screen.getByRole("button", { name: "列设置" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "comment" }));
    expect(window.localStorage.getItem("tm_dashboard_col_prefs_v5_issue")).toContain("comment");
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByRole("tab", { name: "审核详情" }));
    fireEvent.click(screen.getByRole("button", { name: "列设置" }));
    expect(screen.getByRole("checkbox", { name: "comment" })).not.toBeChecked();
  });
  it("filters review rows by missing languages with multi-select semantics", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt("/dashboard?product=prod-develop&source=db");
    await ready();
    fireEvent.click(screen.getByRole("tab", { name: "审核详情" }));
    fireEvent.click(screen.getByRole("button", { name: "缺项语种" }));
    const menu = screen.getByLabelText("搜索缺项语种").parentElement as HTMLElement;
    fireEvent.click(within(menu).getByText("英文", { selector: "label" }));
    fireEvent.click(within(menu).getByText("西文", { selector: "label" }));
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.length).toBeGreaterThan(0);
    const missingCell = (row: HTMLElement) => row.querySelectorAll("td")[5]?.textContent ?? "";
    for (const row of rows) {
      expect(missingCell(row)).toMatch(/英文|西文/);
    }
    // 单元格里的「英文、俄文」在筛英文时命中
    expect(rows.some((row) => missingCell(row).includes("、"))).toBe(true);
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
