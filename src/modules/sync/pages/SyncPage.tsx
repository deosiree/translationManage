import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { Plus, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/modules/auth";
import { getSyncPort } from "../adapters";
import { BindingDetailDrawer } from "../components/BindingDetailDrawer";
import { BindingTablePanel } from "../components/BindingTablePanel";
import { ConflictWorkbenchDialog } from "../components/ConflictWorkbenchDialog";
import { CreateBindingDialog } from "../components/CreateBindingDialog";
import { PendingCommitDialog } from "../components/PendingCommitDialog";
import { PullPreviewDialog } from "../components/PullPreviewDialog";
import { SyncQueuePanel } from "../components/SyncQueuePanel";
import { evaluateSyncPermissions } from "../domain/permissions";
import type {
  ConflictBlockDecision,
  ConflictRepairStrategy,
  CreateBindingInput,
  PullSyncMode,
  SyncBindingItem,
  SyncOperation,
} from "../domain/types";

export function SyncPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const search = useSearch({ strict: false }) as { product?: string };

  const [keyword, setKeyword] = useState(() => search.product ?? "");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [pendingCommitBinding, setPendingCommitBinding] = useState<SyncBindingItem | null>(null);
  const [activeConflictTaskId, setActiveConflictTaskId] = useState<string | null>(null);
  const [activePreviewTaskId, setActivePreviewTaskId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (search.product !== undefined) {
      setKeyword(search.product);
    }
  }, [search.product]);

  const workspaceQuery = useQuery({
    queryKey: ["sync", "workspace"],
    queryFn: () => getSyncPort().getWorkspaceSnapshot(),
  });

  const conflictQuery = useQuery({
    queryKey: ["sync", "conflict", activeConflictTaskId ?? ""],
    enabled: Boolean(activeConflictTaskId),
    queryFn: () => getSyncPort().getConflictSession(activeConflictTaskId ?? ""),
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

  const selectedBinding = filtered.find((b) => b.id === selectedId) ?? filtered[0] ?? null;

  const conflictTask = tasks.find((t) => t.id === activeConflictTaskId);
  const conflictBinding = bindings.find((b) => b.id === conflictTask?.bindingId);
  const conflictPerms = evaluateSyncPermissions(user, conflictBinding);

  async function invalidateSync() {
    await queryClient.invalidateQueries({ queryKey: ["sync"] });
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
      setToast("绑定已创建，已自动入队首次 Pull 预览");
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "新建绑定失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleStartSync(bindingId: string, operation: SyncOperation) {
    setBusy(true);
    try {
      const res = await getSyncPort().startSync(bindingId, operation, user?.username ?? "admin");
      await invalidateSync();
      if (res.openedTaskId) {
        setActivePreviewTaskId(res.openedTaskId);
      } else {
        setToast(operation === "push" ? "已完成推送并更新同步基线" : "任务已入队");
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
      await getSyncPort().submitPendingAndPush(bindingId, commitMessage, user?.username ?? "admin");
      setPendingCommitBinding(null);
      await invalidateSync();
      setToast("已提交并推送本地修改");
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestAbort(taskId: string) {
    await getSyncPort().requestAbortTask(taskId);
    await invalidateSync();
    setToast("已发起安全终止请求，等待检查点确认后释放锁");
  }

  async function handleCompleteStopping(taskId: string) {
    await getSyncPort().completeStoppingCheckpoint(taskId);
    await invalidateSync();
    setToast("安全检查点已完成，分支锁已释放");
  }

  async function handleRetryTask(taskId: string) {
    await getSyncPort().retryTask(taskId, user?.username ?? "admin");
    await invalidateSync();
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
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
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
          className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-900 flex items-center justify-between"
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <SyncQueuePanel
          tasks={tasks}
          bindings={bindings}
          user={user}
          onSelectBinding={setSelectedId}
          onOpenConflict={(taskId) => setActiveConflictTaskId(taskId)}
          onOpenPullPreview={(taskId) => setActivePreviewTaskId(taskId)}
          onRequestAbort={(taskId) => void handleRequestAbort(taskId)}
          onCompleteStopping={(taskId) => void handleCompleteStopping(taskId)}
          onRetryTask={(taskId) => void handleRetryTask(taskId)}
        />

        <BindingTablePanel
          bindings={filtered}
          selectedBindingId={selectedBinding?.id ?? null}
          keyword={keyword}
          user={user}
          onKeywordChange={setKeyword}
          onSelectBinding={setSelectedId}
          onStartSync={(id, op) => void handleStartSync(id, op)}
          onOpenPendingCommit={(id) =>
            setPendingCommitBinding(bindings.find((b) => b.id === id) ?? null)
          }
          onOpenConflict={(taskId) => setActiveConflictTaskId(taskId)}
        />
      </div>

      <BindingDetailDrawer
        key={selectedBinding?.id ?? "none"}
        binding={selectedBinding}
        user={user}
      />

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
        onClose={() => setActivePreviewTaskId(null)}
        onConfirm={handleConfirmWriteback}
      />

      <ConflictWorkbenchDialog
        session={conflictQuery.data ?? null}
        branch={conflictBinding?.branch ?? "main"}
        remoteUrl={conflictBinding?.remoteUrl ?? "git@10.17.196.23:platform/lang.git"}
        permissions={conflictPerms}
        onClose={() => setActiveConflictTaskId(null)}
        onSelectFile={async (fileId) => {
          if (!activeConflictTaskId) return;
          await getSyncPort().setActiveConflictFile(activeConflictTaskId, fileId);
          await invalidateSync();
        }}
        onDecideBlock={async (fileId, blockId, decision: ConflictBlockDecision) => {
          if (!activeConflictTaskId) return;
          await getSyncPort().decideConflictBlock(activeConflictTaskId, fileId, blockId, decision);
          await invalidateSync();
        }}
        onDecideEntry={async (fileId, rowId, side) => {
          if (!activeConflictTaskId) return;
          await getSyncPort().decideConflictEntry(activeConflictTaskId, fileId, rowId, side);
          await invalidateSync();
        }}
        onBatchDecideEntries={async (fileId, rowIds, side) => {
          if (!activeConflictTaskId) return;
          await getSyncPort().batchDecideConflictEntries(
            activeConflictTaskId,
            fileId,
            rowIds,
            side
          );
          await invalidateSync();
        }}
        onApplyAllFile={async (fileId, side) => {
          if (!activeConflictTaskId) return;
          await getSyncPort().applyAllConflictFile(activeConflictTaskId, fileId, side);
          await invalidateSync();
        }}
        onResetFile={async (fileId) => {
          if (!activeConflictTaskId) return;
          await getSyncPort().resetConflictFile(activeConflictTaskId, fileId);
          await invalidateSync();
        }}
        onUndo={async () => {
          if (!activeConflictTaskId) return;
          await getSyncPort().undoConflict(activeConflictTaskId);
          await invalidateSync();
        }}
        onRedo={async () => {
          if (!activeConflictTaskId) return;
          await getSyncPort().redoConflict(activeConflictTaskId);
          await invalidateSync();
        }}
        onCompleteFile={async (fileId) => {
          if (!activeConflictTaskId) return;
          await getSyncPort().completeConflictFile(activeConflictTaskId, fileId);
          await invalidateSync();
        }}
        onUpdateCommitMessage={async (msg) => {
          if (!activeConflictTaskId) return;
          await getSyncPort().updateConflictCommitMessage(activeConflictTaskId, msg);
          await invalidateSync();
        }}
        onApplyRepairStrategy={async (strategy: ConflictRepairStrategy) => {
          if (!activeConflictTaskId) return;
          const res = await getSyncPort().applyConflictRepairStrategy(
            activeConflictTaskId,
            strategy
          );
          if (!res.session) {
            setActiveConflictTaskId(null);
          }
          await invalidateSync();
        }}
        onAppendTerminalLogs={async (logs) => {
          if (!activeConflictTaskId) return;
          await getSyncPort().appendTerminalOutput(activeConflictTaskId, logs);
          await invalidateSync();
        }}
        onAbortMerge={async () => {
          if (!activeConflictTaskId) return;
          await getSyncPort().abortConflictMerge(activeConflictTaskId);
          setActiveConflictTaskId(null);
          await invalidateSync();
          setToast("已中止冲突合并并释放分支锁");
        }}
        onExecuteSync={async () => {
          if (!activeConflictTaskId) return;
          const res = await getSyncPort().executeConflictSync(activeConflictTaskId);
          setActiveConflictTaskId(null);
          await invalidateSync();
          if (res.previewTaskId) {
            setActivePreviewTaskId(res.previewTaskId);
          } else {
            setToast("冲突已合并并推送到 GitLab");
          }
        }}
      />
    </section>
  );
}
