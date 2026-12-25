import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { FIXED_AGGREGATE_RULE_TIP } from "@/modules/entries/domain/aggregation";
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

describe("Issue #3 entries dropdown toolbar & clean-room rewritten flows (FR-01..FR-07)", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.getState().clearSession();
    queryClient.clear();
    resetAllMockStores();
    vi.restoreAllMocks();
  });

  it("FR-01: renders 5-entry dropdown toolbar matching spec (no old 3 groups / no dynamic sync button)", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    // 移除旧 3 分组和动态「同步」按钮
    expect(screen.queryByRole("group", { name: "Git 组" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "表格组" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "布局组" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "同步" })).not.toBeInTheDocument();

    const toolbar = screen.getByRole("toolbar", { name: "词条工具栏" });

    // 1. 翻译 ▾：仅「本地翻译」「导入翻译」两项
    fireEvent.click(within(toolbar).getByRole("button", { name: "翻译" }));
    const translateMenu = screen.getByRole("menu", { name: "翻译菜单" });
    expect(
      within(translateMenu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent?.trim())
    ).toEqual(["本地翻译", "导入翻译"]);

    // 2. 聚合按钮带固定规则悬浮提示
    const aggBtn = within(toolbar).getByRole("button", { name: "聚合" });
    expect(aggBtn).toHaveAttribute("title", FIXED_AGGREGATE_RULE_TIP);

    // 3. 同步与比对 ▾：严格对齐截图 5 项（拉取 / 处理冲突 / 提交 / 推送 | 历史比对），无本地提交记录
    fireEvent.click(within(toolbar).getByRole("button", { name: "同步与比对" }));
    const syncMenu = screen.getByRole("menu", { name: "同步与比对菜单" });
    expect(
      within(syncMenu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent?.trim())
    ).toEqual(["拉取", "处理冲突", "提交", "推送", "历史比对"]);
    expect(within(syncMenu).queryByText(/本地提交记录/)).not.toBeInTheDocument();

    // 4. 导出按钮 & 5. 纯图标列设置按钮
    expect(within(toolbar).getByRole("button", { name: "导出" })).toBeInTheDocument();
    const colBtn = within(toolbar).getByRole("button", { name: "列设置" });
    expect(colBtn).toHaveTextContent("");
    expect(colBtn).toHaveAttribute("title", "列设置");
  }, 15000);

  it("FR-02 & FR-03: opens single-panel LocalTranslateModal (default 公共词条库 first, no AI) and auto-detect ImportTranslateModal", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    const toolbar = screen.getByRole("toolbar", { name: "词条工具栏" });

    // 本地翻译：无多 Tab、无 AI 策略、默认公共词条库第 1 且支持上下调序
    fireEvent.click(within(toolbar).getByRole("button", { name: "翻译" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "本地翻译" }));
    const localDialog = await screen.findByRole("dialog", { name: "本地翻译" });
    expect(within(localDialog).queryByRole("tablist")).not.toBeInTheDocument();
    expect(within(localDialog).queryByText(/AI|网页协作|基于术语库/)).not.toBeInTheDocument();

    const list = within(localDialog).getByTestId("local-translate-priority-list");
    const getOrder = () =>
      Array.from(list.querySelectorAll("[data-source-id]")).map((el) =>
        el.getAttribute("data-source-id")
      );
    expect(getOrder()).toEqual(["public_entries", "product", "machine"]);
    expect(within(localDialog).getByLabelText("启用公共词条库")).toBeChecked();
    expect(within(localDialog).getByLabelText("启用具体产品")).not.toBeChecked();
    expect(within(localDialog).getByLabelText("启用机器翻译")).not.toBeChecked();

    // 将公共词条库下移，验证可重排顺序
    fireEvent.click(within(localDialog).getByRole("button", { name: "下移公共词条库" }));
    expect(getOrder()).toEqual(["product", "public_entries", "machine"]);
    fireEvent.click(within(localDialog).getByRole("button", { name: "关闭本地翻译弹窗" }));

    // 导入翻译：自动识别聚合文件并预览
    fireEvent.click(within(toolbar).getByRole("button", { name: "翻译" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "导入翻译" }));
    const importDialog = await screen.findByRole("dialog", { name: "导入翻译" });
    fireEvent.change(within(importDialog).getByLabelText("导入文件内容"), {
      target: {
        value:
          "product,entryId,entry,comment,language,translation\nprod-develop,prod-develop-entry-0001,,,english,Imported En Text",
      },
    });
    fireEvent.click(within(importDialog).getByRole("button", { name: "解析预览" }));
    expect(await within(importDialog).findByTestId("import-auto-detect-summary")).toHaveTextContent(
      /识别为：普通文件/
    );
    fireEvent.click(within(importDialog).getByRole("button", { name: /确认导入/ }));
    expect(await screen.findByText(/导入完成：写入 1 行/)).toBeInTheDocument();
  }, 15000);

  it("FR-04 & FR-07: toggles fixed-rule aggregation directly without modal, persists across remount, and exports dual-sheet file", async () => {
    const createObjectUrlSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-export");
    const revokeObjectUrlSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);

    await useAuthStore.getState().quickLogin("admin");
    const view = renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    // 一键聚合：不弹配置弹窗
    const toolbar = screen.getByRole("toolbar", { name: "词条工具栏" });
    fireEvent.click(within(toolbar).getByRole("button", { name: "聚合" }));
    expect(screen.queryByRole("dialog", { name: /聚合/ })).not.toBeInTheDocument();
    expect(await screen.findByText(/聚合视图：共/, {}, { timeout: 4000 })).toBeInTheDocument();

    // 导出：无手工“去重/不去重”选项，自动标注「聚合」并导出双 Sheet
    fireEvent.click(within(toolbar).getByRole("button", { name: "导出" }));
    const exportDialog = await screen.findByRole("dialog", { name: "导出词条" });
    expect(within(exportDialog).queryByText("去重 Excel")).not.toBeInTheDocument();
    expect(within(exportDialog).getByText(/完整词条/)).toBeInTheDocument();
    expect(within(exportDialog).getByText(/聚合代表项/)).toBeInTheDocument();
    fireEvent.click(within(exportDialog).getByRole("button", { name: "导出" }));
    expect(await screen.findByText(/develop_聚合\.xls/)).toBeInTheDocument();
    expect(createObjectUrlSpy).toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalled();
    expect(revokeObjectUrlSpy).toHaveBeenCalled();

    // 重新挂载页面：Mock 持久化聚合态自动恢复
    view.unmount();
    renderEntries();
    expect(await screen.findByText(/聚合视图：共/, {}, { timeout: 4000 })).toBeInTheDocument();

    // 取消聚合
    fireEvent.click(screen.getByRole("button", { name: "取消聚合" }));
    await waitFor(() => {
      expect(screen.queryByText(/聚合视图：共/)).not.toBeInTheDocument();
    });
  }, 15000);

  it("FR-05 & FR-06: validates commit changes (with/without diff prompts) and renders pure Git-to-Git history diff", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    const toolbar = screen.getByRole("toolbar", { name: "词条工具栏" });

    // 1. 有变更产品（develop 默认含已修改词条）→ 提交弹窗只展示变更明细且可提交
    fireEvent.click(within(toolbar).getByRole("button", { name: "同步与比对" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "提交" }));
    const commitDialog = await screen.findByRole("dialog", { name: "提交词条变更" });
    expect(await within(commitDialog).findByTestId("commit-validation-status")).toHaveTextContent(
      /检测到 \d+ 处词条变更待提交/
    );
    expect(within(commitDialog).getByRole("button", { name: "确认提交" })).toBeEnabled();
    fireEvent.click(within(commitDialog).getByRole("button", { name: "关闭" }));

    // 2. 无变更产品（6.2.0 已同步）→ 提交弹窗明确提示“无待提交变更”且禁提交
    fireEvent.click(screen.getByRole("button", { name: "6.2.0" }));
    await waitFor(() => {
      expect(screen.getByText(/共 1001 条/)).toBeInTheDocument();
    });
    fireEvent.click(
      within(screen.getByRole("toolbar", { name: "词条工具栏" })).getByRole("button", {
        name: "同步与比对",
      })
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "提交" }));
    const emptyCommitDialog = await screen.findByRole("dialog", { name: "提交词条变更" });
    expect(
      await within(emptyCommitDialog).findByTestId("commit-validation-status")
    ).toHaveTextContent(/无待提交/);
    expect(within(emptyCommitDialog).getByRole("button", { name: "确认提交" })).toBeDisabled();
    fireEvent.click(within(emptyCommitDialog).getByRole("button", { name: "关闭" }));

    // 3. 历史比对：纯 Git 双 Commit 选择器，无 DB 端翻译列、无操作列、无推送按钮
    fireEvent.click(
      within(screen.getByRole("toolbar", { name: "词条工具栏" })).getByRole("button", {
        name: "同步与比对",
      })
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "历史比对" }));
    const historyView = await screen.findByRole("region", { name: "历史比对视图" });
    expect(await within(historyView).findByLabelText("选择基线 Git 版本")).toBeInTheDocument();
    expect(within(historyView).getByLabelText("选择目标 Git 版本")).toBeInTheDocument();
    expect(
      within(historyView).queryByRole("columnheader", { name: "DB 端翻译" })
    ).not.toBeInTheDocument();
    expect(
      within(historyView).queryByRole("columnheader", { name: "操作" })
    ).not.toBeInTheDocument();
    expect(within(historyView).queryByRole("button", { name: "推送" })).not.toBeInTheDocument();

    // 后退无损返回表格视图
    fireEvent.click(within(historyView).getByRole("button", { name: "后退" }));
    expect(await screen.findByRole("toolbar", { name: "词条工具栏" })).toBeInTheDocument();
  }, 15000);
});
