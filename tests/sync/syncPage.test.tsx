import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { syncRuntimeMockStore } from "@/modules/sync/adapters/mockSyncAdapter";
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

  it("hides bottom drawer by default, toggles on row click, uses Chinese labels, and handles failed dialog", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderAt("/sync");

    expect(await screen.findByText("GitLab 同步管理工作台")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "绑定详情" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "数据库翻译状态" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Git 翻译状态" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("演示身份")).not.toBeInTheDocument();

    // Chinese labels & branch links
    expect(screen.getByText("… 待提交")).toBeInTheDocument();
    expect((await screen.findAllByRole("button", { name: "推送" })).length).toBeGreaterThanOrEqual(
      1
    );
    expect(screen.getAllByRole("button", { name: "拉取" }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole("link", { name: "查看分支" }).length).toBeGreaterThanOrEqual(5);

    // Click row to open bottom detail drawer, click close to hide
    fireEvent.click(screen.getByText("edge-gateway"));
    expect(await screen.findByRole("region", { name: "绑定详情" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "绑定关系与提交对比" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "历史版本比对" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "有效权限（只读）" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "关闭绑定详情" }));
    expect(screen.queryByRole("region", { name: "绑定详情" })).not.toBeInTheDocument();

    // Failed task inspection modal & retry
    fireEvent.click(screen.getAllByRole("button", { name: "查看报错" })[0]);
    const failedDialog = await screen.findByRole("dialog", { name: "同步任务失败" });
    expect(failedDialog).toBeInTheDocument();
    const retryButtons = screen.getAllByRole("button", { name: "重试" });
    fireEvent.click(retryButtons[retryButtons.length - 1]);
    const retryPreview = await screen.findByRole("dialog", { name: "确认写库" });
    fireEvent.click(within(retryPreview).getByRole("button", { name: "关闭" }));
    expect(screen.queryByRole("dialog", { name: "同步任务失败" })).not.toBeInTheDocument();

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

  it("navigates to conflict subpage with breadcrumb, resolves conflicts, and jumps from history diff to /entries", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderAt("/sync");

    await screen.findByText("GitLab 同步管理工作台");

    // Navigate to conflict subpage for sync-1067
    fireEvent.click(screen.getAllByRole("button", { name: "合并冲突" })[0]);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/sync/conflict/sync-1067");
    });

    expect(await screen.findByText("合并更改 (40)")).toBeInTheDocument();
    expect(screen.getByText("更改（自动采用 20）")).toBeInTheDocument();
    expect(screen.getByText("已选 0 / 882 条")).toBeInTheDocument();
    expect(screen.getByText("dic/db/calcmdl.dic")).toBeInTheDocument();
    expect(screen.getAllByText("alarm_panel")).toHaveLength(2);
    expect(
      screen.getByRole("separator", { name: "调整合并更改与自动采用列表高度" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("合并更改 (40)").closest("button")?.parentElement?.querySelector("ul")
    ).toHaveClass("overflow-y-auto");
    expect(
      screen.getByText("更改（自动采用 20）").closest("button")?.parentElement?.querySelector("ul")
    ).toHaveClass("overflow-y-auto");
    expect(screen.getByLabelText("面包屑导航")).toHaveTextContent(
      "合并冲突（mon-cn-1.12.0 · mon-cn-1.12.1）"
    );

    fireEvent.click(screen.getByRole("button", { name: "选择语种" }));
    fireEvent.click(screen.getByLabelText("英文"));
    fireEvent.click(screen.getByLabelText("中文"));
    fireEvent.click(screen.getByRole("button", { name: "应用筛选" }));
    const filteredLanguages = new Set(
      screen
        .getAllByRole("row")
        .slice(1)
        .map((row) => row.children[2]?.textContent)
    );
    expect(filteredLanguages).toEqual(new Set(["英文", "中文"]));
    fireEvent.click(screen.getByRole("button", { name: "全选" }));

    // Keep the full fixture assertion above, then narrow the remaining workflow to
    // the two original files so the test focuses on sync and history navigation.
    const initialSession = syncRuntimeMockStore.get().conflictSessions["sync-1067"];
    if (!initialSession) throw new Error("sync-1067 fixture is missing");
    const mergeModules = initialSession.files.filter(
      (file) => !file.completed && file.mappingErrors.length === 0
    );
    const autoAdoptedModules = initialSession.files.filter((file) => file.noConflictAutoMerged);
    const alarmModule = initialSession.files.find((file) => file.id === "file-alarm");
    expect(mergeModules).toHaveLength(40);
    expect(new Set(mergeModules.map((file) => file.path)).size).toBe(40);
    expect(autoAdoptedModules).toHaveLength(20);
    expect(alarmModule?.physicalPaths).toHaveLength(4);
    expect(
      initialSession.files
        .filter((file) => file.id.startsWith("file-legacy-"))
        .every(
          (file) =>
            file.entries.length === (file.physicalPaths?.length === 4 ? 8 : 6) &&
            file.blocks.length === 2
        )
    ).toBe(true);
    expect(alarmModule?.entries).toHaveLength(882);
    expect(new Set(alarmModule?.entries.map((row) => row.language))).toEqual(
      new Set(["en-US", "es-ES", "ru-RU", "zh-CN"])
    );
    expect(
      alarmModule?.entries.some(
        (row) => row.translateStatus === "untranslated" && row.localTranslation === ""
      )
    ).toBe(true);
    syncRuntimeMockStore.update((runtime) => ({
      ...runtime,
      conflictSessions: {
        ...runtime.conflictSessions,
        "sync-1067": {
          ...initialSession,
          files: initialSession.files.filter((file) => !file.id.startsWith("file-legacy-")),
        },
      },
    }));
    await queryClient.invalidateQueries({ queryKey: ["sync", "conflict", "sync-1067"] });

    // Whitelist terminal allows git status and blocks pipe
    const cmdInput = screen.getByLabelText("终端命令");
    fireEvent.change(cmdInput, { target: { value: "git status" } });
    fireEvent.click(screen.getByRole("button", { name: "执行" }));
    expect(await screen.findByText(/You have unmerged paths/)).toBeInTheDocument();

    fireEvent.change(cmdInput, { target: { value: "git status | grep ts" } });
    fireEvent.click(screen.getByRole("button", { name: "执行" }));
    expect(await screen.findByText(/命令不在白名单中/)).toBeInTheDocument();

    // Resolve file 1 and file 2, then execute sync -> Pull Preview
    fireEvent.click(screen.getByRole("button", { name: "全部接受传入" }));
    const fileConfirm1 = await screen.findByRole("dialog", { name: "确认当前模块操作" });
    fireEvent.click(within(fileConfirm1).getByRole("button", { name: "确认操作" }));
    const completeBtn1 = screen.getByRole("button", { name: "完成本文件合并" });
    await waitFor(() => expect(completeBtn1).toBeEnabled());
    fireEvent.click(completeBtn1);
    expect(await screen.findByText("已完成")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "全部接受传入" }));
    const fileConfirm2 = await screen.findByRole("dialog", { name: "确认当前模块操作" });
    fireEvent.click(within(fileConfirm2).getByRole("button", { name: "确认操作" }));
    const completeBtn2 = screen.getByRole("button", { name: "完成本文件合并" });
    await waitFor(() => expect(completeBtn2).toBeEnabled());
    fireEvent.click(completeBtn2);

    const syncBtn = screen.getByRole("button", { name: "同步" });
    await waitFor(() => expect(syncBtn).toBeEnabled(), { timeout: 5000 });
    fireEvent.click(syncBtn);

    // Pull preview modal: confirm writeback navigates back to /sync
    expect(await screen.findByRole("dialog", { name: "确认写库" })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "确认写库" })[0]);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/sync");
    });

    // Click develop row to open bottom drawer -> History diff tab -> jump to /entries
    fireEvent.click(screen.getByText("思源宏瑞 / 通用平台部 / develop"));
    fireEvent.click(await screen.findByRole("tab", { name: "历史版本比对" }));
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
  }, 30000);
});
