import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { resetAllMockStores } from "@/shared/mock/storage";

function renderEntries() {
  const router = createAppRouter(createMemoryHistory({ initialEntries: ["/entries"] }));
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return router;
}

describe("modules/entries workspace UX flow", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
    resetAllMockStores();
  });

  it("supports cross-page select all, optional review columns via 列设置, pre-translate sources, inline edit highlight, and no sync redirect", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();

    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.queryByLabelText("面包屑导航")).not.toBeInTheDocument();

    // 不得出现已移除的旧入口（Issue #26 收口）
    expect(screen.queryByRole("button", { name: /二级分类管理/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^新增$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /前往同步管理/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "审核" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "导入" })).not.toBeInTheDocument();

    // 跨页全选 1001 条并保持到第 2 页
    fireEvent.click(screen.getByLabelText("全选当前筛选的全部词条"));
    expect(await screen.findByText(/已选 1001 条/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "下一页" }));
    expect(await screen.findByText(/第 2 \/ 51 页/)).toBeInTheDocument();

    const rowCheckboxes = screen
      .getAllByRole("checkbox")
      .filter((el) => el.getAttribute("aria-label")?.startsWith("选择词条 "));
    expect(rowCheckboxes.length).toBe(20);
    expect(rowCheckboxes[0]).toBeChecked();

    fireEvent.click(rowCheckboxes[0]);
    expect(await screen.findByText(/已选 1000 条/)).toBeInTheDocument();

    // 默认简洁视图隐藏 xx状态 列，可通过 列设置 自由开启
    expect(screen.queryByRole("columnheader", { name: "英文审核状态" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "列设置" }));
    fireEvent.click(screen.getByLabelText("英文审核状态"));
    expect(screen.getByRole("columnheader", { name: "英文审核状态" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "列设置" }));

    // 预翻译五来源+AI入口（工具栏按钮文案为“翻译”）
    const preTranslateButton = screen.getByRole("button", { name: "翻译" });
    await waitFor(() => expect(preTranslateButton).toBeEnabled());
    fireEvent.click(preTranslateButton);
    expect(await screen.findByRole("dialog", { name: /预翻译/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于术语库" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于文件" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于产品" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于机翻" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "基于组合" })).toBeInTheDocument();

    // 基于文件：二级 Tab 普通文件 / 聚合文件
    fireEvent.click(screen.getByRole("tab", { name: "基于文件" }));
    expect(screen.getByRole("tab", { name: "普通文件" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "聚合文件" })).toBeInTheDocument();

    // 基于机翻：机翻方式单选
    fireEvent.click(screen.getByRole("tab", { name: "基于机翻" }));
    expect(screen.getByRole("radio", { name: /DeepL/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /综合优先级/ })).toBeInTheDocument();

    // 基于组合：组合方案下拉含自定义
    fireEvent.click(screen.getByRole("tab", { name: "基于组合" }));
    expect(screen.getByLabelText("组合方案")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "自定义" })).toBeInTheDocument();

    // 基于 AI：接入当前已勾选的真实词条范围（1000 条），而非演示 Mock
    fireEvent.click(screen.getByRole("tab", { name: "基于 AI（网页协作）" }));
    fireEvent.click(screen.getByRole("tab", { name: /5.*6,542 条工作台/ }));
    expect(await screen.findByText(/当前真实词条范围（已勾选 1000 条词条）/)).toBeInTheDocument();
    expect(await screen.findByText("1,000 原始行")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "关闭预翻译弹窗" }));

    // 单条预翻译
    const singlePreTranslateButtons = screen.getAllByRole("button", { name: "预翻译" });
    fireEvent.click(singlePreTranslateButtons[0]);
    expect(await screen.findByText(/单条词条：/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭预翻译弹窗" }));

    // 双击数据行进入行内编辑：只翻译字段可改，Comment 不可编辑；保存后触发本地修改计数与高亮
    const firstDataRow = document.querySelector("tbody tr");
    if (!firstDataRow) throw new Error("Expected at least one entry row");
    fireEvent.doubleClick(firstDataRow);
    expect(screen.queryByLabelText("编辑 Comment")).not.toBeInTheDocument();
    const enInput = screen.getByLabelText("编辑英文翻译");
    fireEvent.change(enInput, { target: { value: "Edited mock English" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    expect(await screen.findByText(/翻译修改已保存/)).toBeInTheDocument();
    expect(screen.queryByText(/本地已修改/)).not.toBeInTheDocument();
    expect(document.querySelectorAll('tr[data-entry-modified="true"]').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('td[data-modified="true"]').length).toBeGreaterThan(0);
  }, 15000);

  it("switches to an empty product node cleanly", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();

    await screen.findByText(/共 1001 条/, {}, { timeout: 4000 });
    fireEvent.click(screen.getByRole("button", { name: /云平台/ }));

    expect(await screen.findByText(/当前产品暂无匹配词条/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "翻译" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "导出" })).toBeDisabled();
  });

  it("limits review controls to reviewers and keeps translators on pending review", async () => {
    await useAuthStore.getState().quickLogin("translator");
    renderEntries();

    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "审核" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "翻译" }));
    expect(await screen.findByRole("dialog", { name: /预翻译/ })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "翻译后审核状态" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: /预翻译/ })).toHaveTextContent("待审核");
  });

  it("allows admin with review permission to select post-translation review status in translate modal", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "翻译" }));
    expect(await screen.findByRole("dialog", { name: /预翻译/ })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "翻译后审核状态" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭预翻译弹窗" }));
  });

  it("shows 403 and loads no data without entries:read", async () => {
    await useAuthStore.getState().quickLogin("translator");
    // 移除 read 权限模拟无权限账号
    useAuthStore.setState((state) =>
      state.user
        ? {
            user: {
              ...state.user,
              permissions: state.user.permissions.filter((code) => code !== "entries:read"),
            },
          }
        : {}
    );
    renderEntries();
    expect(await screen.findByRole("alert", { name: "无权限访问词条管理" })).toBeInTheDocument();
    expect(screen.queryByText(/共 1001 条/)).not.toBeInTheDocument();
  });

  it("preserves table selection when focusing another product and filters through tree modules", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();

    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();
    const firstRow = screen
      .getAllByRole("checkbox")
      .find((element) => element.getAttribute("aria-label")?.startsWith("选择词条 "));
    expect(firstRow).toBeDefined();
    if (!firstRow) return;
    fireEvent.click(firstRow);
    expect(await screen.findByText(/已选 1 条/)).toBeInTheDocument();

    const focusedProduct = screen
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-label") === "mon-cn-1.12.0");
    expect(focusedProduct).toBeDefined();
    if (!focusedProduct) return;
    fireEvent.click(focusedProduct);
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();
    expect(await screen.findByText(/已选 1 条/)).toBeInTheDocument();

    const modulesWithOneProductSelected = await screen.findAllByRole("button", {
      name: /模块 /,
    });
    expect(
      modulesWithOneProductSelected.some((row) =>
        row.getAttribute("aria-label")?.includes("mon-cn-1.12.0/")
      )
    ).toBe(false);

    const secondProductRow = screen
      .getAllByRole("checkbox")
      .find((element) => element.getAttribute("aria-label")?.startsWith("选择词条 "));
    expect(secondProductRow).toBeDefined();
    if (!secondProductRow) return;
    expect(secondProductRow).not.toBeChecked();
    fireEvent.click(secondProductRow);
    expect(await screen.findByText(/已选 2 条（跨 2 个产品/)).toBeInTheDocument();

    const moduleRows = await screen.findAllByRole("button", { name: /模块 / });
    expect(moduleRows.length).toBeGreaterThan(0);
    const moduleRow = moduleRows.find((row) =>
      row.getAttribute("aria-label")?.includes("mon-cn-1.12.0/")
    );
    if (!moduleRow) return;
    fireEvent.click(moduleRow);
    expect(await screen.findByText(/共 20[01] 条/)).toBeInTheDocument();
    expect(await screen.findByText(/已选 2 条（跨 2 个产品/)).toBeInTheDocument();
  });

  it("merges multiple products from tree checkboxes into one table without clearing row selection", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    const firstRow = screen
      .getAllByRole("checkbox")
      .find((element) => element.getAttribute("aria-label")?.startsWith("选择词条 "));
    if (!firstRow) return;
    fireEvent.click(firstRow);
    expect(await screen.findByText(/已选 1 条/)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("多选产品 mon-cn-1.12.0"));
    fireEvent.click(screen.getByLabelText("多选产品 develop"));
    expect(await screen.findByText(/共 2002 条/)).toBeInTheDocument();
    expect(await screen.findByText(/已选 1 条/)).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "产品/分支" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /清空多选/ }));
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();
  });

  it("aggregates rows with configurable fields, default fields each open, and group detail dialog", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    expect(screen.queryByRole("button", { name: "详情" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "聚合" }));
    expect(await screen.findByRole("dialog", { name: "聚合配置" })).toBeInTheDocument();
    // 默认 词条 + Tag + Comment 被勾选
    const checkedBoxes = screen
      .getAllByRole("checkbox")
      .filter((el) => (el as HTMLInputElement).checked);
    expect(checkedBoxes.length).toBeGreaterThanOrEqual(3);

    // 取消全部选择后确定禁用
    for (const box of screen.getAllByRole("checkbox")) {
      if ((box as HTMLInputElement).checked) fireEvent.click(box);
    }
    expect(screen.getByRole("button", { name: "确定" })).toBeDisabled();

    // 重新选默认三项
    const dialog = screen.getByRole("dialog", { name: "聚合配置" });
    const labels = ["词条", "tag", "Comment"];
    for (const label of labels) {
      const box = Array.from(dialog.querySelectorAll("label"))
        .find((el) => el.textContent?.trim() === label)
        ?.querySelector("input");
      if (box) fireEvent.click(box);
    }
    fireEvent.click(screen.getByRole("button", { name: "确定" }));

    // 聚合切换有感知延迟窗口（骨架屏 + Impact Frame），用 waitFor 等落地
    expect(await screen.findByText(/聚合视图：共/)).toBeInTheDocument();
    expect(await screen.findAllByText(/聚合数/)).not.toHaveLength(0);
    // 聚合后总数显示为组数（原始 1001 条），不是 1001
    const aggregateSummary = screen.getByText(/聚合视图：共/);
    expect(aggregateSummary.textContent).toMatch(/聚合视图：共 \d+ 组（原始 1001 条）/);
    expect(screen.queryByText(/^共 1001 条$/)).not.toBeInTheDocument();
    // 取消聚合按钮出现、聚合按钮不再独立存在（3D 翻转同一按钮，两态互斥）
    expect(screen.getByRole("button", { name: "取消聚合" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "聚合" })).not.toBeInTheDocument();
    const detailButton = screen.getAllByRole("button", { name: "详情" })[0];
    if (!detailButton) return;
    fireEvent.click(detailButton);
    expect(await screen.findByRole("dialog", { name: "聚合组详情" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭聚合组详情" }));

    // 再次打开配置仍从默认开始（不记忆上次；上次是默认三项）
    fireEvent.click(screen.getByRole("button", { name: "取消聚合" }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "详情" })).not.toBeInTheDocument();
    });
    fireEvent.click(await screen.findByRole("button", { name: "聚合" }));
    expect(await screen.findByRole("dialog", { name: "聚合配置" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭聚合配置" }));
  }, 15000);

  it("shows snapshot dialog when snapshot lost and rebaselines on confirm (M-6)", async () => {
    await useAuthStore.getState().quickLogin("admin");
    // 先进入一次创建快照，再模拟快照丢失
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();
    const { entriesMockStore } = await import("@/modules/entries/adapters/mockEntriesAdapter");
    entriesMockStore.update((current) => {
      const snapshots = { ...current.snapshots };
      delete snapshots["prod-develop"];
      return { ...current, snapshots };
    });
    cleanup();
    queryClient.clear();

    renderEntries();
    expect(await screen.findByRole("dialog", { name: "缺少内容快照" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "重新拉取" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "缺少内容快照" })).not.toBeInTheDocument();
    });
    expect(await screen.findByText(/重新拉取完成/)).toBeInTheDocument();
  });

  it("reviewer without edit permission cannot trigger inline pre-translate (M-2)", async () => {
    await useAuthStore.getState().quickLogin("reviewer");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();
    const preTranslateButtons = screen.getAllByRole("button", { name: /^(预翻译|翻译)$/ });
    for (const button of preTranslateButtons) {
      expect(button).toBeDisabled();
    }
  });
});
