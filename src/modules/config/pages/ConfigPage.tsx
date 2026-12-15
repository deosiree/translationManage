import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useBreadcrumbStore } from "@/shared/layout/breadcrumbStore";
import { getConfigPort } from "../adapters";
import { EnvironmentConfigPanel } from "../components/EnvironmentConfigPanel";
import type { ConfigTabId } from "../domain/types";

export function ConfigPage() {
  const [activeTab, setActiveTab] = useState<ConfigTabId>("tasks");
  const setSubLabel = useBreadcrumbStore((s) => s.setSubLabel);

  const { data, isLoading } = useQuery({
    queryKey: ["config", "summary"],
    queryFn: () => getConfigPort().getSummary(),
  });

  const activeInfo = data?.tabs.find((tab) => tab.id === activeTab);

  useEffect(() => {
    setSubLabel(activeInfo?.label ?? null);
  }, [activeInfo?.label, setSubLabel]);

  useEffect(() => {
    return () => {
      setSubLabel(null);
    };
  }, [setSubLabel]);

  if (isLoading || !data) {
    return (
      <div className="h-full overflow-auto rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
        正在加载...
      </div>
    );
  }

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-4">
      <div className="shrink-0 flex flex-wrap gap-2 border-b border-slate-200 pb-3" role="tablist">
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
            {tab.count !== undefined ? `${tab.label}（${tab.count}）` : tab.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-auto pt-4">
        {activeTab === "environment" ? (
          <EnvironmentConfigPanel />
        ) : (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-xs text-slate-600">
            {activeInfo?.label} · 当前记录数：{activeInfo?.count ?? 0}
          </div>
        )}
      </div>
    </section>
  );
}
