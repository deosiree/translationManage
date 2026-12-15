import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { resetAllMockStores } from "@/shared/mock/storage";

function renderAt(path: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return { router, ...view };
}

describe("modules/sync SyncPage V3 integration", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
    resetAllMockStores();
  });

  it("renders axiomatic stripped layout without dashboard/permission-edit tabs and runs core flows", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt("/sync");

    expect(await screen.findByText("GitLab 同步管理工作台")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "数据库翻译状态" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Git 翻译状态" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("演示身份")).not.toBeInTheDocument();

    expect(await screen.findByRole("tab", { name: "绑定关系与提交对比" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "历史版本比对" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "有效权限（只读）" })).toBeInTheDocument();

    // Create binding and verify automatic first Pull enters queue
    fireEvent.click(screen.getByRole("button", { name: "新建绑定" }));
    expect(await screen.findByRole("dialog", { name: "新建绑定关系" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "保存绑定并拉取" }));
    expect(await screen.findByText(/首次 Pull 已就绪/)).toBeInTheDocument();

    // Pending commit validation & submission
    fireEvent.click(screen.getByRole("button", { name: "提交并推送" }));
    expect(await screen.findByRole("dialog", { name: "提交并推送" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "确认提交并推送" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("提交说明不能为空");

    fireEvent.change(screen.getByPlaceholderText("请输入本次译文修改的提交说明..."), {
      target: { value: "feat(i18n): 提交本地译文修改" },
    });
    fireEvent.click(screen.getByRole("button", { name: "确认提交并推送" }));
    expect(await screen.findByText(/已提交并推送本地修改/)).toBeInTheDocument();
  });

  it("completes conflict resolution, enforces pull preview gate, and jumps from history diff to /entries", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderAt("/sync");

    await screen.findByText("GitLab 同步管理工作台");

    // Open conflict workbench
    fireEvent.click(screen.getByRole("button", { name: "合并冲突" }));
    expect(await screen.findByRole("dialog", { name: "合并冲突工作台" })).toBeInTheDocument();

    // Whitelist terminal allows git status and blocks pipe
    const cmdInput = screen.getByLabelText("Git 命令");
    fireEvent.change(cmdInput, { target: { value: "git status" } });
    fireEvent.click(screen.getByRole("button", { name: "执行" }));
    expect(await screen.findByText(/You have unmerged paths/)).toBeInTheDocument();

    fireEvent.change(cmdInput, { target: { value: "git status | grep ts" } });
    fireEvent.click(screen.getByRole("button", { name: "执行" }));
    expect(await screen.findByText(/命令不在白名单中/)).toBeInTheDocument();

    // Resolve file 1 and file 2, then execute sync -> Pull Preview
    fireEvent.click(screen.getByRole("button", { name: "全部接受传入" }));
    const completeBtn1 = screen.getByRole("button", { name: "完成本文件合并" });
    await waitFor(() => expect(completeBtn1).toBeEnabled());
    fireEvent.click(completeBtn1);
    expect(await screen.findByText("已完成")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "全部接受传入" }));
    const completeBtn2 = screen.getByRole("button", { name: "完成本文件合并" });
    await waitFor(() => expect(completeBtn2).toBeEnabled());
    fireEvent.click(completeBtn2);

    const syncBtn = screen.getByRole("button", { name: "同步" });
    await waitFor(() => expect(syncBtn).toBeEnabled());
    fireEvent.click(syncBtn);

    // Pull preview modal: closing does not write back
    expect(await screen.findByRole("dialog", { name: "确认写库" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭" }));
    expect(screen.queryByRole("dialog", { name: "确认写库" })).not.toBeInTheDocument();

    // Reopen pull preview and confirm writeback
    fireEvent.click(screen.getAllByRole("button", { name: "确认写库" })[0]);
    expect(await screen.findByRole("dialog", { name: "确认写库" })).toBeInTheDocument();
    const confirmBtns = screen.getAllByRole("button", { name: "确认写库" });
    fireEvent.click(confirmBtns[confirmBtns.length - 1]);
    expect(await screen.findByText(/已确认写入 B 端分类并更新同步基线/)).toBeInTheDocument();

    // History diff tab: switch commit, verify pending_sync disabled, jump to /entries
    fireEvent.click(screen.getByRole("tab", { name: "历史版本比对" }));
    expect(await screen.findByLabelText("选择历史基线 Commit")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("选择历史基线 Commit"), {
      target: { value: "49a1c22" },
    });

    const syncedCheckbox = await screen.findByLabelText("选择历史增量词条 prod-develop-entry-0001");
    const pendingCheckbox = screen.getByLabelText("选择历史增量词条 prod-develop-entry-0003");
    expect(pendingCheckbox).toBeDisabled();

    fireEvent.click(syncedCheckbox);
    fireEvent.click(screen.getByRole("button", { name: /带选中词条去词条管理（1）/ }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/entries");
    });
    expect(await screen.findByText(/当前仅查看来自同步管理带入的/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "退出仅看选中，恢复全部词条" }));
    expect(await screen.findByText(/共 1001 条/)).toBeInTheDocument();
  });
});
