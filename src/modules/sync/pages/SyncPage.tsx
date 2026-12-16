import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Plus, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/modules/auth";
import { getSyncPort } from "../adapters";
import { BindingDetailDrawer } from "../components/BindingDetailDrawer";
import { BindingTablePanel } from "../components/BindingTablePanel";
import { CreateBindingDialog } from "../components/CreateBindingDialog";
import { PendingCommitDialog } from "../components/PendingCommitDialog";
import { PullPreviewDialog } from "../components/PullPreviewDialog";
import { SplitResizer } from "../components/SplitResizer";
import { SyncErrorDialog } from "../components/SyncErrorDialog";
import { SyncQueuePanel } from "../components/SyncQueuePanel";
import { evaluateSyncPermissions } from "../domain/permissions";
import type {
  CreateBindingInput,
  PullSyncMode,
  SyncBindingItem,
  SyncOperation,
  SyncTaskItem,
} from "../domain/types";

export function SyncPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const search = useSearch({ strict: false }) as { product?: string };

  const [keyword, setKeyword] = useState(() => search.product ?? "");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [pendingCommitBinding, setPendingCommitBinding] = useState<SyncBindingItem | null>(null);
  const [activePreviewTaskId, setActivePreviewTaskId] = useState<string | null>(null);
  const [failedTaskDialog, setFailedTaskDialog] = useState<SyncTaskItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [queueWidthPx, setQueueWidthPx] = useState(340);
  const [drawerHeightPx, setDrawerHeightPx] = useState(260);

  useEffect(() => {
    if (search.product !== undefined) {
      setKeyword(search.product);
    }
  }, [search.product]);

  const workspaceQuery = useQuery({
    queryKey: ["sync", "workspace"],
    queryFn: () => getSyncPort().getWorkspaceSnapshot(),
  });

  const previewQuery = useQuery({
    queryKey: ["sync", "pull-preview", activePreviewTaskId ?? ""],
    enabled: Boolean(activePreviewTaskId),
    queryFn: () => getSyncPort().getPullPreview(activePreviewTaskId ?? ""),
  });

  useEffect(() => {
    let lastTriggeredDay = "";
    const timer = window.setInterval(() => {
      const now = new Date();
      const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
      if (now.getHours() === 3 && now.getMinutes() === 0 && lastTriggeredDay !== dayKey) {
        lastTriggeredDay = dayKey;
        void getSyncPort()
          .refreshBindings("scheduled")
          .then(() => queryClient.invalidateQueries({ queryKey: ["sync"] }));
      }
    }, 30000);
    return () => window.clearInterval(timer);
  }, [queryClient]);

  const bindings = workspaceQuery.data?.bindings ?? [];
  const tasks = workspaceQuery.data?.tasks ?? [];
  const globalPerms = evaluateSyncPermissions(user, null);
  const activePreviewTask = activePreviewTaskId
    ? tasks.find((task) => task.id === activePreviewTaskId)
    : null;
  const previewBinding = activePreviewTask
    ? bindings.find((binding) => binding.id === activePreviewTask.bindingId)
    : null;
  const previewPerms = evaluateSyncPermissions(user, previewBinding);

  const filtered = bindings.filter((item) => {
    const q = keyword.trim().toLowerCase();
    if (!q) return true;
    return (
      item.productName.toLowerCase().includes(q) ||
      item.productPath.toLowerCase().includes(q) ||
      item.branch.toLowerCase().includes(q) ||
      item.lastCommitMessage.toLowerCase().includes(q)
    );
  });

  const selectedBinding = selectedId ? (bindings.find((b) => b.id === selectedId) ?? null) : null;

  async function invalidateSync() {
    await queryClient.invalidateQueries({ queryKey: ["sync"] });
  }

  function handleToggleSelectBinding(bindingId: string) {
    setSelectedId((prev) => (prev === bindingId ? null : bindingId));
  }

  function handleOpenConflictPage(taskId: string) {
    void navigate({ to: "/sync/conflict/$taskId", params: { taskId } });
  }

  async function handleRefresh() {
    setBusy(true);
    try {
      await getSyncPort().refreshBindings("manual");
      await invalidateSync();
      setToast("已完成状态检查（只查差异，未自动拉取）");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateBinding(input: CreateBindingInput) {
    setBusy(true);
    setCreateError(null);
    try {
      const next = await getSyncPort().createBinding(input, user?.username ?? "admin");
      await invalidateSync();
      setCreateOpen(false);
      setSelectedId(next.bindings[0]?.id ?? null);
      const firstPullFailure = next.tasks.find(
        (task) => task.bindingId === next.bindings[0]?.id && task.status === "failed"
      );
      if (firstPullFailure) {
        setFailedTaskDialog(firstPullFailure);
        setToast("绑定和分类已创建；首次拉取失败，绑定仍可重试");
      } else {
        setToast("绑定已创建，已自动入队首次拉取预览");
      }
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "新建绑定失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleStartSync(bindingId: string, operation: SyncOperation) {
    setBusy(true);
    try {
      const previousTaskIds = new Set(tasks.map((task) => task.id));
      const res = await getSyncPort().startSync(bindingId, operation, user?.username ?? "admin");
      await invalidateSync();
      if (res.openedTaskId) {
        setActivePreviewTaskId(res.openedTaskId);
        return;
      }

      const createdTask = res.snapshot.tasks.find(
        (task) => task.bindingId === bindingId && !previousTaskIds.has(task.id)
      );
      if (createdTask?.status === "failed") {
        setFailedTaskDialog(createdTask);
        setToast("同步失败，报错详情已打开");
      } else if (createdTask?.status === "waiting") {
        setToast("任务已加入等待队列，可在队列中取消排队");
      } else if (createdTask?.status === "succeeded") {
        setToast(operation === "push" ? "已完成推送并更新同步基线" : "同步已完成");
      } else if (createdTask?.status === "conflict") {
        handleOpenConflictPage(createdTask.id);
      } else if (createdTask) {
        setToast("同步任务已开始执行");
      } else {
        setToast("同步请求已提交，页面状态已刷新");
      }
    } catch (err) {
      setToast(err instanceof Error ? err.message : "发起同步失败");
    } finally {
      setBusy(false);
    }
  }

  async function handlePendingCommit(bindingId: string, commitMessage: string) {
    setBusy(true);
    try {
      const previousTaskIds = new Set(tasks.map((task) => task.id));
      const next = await getSyncPort().submitPendingAndPush(
        bindingId,
        commitMessage,
        user?.username ?? "admin"
      );
      setPendingCommitBinding(null);
      await invalidateSync();
      const createdTask = next.tasks.find(
        (task) => task.bindingId === bindingId && !previousTaskIds.has(task.id)
      );
      if (createdTask?.status === "waiting") {
        setToast("本地修改已提交；推送已加入等待队列，可取消排队");
      } else if (createdTask?.status === "failed") {
        setFailedTaskDialog(createdTask);
        setToast("提交后推送失败，已显示报错详情");
      } else if (createdTask?.status === "succeeded") {
        setToast("已提交并推送本地修改");
      } else {
        setToast("提交推送请求已处理，页面状态已刷新");
      }
    } catch (err) {
      setToast(err instanceof Error ? err.message : "提交推送失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestAbort(taskId: string) {
    setBusy(true);
    try {
      await getSyncPort().requestAbortTask(taskId);
      setActivePreviewTaskId((current) => (current === taskId ? null : current));
      await invalidateSync();
      setToast("已发起安全终止请求，等待检查点确认后释放锁");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "发起安全终止失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelWaiting(taskId: string) {
    await getSyncPort().cancelWaitingTask(taskId);
    await invalidateSync();
    setToast("已取消排队任务");
  }

  async function handleCompleteStopping(taskId: string) {
    await getSyncPort().completeStoppingCheckpoint(taskId);
    await invalidateSync();
    setToast("安全检查点已完成，分支锁已释放");
  }

  async function handleRetryTask(taskId: string) {
    setBusy(true);
    try {
      const retryingTask = tasks.find((task) => task.id === taskId);
      const previousTaskIds = new Set(tasks.map((task) => task.id));
      const next = await getSyncPort().retryTask(taskId, user?.username ?? "admin");
      setFailedTaskDialog(null);
      await invalidateSync();
      const retriedTask = next.tasks.find(
        (task) => task.bindingId === retryingTask?.bindingId && !previousTaskIds.has(task.id)
      );
      if (retriedTask?.status === "failed") {
        setFailedTaskDialog(retriedTask);
        setToast("重试仍然失败，已显示新的报错详情");
      } else if (retriedTask?.status === "preview_pending") {
        setActivePreviewTaskId(retriedTask.id);
      } else if (retriedTask?.status === "waiting") {
        setToast("重试任务已加入等待队列，可在队列中取消排队");
      } else if (retriedTask?.status === "succeeded") {
        setToast(
          retryingTask?.operation === "push" ? "重试推送成功并更新同步基线" : "同步重试已完成"
        );
      } else if (retriedTask?.status === "conflict") {
        handleOpenConflictPage(retriedTask.id);
      } else if (retriedTask) {
        setToast("重试任务已开始执行");
      } else {
        setToast("重试请求已提交，页面状态已刷新");
      }
    } catch (err) {
      setToast(err instanceof Error ? err.message : "重试同步失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmWriteback(options: {
    mode: PullSyncMode;
    selectedModules: readonly string[];
    sharedSelections: Readonly<Record<string, "remote" | "local">>;
    confirmDeleteRedundant: boolean;
  }) {
    if (!activePreviewTaskId) return;
    setBusy(true);
    try {
      await getSyncPort().confirmPullWriteback(activePreviewTaskId, options);
      setActivePreviewTaskId(null);
      await invalidateSync();
      setToast("已确认写入 B 端分类并更新同步基线");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="h-[calc(100vh-5.5rem)] flex flex-col gap-3 overflow-hidden">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">GitLab 同步管理工作台</h2>
          <p className="text-[11px] text-slate-500">
            刷新只查差异不自动拉取 · 每日 03:00 自动检查 · 上次检查：
            {workspaceQuery.data?.lastCheckedAt ?? "—"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRefresh()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>刷新</span>
          </button>
          <button
            type="button"
            disabled={!globalPerms.canCreate}
            title={globalPerms.reasons.create}
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>新建绑定</span>
          </button>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="shrink-0 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-900 flex items-center justify-between"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-blue-700 hover:underline cursor-pointer"
          >
            知道了
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 flex items-stretch gap-1 overflow-hidden">
        <SyncQueuePanel
          tasks={tasks}
          bindings={bindings}
          user={user}
          widthPx={queueWidthPx}
          onSelectBinding={(id) => setSelectedId(id)}
          onOpenConflict={handleOpenConflictPage}
          onOpenPullPreview={(taskId) => setActivePreviewTaskId(taskId)}
          onRequestAbort={(taskId) => void handleRequestAbort(taskId)}
          onCancelWaiting={(taskId) => void handleCancelWaiting(taskId)}
          onCompleteStopping={(taskId) => void handleCompleteStopping(taskId)}
          onInspectFailedTask={(task) => setFailedTaskDialog(task)}
          onRetryTask={(taskId) => void handleRetryTask(taskId)}
        />

        <SplitResizer
          orientation="vertical"
          ariaLabel="调整执行队列与绑定列表宽度"
          onDelta={(d) => setQueueWidthPx((w) => Math.min(520, Math.max(240, w + d)))}
        />

        <BindingTablePanel
          bindings={filtered}
          tasks={tasks}
          selectedBindingId={selectedBinding?.id ?? null}
          keyword={keyword}
          user={user}
          onKeywordChange={setKeyword}
          onSelectBinding={handleToggleSelectBinding}
          onStartSync={(id, op) => void handleStartSync(id, op)}
          onOpenPendingCommit={(id) =>
            setPendingCommitBinding(bindings.find((b) => b.id === id) ?? null)
          }
          onOpenConflict={handleOpenConflictPage}
        />
      </div>

      {selectedBinding && (
        <>
          <SplitResizer
            orientation="horizontal"
            ariaLabel="调整表格与底部绑定详情面板高度"
            onDelta={(d) => setDrawerHeightPx((h) => Math.min(440, Math.max(180, h - d)))}
          />
          <BindingDetailDrawer
            key={selectedBinding.id}
            binding={selectedBinding}
            user={user}
            heightPx={drawerHeightPx}
            onClose={() => setSelectedId(null)}
          />
        </>
      )}

      <CreateBindingDialog
        open={createOpen}
        submitting={busy}
        errorMessage={createError}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreateBinding}
      />

      <PendingCommitDialog
        binding={pendingCommitBinding}
        submitting={busy}
        onClose={() => setPendingCommitBinding(null)}
        onSubmit={handlePendingCommit}
      />

      <PullPreviewDialog
        preview={previewQuery.data ?? null}
        submitting={busy}
        canRequestAbort={previewPerms.canTerminate}
        abortReason={previewPerms.reasons.terminate}
        onClose={() => setActivePreviewTaskId(null)}
        onRequestAbort={(taskId) => void handleRequestAbort(taskId)}
        onConfirm={handleConfirmWriteback}
      />

      <SyncErrorDialog
        task={failedTaskDialog}
        retrying={busy}
        onClose={() => setFailedTaskDialog(null)}
        onRetry={handleRetryTask}
      />
    </section>
  );
}
