import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { resetAllMockStores } from "@/shared/mock/storage";

describe("modules/glossary 2x2 workspace & UX flow", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
    resetAllMockStores();
  });

  it("renders 2x2 overview cards and enforces RBAC capabilities (switchScope & delete)", async () => {
    // 1) Normal translator: no switchScope, no delete
    await useAuthStore.getState().quickLogin("translator");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/glossary"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByText("词条 · 术语沉淀")).toBeInTheDocument();
    expect(screen.getByText("词条 · 术语质检")).toBeInTheDocument();
    expect(screen.getByText("词元 · 术语沉淀")).toBeInTheDocument();
    expect(screen.getByText("词元 · 术语质检")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /词条 · 术语沉淀/ }));
    expect(await screen.findByText("断路器分闸闭锁")).toBeInTheDocument();

    expect(screen.queryByLabelText("可见范围")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^删除/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "翻译状态" })).not.toBeInTheDocument();
    expect(screen.queryByText(/校验类型/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /列设置/ })).not.toBeInTheDocument();

    // Switch to reviewer via store: sees 可见范围, still no 删除
    await useAuthStore.getState().quickLogin("reviewer");
    expect(await screen.findByLabelText("可见范围")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^删除/ })).not.toBeInTheDocument();

    // Switch to admin: sees both 可见范围 and 删除
    await useAuthStore.getState().quickLogin("admin");
    expect(await screen.findByRole("button", { name: /删除（0）/ })).toBeInTheDocument();
  });

  it("supports inline edit, 6-column relation modal, and one-step approval in 待审核词条", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ["/glossary?view=entry-sediment"] })
    );
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByText("断路器分闸闭锁")).toBeInTheDocument();

    // 6-column relation modal
    fireEvent.click(screen.getByRole("button", { name: "详情(27)" }));
    const dialog = await screen.findByRole("dialog", { name: "关联词条详情" });
    expect(await screen.findByText("产品 / 分类")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("版本 / Tag");
    fireEvent.click(screen.getByRole("button", { name: "关闭关联词条弹窗" }));

    // Tab 2: 待审核词条 -> 通过
    fireEvent.click(screen.getByRole("tab", { name: /待审核词条/ }));
    const approveBtns = await screen.findAllByRole("button", { name: "通过" });
    fireEvent.click(approveBtns[0]);
    expect(await screen.findByRole("status")).toHaveTextContent(/已通过 1 条待审核词条/);
  });

  it("supports cross-page align auto-resolution and jump to /entries?product=...", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ["/glossary?view=entry-qa"] })
    );
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByRole("button", { name: /待消警（1008）/ })).toBeInTheDocument();
    expect(screen.getByText(/同词条 2 项待消歧/)).toBeInTheDocument();

    // Toolbar buttons have no "批量" prefix
    expect(screen.getByRole("button", { name: "对齐库（0）" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "更新术语库（0）" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /批量对齐库/ })).not.toBeInTheDocument();

    // Check first row and align -> auto-resolves & reveals entries link
    const rowBoxes = screen
      .getAllByRole("checkbox")
      .filter((el) => el.getAttribute("aria-label")?.startsWith("选择冲突 "));
    fireEvent.click(rowBoxes[0]);
    fireEvent.click(screen.getByRole("button", { name: "对齐库（1）" }));

    expect(await screen.findByRole("button", { name: /待消警（1007）/ })).toBeInTheDocument();
    const jumpLink = await screen.findByText(/已回流 1 条至词条管理待提交/);
    fireEvent.click(jumpLink);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/entries");
    });
    expect(await screen.findByRole("button", { name: /提交（1）/ })).toBeInTheDocument();
  });

  it("supports manual cluster discovery, 光字牌 disambiguation, and token QA calibration", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ["/glossary?view=token-sediment"] })
    );
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByRole("button", { name: "新增词元" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /推荐新增词元/ }));

    expect(await screen.findByText("正在评估推荐词元：「光字牌」")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "运行聚类发现" }));
    expect(
      await screen.findByText(/聚类分析完成，当前共有 8 个待评估推荐词元/)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "确认新增" }));
    expect(
      await screen.findByText(/已完成消歧并新增词元「光字牌 → Annunciator」/)
    ).toBeInTheDocument();

    // Switch to 词元质检 using top sub-nav toggle
    fireEvent.click(screen.getByRole("button", { name: "术语质检" }));
    expect(
      await screen.findByRole("button", { name: /光字牌 → Annunciator（15）/ })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /光字牌 → Annunciator（15）/ }));
    expect(await screen.findByText(/共 15 条/)).toBeInTheDocument();
    const selectAllTokenConflicts = screen.getByLabelText("全选当前筛选词元冲突");
    fireEvent.click(selectAllTokenConflicts);
    fireEvent.click(screen.getByRole("button", { name: "按词元校准（15）" }));

    expect(await screen.findByText(/已按标准词元校准 15 条译文并自动消警/)).toBeInTheDocument();
  });
});
