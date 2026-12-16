import type { SessionUser } from "@/modules/auth/domain/types";
import { evaluateSyncPermissions } from "../domain/permissions";
import type { SyncBindingItem, SyncTaskItem } from "../domain/types";

interface SyncQueuePanelProps {
  tasks: readonly SyncTaskItem[];
  bindings: readonly SyncBindingItem[];
  user: SessionUser | null;
  widthPx: number;
  onSelectBinding: (bindingId: string) => void;
  onOpenConflict: (taskId: string) => void;
  onOpenPullPreview: (taskId: string) => void;
  onRequestAbort: (taskId: string) => void;
  onCancelWaiting: (taskId: string) => void;
  onCompleteStopping: (taskId: string) => void;
  onInspectFailedTask: (task: SyncTaskItem) => void;
  onRetryTask: (taskId: string) => void;
}

const TASK_STATUS_LABEL: Record<SyncTaskItem["status"], { label: string; cls: string }> = {
  waiting: { label: "等待锁", cls: "bg-slate-100 text-slate-700" },
  running: { label: "运行中", cls: "bg-blue-50 text-blue-700" },
  conflict: { label: "待处理冲突", cls: "bg-rose-50 text-rose-700" },
  preview_pending: { label: "待确认写库", cls: "bg-amber-50 text-amber-800" },
  stopping: { label: "终止检查点", cls: "bg-orange-50 text-orange-800" },
  succeeded: { label: "已完成", cls: "bg-emerald-50 text-emerald-700" },
  failed: { label: "失败", cls: "bg-red-50 text-red-700" },
  aborted: { label: "已终止", cls: "bg-slate-100 text-slate-600" },
};

export function SyncQueuePanel({
  tasks,
  bindings,
  user,
  widthPx,
  onSelectBinding,
  onOpenConflict,
  onOpenPullPreview,
  onRequestAbort,
  onCancelWaiting,
  onCompleteStopping,
  onInspectFailedTask,
  onRetryTask,
}: SyncQueuePanelProps) {
  const activeTasks = tasks.filter(
    (t) =>
      t.status === "waiting" ||
      t.status === "running" ||
      t.status === "conflict" ||
      t.status === "preview_pending" ||
      t.status === "stopping" ||
      t.status === "failed"
  );
  const lockedCount = bindings.filter((b) => b.locked).length;

  return (
    <div
      style={{ width: `${widthPx}px` }}
      className="shrink-0 h-full rounded-xl border border-slate-200 bg-white p-4 flex flex-col gap-3 overflow-hidden"
    >
      <div className="shrink-0">
        <h3 className="text-sm font-semibold text-slate-800">执行队列 ({activeTasks.length})</h3>
        <p className="text-[11px] text-slate-500">同仓库同分支互斥锁 · {lockedCount} 个绑定锁定</p>
      </div>

      {activeTasks.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
          当前没有活动或排队中的同步任务
        </div>
      ) : (
        <div className="flex-1 min-h-0 space-y-2.5 overflow-y-auto pr-0.5">
          {activeTasks.map((task) => {
            const binding = bindings.find((b) => b.id === task.bindingId);
            const perms = evaluateSyncPermissions(user, binding);
            const meta = TASK_STATUS_LABEL[task.status];
            return (
              <div
                key={task.id}
                className="rounded-lg border border-slate-200 p-3 hover:bg-slate-50/70 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectBinding(task.bindingId)}
                    className="text-left cursor-pointer min-w-0"
                  >
                    <div className="text-xs font-semibold text-slate-800 truncate">
                      {task.productName} · <span className="font-mono">{task.branch}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {task.operation === "pull" ? "拉取" : "推送"} · {task.id}
                    </div>
                  </button>
                  <span
                    className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-medium ${meta.cls}`}
                  >
                    {meta.label}
                  </span>
                </div>

                <div className="text-[11px] text-slate-600">{task.stage}</div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {task.status === "waiting" && (
                    <button
                      type="button"
                      disabled={!perms.canSync}
                      title={perms.reasons.sync}
                      onClick={() => onCancelWaiting(task.id)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      取消排队
                    </button>
                  )}
                  {task.status === "conflict" && (
                    <button
                      type="button"
                      disabled={!perms.canConflict}
                      title={perms.reasons.conflict}
                      onClick={() => onOpenConflict(task.id)}
                      className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      合并冲突
                    </button>
                  )}
                  {task.status === "preview_pending" && (
                    <button
                      type="button"
                      disabled={!perms.canSync}
                      title={perms.reasons.sync}
                      onClick={() => onOpenPullPreview(task.id)}
                      className="rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      确认写库
                    </button>
                  )}
                  {task.status === "running" && (
                    <button
                      type="button"
                      disabled={!perms.canTerminate}
                      title={perms.reasons.terminate}
                      onClick={() => onRequestAbort(task.id)}
                      className="rounded-md border border-orange-300 bg-orange-50 px-2.5 py-1 text-[11px] font-medium text-orange-800 hover:bg-orange-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      请求安全终止
                    </button>
                  )}
                  {task.status === "stopping" && (
                    <button
                      type="button"
                      disabled={!perms.canTerminate}
                      title={perms.reasons.terminate}
                      onClick={() => onCompleteStopping(task.id)}
                      className="rounded-md bg-orange-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      完成检查点并释放锁
                    </button>
                  )}
                  {task.status === "failed" && (
                    <>
                      <button
                        type="button"
                        onClick={() => onInspectFailedTask(task)}
                        className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-800 hover:bg-rose-100 cursor-pointer"
                      >
                        查看报错
                      </button>
                      <button
                        type="button"
                        disabled={!perms.canSync}
                        title={perms.reasons.sync}
                        onClick={() => onRetryTask(task.id)}
                        className="rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        重试
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
