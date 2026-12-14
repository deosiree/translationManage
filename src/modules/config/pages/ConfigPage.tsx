import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getConfigPort } from "../adapters";
import type { ConfigTabId } from "../domain/types";

export function ConfigPage() {
  const [activeTab, setActiveTab] = useState<ConfigTabId>("tasks");

  const { data, isLoading } = useQuery({
    queryKey: ["config", "summary"],
    queryFn: () => getConfigPort().getSummary(),
  });

  const activeInfo = data?.tabs.find((tab) => tab.id === activeTab);

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">配置管理（Wave 1 底座预览）</h2>
        <p className="text-xs text-slate-500">
          已接入 ConfigPort + 持久化 Mock 种子；Wave 2
          将交付任务成对下发校验、用户角色矩阵、菜单权限与辞典管理。
        </p>
      </div>

      {isLoading || !data ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
          正在加载配置管理概况...
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3" role="tablist">
            {data.tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  activeTab === tab.id
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {tab.label}（{tab.count}）
              </button>
            ))}
          </div>

          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-xs text-slate-600">
            当前激活子页：<strong className="text-slate-900">{activeInfo?.label}</strong>（Mock
            初始记录数：{activeInfo?.count ?? 0}）。将在 Wave 2 `I-07`
            中交付完整增删改与权限矩阵交互。
          </div>
        </div>
      )}
    </section>
  );
}
