import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  CalendarClock,
  ChevronRight,
  FileStack,
  Layers,
  ListChecks,
  Settings2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ConfigTabId } from "@/shared/contracts/configCenter";
import { useBreadcrumbStore } from "@/shared/layout/breadcrumbStore";
import { findProductById, PRODUCT_TREE_SEED } from "@/shared/product-tree";
import { getConfigPort } from "../adapters";
import { Button } from "../components/ConfigUi";
import { EnvironmentConfigPanel } from "../components/EnvironmentConfigPanel";
import { canSaveRule, precheckRuleIntersection } from "../domain/configLogic";
import {
  CONFIG_TAB_GROUPS,
  CONFIG_TAB_META,
  type ConfigSubpage,
  type ConfigTabIcon,
  getVisibleConfigTabs,
  resolveConfigSearchTab,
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

const TAB_ICONS: Record<ConfigTabIcon, typeof ShieldCheck> = {
  shield: ShieldCheck,
  rules: ListChecks,
  templates: FileStack,
  automation: CalendarClock,
  vectors: Layers,
  environment: Settings2,
};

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
  const activeTab = resolveConfigSearchTab(search.tab, isDevelopment);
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
      <section className="flex h-full min-h-0 min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
        <div className="flex w-56 shrink-0 flex-col gap-3 border-r border-slate-200/80 bg-slate-50/60 p-4">
          <div className="h-4 w-24 animate-pulse rounded bg-slate-200" />
          <div className="h-3 w-40 animate-pulse rounded bg-slate-100" />
          <div className="mt-4 space-y-2">
            {[0, 1, 2, 3, 4].map((item) => (
              <div key={item} className="h-10 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center p-6 text-xs text-slate-500">
          正在加载配置中心…
        </div>
      </section>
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

  const visibleMeta = CONFIG_TAB_META.filter((meta) => visibleTabs.includes(meta.id));
  const activeMeta = CONFIG_TAB_META.find((meta) => meta.id === activeTab);

  return (
    <section className="flex h-full min-h-0 min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <aside className="flex w-56 shrink-0 flex-col border-r border-slate-200/80 bg-slate-50/70">
        <div className="border-b border-slate-200/70 px-4 py-4">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white shadow-sm">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold tracking-tight text-slate-900">
                配置中心
              </div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-slate-400">
                Config Center
              </div>
            </div>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            统一维护权限、质量门禁与运行策略。
          </p>
        </div>
        <div
          role="tablist"
          aria-label="配置中心主导航"
          aria-orientation="vertical"
          className="min-h-0 flex-1 overflow-y-auto px-2 py-3"
        >
          {CONFIG_TAB_GROUPS.map((group) => {
            const groupTabs = visibleMeta.filter((meta) => meta.group === group.id);
            if (groupTabs.length === 0) return null;
            return (
              <div key={group.id} className="mb-4 last:mb-0">
                <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {groupTabs.map((meta) => {
                    const Icon = TAB_ICONS[meta.icon];
                    const active = activeTab === meta.id;
                    return (
                      <button
                        key={meta.id}
                        type="button"
                        role="tab"
                        aria-label={meta.label}
                        aria-selected={active}
                        title={meta.description}
                        onClick={() => handleTabClick(meta.id)}
                        className={`group relative flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-all duration-150 cursor-pointer ${
                          active
                            ? "bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-slate-200"
                            : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
                        }`}
                      >
                        <Icon
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 transition-colors ${
                            active ? "text-slate-900" : "text-slate-400 group-hover:text-slate-600"
                          }`}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium">{meta.label}</span>
                          <span className="mt-0.5 block truncate text-[10px] leading-snug text-slate-400">
                            {meta.description}
                          </span>
                        </span>
                        {active && (
                          <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-slate-900" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <div className="border-t border-slate-200/70 px-4 py-3 text-[10px] leading-relaxed text-slate-400">
          当前模块：{activeMeta?.label ?? activeTab}
          <br />
          Mock 数据仅保存在本地浏览器。
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {notice && (
          <div className="shrink-0 px-5 pt-4">
            <div
              role="status"
              className="config-popover-enter rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700"
            >
              {notice}
            </div>
          </div>
        )}
        {search.product?.trim() && (
          <div className="shrink-0 px-5 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs text-slate-600">
              <span>
                {search.from === "sync"
                  ? `来自同步管理 · 当前配置关注产品：${focusedProduct?.name ?? search.product.trim()}`
                  : `来自首页仪表盘 · 当前配置关注产品：${focusedProduct?.name ?? search.product.trim()}`}
              </span>
              {search.from === "sync" ? (
                <Link
                  to="/sync"
                  search={{ product: focusedProduct?.name ?? search.product.trim() }}
                  className="inline-flex items-center gap-0.5 font-medium text-slate-700 transition-colors hover:text-slate-900"
                >
                  返回同步管理
                  <ChevronRight className="h-3 w-3" />
                </Link>
              ) : (
                <Link
                  to="/dashboard"
                  search={{ product: search.product.trim() }}
                  className="inline-flex items-center gap-0.5 font-medium text-slate-700 transition-colors hover:text-slate-900"
                >
                  返回首页仪表盘
                  <ChevronRight className="h-3 w-3" />
                </Link>
              )}
            </div>
          </div>
        )}

        <div
          key={`${activeTab}:${subpage?.id ?? "root"}:${subpage?.mode ?? "view"}`}
          className="config-hitstop flex min-h-0 flex-1 flex-col overflow-hidden p-5"
        >
          {activeTab === "permissions" && <PermissionsTab ctx={ctx} />}
          {activeTab === "rules" && <RulesTab ctx={ctx} />}
          {activeTab === "templates" && <TemplatesTab ctx={ctx} />}
          {activeTab === "automation" && <AutomationTab ctx={ctx} />}
          {activeTab === "vectors" && <VectorsTab ctx={ctx} />}
          {activeTab === "environment" && isDevelopment && <EnvironmentConfigPanel />}
        </div>
      </div>

      {pendingAction && (
        <div
          role="dialog"
          aria-label="未保存确认"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[1px]"
        >
          <div className="config-modal-enter w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_24px_64px_rgba(15,23,42,0.18)]">
            <div className="space-y-1">
              <div className="text-sm font-semibold tracking-tight text-slate-900">
                存在未保存的修改
              </div>
              <div className="text-xs leading-relaxed text-slate-500">
                当前页有未保存内容，离开前请选择处理方式。
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => resolvePending("cancel")}>
                取消
              </Button>
              <Button variant="danger" size="sm" onClick={() => resolvePending("discard")}>
                放弃
              </Button>
              <Button variant="primary" size="sm" onClick={() => resolvePending("save")}>
                保存
              </Button>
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
