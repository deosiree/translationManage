import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Download, ExternalLink, GitCommitHorizontal, History, ShieldCheck } from "lucide-react";
import { useState } from "react";
import type { SessionUser } from "@/modules/auth/domain/types";
import { buildEntriesJumpSearch } from "@/shared/contracts/entriesJump";
import { getSyncPort } from "../adapters";
import { exportHistoryDiffCsv } from "../domain/historyDiff";
import { evaluateSyncPermissions } from "../domain/permissions";
import type { SyncBindingItem } from "../domain/types";

interface BindingDetailDrawerProps {
  binding: SyncBindingItem | null;
  user: SessionUser | null;
}

type DetailTabId = "binding" | "history" | "permissions";

export function BindingDetailDrawer({ binding, user }: BindingDetailDrawerProps) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<DetailTabId>("binding");
  const [selectedCommit, setSelectedCommit] = useState<string>("");
  const [customCommitInput, setCustomCommitInput] = useState<string>("");
  const [selectedHistoryEntryIds, setSelectedHistoryEntryIds] = useState<string[]>([]);

  const historyQuery = useQuery({
    queryKey: ["sync", "history-diff", binding?.id ?? "", selectedCommit],
    enabled: Boolean(binding && activeTab === "history"),
    queryFn: () => getSyncPort().getHistoryDiff(binding?.id ?? "", selectedCommit || undefined),
  });

  if (!binding) {
    return null;
  }

  const perms = evaluateSyncPermissions(user, binding);
  const diffData = historyQuery.data;
  const selectableSyncedIds = (diffData?.entries ?? [])
    .filter((e) => e.syncState === "synced")
    .map((e) => e.entryId);
  const selectedSyncedIds = selectedHistoryEntryIds.filter((id) =>
    selectableSyncedIds.includes(id)
  );

  function handleExportCsv() {
    if (!diffData) return;
    const csv = exportHistoryDiffCsv(diffData);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sync-diff-${binding?.productName ?? "export"}-${diffData.selectedBaseCommit}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleJumpToEntries() {
    if (!binding || selectedSyncedIds.length === 0) return;
    const search = buildEntriesJumpSearch({
      productId: binding.productId,
      entryIds: selectedSyncedIds,
      from: "sync",
      filterSummary: `历史基线 ${diffData?.selectedBaseCommit ?? ""} → HEAD 增量`,
    });
    void navigate({ to: "/entries", search });
  }

  return (
    <section
      aria-label="绑定详情"
      className="rounded-xl border border-slate-200 bg-white overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            选中绑定详情：{binding.productName}（{binding.branch}）
          </h3>
          <p className="text-[11px] text-slate-500">
            {binding.productPath} · 仓库：{binding.remoteUrl}
          </p>
        </div>
        <Link
          to="/dashboard"
          search={{ project: binding.productId, source: "git", branch: binding.branch }}
          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
        >
          <span>去首页仪表盘看质量报表</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200 px-4 pt-2" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "binding"}
          onClick={() => setActiveTab("binding")}
          className={`inline-flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-xs font-medium cursor-pointer border-b-2 ${
            activeTab === "binding"
              ? "border-blue-600 text-blue-700 bg-blue-50/40"
              : "border-transparent text-slate-600 hover:text-slate-900"
          }`}
        >
          <GitCommitHorizontal className="h-3.5 w-3.5" />
          <span>绑定关系与提交对比</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "history"}
          onClick={() => setActiveTab("history")}
          className={`inline-flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-xs font-medium cursor-pointer border-b-2 ${
            activeTab === "history"
              ? "border-blue-600 text-blue-700 bg-blue-50/40"
              : "border-transparent text-slate-600 hover:text-slate-900"
          }`}
        >
          <History className="h-3.5 w-3.5" />
          <span>历史版本比对</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "permissions"}
          onClick={() => setActiveTab("permissions")}
          className={`inline-flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-xs font-medium cursor-pointer border-b-2 ${
            activeTab === "permissions"
              ? "border-blue-600 text-blue-700 bg-blue-50/40"
              : "border-transparent text-slate-600 hover:text-slate-900"
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>有效权限（只读）</span>
        </button>
      </div>

      <div className="p-4 text-xs">
        {activeTab === "binding" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">正式同步基线</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">
                  {binding.syncBaseCommit || binding.lastCommitHash}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">本地 HEAD</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">
                  {binding.localHeadCommit || binding.lastCommitHash}（+{binding.aheadCount}）
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">远端 HEAD</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">
                  {binding.remoteHeadCommit || binding.lastCommitHash}（-{binding.behindCount}）
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">最近检查 / 同步时间</div>
                <div className="text-slate-800 mt-0.5">
                  {binding.lastCheckedAt || binding.lastSyncedAt}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
              <div className="font-medium text-slate-800">
                状态说明：{binding.errorMessage || "状态正常"}
              </div>
              <div className="text-[11px] text-slate-500">
                最近提交：{binding.lastCommitMessage}（{binding.lastCommitHash}）
              </div>
            </div>

            {binding.recentOperations && binding.recentOperations.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-semibold text-slate-800">最近已结束操作记录</div>
                <div className="space-y-1">
                  {binding.recentOperations.slice(0, 5).map((op) => (
                    <div
                      key={op.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-1.5 text-[11px]"
                    >
                      <span>
                        <strong>{op.operation.toUpperCase()}</strong> · {op.summary}
                      </span>
                      <span className="text-slate-500">
                        {op.actor} · {op.finishedAt}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "history" && (
          <div className="space-y-3">
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] text-blue-900">
              当前仅做只读断面比对（分支 <strong className="font-mono">{binding.branch}</strong>{" "}
              保持不变）：用于查看历史 Commit ID 到远端 HEAD 的增量差异，
              <strong>
                绝不会修改绑定的正式同步基线（{binding.syncBaseCommit || binding.lastCommitHash}）
              </strong>
              。
            </div>

            {diffData && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-slate-600">对比基线 Commit：</span>
                      <select
                        aria-label="选择历史基线 Commit"
                        value={diffData.selectedBaseCommit}
                        onChange={(e) => {
                          setSelectedCommit(e.target.value);
                          setSelectedHistoryEntryIds([]);
                        }}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs"
                      >
                        {diffData.commits.map((c) => (
                          <option key={c.hash} value={c.hash}>
                            {c.hash} · {c.message}
                          </option>
                        ))}
                      </select>
                    </label>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (customCommitInput.trim()) {
                          setSelectedCommit(customCommitInput.trim());
                          setSelectedHistoryEntryIds([]);
                        }
                      }}
                      className="inline-flex items-center gap-1"
                    >
                      <input
                        type="text"
                        value={customCommitInput}
                        onChange={(e) => setCustomCommitInput(e.target.value)}
                        placeholder="输入任意 Commit ID"
                        aria-label="输入历史 Commit ID"
                        className="w-36 rounded border border-slate-300 px-2 py-1 font-mono text-xs"
                      />
                      <button
                        type="submit"
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs hover:bg-slate-50 cursor-pointer"
                      >
                        比对
                      </button>
                    </form>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>导出增量清单 CSV</span>
                    </button>
                    <button
                      type="button"
                      disabled={selectedSyncedIds.length === 0}
                      onClick={handleJumpToEntries}
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      带选中词条去词条管理（{selectedSyncedIds.length}）
                    </button>
                  </div>
                </div>

                <div className="text-[11px] text-slate-600">
                  比对范围：
                  <span className="font-mono font-semibold">{diffData.selectedBaseCommit}</span> →{" "}
                  <span className="font-mono font-semibold">{diffData.remoteHeadCommit}</span>（共{" "}
                  {diffData.files.length} 个变更文件，{diffData.entries.length} 条增量词条）
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="p-2 w-8">选</th>
                        <th className="p-2">词条原文</th>
                        <th className="p-2">模块</th>
                        <th className="p-2">语种</th>
                        <th className="p-2">变更</th>
                        <th className="p-2">远端最新译文</th>
                        <th className="p-2">DB 状态</th>
                      </tr>
                    </thead>
                    <tbody>
                      {diffData.entries.map((row) => {
                        const isPendingSync = row.syncState === "pending_sync";
                        return (
                          <tr key={row.id} className="border-b border-slate-100">
                            <td className="p-2">
                              <input
                                type="checkbox"
                                disabled={isPendingSync}
                                title={
                                  isPendingSync
                                    ? "该词条尚未拉取入库，请先执行 Pull 后再去词条管理"
                                    : undefined
                                }
                                aria-label={`选择历史增量词条 ${row.entryId}`}
                                checked={selectedSyncedIds.includes(row.entryId)}
                                onChange={(e) =>
                                  setSelectedHistoryEntryIds((prev) =>
                                    e.target.checked
                                      ? [...prev, row.entryId]
                                      : prev.filter((id) => id !== row.entryId)
                                  )
                                }
                              />
                            </td>
                            <td className="p-2 font-medium text-slate-800">{row.sourceText}</td>
                            <td className="p-2 font-mono text-[11px] text-slate-600">
                              {row.moduleName}
                            </td>
                            <td className="p-2 font-mono">{row.language}</td>
                            <td className="p-2">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">
                                {row.changeType === "added"
                                  ? "新增"
                                  : row.changeType === "modified"
                                    ? "修改"
                                    : "删除"}
                              </span>
                            </td>
                            <td className="p-2 text-slate-700">{row.headTranslation || "-"}</td>
                            <td className="p-2">
                              {isPendingSync ? (
                                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-800">
                                  待同步
                                </span>
                              ) : (
                                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700">
                                  已同步
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "permissions" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="space-y-0.5">
                <div className="font-semibold text-slate-800">
                  当前登录账号：{user?.displayName || user?.username}（{perms.roleSummary}）
                </div>
                <div className="text-[11px] text-slate-600">
                  部门控权范围：{perms.departmentScope} · 创建人：{binding.createdBy || "system"}
                </div>
              </div>
              <Link
                to="/config"
                search={{ product: binding.productId, tab: "roles" }}
                className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50"
              >
                前往配置管理调整 RBAC 权限 →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {[
                { label: "绑定读取", allowed: perms.canRead, reason: perms.reasons.read },
                { label: "推拉同步", allowed: perms.canSync, reason: perms.reasons.sync },
                { label: "冲突合并", allowed: perms.canConflict, reason: perms.reasons.conflict },
                {
                  label: "终止流水线",
                  allowed: perms.canTerminate,
                  reason: perms.reasons.terminate,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className={`rounded-lg border p-3 ${
                    item.allowed
                      ? "border-emerald-200 bg-emerald-50/50"
                      : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-800">{item.label}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        item.allowed
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {item.allowed ? "已授权" : "无权限"}
                    </span>
                  </div>
                  {item.reason && (
                    <div className="mt-1 text-[11px] text-slate-500">{item.reason}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
