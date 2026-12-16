import { useQuery } from "@tanstack/react-query";
import { Link, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { findProductById, PRODUCT_TREE_SEED } from "@/modules/entries/adapters/productTreeSeed";
import { useBreadcrumbStore } from "@/shared/layout/breadcrumbStore";
import { getConfigPort } from "../adapters";
import { EnvironmentConfigPanel } from "../components/EnvironmentConfigPanel";
import type { ConfigTabId } from "../domain/types";

const CONFIG_TAB_IDS: readonly ConfigTabId[] = [
  "tasks",
  "users",
  "roles",
  "dictionaries",
  "environment",
];

export function ConfigPage() {
  const search = useSearch({ strict: false }) as {
    product?: string;
    tab?: ConfigTabId;
    from?: "sync" | "dashboard";
  };
  const [activeTab, setActiveTab] = useState<ConfigTabId>(
    search.tab && CONFIG_TAB_IDS.includes(search.tab) ? search.tab : "tasks"
  );
  const setSubLabel = useBreadcrumbStore((s) => s.setSubLabel);

  const { data, isLoading } = useQuery({
    queryKey: ["config", "summary"],
    queryFn: () => getConfigPort().getSummary(),
  });

  const activeInfo = data?.tabs.find((tab) => tab.id === activeTab);
  useEffect(() => {
    if (search.tab && CONFIG_TAB_IDS.includes(search.tab)) setActiveTab(search.tab);
  }, [search.tab]);
  const focusedProduct = search.product?.trim()
    ? findProductById(PRODUCT_TREE_SEED, search.product.trim())
    : null;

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
    <section className="flex h-full min-h-0 min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4 overflow-hidden">
      {search.product?.trim() && (
        <div className="mb-3 shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
          <span>
            来自{search.from === "sync" ? "同步管理" : "首页仪表盘"} · 当前配置关注产品：
            {focusedProduct?.name ?? search.product.trim()}
          </span>
          {search.from === "sync" ? (
            <Link
              to="/sync"
              search={{ product: focusedProduct?.name ?? search.product.trim() }}
              className="font-medium hover:underline"
            >
              返回同步管理
            </Link>
          ) : (
            <Link
              to="/dashboard"
              search={{ product: search.product.trim() }}
              className="font-medium hover:underline"
            >
              返回首页仪表盘
            </Link>
          )}
        </div>
      )}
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
