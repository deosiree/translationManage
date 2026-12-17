import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { EntryToolbar } from "@/modules/entries/components/EntryToolbar";
import { PreTranslateModal } from "@/modules/entries/components/PreTranslateModal";
import { SimilarQueryModal } from "@/modules/entries/components/SimilarQueryModal";
import { DEFAULT_ENTRIES_CONFIG } from "@/modules/entries/domain/configConsume";
import { resetAllMockStores } from "@/shared/mock/storage";

describe("entries v0.5 相似查询与预翻译 AI Tab", () => {
  afterEach(() => {
    queryClient.clear();
    resetAllMockStores();
  });

  it("SimilarQueryModal asks for confirmation when rows are selected and keeps results inside the modal", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <SimilarQueryModal
          selectedEntries={[{ entryId: "e1", entry: "断路器分闸闭锁" }]}
          userDepartment="通用平台部"
          canSwitchScope
          onClose={() => undefined}
        />
      </QueryClientProvider>
    );

    expect(screen.getByText(/相似查询将取用你当前勾选的/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "继续相似查询" }));
    await waitFor(() => expect(screen.getByText(/查询源：已勾选 1 条词条/)).toBeInTheDocument());
    expect(await screen.findAllByText(/断路器分闸闭锁/)).not.toHaveLength(0);
  });

  it("PreTranslateModal exposes 6 source tabs including 基于 AI（RAG）", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <PreTranslateModal
          open
          scope={{ kind: "selection", count: 2, mode: "include" }}
          submitting={false}
          canReview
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

    expect(screen.getByRole("tab", { name: "基于术语库" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于文件" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于产品" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于机翻" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于组合" })).toBeInTheDocument();
    const aiTab = screen.getByRole("tab", { name: "基于 AI（RAG）" });
    fireEvent.click(aiTab);
    expect(aiTab).toHaveAttribute("aria-selected", "true");
  });

  it("EntryToolbar exposes 相似查询 and 预翻译 - 基于 AI（RAG） buttons", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <EntryToolbar
          total={10}
          selectedCount={0}
          selectedProductCount={1}
          isAllSelected={false}
          dirtyCount={0}
          visibleColumns={["entry"]}
          onVisibleColumnsChange={() => undefined}
          onClearSelection={() => undefined}
          onOpenPreTranslate={() => undefined}
          canEdit
          canReview
          onOpenReview={() => undefined}
          onOpenExport={() => undefined}
          onOpenImport={() => undefined}
          onGoSync={() => undefined}
          aggregateFields={null}
          onOpenAggregateConfig={() => undefined}
          onCancelAggregate={() => undefined}
          onOpenSimilarity={() => undefined}
          onRefresh={() => undefined}
        />
      </QueryClientProvider>
    );

    expect(screen.getByRole("button", { name: "相似查询" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /预翻译 - 基于 AI（RAG）/ })).toBeInTheDocument();
  });
});
