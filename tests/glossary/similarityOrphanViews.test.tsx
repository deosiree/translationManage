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

describe("glossary v0.5 views", () => {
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

  it("orphan cleanup has no product picker, shows ratio and requires confirmation before delete", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <OrphanCleanupView userDepartment="通用平台部" canSwitchScope />
      </QueryClientProvider>
    );

    expect(await screen.findByText("断路器分闸闭锁（旧）")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByText(/当前用户可见部门下所有产品（含已归档）/)).toBeInTheDocument();

    const deleteButtons = screen.getAllByRole("button", { name: "删除" });
    expect(deleteButtons.length).toBeGreaterThanOrEqual(8);

    const firstDelete = deleteButtons[0];
    if (!firstDelete) throw new Error("expected orphan delete button");
    fireEvent.click(firstDelete);

    expect(await screen.findByRole("dialog", { name: "确认删除空挂术语" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }));
    expect(
      await screen.findByText("已删除空挂术语（术语库侧，未改动词条管理）")
    ).toBeInTheDocument();
  });

  it("alert resolution merges multi-product selection and disables entry-side actions", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <AlertResolutionPanel productOptions={getGlossaryProductOptions()} />
      </QueryClientProvider>
    );

    const secondProduct = screen.getByRole("checkbox", { name: /mon-cn-1\.12\.0/ });
    fireEvent.click(secondProduct);
    expect(screen.getByText("已选 2 个产品")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "销警（术语库侧）" }));
    expect(
      await screen.findByText(/已在术语库侧销警 \d+ 条（不写回词条管理）/)
    ).toBeInTheDocument();

    const archivedCheckbox = screen.getByRole("checkbox", { name: /mon-cn-1\.9\.5/ });
    fireEvent.click(archivedCheckbox);
    expect(screen.getByText("归档·只读")).toBeInTheDocument();

    const blocked = screen.getByRole("button", { name: "编辑词条" });
    expect(blocked).toBeDisabled();
    expect(blocked).toHaveAttribute("title", GLOSSARY_ARCHIVED_TOOLTIP);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "触发同步/推送" })).toBeDisabled()
    );
  });
});
