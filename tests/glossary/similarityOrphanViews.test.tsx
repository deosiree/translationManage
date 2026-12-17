import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { getGlossaryProductOptions } from "@/modules/glossary/adapters/glossaryGenerator";
import { AlertResolutionPanel } from "@/modules/glossary/components/AlertResolutionPanel";
import { OrphanCleanupView } from "@/modules/glossary/components/OrphanCleanupView";
import { SimilarityCheckView } from "@/modules/glossary/components/SimilarityCheckView";
import { GLOSSARY_ARCHIVED_TOOLTIP } from "@/modules/glossary/domain/constants";
import { resetAllMockStores } from "@/shared/mock/storage";

describe("glossary v0.6 views", () => {
  afterEach(() => {
    queryClient.clear();
    resetAllMockStores();
  });

  it("similarity check lists whole-library clusters without a keyword query and disposes a cluster", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <SimilarityCheckView objectKind="entry" userDepartment="通用平台部" canSwitchScope />
      </QueryClientProvider>
    );

    expect(await screen.findByText(/仅展示成员数 ≥ 2 的簇/)).toBeInTheDocument();
    expect((await screen.findAllByText("同实体候选")).length).toBeGreaterThan(0);

    const mergeButton = screen.getAllByRole("button", { name: "合并" })[0];
    if (!mergeButton) throw new Error("expected merge disposition button");
    fireEvent.click(mergeButton);
    expect(await screen.findByText("已处置候选簇：合并")).toBeInTheDocument();
  });

  it("orphan cleanup has query area, ratio column, detail dialog and delete confirmation", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <OrphanCleanupView userDepartment="通用平台部" canSwitchScope />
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

    const detailButtons = screen.getAllByRole("button", { name: "详情" });
    fireEvent.click(detailButtons[0] as HTMLElement);
    expect(await screen.findByRole("dialog", { name: "空挂簇详情" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "聚合" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭空挂簇详情" }));

    const deleteButtons = screen.getAllByRole("button", { name: "删除" });
    fireEvent.click(deleteButtons[0] as HTMLElement);
    expect(await screen.findByRole("dialog", { name: "确认删除空挂术语" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }));
    expect(
      await screen.findByText("已删除空挂术语（术语库侧，未改动词条管理）")
    ).toBeInTheDocument();
  });

  it("alert resolution uses a product select and disables entry-side actions", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <AlertResolutionPanel productOptions={getGlossaryProductOptions()} />
      </QueryClientProvider>
    );

    const select = screen.getByRole("combobox", { name: "销警产品" });
    fireEvent.change(select, { target: { value: "prod-mon-cn-1120" } });

    fireEvent.click(screen.getByRole("button", { name: "销警（术语库侧）" }));
    expect(
      await screen.findByText(/已在术语库侧销警 \d+ 条（不写回词条管理）/)
    ).toBeInTheDocument();

    const archivedSelect = screen.getByRole("combobox", { name: "销警产品" });
    fireEvent.change(archivedSelect, { target: { value: "prod-mon-cn-195" } });
    expect(screen.getByText("归档·只读")).toBeInTheDocument();

    const blocked = screen.getByRole("button", { name: "编辑词条" });
    expect(blocked).toBeDisabled();
    expect(blocked).toHaveAttribute("title", GLOSSARY_ARCHIVED_TOOLTIP);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "触发同步/推送" })).toBeDisabled()
    );
  });
});
