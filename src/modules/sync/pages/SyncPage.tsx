import { useQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getSyncPort } from "../adapters";
import type { SyncBindingItem } from "../domain/types";

export function SyncPage() {
  const search = useSearch({ strict: false }) as { product?: string };
  const [keyword, setKeyword] = useState(() => search.product ?? "");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (search.product !== undefined) {
      setKeyword(search.product);
    }
  }, [search.product]);

  const { data: bindings = [], isLoading } = useQuery({
    queryKey: ["sync", "bindings"],
    queryFn: () => getSyncPort().listBindings(),
  });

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

  const activeQueue = bindings.filter(
    (b) => b.state === "running" || b.state === "conflict" || b.state === "stopping"
  );
  const selectedBinding: SyncBindingItem | null =
    filtered.find((b) => b.id === selectedId) ?? filtered[0] ?? null;

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col gap-4 overflow-hidden">
      <div className="flex justify-end">
        <input
          type="search"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="搜索产品、路径、分支或提交..."
          className="w-64 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
        />
      </div>

      {isLoading ? (
        <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
          正在加载...
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-auto lg:grid-cols-12">
          <div className="min-h-0 overflow-auto rounded-xl border border-slate-200 bg-white p-4 space-y-3 lg:col-span-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">
                执行队列 ({activeQueue.length})
              </h3>
              <span className="text-[11px] text-slate-500">同仓库同分支互斥锁</span>
            </div>
            <div className="space-y-2">
              {activeQueue.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => setSelectedId(task.id)}
                  className="w-full text-left cursor-pointer rounded-lg border border-slate-200 p-3 hover:bg-slate-50 space-y-1"
                >
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>
                      {task.productName} · {task.branch}
                    </span>
                    <span className="rounded bg-blue-50 px-2 py-0.5 text-blue-700">
                      {task.state}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {task.errorMessage || "同步进行中"}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-0 overflow-auto rounded-xl border border-slate-200 bg-white lg:col-span-8">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2.5 px-3">状态</th>
                  <th className="py-2.5 px-3">产品名称</th>
                  <th className="py-2.5 px-3">分支</th>
                  <th className="py-2.5 px-3">领先 / 落后</th>
                  <th className="py-2.5 px-3">最近提交</th>
                  <th className="py-2.5 px-3">最近同步</th>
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
                    <td className="py-2.5 px-3 text-slate-600">
                      +{row.aheadCount} / -{row.behindCount}
                    </td>
                    <td className="py-2.5 px-3 max-w-xs truncate" title={row.lastCommitMessage}>
                      {row.lastCommitMessage}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">{row.lastSyncedAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedBinding && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs space-y-1">
          <div className="font-semibold text-slate-800">
            选中绑定详情：{selectedBinding.productName}（{selectedBinding.branch}）
          </div>
          <div className="text-slate-600">仓库：{selectedBinding.remoteUrl}</div>
          <div className="text-slate-600">说明：{selectedBinding.errorMessage || "状态正常"}</div>
        </div>
      )}
    </section>
  );
}
