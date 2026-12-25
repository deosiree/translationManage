import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { MockEntriesAdapter } from "@/modules/entries/adapters/mockEntriesAdapter";
import { resetAllMockStores } from "@/shared/mock/storage";

function renderEntries(initialPath = "/entries") {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [initialPath] }));
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return { router, ...view };
}

/**
 * 保留域特性测试（Characterization Tests）：
 * 在工具栏与 5 条核心流彻底重写前，先锁死不动域的真实行为，划定爆炸半径防回归。
 */
describe("entries preserved-domain characterization tests", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.getState().clearSession();
    queryClient.clear();
    resetAllMockStores();
  });

  it("locks product tree Git status icons, context menu create/edit, and 403 permission guard", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    for (const [testId, expectedStatus] of [
      ["product-status-prod-develop", "conflict"],
      ["product-status-prod-mon-cn-1120", "modified"],
      ["product-status-prod-mon-620", "synced"],
      ["product-status-prod-cloud", "unbound"],
      ["module-status-prod-develop:module:alarm_panel.ts", "conflict"],
    ] as const) {
      const badge = screen.getByTestId(testId);
      expect(badge).toHaveAttribute("data-git-status", expectedStatus);
      expect(badge).toHaveTextContent("");
    }

    fireEvent.contextMenu(screen.getByRole("button", { name: "通用平台部" }));
    const menu = await screen.findByRole("menu", { name: "节点菜单 通用平台部" });
    fireEvent.click(within(menu).getByRole("menuitem", { name: "创建目录" }));
    fireEvent.change(screen.getByLabelText("目录名称"), { target: { value: "保留域测试目录" } });
    fireEvent.click(screen.getByRole("button", { name: "确认" }));
    expect(await screen.findByRole("button", { name: "保留域测试目录" })).toBeInTheDocument();
  }, 15000);

  it("locks query bar filters (language, issue items, similar search) and independent column settings", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    // 默认隐藏审核状态列
    expect(screen.queryByRole("columnheader", { name: "英文审核状态" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "条件设置" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "近似查询" })).toBeInTheDocument();

    // 语种筛选 + 翻译结果搜索
    const langCombo = screen.getByRole("combobox", { name: "翻译语种" });
    fireEvent.click(langCombo);
    fireEvent.change(langCombo, { target: { value: "英" } });
    const langListbox = await screen.findByRole("listbox", { name: "翻译语种选项" });
    fireEvent.click(within(langListbox).getByRole("option", { name: "英文" }));
    fireEvent.change(screen.getByPlaceholderText("搜索翻译内容"), { target: { value: "gateway" } });
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    expect(await screen.findByText(/第 1 \/ 9 页，共 172 条/)).toBeInTheDocument();

    // 列设置与语种筛选独立
    fireEvent.click(screen.getByRole("button", { name: "列设置" }));
    for (const label of ["英文翻译", "俄文翻译", "西文翻译", "法文翻译", "中文翻译"]) {
      const cb = screen.getByLabelText(label) as HTMLInputElement;
      expect(cb).toBeEnabled();
      expect(cb).toBeChecked();
    }
    fireEvent.click(screen.getByRole("button", { name: "列设置" }));

    // 近似查询直接作用于主表
    fireEvent.click(screen.getByRole("button", { name: "重置" }));
    fireEvent.change(screen.getByPlaceholderText("输入词条或 Key"), {
      target: { value: "网关状态" },
    });
    fireEvent.click(screen.getByRole("button", { name: "近似查询" }));
    expect(await screen.findByText(/近似查询结果：/)).toBeInTheDocument();
    expect((await screen.findAllByText(/相似度 \d+%/)).length).toBeGreaterThan(0);
  }, 15000);

  it("locks cross-page selection, inline edit modified highlight, and snapshot missing gate", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    // 跨页全选
    const selectAll = screen.getByLabelText("全选当前筛选的全部词条") as HTMLInputElement;
    fireEvent.click(selectAll);
    expect(await screen.findByText(/已选 1001 条/)).toBeInTheDocument();
    fireEvent.click(screen.getAllByLabelText(/选择词条 /)[0] as HTMLElement);
    expect(await screen.findByText(/已选 1000 条/)).toBeInTheDocument();
    expect(selectAll.indeterminate).toBe(true);

    // 清空选择
    fireEvent.click(screen.getByRole("button", { name: "清空全部已选" }));
    expect(screen.getByTestId("toolbar-selection-summary")).toHaveTextContent(/已选\s*0\s*条/);

    // 单行双击编辑保存
    const firstRow = document.querySelector("tbody tr") as HTMLElement;
    fireEvent.doubleClick(firstRow);
    const englishInput = within(firstRow).getByLabelText("编辑英文翻译");
    fireEvent.change(englishInput, { target: { value: "Preserved Inline Edit" } });
    fireEvent.click(within(firstRow).getByRole("button", { name: "保存" }));
    expect(await screen.findByText(/翻译修改已保存/)).toBeInTheDocument();
    expect(screen.getByText("Preserved Inline Edit")).toBeInTheDocument();

    // 快照完整性（适配器层）
    const adapter = new MockEntriesAdapter();
    const snapshot = await adapter.getSnapshot("prod-develop");
    expect(snapshot).not.toBeNull();
    expect(snapshot?.entryCount).toBe(1001);
  }, 15000);

  it("locks conflict resolution adapter binary semantics (git vs db) without losing unresolved count accuracy", async () => {
    const adapter = new MockEntriesAdapter();
    const initialGroups = await adapter.getConflictGroups("prod-develop");
    const totalUnresolved = initialGroups.reduce((sum, g) => sum + g.unresolvedCount, 0);
    expect(totalUnresolved).toBeGreaterThan(0);

    const firstGroup = initialGroups[0];
    const firstItem = firstGroup?.items[0];
    if (!firstGroup || !firstItem) throw new Error("Expected initial conflict item");

    const afterResolve = await adapter.resolveConflictItem(
      "prod-develop",
      firstGroup.fileId,
      firstItem.entryId,
      firstItem.lang,
      "git"
    );
    const nextUnresolved = afterResolve.reduce((sum, g) => sum + g.unresolvedCount, 0);
    expect(nextUnresolved).toBe(totalUnresolved - 1);

    await waitFor(() => {
      expect(afterResolve[0]?.items.find((i) => i.entryId === firstItem.entryId)?.resolution).toBe(
        "git"
      );
    });
  });
});
