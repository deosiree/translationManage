import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { EntryToolbar } from "@/modules/entries/components/EntryToolbar";
import { PreTranslateModal } from "@/modules/entries/components/PreTranslateModal";
import { DEFAULT_ENTRIES_CONFIG } from "@/modules/entries/domain/configConsume";
import { resetAllMockStores } from "@/shared/mock/storage";

describe("entries 预翻译来源与工具栏", () => {
  afterEach(() => {
    queryClient.clear();
    resetAllMockStores();
  });

  it("PreTranslateModal exposes 5 source tabs including 基于 AI（网页协作） and hides 基于术语库", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <PreTranslateModal
          open
          scope={{ kind: "selection", count: 2, mode: "include" }}
          submitting={false}
          configView={DEFAULT_ENTRIES_CONFIG}
          blankPolicyDisabled={false}
          stage="form"
          conflicts={[]}
          keptBlankCount={0}
          onPreview={async () => undefined}
          onApply={async () => undefined}
          onClose={() => undefined}
        />
      </QueryClientProvider>
    );

    expect(screen.queryByRole("tab", { name: "基于术语库" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于文件" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于产品" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于机翻" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于组合" })).toBeInTheDocument();
    const aiTab = screen.getByRole("tab", { name: "基于 AI（网页协作）" });
    fireEvent.click(aiTab);
    expect(aiTab).toHaveAttribute("aria-selected", "true");
  });

  it("EntryToolbar exposes Git 组, 表格组(翻译/导出/聚合), and 布局组(列设置)", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <EntryToolbar
          total={10}
          selectedCount={0}
          selectedProductCount={1}
          isAllSelected={false}
          modifiedCount={0}
          conflictCount={2}
          isGitBound
          visibleColumns={["entry"]}
          onVisibleColumnsChange={() => undefined}
          onClearSelection={() => undefined}
          onPullGit={() => undefined}
          onPushGit={() => undefined}
          onOpenCommit={() => undefined}
          onOpenConflict={() => undefined}
          onOpenHistoryDiff={() => undefined}
          onOpenPreTranslate={() => undefined}
          canEdit
          onOpenExport={() => undefined}
          aggregateFields={null}
          onOpenAggregateConfig={() => undefined}
          onCancelAggregate={() => undefined}
        />
      </QueryClientProvider>
    );

    expect(screen.getByRole("group", { name: "Git 组" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "表格组" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "布局组" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "翻译" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /冲突/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "历史版本比对" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /前往同步管理/ })).not.toBeInTheDocument();
  });
});
