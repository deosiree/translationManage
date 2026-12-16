import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ConfigTabId } from "@/shared/contracts/configCenter";
import { useBreadcrumbStore } from "@/shared/layout/breadcrumbStore";
import { findProductById, PRODUCT_TREE_SEED } from "@/shared/product-tree";
import { getConfigPort } from "../adapters";
import { EnvironmentConfigPanel } from "../components/EnvironmentConfigPanel";
import { canSaveRule, precheckRuleIntersection, resolveVisibleTab } from "../domain/configLogic";
import {
  CONFIG_TAB_META,
  type ConfigSubpage,
  getVisibleConfigTabs,
  tabLabel,
} from "../domain/configTabs";
import type { EditorGuard, TabCtx } from "./ConfigTabs";
import { AutomationTab, PermissionsTab, RulesTab, TemplatesTab, VectorsTab } from "./ConfigTabs";

interface ConfigSearch {
  product?: string;
  tab?: string;
  id?: string;
  mode?: "view" | "edit";
  from?: "sync" | "dashboard";
}

const QUERY_KEY = ["config", "center"] as const;

export interface ConfigWorkspaceProps {
  isDevelopment?: boolean;
}

export function ConfigWorkspace({ isDevelopment = import.meta.env.DEV }: ConfigWorkspaceProps) {
  const search = useSearch({ strict: false }) as ConfigSearch;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setSubLabel = useBreadcrumbStore((s) => s.setSubLabel);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const editorRef = useRef<EditorGuard | null>(null);

  const visibleTabs = useMemo(() => getVisibleConfigTabs(isDevelopment), [isDevelopment]);
  const activeTab = resolveVisibleTab(search.tab as never, isDevelopment);
  const subpage: ConfigSubpage | null =
    search.id && activeTab !== "environment"
      ? { id: search.id, mode: search.mode === "edit" ? "edit" : "view" }
      : null;

  const { data } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => getConfigPort().getData(),
  });

  const notify = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 2400);
  };

  const go = (next: { tab?: ConfigTabId; id?: string; mode?: "view" | "edit" }) => {
    void navigate({
      to: "/config",
      search: {
        product: search.product,
        from: search.from,
        tab: next.tab ?? activeTab,
        id: next.id,
        mode: next.mode,
      },
    });
  };

  const runGuarded = (run: () => void) => {
    const editor = editorRef.current;
    if (editor?.isDirty()) {
      setPendingAction(() => run);
      return;
    }
    run();
  };

  useEffect(() => {
    setSubLabel(tabLabel(activeTab));
    return () => setSubLabel(null);
  }, [activeTab, setSubLabel]);

  if (!data) {
    return (
      <div className="h-full overflow-auto rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
        正在加载...
      </div>
    );
  }

  const setData = (next: typeof data) => {
    queryClient.setQueryData(QUERY_KEY, next);
    void getConfigPort()
      .saveData(next)
      .then((saved) => queryClient.setQueryData(QUERY_KEY, saved));
  };

  const closeSubpage = () => {
    runGuarded(() => go({ tab: activeTab }));
  };

  const ctx: TabCtx = {
    data,
    setData,
    subpage,
    openSubpage: (id, mode) => {
      runGuarded(() => go({ tab: activeTab, id, mode }));
    },
    closeSubpage,
    notify,
    registerEditor: (editor) => {
      editorRef.current = editor;
    },
  };

  const handleTabClick = (nextTab: ConfigTabId) => {
    setSubLabel(tabLabel(nextTab));
    runGuarded(() => go({ tab: nextTab }));
  };

  const focusedProduct = search.product?.trim()
    ? findProductById(PRODUCT_TREE_SEED, search.product.trim())
    : null;

  const resolvePending = (choice: "cancel" | "discard" | "save") => {
    const action = pendingAction;
    const editor = editorRef.current;
    if (choice === "cancel") {
      setPendingAction(null);
      return;
    }
    if (choice === "discard") {
      editor?.discard();
      setPendingAction(null);
      action?.();
      return;
    }
    if (!editor?.save()) {
      notify("当前页面校验未通过，无法保存");
      return;
    }
    setPendingAction(null);
    action?.();
  };

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4 overflow-hidden">
      {notice && (
        <div
          role="status"
          className="mb-2 shrink-0 rounded border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-700"
        >
          {notice}
        </div>
      )}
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
        {CONFIG_TAB_META.filter((meta) => visibleTabs.includes(meta.id)).map((meta) => (
          <button
            key={meta.id}
            type="button"
            role="tab"
            aria-selected={activeTab === meta.id && !subpage}
            onClick={() => handleTabClick(meta.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              activeTab === meta.id && !subpage
                ? "bg-blue-600 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            {meta.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-auto pt-4 flex flex-col">
        {activeTab === "permissions" && <PermissionsTab ctx={ctx} />}
        {activeTab === "rules" && <RulesTab ctx={ctx} />}
        {activeTab === "templates" && <TemplatesTab ctx={ctx} />}
        {activeTab === "automation" && <AutomationTab ctx={ctx} />}
        {activeTab === "vectors" && <VectorsTab ctx={ctx} />}
        {activeTab === "environment" && isDevelopment && <EnvironmentConfigPanel />}
      </div>

      {pendingAction && (
        <div
          role="dialog"
          aria-label="未保存确认"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-4 shadow-xl space-y-3 text-xs">
            <div className="text-sm font-semibold text-slate-900">存在未保存的修改</div>
            <div className="text-slate-600">当前页有未保存内容，请选择处理方式。</div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => resolvePending("cancel")}
                className="rounded border border-slate-300 px-3 py-1.5 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => resolvePending("discard")}
                className="rounded border border-slate-300 px-3 py-1.5 cursor-pointer"
              >
                放弃
              </button>
              <button
                type="button"
                onClick={() => resolvePending("save")}
                className="rounded bg-blue-600 px-3 py-1.5 text-white cursor-pointer"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export function ConfigPage() {
  return <ConfigWorkspace isDevelopment={import.meta.env.DEV} />;
}

// re-export helpers used by tests
export { canSaveRule, precheckRuleIntersection };
