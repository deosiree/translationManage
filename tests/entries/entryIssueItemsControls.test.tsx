import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { EntryFilterBar } from "@/modules/entries/components/EntryFilterBar";
import { EntryToolbar } from "@/modules/entries/components/EntryToolbar";
import {
  DEFAULT_VISIBLE_COLUMN_KEYS,
  DEFAULT_VISIBLE_FILTER_KEYS,
} from "@/modules/entries/domain/constants";
import { resetAllMockStores } from "@/shared/mock/storage";

function renderToolbar(overrides: Partial<Parameters<typeof EntryToolbar>[0]> = {}) {
  const handlers = {
    onVisibleColumnsChange: vi.fn(),
    onClearSelection: vi.fn(),
    onPullGit: vi.fn(),
    onPushGit: vi.fn(),
    onOpenCommit: vi.fn(),
    onOpenConflict: vi.fn(),
    onOpenHistoryDiff: vi.fn(),
    onOpenPreTranslate: vi.fn(),
    onStartBatchEdit: vi.fn(),
    onSaveBatchEdit: vi.fn(),
    onCancelBatchEdit: vi.fn(),
    onOpenExport: vi.fn(),
    onOpenAggregateConfig: vi.fn(),
    onCancelAggregate: vi.fn(),
  };
  render(
    <EntryToolbar
      total={10}
      selectedCount={0}
      selectedProductCount={1}
      isAllSelected={false}
      modifiedCount={0}
      conflictCount={0}
      isGitBound
      visibleColumns={DEFAULT_VISIBLE_COLUMN_KEYS}
      canEdit
      aggregateFields={null}
      {...handlers}
      {...overrides}
    />
  );
  return handlers;
}

function renderEntries() {
  const router = createAppRouter(createMemoryHistory({ initialEntries: ["/entries"] }));
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return router;
}

