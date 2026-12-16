import { ExternalLink } from "lucide-react";
import type { SessionUser } from "@/modules/auth/domain/types";
import { evaluateSyncPermissions } from "../domain/permissions";
import type {
  BindingSyncState,
  SyncBindingItem,
  SyncOperation,
  SyncTaskItem,
} from "../domain/types";

interface BindingTablePanelProps {
  bindings: readonly SyncBindingItem[];
  tasks: readonly SyncTaskItem[];
  selectedBindingId: string | null;
  keyword: string;
  user: SessionUser | null;
  onKeywordChange: (value: string) => void;
  onSelectBinding: (bindingId: string) => void;
  onStartSync: (bindingId: string, operation: SyncOperation) => void;
  onOpenPendingCommit: (bindingId: string) => void;
  onOpenConflict: (taskId: string) => void;
}

const STATE_BADGE: Record<BindingSyncState, { label: string; cls: string }> = {
  synced: { label: "✓ 已同步", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  upload: { label: "↑ 待上传", cls: "bg-sky-50 text-sky-700 border-sky-200" },
  download: { label: "↓ 待拉取", cls: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  pending: { label: "… 待提交", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  conflict: { label: "× 有冲突", cls: "bg-rose-50 text-rose-700 border-rose-200" },
  running: { label: "↻ 执行中", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  stopping: { label: "Ⅱ 检查点停止中", cls: "bg-orange-50 text-orange-800 border-orange-200" },
};

export function BindingTablePanel({
  bindings,
  tasks,
  selectedBindingId,
  keyword,
  user,
  onKeywordChange,
  onSelectBinding,
  onStartSync,
  onOpenPendingCommit,
  onOpenConflict,
}: BindingTablePanelProps) {
  return (
    <div className="flex-1 min-w-0 h-full rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 bg-slate-50/70">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
          <span className="font-semibold text-slate-800 mr-1">
            全部绑定关系 ({bindings.length})
          </span>
          <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
            ✓ 已同步
          </span>
          <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-sky-700">
            ↑ 待上传
          </span>
          <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-indigo-700">
            ↓ 待拉取
          </span>
          <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-amber-800">
            … 待提交
          </span>
          <span className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-rose-700">
            × 有冲突
          </span>
        </div>

        <input
          type="search"
          value={keyword}
          onChange={(e) => onKeywordChange(e.target.value)}
          placeholder="搜索产品、路径、分支或提交..."
          aria-label="搜索绑定关系"
          className="w-64 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
        />
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50">
            <tr className="border-b border-slate-200 text-slate-600">
              <th className="py-2.5 px-3">状态</th>
              <th className="py-2.5 px-3">产品名称</th>
              <th className="py-2.5 px-3">分支</th>
              <th className="py-2.5 px-3">领先 / 落后</th>
              <th className="py-2.5 px-3">最近提交</th>
              <th className="py-2.5 px-3">操作</th>
            </tr>
          </thead>
          <tbody>
            {bindings.map((row) => {
              const badge = STATE_BADGE[row.state];
              const perms = evaluateSyncPermissions(user, row);
              const isSelected = selectedBindingId === row.id;
              const existingQueuedOrRunning = tasks.find(
                (t) =>
                  t.bindingId === row.id &&
                  (t.status === "waiting" ||
                    t.status === "running" ||
                    t.status === "conflict" ||
                    t.status === "preview_pending" ||
                    t.status === "stopping")
              );
              return (
                <tr
                  key={row.id}
                  onClick={() => onSelectBinding(row.id)}
                  className={`border-b border-slate-100 cursor-pointer hover:bg-slate-50 ${
                    isSelected ? "bg-blue-50/60" : ""
                  }`}
                >
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span
                      className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-800">{row.productName}</div>
                    <div className="text-[11px] text-slate-500">{row.productPath}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-mono text-slate-800">{row.branch}</div>
                    {row.branchUrl && (
                      <a
                        href={row.branchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-0.5 text-[11px] text-blue-600 hover:underline max-w-[180px] truncate"
                        title={row.branchUrl}
                      >
                        <span className="truncate">查看分支</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                    +{row.aheadCount} / -{row.behindCount}
                  </td>
                  <td className="py-2.5 px-3 max-w-xs truncate" title={row.lastCommitMessage}>
                    <div className="truncate text-slate-800">{row.lastCommitMessage}</div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {row.lastCommitHash} · {row.lastSyncedAt}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {row.state === "upload" && (
                      <button
                        type="button"
                        disabled={!perms.canSync || Boolean(existingQueuedOrRunning)}
                        title={
                          existingQueuedOrRunning
                            ? "该绑定已有进行中或排队中的任务，请勿重复提交"
                            : perms.reasons.sync
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          onStartSync(row.id, "push");
                        }}
                        className="rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {existingQueuedOrRunning ? "已排队" : "推送"}
                      </button>
                    )}
                    {row.state === "download" && (
                      <button
                        type="button"
                        disabled={!perms.canSync || Boolean(existingQueuedOrRunning)}
                        title={
                          existingQueuedOrRunning
                            ? "该绑定已有进行中或排队中的任务，请勿重复提交"
                            : perms.reasons.sync
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          onStartSync(row.id, "pull");
                        }}
                        className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {existingQueuedOrRunning ? "已排队" : "拉取"}
                      </button>
                    )}
                    {row.state === "pending" && (
                      <button
                        type="button"
                        disabled={!perms.canSync || Boolean(existingQueuedOrRunning)}
                        title={
                          existingQueuedOrRunning
                            ? "该绑定已有进行中或排队中的任务，请勿重复提交"
                            : perms.reasons.sync
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenPendingCommit(row.id);
                        }}
                        className="rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {existingQueuedOrRunning ? "已排队" : "提交并推送"}
                      </button>
                    )}
                    {row.state === "conflict" && row.taskId && (
                      <button
                        type="button"
                        disabled={!perms.canConflict}
                        title={perms.reasons.conflict}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (row.taskId) onOpenConflict(row.taskId);
                        }}
                        className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        解决冲突
                      </button>
                    )}
                    {row.state === "synced" && (
                      <span className="text-[11px] text-slate-400">无需同步</span>
                    )}
                    {(row.state === "running" || row.state === "stopping") && (
                      <span className="text-[11px] text-blue-600">流水线占用中</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
