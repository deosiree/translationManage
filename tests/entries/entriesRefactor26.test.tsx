import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { resetAllMockStores } from "@/shared/mock/storage";
import { PRODUCT_TREE_SEED } from "@/shared/product-tree";

function renderEntries(initialPath = "/entries") {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [initialPath] }));
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return { router, ...view };
}

describe("Issue #26 entries workspace refactor acceptance", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
    resetAllMockStores();
  });

  it("AC-1: exposes unified ProductTreeNode types (company/directory/product/module) and Git statuses", async () => {
    expect(PRODUCT_TREE_SEED[0]?.type).toBe("company");
    expect(PRODUCT_TREE_SEED[0]?.children?.[0]?.type).toBe("directory");
    expect(PRODUCT_TREE_SEED[0]?.children?.[0]?.children?.[0]?.type).toBe("product");

    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.queryByLabelText("面包屑导航")).not.toBeInTheDocument();

    // 涵盖 冲突 / 已修改 / 已同步 / 未绑定 四种产品状态及模块状态（仅显示 Icon，无文字与数量）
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
      expect(badge.querySelector("svg")).not.toBeNull();
    }

    // 工具栏降噪：左侧显示「已选 0 条」，无「本地已修改」胶囊，提交/冲突按钮无数字徽章
    expect(screen.getByTestId("toolbar-selection-summary")).toHaveTextContent(/已选\s*0\s*条/);
    expect(screen.queryByText(/本地已修改/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "提交" })).toHaveTextContent(/^提交$/);
    expect(screen.getByRole("button", { name: "冲突" })).toHaveTextContent(/^冲突$/);
  });

  it("AC-2 & AC-7: decouples language filter from column settings, hides status cols by default, and supports 条件设置 + 近似查询", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    // 顶部三组按钮 + 查询区文案
    expect(screen.getByRole("group", { name: "Git 组" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "表格组" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "布局组" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "条件设置" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "近似查询" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "展示条件" })).not.toBeInTheDocument();

    // 默认隐藏各类 xx状态 列
    expect(screen.queryByRole("columnheader", { name: "英文审核状态" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "中文审核状态" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "英文差异状态" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "中文差异状态" })).not.toBeInTheDocument();

    // 查询区全部下拉框均为可输入多选下拉框（无原生 <select>），支持输入过滤、多选与移除标签，且与列设置完全独立
    expect(document.querySelectorAll("form select")).toHaveLength(0);
    const langCombo = screen.getByRole("combobox", { name: "翻译语种" });
    fireEvent.click(langCombo);
    fireEvent.change(langCombo, { target: { value: "英" } });
    const langListbox = await screen.findByRole("listbox", { name: "翻译语种选项" });
    expect(within(langListbox).getAllByRole("option")).toHaveLength(1);
    fireEvent.click(within(langListbox).getByRole("option", { name: "英文" }));
    fireEvent.click(within(langListbox).getByRole("option", { name: "俄文" }));
    expect(screen.getByRole("button", { name: "移除 英文" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "移除 俄文" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "移除 俄文" }));
    expect(screen.queryByRole("button", { name: "移除 俄文" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("搜索翻译内容"), { target: { value: "gateway" } });
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    expect(await screen.findByText(/第 1 \/ 9 页，共 172 条/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "列设置" }));
    for (const label of ["英文翻译", "俄文翻译", "西文翻译", "法文翻译", "中文翻译"]) {
      const cb = screen.getByLabelText(label) as HTMLInputElement;
      expect(cb).toBeEnabled();
      expect(cb).toBeChecked();
    }
    for (const label of [
      "英文差异状态",
      "俄文差异状态",
      "西文差异状态",
      "法文差异状态",
      "中文差异状态",
    ]) {
      const cb = screen.getByLabelText(label) as HTMLInputElement;
      expect(cb).toBeEnabled();
      expect(cb).not.toBeChecked();
    }
    fireEvent.click(screen.getByRole("button", { name: "列设置" }));

    // 近似查询直接作用于主表格，按相似度降序展示
    fireEvent.click(screen.getByRole("button", { name: "重置" }));
    fireEvent.change(screen.getByPlaceholderText("输入词条或 Key"), {
      target: { value: "网关状态" },
    });
    fireEvent.click(screen.getByRole("button", { name: "近似查询" }));
    expect(await screen.findByText(/近似查询结果：/)).toBeInTheDocument();
    expect((await screen.findAllByText(/相似度 \d+%/)).length).toBeGreaterThan(0);
  }, 15000);

  it("AC-3: replaces 是否修改 with 差异状态 filtering and highlights conflict/modified cells", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    // 「是否修改」复选框及其条件设置项已下线
    expect(screen.queryByLabelText("是否修改")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "条件设置" }));
    expect(screen.queryByLabelText("是否修改")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "差异状态" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "条件设置" }));

    // 冲突 tag 改为红色背景高亮样式
    const conflictTags = Array.from(document.querySelectorAll("td span")).filter(
      (el) => el.textContent === "冲突"
    );
    expect(conflictTags.length).toBeGreaterThan(0);
    expect(conflictTags[0]).toHaveClass("bg-red-100/80", "font-medium", "text-red-950");

    // 差异状态查询条件选项覆盖 4 原子态 + 全部 + 未同步的所有状态
    const diffCombo = screen.getByRole("combobox", { name: "差异状态" });
    fireEvent.click(diffCombo);
    const diffListbox = await screen.findByRole("listbox", { name: "差异状态选项" });
    expect(
      within(diffListbox)
        .getAllByRole("option")
        .map((el) => el.textContent?.trim())
    ).toEqual(["已同步", "已提交", "修改待提交", "有冲突", "全部", "未同步的所有状态"]);
    fireEvent.click(within(diffListbox).getByRole("option", { name: "未同步的所有状态" }));
    fireEvent.keyDown(diffCombo, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    expect(await screen.findByText(/共 10 条/)).toBeInTheDocument();

    // 开启英文差异状态列后，未同步词条按状态渲染并高亮
    fireEvent.click(screen.getByRole("button", { name: "列设置" }));
    fireEvent.click(screen.getByLabelText("英文差异状态"));
    fireEvent.click(screen.getByRole("button", { name: "列设置" }));
    expect(await screen.findByRole("columnheader", { name: "英文差异状态" })).toBeInTheDocument();

    const conflictCells = document.querySelectorAll('td[data-diff-status="conflict"]');
    const modifiedCells = document.querySelectorAll('td[data-diff-status="modified"]');
    const committedCells = document.querySelectorAll('td[data-diff-status="committed"]');
    expect(conflictCells).toHaveLength(2);
    expect(modifiedCells).toHaveLength(2);
    expect(committedCells).toHaveLength(1);
    expect(conflictCells[0]?.querySelector("span")).toHaveClass(
      "bg-red-100/80",
      "font-medium",
      "text-red-950"
    );
    expect(modifiedCells[0]?.querySelector("span")).toHaveClass(
      "bg-amber-100/80",
      "font-medium",
      "text-amber-950"
    );
    expect(committedCells[0]?.querySelector("span")).toHaveClass(
      "bg-blue-100/80",
      "font-medium",
      "text-blue-950"
    );
    expect(conflictCells[0]).toHaveTextContent("有冲突");
    expect(modifiedCells[0]).toHaveTextContent("修改待提交");
    expect(committedCells[0]).toHaveTextContent("已提交");
  });

  it("AC-4: supports context menu create directory, create product with git toggle, and edit node", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    // 右键部门节点创建目录
    const deptBtn = screen.getByRole("button", { name: "通用平台部" });
    fireEvent.contextMenu(deptBtn);
    const menu = await screen.findByRole("menu", { name: "节点菜单 通用平台部" });
    fireEvent.click(within(menu).getByRole("menuitem", { name: "创建目录" }));
    expect(await screen.findByRole("dialog", { name: "创建目录" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("目录名称"), { target: { value: "新业务目录" } });
    fireEvent.click(screen.getByRole("button", { name: "确认" }));
    expect(await screen.findByRole("button", { name: "新业务目录" })).toBeInTheDocument();

    // 右键新目录创建产品并取消绑定 Git
    fireEvent.contextMenu(screen.getByRole("button", { name: "新业务目录" }));
    const dirMenu = await screen.findByRole("menu", { name: "节点菜单 新业务目录" });
    fireEvent.click(within(dirMenu).getByRole("menuitem", { name: "创建产品" }));
    const prodDialog = await screen.findByRole("dialog", { name: "创建产品" });
    fireEvent.change(within(prodDialog).getByLabelText("产品名称"), {
      target: { value: "本地实验产品" },
    });
    const gitSwitch = within(prodDialog).getByLabelText("是否需要绑定 Git") as HTMLInputElement;
    expect(gitSwitch).toBeChecked();
    expect(within(prodDialog).getByLabelText("分支绝对路径")).toBeInTheDocument();
    expect(within(prodDialog).getByRole("button", { name: "移除 英文" })).toBeInTheDocument();
    fireEvent.click(gitSwitch);
    expect(gitSwitch).not.toBeChecked();
    expect(within(prodDialog).queryByLabelText("分支绝对路径")).not.toBeInTheDocument();
    fireEvent.click(within(prodDialog).getByRole("button", { name: "确认" }));

    expect(await screen.findByText(/已创建产品「本地实验产品」（未绑定 Git）/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "拉取" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "推送" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "提交" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "同步" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "冲突" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "历史版本比对" })).toBeInTheDocument();

    // 右键编辑产品改为绑定 Git，输入分支绝对路径自动拆解仓库地址和远端分支
    fireEvent.contextMenu(screen.getByRole("button", { name: "本地实验产品" }));
    const prodMenu = await screen.findByRole("menu", { name: "节点菜单 本地实验产品" });
    fireEvent.click(within(prodMenu).getByRole("menuitem", { name: "编辑" }));
    const editDialog = await screen.findByRole("dialog", { name: "编辑产品" });
    fireEvent.click(within(editDialog).getByLabelText("是否需要绑定 Git"));
    const branchUrlInput = within(editDialog).getByLabelText("分支绝对路径");
    fireEvent.change(branchUrlInput, {
      target: { value: "https://gitlab.example.com/i18n/local-exp/-/tree/release/2.0" },
    });
    expect(within(editDialog).getByLabelText("仓库地址")).toHaveValue(
      "https://gitlab.example.com/i18n/local-exp.git"
    );
    expect(within(editDialog).getByLabelText("远端分支")).toHaveValue("release/2.0");
    fireEvent.click(within(editDialog).getByRole("button", { name: "确认" }));

    await waitFor(() => {
      const prodBtn = screen.getByRole("button", { name: "本地实验产品" });
      expect(prodBtn.querySelector("[data-git-status]")).toHaveAttribute(
        "data-git-status",
        "synced"
      );
    });
    expect(screen.queryByRole("button", { name: "拉取" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "历史版本比对" })).toBeInTheDocument();

    // 再次打开编辑确认绑定信息与语种完整回显
    fireEvent.contextMenu(screen.getByRole("button", { name: "本地实验产品" }));
    const reopenMenu = await screen.findByRole("menu", { name: "节点菜单 本地实验产品" });
    fireEvent.click(within(reopenMenu).getByRole("menuitem", { name: "编辑" }));
    const reopenedDialog = await screen.findByRole("dialog", { name: "编辑产品" });
    expect(within(reopenedDialog).getByLabelText("仓库地址")).toHaveValue(
      "https://gitlab.example.com/i18n/local-exp.git"
    );
    expect(within(reopenedDialog).getByLabelText("远端分支")).toHaveValue("release/2.0");
    expect(within(reopenedDialog).getByRole("button", { name: "移除 中文" })).toBeInTheDocument();
    fireEvent.click(within(reopenedDialog).getByRole("button", { name: "取消" }));
  }, 15000);

  it("AC-5 & AC-6: switches to conflict/history modes, disables tree context menu, resolves conflicts at row and file level, and returns via back button losslessly", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    // 先保留一个筛选，验证返回表格视图无损恢复
    fireEvent.change(screen.getByPlaceholderText("输入词条或 Key"), { target: { value: "alarm" } });
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    expect(await screen.findByText(/第 1 \/ 11 页，共 201 条/)).toBeInTheDocument();

    // 切换到历史版本比对模式：复用冲突解决页面结构，无全局面包屑并在顶部提供「后退」
    fireEvent.click(screen.getByRole("button", { name: "历史版本比对" }));
    const historyView = await screen.findByRole("region", { name: "历史版本比对视图" });
    expect(historyView).toBeInTheDocument();
    expect(screen.queryByLabelText("面包屑导航")).not.toBeInTheDocument();
    expect(screen.queryByText("范围选择模式（右键已禁用）")).not.toBeInTheDocument();
    expect(within(historyView).getByRole("button", { name: "后退" })).toBeInTheDocument();
    expect(
      await within(historyView).findByRole("columnheader", { name: "词条" })
    ).toBeInTheDocument();
    const historyHeaders = Array.from(historyView.querySelectorAll("thead th")).map((th) =>
      th.textContent?.trim()
    );
    expect(historyHeaders).toEqual(["词条", "Comment", "语种", "Git 端翻译", "变更", "DB 端翻译"]);
    expect(
      within(historyView).queryByRole("columnheader", { name: "Tag" })
    ).not.toBeInTheDocument();
    expect(
      within(historyView).queryByRole("columnheader", { name: "词条来源" })
    ).not.toBeInTheDocument();
    // 标题旁不重复显示产品名
    expect(historyView.querySelector("span.font-semibold.text-slate-800")).toBeNull();
    expect(
      within(historyView).queryByRole("columnheader", { name: "基线翻译" })
    ).not.toBeInTheDocument();
    expect(
      within(historyView).queryByRole("columnheader", { name: "当前翻译" })
    ).not.toBeInTheDocument();
    // 历史版本比对为只读 diff 视图：无操作列、无行级/整表决策按钮、无冲突摘要 tag
    expect(
      within(historyView).queryByRole("columnheader", { name: "操作" })
    ).not.toBeInTheDocument();
    expect(
      within(historyView).queryByRole("button", { name: /用 Git|用 DB/ })
    ).not.toBeInTheDocument();
    expect(within(historyView).queryByTestId("conflict-table-summary")).not.toBeInTheDocument();
    expect(within(historyView).queryByTestId("history-table-summary")).not.toBeInTheDocument();
    const historySearchForm = within(historyView).getByRole("form", { name: "冲突查询区" });
    // 默认只显示 词条/语种/翻译 三个条件
    expect(within(historySearchForm).getByLabelText("词条")).toBeInTheDocument();
    expect(within(historySearchForm).getByRole("combobox", { name: "语种" })).toBeInTheDocument();
    expect(within(historySearchForm).getByLabelText("翻译")).toBeInTheDocument();
    expect(
      within(historySearchForm).queryByRole("combobox", { name: "变更" })
    ).not.toBeInTheDocument();
    expect(
      within(historySearchForm).queryByRole("combobox", { name: "词条来源" })
    ).not.toBeInTheDocument();
    expect(within(historySearchForm).queryByLabelText("Tag")).not.toBeInTheDocument();
    expect(within(historySearchForm).queryByLabelText("Comment")).not.toBeInTheDocument();
    // 条件设置默认勾选 词条/语种/翻译，开启「变更」后出现变更筛选
    fireEvent.click(within(historyView).getByRole("button", { name: "条件设置" }));
    for (const label of ["词条", "语种", "翻译"]) {
      expect(within(historyView).getByRole("checkbox", { name: label })).toBeChecked();
    }
    for (const label of ["词条来源", "Tag", "Comment", "变更"]) {
      expect(within(historyView).getByRole("checkbox", { name: label })).not.toBeChecked();
    }
    fireEvent.click(within(historyView).getByRole("checkbox", { name: "变更" }));
    fireEvent.click(within(historyView).getByRole("button", { name: "条件设置" }));
    const historyChangeCombo = within(historySearchForm).getByRole("combobox", { name: "变更" });
    expect(historyChangeCombo).toBeInTheDocument();
    fireEvent.click(historyChangeCombo);
    const historyChangeListbox = await within(historySearchForm).findByRole("listbox", {
      name: "变更选项",
    });
    expect(
      within(historyChangeListbox)
        .getAllByRole("option")
        .map((option) => option.textContent?.trim())
    ).toEqual(["冲突", "新增", "修改", "删除"]);
    expect(within(historyView).getByLabelText("选择历史基线 Commit")).toBeInTheDocument();
    expect(within(historyView).getByRole("button", { name: "导出" })).toBeInTheDocument();
    expect(within(historyView).queryByRole("button", { name: "导出差异" })).not.toBeInTheDocument();
    // 列设置默认勾选六列，可切换显示 Tag / 词条来源
    fireEvent.click(within(historyView).getByRole("button", { name: "列设置" }));
    for (const label of ["词条", "Comment", "语种", "Git 端翻译", "变更", "DB 端翻译"]) {
      expect(within(historyView).getByRole("checkbox", { name: label })).toBeChecked();
    }
    for (const label of ["Tag", "词条来源"]) {
      expect(within(historyView).getByRole("checkbox", { name: label })).not.toBeChecked();
    }
    fireEvent.click(within(historyView).getByRole("checkbox", { name: "Tag" }));
    fireEvent.click(within(historyView).getByRole("checkbox", { name: "词条来源" }));
    expect(within(historyView).getByRole("columnheader", { name: "Tag" })).toBeInTheDocument();
    expect(within(historyView).getByRole("columnheader", { name: "词条来源" })).toBeInTheDocument();
    fireEvent.click(within(historyView).getByRole("checkbox", { name: "Tag" }));
    fireEvent.click(within(historyView).getByRole("checkbox", { name: "词条来源" }));
    fireEvent.click(within(historyView).getByRole("button", { name: "列设置" }));
    expect(screen.queryByText(/译文|词条\s*Key/)).not.toBeInTheDocument();

    fireEvent.contextMenu(screen.getByRole("button", { name: "通用平台部" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    // 通过顶部「后退」按钮返回表格视图并确认筛选条件保留
    fireEvent.click(within(historyView).getByRole("button", { name: "后退" }));
    expect(await screen.findByRole("group", { name: "Git 组" })).toBeInTheDocument();
    expect(await screen.findByText(/第 1 \/ 11 页，共 201 条/)).toBeInTheDocument();
    expect(screen.queryByLabelText("面包屑导航")).not.toBeInTheDocument();

    // 切换到极简冲突解决模式（单表 + 查询区 + 顶部后退）
    fireEvent.click(screen.getByRole("button", { name: "冲突" }));
    const conflictView = await screen.findByRole("region", { name: "冲突解决视图" });
    expect(conflictView).toBeInTheDocument();
    expect(screen.queryByLabelText("面包屑导航")).not.toBeInTheDocument();
    expect(within(conflictView).getByRole("button", { name: "后退" })).toBeInTheDocument();
    expect(screen.queryByText("范围选择模式（右键已禁用）")).not.toBeInTheDocument();
    expect(within(conflictView).queryByLabelText("视图面包屑")).not.toBeInTheDocument();

    // 确认无冗余终端、多视图切换或右侧树，且仅合并为一张表格
    expect(screen.queryByLabelText("终端命令")).not.toBeInTheDocument();
    expect(screen.queryByText(/更改（自动采用/)).not.toBeInTheDocument();
    expect(await within(conflictView).findAllByRole("table")).toHaveLength(1);

    // 校验新表头与文案收口：变更位于 Git 端翻译与 DB 端翻译之间（不含译文/词条 Key）
    const conflictHeaders = Array.from(conflictView.querySelectorAll("thead th")).map((th) =>
      th.textContent?.trim()
    );
    expect(conflictHeaders).toEqual([
      "词条",
      "Comment",
      "语种",
      "Git 端翻译",
      "变更",
      "DB 端翻译",
      "操作",
    ]);
    expect(
      within(conflictView).queryByRole("columnheader", { name: "Tag" })
    ).not.toBeInTheDocument();
    expect(
      within(conflictView).queryByRole("columnheader", { name: "词条来源" })
    ).not.toBeInTheDocument();
    expect(conflictView.querySelector("span.font-semibold.text-slate-800")).toBeNull();
    // 词条列不再显示 Key 副标题
    expect(within(conflictView).queryByText("alarm.device.offline.0001")).not.toBeInTheDocument();
    expect(within(conflictView).queryByText(/译文|词条\s*Key/)).not.toBeInTheDocument();

    expect(screen.getByTestId("conflict-table-summary")).toHaveTextContent("共 6 条 · 未解决 6 条");

    // 查询区默认只显示 词条/语种/翻译；通过条件设置开启 词条来源 与 变更
    const conflictSearchForm = within(conflictView).getByRole("form", { name: "冲突查询区" });
    expect(conflictSearchForm.querySelectorAll("select")).toHaveLength(0);
    expect(within(conflictSearchForm).getByLabelText("词条")).toBeInTheDocument();
    expect(within(conflictSearchForm).getByRole("combobox", { name: "语种" })).toBeInTheDocument();
    expect(within(conflictSearchForm).getByLabelText("翻译")).toBeInTheDocument();
    expect(
      within(conflictSearchForm).queryByRole("combobox", { name: "词条来源" })
    ).not.toBeInTheDocument();
    expect(
      within(conflictSearchForm).queryByRole("combobox", { name: "变更" })
    ).not.toBeInTheDocument();
    fireEvent.click(within(conflictView).getByRole("button", { name: "条件设置" }));
    for (const label of ["词条", "语种", "翻译"]) {
      expect(within(conflictView).getByRole("checkbox", { name: label })).toBeChecked();
    }
    for (const label of ["词条来源", "Tag", "Comment", "变更"]) {
      expect(within(conflictView).getByRole("checkbox", { name: label })).not.toBeChecked();
    }
    fireEvent.click(within(conflictView).getByRole("checkbox", { name: "词条来源" }));
    fireEvent.click(within(conflictView).getByRole("checkbox", { name: "变更" }));
    fireEvent.click(within(conflictView).getByRole("button", { name: "条件设置" }));
    expect(within(conflictSearchForm).getByRole("combobox", { name: "变更" })).toBeInTheDocument();
    const sourceCombo = within(conflictSearchForm).getByRole("combobox", { name: "词条来源" });
    fireEvent.click(sourceCombo);
    fireEvent.change(sourceCombo, { target: { value: "alarm" } });
    const sourceListbox = await within(conflictSearchForm).findByRole("listbox", {
      name: "词条来源选项",
    });
    expect(within(sourceListbox).getAllByRole("option")).toHaveLength(1);
    fireEvent.click(within(sourceListbox).getByRole("option", { name: "alarm_panel.ts" }));
    expect(
      within(conflictSearchForm).getByRole("button", { name: "移除 alarm_panel.ts" })
    ).toBeInTheDocument();
    fireEvent.click(within(conflictSearchForm).getByRole("button", { name: "查询" }));
    expect(screen.getByTestId("conflict-table-summary")).toHaveTextContent("共 3 条 · 未解决 3 条");

    // 行级决策：alarm.device.offline.0001 用 Git
    fireEvent.click(
      screen.getByRole("button", { name: "词条 alarm.device.offline.0001 (en) 用 Git" })
    );
    await waitFor(() => {
      expect(screen.getByTestId("conflict-table-summary")).toHaveTextContent(
        "共 3 条 · 未解决 2 条"
      );
    });

    // 整表批量决策（仅针对当前筛选出的 3 条）：用 DB
    fireEvent.click(screen.getByRole("button", { name: "当前表格批量用 DB" }));
    await waitFor(() => {
      expect(screen.getByTestId("conflict-table-summary")).toHaveTextContent(
        "共 3 条 · 已全部解决"
      );
    });

    // 重置筛选恢复全部 6 条（剩余 3 条未解决），再用批量用 Git 全部解决
    fireEvent.click(within(conflictSearchForm).getByRole("button", { name: "重置" }));
    expect(screen.getByTestId("conflict-table-summary")).toHaveTextContent("共 6 条 · 未解决 3 条");
    fireEvent.click(screen.getByRole("button", { name: "当前表格批量用 Git" }));
    await waitFor(() => {
      expect(screen.getByTestId("conflict-table-summary")).toHaveTextContent(
        "共 6 条 · 已全部解决"
      );
    });
    await waitFor(() => {
      expect(screen.getByTestId("product-status-prod-develop")).toHaveAttribute(
        "data-git-status",
        "modified"
      );
    });

    // 通过顶部「后退」按钮回到词条表格
    fireEvent.click(within(conflictView).getByRole("button", { name: "后退" }));
    expect(await screen.findByRole("group", { name: "Git 组" })).toBeInTheDocument();
    expect(screen.queryByLabelText("面包屑导航")).not.toBeInTheDocument();
  }, 15000);

  it("AC-10: history diff is read-only, reflects conflict resolution state, and shows push only when resolved", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "历史版本比对" }));
    const historyView = await screen.findByRole("region", { name: "历史版本比对视图" });
    expect(
      await within(historyView).findByRole("columnheader", { name: "词条" })
    ).toBeInTheDocument();

    // 初始：未解决冲突行显示「冲突」，非冲突行显示 diff 类型；只读视图无决策按钮、无摘要 tag、无推送
    expect(historyView.querySelectorAll('tbody tr[data-change="conflict"]')).toHaveLength(3);
    expect(historyView.querySelectorAll('tbody tr[data-change="modified"]')).toHaveLength(3);
    expect(
      within(historyView).queryByRole("columnheader", { name: "操作" })
    ).not.toBeInTheDocument();
    expect(
      within(historyView).queryByRole("button", { name: /用 Git|用 DB/ })
    ).not.toBeInTheDocument();
    expect(within(historyView).queryByTestId("conflict-table-summary")).not.toBeInTheDocument();
    expect(within(historyView).queryByTestId("history-table-summary")).not.toBeInTheDocument();
    expect(within(historyView).queryByRole("button", { name: "推送" })).not.toBeInTheDocument();

    // 历史查询区默认不显示「变更」，通过条件设置开启后支持 冲突/新增/修改/删除 筛选
    const historyForm = within(historyView).getByRole("form", { name: "冲突查询区" });
    expect(within(historyForm).queryByRole("combobox", { name: "变更" })).not.toBeInTheDocument();
    fireEvent.click(within(historyView).getByRole("button", { name: "条件设置" }));
    fireEvent.click(within(historyView).getByRole("checkbox", { name: "变更" }));
    fireEvent.click(within(historyView).getByRole("button", { name: "条件设置" }));
    const historyChangeCombo = within(historyForm).getByRole("combobox", { name: "变更" });
    fireEvent.click(historyChangeCombo);
    const historyChangeListbox = await within(historyForm).findByRole("listbox", {
      name: "变更选项",
    });
    fireEvent.click(within(historyChangeListbox).getByRole("option", { name: "冲突" }));
    fireEvent.click(within(historyForm).getByRole("button", { name: "查询" }));
    await waitFor(() => {
      expect(historyView.querySelectorAll("tbody tr")).toHaveLength(3);
    });
    fireEvent.click(within(historyForm).getByRole("button", { name: "重置" }));
    await waitFor(() => {
      expect(historyView.querySelectorAll("tbody tr")).toHaveLength(6);
    });

    // 冲突解决动作只在冲突解决视图完成：0001 用 Git（历史行消失）、0006 用 DB（显示新增）、0005 用 DB（显示修改）
    fireEvent.click(within(historyView).getByRole("button", { name: "后退" }));
    await screen.findByRole("group", { name: "Git 组" });
    fireEvent.click(screen.getByRole("button", { name: "冲突" }));
    const conflictView = await screen.findByRole("region", { name: "冲突解决视图" });
    expect(await within(conflictView).findByTestId("conflict-table-summary")).toHaveTextContent(
      "共 6 条 · 未解决 6 条"
    );

    fireEvent.click(
      within(conflictView).getByRole("button", {
        name: "词条 alarm.device.offline.0001 (en) 用 Git",
      })
    );
    await waitFor(() => {
      expect(within(conflictView).getByTestId("conflict-table-summary")).toHaveTextContent(
        "共 6 条 · 未解决 5 条"
      );
    });
    fireEvent.click(
      within(conflictView).getByRole("button", {
        name: "词条 alarm.device.offline.0006 (ru) 用 DB",
      })
    );
    await waitFor(() => {
      expect(within(conflictView).getByTestId("conflict-table-summary")).toHaveTextContent(
        "共 6 条 · 未解决 4 条"
      );
    });
    fireEvent.click(
      within(conflictView).getByRole("button", {
        name: "词条 common.action.confirm.0005 (en) 用 DB",
      })
    );
    await waitFor(() => {
      expect(within(conflictView).getByTestId("conflict-table-summary")).toHaveTextContent(
        "共 6 条 · 未解决 3 条"
      );
    });

    // 尚有未解决冲突：历史视图显示真实 diff 状态，但隐藏推送按钮
    fireEvent.click(within(conflictView).getByRole("button", { name: "后退" }));
    await screen.findByRole("group", { name: "Git 组" });
    fireEvent.click(screen.getByRole("button", { name: "历史版本比对" }));
    const partialHistoryView = await screen.findByRole("region", { name: "历史版本比对视图" });
    await waitFor(() => {
      expect(partialHistoryView.querySelectorAll("tbody tr")).toHaveLength(5);
    });
    expect(
      partialHistoryView.querySelector('tbody tr[data-entry-key="alarm.device.offline.0001"]')
    ).toBeNull();
    const addedRow = partialHistoryView.querySelector(
      'tbody tr[data-entry-key="alarm.device.offline.0006"]'
    );
    expect(addedRow).not.toBeNull();
    expect(addedRow).toHaveAttribute("data-change", "added");
    expect(addedRow?.textContent).toContain("新增");
    expect(addedRow?.textContent).not.toContain("冲突");
    const modifiedRow = partialHistoryView.querySelector(
      'tbody tr[data-entry-key="common.action.confirm.0005"]'
    );
    expect(modifiedRow).not.toBeNull();
    expect(modifiedRow).toHaveAttribute("data-change", "modified");
    expect(modifiedRow?.textContent).toContain("修改");
    expect(modifiedRow?.textContent).not.toContain("冲突");
    expect(within(partialHistoryView).queryByText("冲突")).not.toBeInTheDocument();
    expect(
      within(partialHistoryView).queryByRole("button", { name: "推送" })
    ).not.toBeInTheDocument();

    // 回到冲突视图解决剩余 3 条冲突，全部解决后历史视图出现「推送」按钮
    fireEvent.click(within(partialHistoryView).getByRole("button", { name: "后退" }));
    await screen.findByRole("group", { name: "Git 组" });
    fireEvent.click(screen.getByRole("button", { name: "冲突" }));
    const conflictViewAgain = await screen.findByRole("region", { name: "冲突解决视图" });
    expect(
      await within(conflictViewAgain).findByTestId("conflict-table-summary")
    ).toHaveTextContent("共 6 条 · 未解决 3 条");
    for (const buttonName of [
      "词条 alarm.device.offline.0011 (es) 用 Git",
      "词条 common.action.confirm.0010 (fr) 用 Git",
      "词条 common.action.confirm.0015 (zh) 用 Git",
    ]) {
      fireEvent.click(within(conflictViewAgain).getByRole("button", { name: buttonName }));
    }
    await waitFor(() => {
      expect(within(conflictViewAgain).getByTestId("conflict-table-summary")).toHaveTextContent(
        "共 6 条 · 已全部解决"
      );
    });

    fireEvent.click(within(conflictViewAgain).getByRole("button", { name: "后退" }));
    await screen.findByRole("group", { name: "Git 组" });
    fireEvent.click(screen.getByRole("button", { name: "历史版本比对" }));
    const readyHistoryView = await screen.findByRole("region", { name: "历史版本比对视图" });
    const pushBtn = await within(readyHistoryView).findByRole("button", { name: "推送" });
    expect(pushBtn).toHaveClass("border-blue-300", "bg-blue-50", "text-blue-700");
    expect(readyHistoryView.querySelectorAll("tbody tr")).toHaveLength(5);
    expect(within(readyHistoryView).queryByText("冲突")).not.toBeInTheDocument();

    // 推送后提示成功，按钮隐藏，历史 diff 状态保持真实结果
    fireEvent.click(pushBtn);
    expect(await screen.findByText(/已推送产品「develop」历史版本比对结果/)).toBeInTheDocument();
    await waitFor(() => {
      expect(
        within(readyHistoryView).queryByRole("button", { name: "推送" })
      ).not.toBeInTheDocument();
    });
    expect(readyHistoryView.querySelectorAll("tbody tr")).toHaveLength(5);
    expect(
      readyHistoryView.querySelector('tbody tr[data-entry-key="alarm.device.offline.0006"]')
    ).toHaveAttribute("data-change", "added");
    expect(within(readyHistoryView).queryByText("冲突")).not.toBeInTheDocument();
  }, 20000);

  it("AC-8: dynamically shows/hides Git actions with 200ms scale-fade motion and enforces AntD blue-white SOP", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    // 验证全工作台按钮配色 SOP（主按钮蓝底、次按钮白底灰框、冲突红框浅红底）
    expect(screen.getByRole("button", { name: "翻译" })).toHaveClass("bg-blue-600", "text-white");
    expect(screen.getByRole("button", { name: "查询" })).toHaveClass("bg-blue-600", "text-white");
    for (const label of ["历史版本比对", "导出", "聚合", "列设置", "条件设置", "重置"]) {
      expect(screen.getByRole("button", { name: label })).toHaveClass(
        "bg-white",
        "border-slate-300"
      );
    }
    expect(screen.getByRole("button", { name: "冲突" })).toHaveClass(
      "border-red-300",
      "bg-red-50",
      "text-red-600"
    );
    expect(screen.getByRole("button", { name: "提交" })).toHaveClass(
      "border-blue-300",
      "bg-blue-50",
      "text-blue-700"
    );

    // 1. 已同步产品（6.2.0）：仅常驻「历史版本比对」
    fireEvent.click(screen.getByRole("button", { name: "6.2.0" }));
    expect(await screen.findByRole("button", { name: "历史版本比对" })).toBeInTheDocument();
    await waitFor(() => {
      for (const actionName of ["拉取", "推送", "同步", "提交", "冲突"]) {
        expect(screen.queryByRole("button", { name: actionName })).not.toBeInTheDocument();
      }
    });

    // 行内修改一条词条 -> 「提交」按 200ms 缩放淡入出现 -> 提交确认 -> 「提交」消失、「推送」出现 -> 推送后消失
    const editButtons = await screen.findAllByRole("button", { name: "编辑" });
    fireEvent.click(editButtons[0]);
    fireEvent.change(screen.getByLabelText("编辑英文翻译"), {
      target: { value: "Updated 6.2.0 text" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    const commitBtn = await screen.findByRole("button", { name: "提交" });
    expect(commitBtn).toHaveClass("git-action-btn-motion", "border-blue-300", "bg-blue-50");
    expect(commitBtn.closest(".git-action-slot")).toHaveAttribute("data-motion-state", "entering");

    fireEvent.click(commitBtn);
    const commitDialog = await screen.findByRole("dialog", { name: "提交词条改动" });
    fireEvent.click(within(commitDialog).getByRole("button", { name: "确认提交" }));

    const pushBtn = await screen.findByRole("button", { name: "推送" });
    expect(pushBtn).toHaveClass("git-action-btn-motion", "border-blue-300", "bg-blue-50");
    expect(pushBtn.closest(".git-action-slot")).toHaveAttribute("data-motion-state", "entering");
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "提交" })).not.toBeInTheDocument();
    });

    fireEvent.click(pushBtn);
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "推送" })).not.toBeInTheDocument();
    });

    // 2. 仅远端有更新（mon-cn-1.9.5）：显示「拉取」，拉取后消失
    fireEvent.click(screen.getByRole("button", { name: "mon-cn-1.9.5" }));
    const pullBtn = await screen.findByRole("button", { name: "拉取" });
    expect(pullBtn).toHaveClass("git-action-btn-motion", "border-blue-300", "bg-blue-50");
    fireEvent.click(pullBtn);
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "拉取" })).not.toBeInTheDocument();
    });

    // 3. 既有拉取又有推送（toolBox_develop版本）：仅显示「同步」，隐藏「拉取」「推送」
    fireEvent.click(screen.getByRole("button", { name: "toolBox_develop版本" }));
    const syncBtn = await screen.findByRole("button", { name: "同步" });
    expect(syncBtn).toHaveClass("git-action-btn-motion", "border-blue-300", "bg-blue-50");
    expect(screen.queryByRole("button", { name: "拉取" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "推送" })).not.toBeInTheDocument();
    fireEvent.click(syncBtn);
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "同步" })).not.toBeInTheDocument();
    });

    // 4. 有本地修改 + 远端更新（mon-cn-1.12.0）：拉取与提交同时存在时直接合并为「同步」，提交同步触发冲突后显示「冲突」
    fireEvent.click(screen.getByRole("button", { name: "mon-cn-1.12.0" }));
    const mergedSyncBtn = await screen.findByRole("button", { name: "同步" });
    expect(mergedSyncBtn.closest(".git-action-slot")).toHaveAttribute(
      "data-motion-state",
      "entering"
    );
    expect(screen.queryByRole("button", { name: "拉取" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "提交" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "推送" })).not.toBeInTheDocument();

    fireEvent.click(mergedSyncBtn);
    const syncCommitDialog = await screen.findByRole("dialog", { name: "提交并同步词条改动" });
    fireEvent.click(within(syncCommitDialog).getByRole("button", { name: "确认并同步" }));

    const conflictBtn = await screen.findByRole("button", { name: "冲突" });
    expect(conflictBtn).toHaveClass("border-red-300", "bg-red-50", "text-red-600");
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "同步" })).not.toBeInTheDocument();
    });
  }, 20000);

  it("AC-9: enforces table/tree decluttering and PatternSearchInput across main and conflict views", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    // 产品树不渲染「产品树多选」描述性次标题；主查询区不含「精确匹配」
    expect(screen.queryByText("产品树多选")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("精确匹配")).not.toBeInTheDocument();

    // 主表去掉「产品/分支」列，且「Comment」位于「词条」左侧
    const table = screen.getByRole("table");
    const headers = Array.from(table.querySelectorAll("thead th")).map((th) =>
      th.textContent?.trim()
    );
    expect(headers).not.toContain("产品/分支");
    const commentIdx = headers.indexOf("Comment");
    const entryIdx = headers.indexOf("词条");
    expect(commentIdx).toBeGreaterThan(-1);
    expect(entryIdx).toBeGreaterThan(commentIdx);

    // 词条列无「已修改」胶囊与 mono key，修改单元格无边框仅背景色高亮
    const tbody = table.querySelector("tbody");
    expect(tbody).not.toBeNull();
    if (tbody) {
      expect(within(tbody).queryByText("已修改")).not.toBeInTheDocument();
      expect(within(tbody).queryByText("sync.baseline.conflict.0002")).not.toBeInTheDocument();
    }
    const modifiedCell = document.querySelector('td[data-modified="true"]');
    expect(modifiedCell).not.toBeNull();
    expect(modifiedCell).toHaveClass("bg-amber-100/80");
    expect(modifiedCell).not.toHaveClass("ring-1", "ring-amber-300");

    // 词条列冲突 tag 为红色背景高亮样式（无边框）
    const conflictTag = Array.from(document.querySelectorAll("td span")).find(
      (el) => el.textContent === "冲突"
    );
    expect(conflictTag).not.toBeUndefined();
    expect(conflictTag).toHaveClass("bg-red-100/80", "font-medium", "text-red-950");
    expect(conflictTag).not.toHaveClass("border", "ring-1");

    fireEvent.click(screen.getByRole("button", { name: "条件设置" }));
    fireEvent.click(screen.getByLabelText("Comment"));
    fireEvent.click(screen.getByRole("button", { name: "条件设置" }));

    const entryInput = screen.getByLabelText("词条");
    const entryCaseBtn = screen.getByRole("button", { name: "词条 区分大小写" });
    const entryWholeBtn = screen.getByRole("button", { name: "词条 全字匹配" });
    const entryRegexBtn = screen.getByRole("button", { name: "词条 使用正则表达式" });
    const translateCaseBtn = screen.getByRole("button", { name: "翻译结果 区分大小写" });
    const commentCaseBtn = screen.getByRole("button", { name: "Comment 区分大小写" });

    // 区分大小写：大写 ALARM 应命中 0 条；关闭后恢复 201 条
    fireEvent.click(entryCaseBtn);
    expect(entryCaseBtn).toHaveAttribute("aria-pressed", "true");
    expect(translateCaseBtn).toHaveAttribute("aria-pressed", "false");
    expect(commentCaseBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.change(entryInput, { target: { value: "ALARM" } });
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    expect(await screen.findByText(/共 0 条/)).toBeInTheDocument();

    fireEvent.click(entryCaseBtn);
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    expect(await screen.findByText(/共 201 条/)).toBeInTheDocument();

    // 全字匹配：ala 不应命中 alarm；alarm 应命中 201 条
    fireEvent.click(entryWholeBtn);
    fireEvent.change(entryInput, { target: { value: "ala" } });
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    expect(await screen.findByText(/共 0 条/)).toBeInTheDocument();

    fireEvent.change(entryInput, { target: { value: "alarm" } });
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    expect(await screen.findByText(/共 201 条/)).toBeInTheDocument();
    fireEvent.click(entryWholeBtn);

    // 正则模式：非法正则弹出 role="alert"，合法正则精确筛选 1 条
    fireEvent.click(entryRegexBtn);
    fireEvent.change(entryInput, { target: { value: "[unclosed" } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/正则表达式无效/);
    fireEvent.change(entryInput, { target: { value: "^alarm\\.device\\.offline\\.0001$" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    expect(await screen.findByText(/共 1 条/)).toBeInTheDocument();

    // 冲突解决查询区同样使用 PatternSearchInput（Tag 默认隐藏，先通过条件设置开启）
    fireEvent.click(screen.getByRole("button", { name: "冲突" }));
    const conflictView = await screen.findByRole("region", { name: "冲突解决视图" });
    const conflictForm = within(conflictView).getByRole("form", { name: "冲突查询区" });
    expect(within(conflictForm).queryByLabelText("Tag")).not.toBeInTheDocument();
    fireEvent.click(within(conflictView).getByRole("button", { name: "条件设置" }));
    fireEvent.click(within(conflictView).getByRole("checkbox", { name: "Tag" }));
    fireEvent.click(within(conflictView).getByRole("button", { name: "条件设置" }));
    fireEvent.click(within(conflictForm).getByRole("button", { name: "Tag 使用正则表达式" }));
    fireEvent.change(within(conflictForm).getByLabelText("Tag"), {
      target: { value: "^alarm$" },
    });
    fireEvent.click(within(conflictForm).getByRole("button", { name: "查询" }));
    expect(screen.getByTestId("conflict-table-summary")).toHaveTextContent("共 3 条 · 未解决 3 条");
  }, 20000);
});