describe("entries issue items toolbar and filter controls", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.getState().clearSession();
    queryClient.clear();
    resetAllMockStores();
  });

  it("renders table actions in order 翻译 | 编辑 | 导出 | 聚合 and gates batch edit availability", () => {
    const handlers = renderToolbar({ selectedCount: 0 });
    const group = screen.getByRole("group", { name: "表格组" });
    const buttons = within(group).getAllByRole("button");
    const labels = buttons.map((button) => button.textContent?.trim() ?? "");
    const translateIndex = labels.findIndex((label) => label === "翻译");
    const editIndex = labels.findIndex((label) => label === "编辑");
    const exportIndex = labels.findIndex((label) => label === "导出");
    const aggregateIndex = buttons.findIndex(
      (button) => button.getAttribute("aria-label") === "聚合"
    );
    expect(translateIndex).toBeGreaterThanOrEqual(0);
    expect(editIndex).toBeGreaterThan(translateIndex);
    expect(exportIndex).toBeGreaterThan(editIndex);
    expect(aggregateIndex).toBeGreaterThan(exportIndex);

    const editButton = screen.getByRole("button", { name: "编辑" });
    expect(editButton).toBeDisabled();
    cleanup();

    const enabledHandlers = renderToolbar({ selectedCount: 2 });
    fireEvent.click(screen.getByRole("button", { name: "编辑" }));
    expect(enabledHandlers.onStartBatchEdit).toHaveBeenCalledTimes(1);
    cleanup();

    renderToolbar({ selectedCount: 2, editingEntryId: "prod::1" });
    expect(screen.getByRole("button", { name: "编辑" })).toBeDisabled();
    cleanup();

    renderToolbar({ aggregateFields: ["tag"], selectedGroupCount: 0 });
    expect(screen.getByTestId("toolbar-selection-summary")).toHaveTextContent("已选 0 组");
    expect(screen.getByRole("button", { name: "编辑" })).toBeDisabled();
    cleanup();

    const groupHandlers = renderToolbar({
      aggregateFields: ["tag"],
      selectedGroupCount: 2,
    });
    expect(screen.getByTestId("toolbar-selection-summary")).toHaveTextContent("已选 2 组");
    fireEvent.click(screen.getByRole("button", { name: "编辑" }));
    expect(groupHandlers.onStartBatchEdit).toHaveBeenCalledTimes(1);
    void handlers;
  });

  it("shows 保存 / 取消 in the toolbar during batch edit without 全部 wording", () => {
    const handlers = renderToolbar({
      selectedCount: 0,
      batchEditing: true,
    });
    const group = screen.getByRole("group", { name: "表格组" });
    expect(within(group).getByRole("button", { name: "保存" })).toBeInTheDocument();
    expect(within(group).getByRole("button", { name: "取消" })).toBeInTheDocument();
    expect(within(group).queryByRole("button", { name: "编辑" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /全部/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "翻译" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "导出" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "聚合" })).toBeDisabled();
    fireEvent.click(within(group).getByRole("button", { name: "保存" }));
    fireEvent.click(within(group).getByRole("button", { name: "取消" }));
    expect(handlers.onSaveBatchEdit).toHaveBeenCalledTimes(1);
    expect(handlers.onCancelBatchEdit).toHaveBeenCalledTimes(1);
  });

  it("removes completeness and exposes the default issue items multi-select with 8 options", async () => {
    const onDraftChange = vi.fn();
    render(
      <EntryFilterBar
        draftFilter={{}}
        visibleFilters={DEFAULT_VISIBLE_FILTER_KEYS}
        onDraftChange={onDraftChange}
        onVisibleFiltersChange={() => undefined}
        onSearch={() => undefined}
        onSimilarSearch={() => undefined}
        onReset={() => undefined}
      />
    );
    expect(screen.queryByText("完整度")).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "完整度" })).not.toBeInTheDocument();
    const issueCombo = screen.getByRole("combobox", { name: "问题项" });
    fireEvent.click(issueCombo);
    const listbox = await screen.findByRole("listbox", { name: "问题项选项" });
    expect(
      within(listbox)
        .getAllByRole("option")
        .map((option) => option.textContent?.trim())
    ).toEqual([
      "有任意问题项",
      "缺少翻译",
      "连续空格",
      "占位符一致性",
      "显示异常字符",
      "翻译纯度",
      "词条唯一性",
      "实体消歧",
    ]);
    fireEvent.click(within(listbox).getByRole("option", { name: /缺少翻译/ }));
    expect(onDraftChange).toHaveBeenCalledWith({ issueRules: ["missing_translation"] });

    fireEvent.click(screen.getByRole("button", { name: "条件设置" }));
    expect(screen.queryByText("完整度")).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "问题项" })).toBeChecked();
  });

  it("batch edits selected entries from the page toolbar, saves and recalculates issue items", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    const editButton = screen.getByRole("button", { name: "编辑" });
    expect(editButton).toBeDisabled();

    // 单行编辑进行中时工具栏「编辑」禁用
    const firstRow = document.querySelector("tbody tr");
    if (!firstRow) throw new Error("Expected first entry row");
    fireEvent.doubleClick(firstRow);
    expect(screen.getByRole("button", { name: "编辑" })).toBeDisabled();
    fireEvent.click(within(firstRow as HTMLElement).getByRole("button", { name: "取消" }));
    expect(screen.getByRole("button", { name: "编辑" })).toBeDisabled();

    // 勾选一条后进入批量编辑，工具栏显示「保存 / 取消」
    fireEvent.click(screen.getAllByLabelText(/选择词条 /)[0] as HTMLElement);
    expect(screen.getByRole("button", { name: "编辑" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "编辑" }));
    const tableGroup = screen.getByRole("group", { name: "表格组" });
    expect(within(tableGroup).getByRole("button", { name: "保存" })).toBeInTheDocument();
    expect(within(tableGroup).getByRole("button", { name: "取消" })).toBeInTheDocument();
    expect(within(tableGroup).queryByRole("button", { name: /全部/ })).not.toBeInTheDocument();

    const englishTextarea = screen.getByLabelText("编辑英文翻译");
    expect(englishTextarea).toHaveAttribute("rows", "5");
    fireEvent.change(englishTextarea, { target: { value: "Batch  spaced" } });
    fireEvent.click(within(tableGroup).getByRole("button", { name: "保存" }));
    expect(await screen.findByText(/批量编辑已保存/)).toBeInTheDocument();
    await waitFor(() => {
      const row = document.querySelector("tbody tr");
      expect(row?.textContent).toContain("英文：连续空格");
    });
  });

  it("filters by issue items with language intersection from the page filter bar", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    const issueCombo = screen.getByRole("combobox", { name: "问题项" });
    fireEvent.click(issueCombo);
    const issueListbox = await screen.findByRole("listbox", { name: "问题项选项" });
    fireEvent.click(within(issueListbox).getByRole("option", { name: /缺少翻译/ }));
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    expect(await screen.findByText(/共 2 条/)).toBeInTheDocument();

    const langCombo = screen.getByRole("combobox", { name: "翻译语种" });
    fireEvent.click(langCombo);
    const langListbox = await screen.findByRole("listbox", { name: "翻译语种选项" });
    fireEvent.click(within(langListbox).getByRole("option", { name: "法文" }));
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    expect(await screen.findByText(/共 1 条/)).toBeInTheDocument();
  });
});
