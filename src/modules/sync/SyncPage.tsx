import { useState } from "react";
import type { SyncBindingItem } from "./types";

const INITIAL_BINDINGS: SyncBindingItem[] = [
  {
    id: "bind-web",
    productName: "develop",
    productPath: "思源宏瑞 / 通用平台部 / develop",
    remoteUrl: "git@10.17.196.23:platform/lang.git",
    branch: "develop",
    state: "running",
    operation: "push",
    taskId: "sync-1068",
    lastCommitMessage: "feat(i18n): 更新 develop 分支的通用平台词条",
    lastCommitHash: "a81d42c",
    lastCommitDate: "2026-10-26 08:27",
    lastSyncedAt: "2026-10-26 08:28",
    errorMessage: "流水线正在推送，本地提交 ID 7d2a9b1 高于远端 49a1c22。",
    locked: true,
  },
  {
    id: "bind-mobile",
    productName: "mon-cn-1.12.0",
    productPath: "思源宏瑞 / 通用平台部 / mon-cn-1.12.0",
    remoteUrl: "git@10.17.196.23:platform/lang.git",
    branch: "mon-cn-1.12.1",
    state: "conflict",
    operation: "pull",
    taskId: "sync-1067",
    lastCommitMessage: "feat(i18n): 更新通用平台多语言状态提示",
    lastCommitHash: "f5b90e1",
    lastCommitDate: "2026-10-24 16:09",
    lastSyncedAt: "2026-10-24 16:10",
    errorMessage: "本地与远端版本存在冲突，需要逐条/逐块合并处理。",
  },
];

export function SyncPage() {
  const [keyword, setKeyword] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(INITIAL_BINDINGS[0]?.id ?? null);

  const filtered = INITIAL_BINDINGS.filter((item) => {
    const q = keyword.trim().toLowerCase();
    if (!q) return true;
    return (
      item.productName.toLowerCase().includes(q) ||
      item.productPath.toLowerCase().includes(q) ||
      item.branch.toLowerCase().includes(q) ||
      (item.lastCommitMessage ?? "").toLowerCase().includes(q)
    );
  });

  const activeQueue = INITIAL_BINDINGS.filter(
    (b) => b.state === "running" || b.state === "conflict" || b.state === "stopping"
  );
  const selectedBinding = INITIAL_BINDINGS.find((b) => b.id === selectedId) ?? null;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">同步管理</h2>
          <p className="text-xs text-slate-500">
            对齐 sync-management-v2.html 的执行队列、绑定关系表与冲突/详情面板
          </p>
        </div>
        <input
          type="search"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="搜索产品、路径、分支或提交..."
          className="w-64 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 rounded-lg border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-800">
              执行队列 ({activeQueue.length})
            </h3>
            <span className="text-xs text-slate-500">同一仓库分支单流水线锁</span>
          </div>
          <div className="space-y-2">
            {activeQueue.map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => setSelectedId(task.id)}
                className="w-full text-left cursor-pointer rounded border border-slate-200 p-3 hover:bg-slate-50 space-y-1"
              >
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>
                    {task.productName} · {task.branch}
                  </span>
                  <span className="rounded bg-blue-50 px-2 py-0.5 text-blue-700">{task.state}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {task.errorMessage || "同步进行中"}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8 rounded-lg border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-2.5 px-3">状态</th>
                <th className="py-2.5 px-3">产品名称</th>
                <th className="py-2.5 px-3">分支</th>
                <th className="py-2.5 px-3">最近提交</th>
                <th className="py-2.5 px-3">最近同步时间</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => setSelectedId(row.id)}
                  className={`border-b border-slate-100 cursor-pointer hover:bg-slate-50 ${
                    selectedBinding?.id === row.id ? "bg-blue-50/50" : ""
                  }`}
                >
                  <td className="py-2.5 px-3 font-medium">{row.state}</td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-800">{row.productName}</div>
                    <div className="text-[11px] text-slate-500">{row.productPath}</div>
                  </td>
                  <td className="py-2.5 px-3 font-mono">{row.branch}</td>
                  <td className="py-2.5 px-3 max-w-xs truncate" title={row.lastCommitMessage}>
                    {row.lastCommitMessage || "-"}
                  </td>
                  <td className="py-2.5 px-3 text-slate-500">{row.lastSyncedAt || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedBinding && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs space-y-1">
          <div className="font-semibold text-slate-800">
            选中绑定详情：{selectedBinding.productName}（{selectedBinding.branch}）
          </div>
          <div className="text-slate-600">仓库：{selectedBinding.remoteUrl}</div>
          <div className="text-slate-600">说明：{selectedBinding.errorMessage || "无"}</div>
        </div>
      )}
    </section>
  );
}
