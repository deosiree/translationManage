import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { getDashboardPort } from "@/modules/dashboard/adapters";
import { getEntriesPort } from "@/modules/entries/adapters";
import { useBreadcrumbStore } from "@/shared/layout/breadcrumbStore";

function renderAt(path = "/dashboard") {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return { router, ...view };
}

async function waitForDashboardReady() {
  await screen.findByText("版本概览");
  await waitFor(() =>
    expect(screen.getByLabelText("面包屑导航")).toHaveTextContent(/develop · Git 端/)
  );
}

function getEntryRows() {
  const body = screen.getByRole("table").querySelector("tbody");
  if (!body) throw new Error("entries table body is missing");
  return within(body);
}

describe("dashboard Git and DB quality views", () => {
  afterEach(() => {
    act(() => cleanup());
    useAuthStore.getState().clearSession();
    useBreadcrumbStore.getState().setSubLabel(null);
    queryClient.clear();
  });

  it("defaults to Git with read-only controls and no DB review card", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt();
    await waitForDashboardReady();
    expect(screen.getByText("Git 交付态")).toBeInTheDocument();
    expect(screen.getByLabelText("选择分支")).toBeInTheDocument();
    expect(screen.getByLabelText("选择历史断面")).toBeInTheDocument();
    expect(screen.getByText("产品状态树")).toBeInTheDocument();
    expect(screen.queryByText("DB 审核状态检查")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /编辑译文/ })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /白名单|审批豁免|放行.*Tag/ })
    ).not.toBeInTheDocument();
  });

  it("switches product, renders empty products, and updates completeness drilldown", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderAt();
    await waitForDashboardReady();
    fireEvent.click(screen.getByRole("button", { name: /mon-cn-1\.12\.0/ }));
    await waitFor(() => expect(router.state.location.search.product).toBe("prod-mon-cn-1120"));
    expect(
      await screen.findByText(
        (content, element) => element?.tagName === "STRONG" && content.includes("mon-cn-1.12.0")
      )
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByLabelText("面包屑导航")).toHaveTextContent(/mon-cn-1\.12\.0 · Git 端/)
    );

    fireEvent.click(screen.getByRole("button", { name: /云平台/ }));
    expect(await screen.findByText(/产品「云平台」暂无词条与翻译体检记录/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "前往同步管理绑定分支" })).toBeInTheDocument();
  });

  it("switches completeness scopes and drills modules and files", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt();
    await waitForDashboardReady();
    fireEvent.click(screen.getByRole("tab", { name: /其他词条/ }));
    expect(
      screen.getByText("统计第三方库与 Qt 英文源词条在中文及交付语种中的补齐度")
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /中文词条/ }));
    const moduleButton = screen.getByRole("button", { name: /主控告警/ });
    fireEvent.click(moduleButton);
    expect(await screen.findByText("Device disconnected确认")).toBeInTheDocument();
    const file = screen.getByRole("button", { name: /alarm_panel_en_US\.ts/ });
    fireEvent.click(file);
    expect(screen.getAllByText("en_US/ts/alarm_panel_en_US.ts").length).toBeGreaterThan(1);
  });

  it("filters DB review issues and completes the entries jump and exit flow", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderAt();
    const dashboard = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "db",
    });
    const expectedEntryIds = Array.from(
      new Set(
        dashboard.issues
          .filter(
            (issue) =>
              issue.reviewStatusId === "pending_review" &&
              issue.entryId !== null &&
              issue.syncState === "synced"
          )
          .map((issue) => issue.entryId as string)
      )
    );
    const expectedCount = expectedEntryIds.length;
    expect(expectedCount).toBeGreaterThan(0);
    await waitForDashboardReady();
    fireEvent.click(screen.getByRole("button", { name: "DB 端（日常治理）" }));
    expect(await screen.findByText("3. DB 审核状态检查")).toBeInTheDocument();
    expect(screen.queryByLabelText("选择分支")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /术语冲突/ }));
    expect(screen.getAllByText("术语冲突").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /术语冲突/ }));
    fireEvent.click(screen.getByRole("button", { name: /待人工审核/ }));
    await waitFor(() =>
      expect(screen.getAllByRole("checkbox", { name: /^选择问题词条 / })).toHaveLength(
        expectedCount
      )
    );
    expect(screen.getByText("DB 编辑态")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: /全选当前可跳转的问题词条/ }));
    fireEvent.click(screen.getByRole("button", { name: /一键跳转词条管理修复/ }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      `已从首页仪表盘带入 ${expectedCount} 条问题词条`
    );
    expect(router.state.location.pathname).toBe("/entries");
    await waitFor(() => expect(screen.getByLabelText("面包屑导航")).toHaveTextContent(/develop/));
    expect(router.state.location.search.onlySelected).toBe(true);
    expect(router.state.location.search.selectedIds).toHaveLength(expectedCount);
    expect(router.state.location.search.selectedIds).toEqual(expectedEntryIds);
    const banner = screen.getByRole("status");
    expect(
      within(banner).getByRole("button", { name: "退出仅看选中，恢复全部词条" })
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getAllByRole("checkbox", { name: /^选择词条 / })).toHaveLength(expectedCount)
    );
    expect(getEntryRows().getAllByRole("row")).toHaveLength(expectedCount);
    const selectedRows = getEntryRows()
      .getAllByRole("checkbox")
      .filter((checkbox) => checkbox.getAttribute("aria-label")?.startsWith("选择词条 "));
    expect(selectedRows).toHaveLength(expectedCount);
    for (const checkbox of selectedRows) expect(checkbox).toBeChecked();
    fireEvent.click(within(banner).getByRole("button", { name: "退出仅看选中，恢复全部词条" }));
    await waitFor(() => {
      expect(router.state.location.search.onlySelected).toBeUndefined();
      expect(router.state.location.search.selectedIds).toBeUndefined();
      expect(router.state.location.search.selectionRef).toBeUndefined();
      expect(router.state.location.search.filterSummary).toBeUndefined();
    });
    expect(screen.queryByText(/已从首页仪表盘带入/)).not.toBeInTheDocument();
    await waitFor(() => expect(getEntryRows().getAllByRole("row")).toHaveLength(20));
    expect(screen.getByText(/共\s*1001\s*条/)).toBeInTheDocument();
  });

  it("opens a deep entries URL with two real IDs", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const entries = await getEntriesPort().queryEntries({
      productId: "prod-develop",
      filter: {},
      page: 1,
      pageSize: 2,
    });
    const ids = entries.items.map((entry) => entry.id);
    expect(ids).toHaveLength(2);
    const deepLink = `/entries?product=prod-develop&selectedIds=${encodeURIComponent(ids.join(","))}&onlySelected=true&from=dashboard`;
    const { router } = renderAt(deepLink);
    expect(await screen.findByRole("status")).toHaveTextContent("已从首页仪表盘带入 2 条问题词条");
    expect(router.state.location.search.onlySelected).toBe(true);
    expect(router.state.location.search.selectedIds).toEqual(ids);
    await waitFor(() =>
      expect(screen.getAllByRole("checkbox", { name: /^选择词条 / })).toHaveLength(2)
    );
    expect(getEntryRows().getAllByRole("row")).toHaveLength(2);
    for (const checkbox of getEntryRows()
      .getAllByRole("checkbox")
      .filter((item) => item.getAttribute("aria-label")?.startsWith("选择词条 "))) {
      expect(checkbox).toBeChecked();
    }
    await waitFor(() => expect(screen.getByLabelText("面包屑导航")).toHaveTextContent(/develop/));
  });

  it("maps the legacy dashboard project parameter to product", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderAt("/dashboard?project=prod-mon-cn-1120");
    await waitFor(() => expect(router.state.location.search.product).toBe("prod-mon-cn-1120"));
    await waitFor(() =>
      expect(screen.getByLabelText("面包屑导航")).toHaveTextContent(/mon-cn-1\.12\.0 · Git 端/)
    );
    await waitFor(() => expect(screen.getByLabelText("选择分支")).toHaveValue("mon-cn-1.12.1"));
  });

  it("blocks pending Git issues while allowing synced issues to jump", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderAt();
    await waitForDashboardReady();
    expect(screen.getAllByText("待同步").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: /去同步管理/ }).length).toBeGreaterThan(0);
    expect(screen.getByRole("checkbox", { name: /母线新告警待同步提示/ })).toBeDisabled();
    const synced = screen
      .getAllByRole("checkbox")
      .find(
        (checkbox) =>
          checkbox.getAttribute("aria-label")?.startsWith("选择问题词条 ") &&
          !checkbox.hasAttribute("disabled")
      );
    expect(synced).toBeDefined();
    if (!synced) return;
    fireEvent.click(synced);
    fireEvent.click(screen.getByRole("button", { name: /一键跳转词条管理修复/ }));
    expect(await screen.findByRole("status")).toHaveTextContent(/已从首页仪表盘带入/);
    expect(router.state.location.pathname).toBe("/entries");
    await waitFor(() => expect(screen.getByLabelText("面包屑导航")).toHaveTextContent(/develop/));
  });

  it("gates Git jumps outside the bound latest branch while preserving CSV export", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt();
    await waitForDashboardReady();
    fireEvent.change(screen.getByLabelText("选择历史断面"), { target: { value: "v2.5..HEAD" } });
    expect(await screen.findByText(/当前查看的是 Git 历史断面/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /一键跳转词条管理修复/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "导出问题清单 (CSV)" })).toBeEnabled();
    fireEvent.change(screen.getByLabelText("选择历史断面"), { target: { value: "latest" } });
    fireEvent.change(screen.getByLabelText("选择分支"), { target: { value: "release/1.13" } });
    expect(await screen.findByText(/非产品绑定分支/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /一键跳转词条管理修复/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "导出问题清单 (CSV)" })).toBeEnabled();
  });

  it("passes product context to configuration", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderAt();
    await waitForDashboardReady();
    fireEvent.click(screen.getByRole("link", { name: /规则配置与模板/ }));
    expect(
      await screen.findByText("来自首页仪表盘 · 当前配置关注产品：develop")
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/config");
    expect(router.state.location.search.product).toBe("prod-develop");
  });
});
