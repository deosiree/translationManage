import { useQuery } from "@tanstack/react-query";
import { getEntriesPort } from "../adapters";
import type { ProductTreeNode } from "../domain/types";

function renderTreeNodes(nodes: readonly ProductTreeNode[], depth = 0) {
  return nodes.map((node) => (
    <div key={node.id} className="space-y-1">
      <div
        className="rounded px-2 py-1 text-xs text-slate-700 hover:bg-slate-100 flex items-center justify-between"
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
      >
        <span className="font-medium truncate">{node.name}</span>
        <span className="text-[10px] uppercase text-slate-400">{node.kind}</span>
      </div>
      {node.children && renderTreeNodes(node.children, depth + 1)}
    </div>
  ));
}

export function EntriesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["entries", "overview"],
    queryFn: () => getEntriesPort().getOverview(),
  });

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">词条管理（Wave 1 底座预览）</h2>
        <p className="text-xs text-slate-500">
          已接入 EntriesPort + 持久化 Mock 种子；Wave 2
          将交付部门/产品树交互、高级检索、行内/批量编辑、产品版本与公共库视图。
        </p>
      </div>

      {isLoading || !data ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
          正在加载词条与产品树...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-4 space-y-2">
            <h3 className="text-sm font-semibold text-slate-800">产品分类树</h3>
            <div className="space-y-0.5">{renderTreeNodes(data.tree)}</div>
          </div>
          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2.5 px-3">词条 Key</th>
                  <th className="py-2.5 px-3">模块</th>
                  <th className="py-2.5 px-3">中文</th>
                  <th className="py-2.5 px-3">英文</th>
                  <th className="py-2.5 px-3">状态</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="py-2.5 px-3 font-mono text-slate-800">{item.key}</td>
                    <td className="py-2.5 px-3 text-slate-600">{item.moduleName}</td>
                    <td className="py-2.5 px-3">{item.zhCN}</td>
                    <td className="py-2.5 px-3 text-slate-600">{item.enUS}</td>
                    <td className="py-2.5 px-3">{item.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
