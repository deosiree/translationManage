import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAuthStore } from "@/modules/auth";
import type { ConfigSectionId } from "@/shared/contracts/configCenter";
import { findProductById, PRODUCT_TREE_SEED } from "@/shared/product-tree";
import { getConfigPort } from "../adapters";
import { Button } from "../components/ConfigUi";
import { EnvironmentConfigPanel } from "../components/EnvironmentConfigPanel";
import type { ConfigSubpage } from "../domain/configTabs";
import type { EditorGuard, TabCtx } from "./ConfigTabs";
import { MenusTab, RulesTab, UsersTab } from "./ConfigTabs";

interface ConfigSearch {
  product?: string;
  id?: string;
  mode?: "view" | "edit";
  from?: "sync" | "dashboard";
}

const QUERY_KEY = ["config", "center"] as const;

export interface ConfigWorkspaceProps {
  section?: ConfigSectionId;
  isAdmin?: boolean;
}

export function ConfigWorkspace({
  section = "users",
  isAdmin: isAdminOverride,
}: ConfigWorkspaceProps) {
  const search = useSearch({ strict: false }) as ConfigSearch;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const sessionIsAdmin = useAuthStore((s) => Boolean(s.user?.isAdmin));
  const isAdmin = isAdminOverride ?? sessionIsAdmin;
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const editorRef = useRef<EditorGuard | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (section === "environment" && !isAdmin) {
      void navigate({
        to: "/config/users",
        search: { product: search.product, from: search.from },
        replace: true,
      });
    }
  }, [isAdmin, navigate, search.from, search.product, section]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const subpage: ConfigSubpage | null =
    search.id && section === "rules"
      ? { id: search.id, mode: search.mode === "edit" ? "edit" : "view" }
      : null;

  const { data } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => getConfigPort().getData(),
  });

  const notify = (message: string) => {
    setNotice(message);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2400);
  };

  const goSection = (next: { id?: string; mode?: "view" | "edit" }) => {
    void navigate({
      to: `/config/${section}`,
      search: {
        product: search.product,
        from: search.from,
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

  if (!data) {
    return (
      <section className="flex h-full min-h-0 min-w-0 items-center justify-center rounded-2xl border border-slate-200/80 bg-white p-6 text-xs text-slate-500">
        正在加载配置中心…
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
    runGuarded(() => goSection({}));
  };

  const ctx: TabCtx = {
    data,
    setData,
    subpage,
    openSubpage: (id, mode) => {
      runGuarded(() => goSection({ id, mode }));
    },
    closeSubpage,
    notify,
    registerEditor: (editor) => {
      editorRef.current = editor;
    },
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
    <section className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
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
        key={section}
        className="config-hitstop flex min-h-0 flex-1 flex-col overflow-hidden p-5"
      >
        {section === "users" && <UsersTab ctx={ctx} />}
        {section === "menus" && <MenusTab ctx={ctx} />}
        {section === "rules" && <RulesTab ctx={ctx} focusedProductId={search.product?.trim()} />}
        {section === "environment" && isAdmin && <EnvironmentConfigPanel />}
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

export function ConfigPage({ section = "users" }: { section?: ConfigSectionId }) {
  return <ConfigWorkspace section={section} />;
}

export function ConfigUsersPage() {
  return <ConfigWorkspace section="users" />;
}

export function ConfigMenusPage() {
  return <ConfigWorkspace section="menus" />;
}

export function ConfigRulesPage() {
  return <ConfigWorkspace section="rules" />;
}

export function ConfigEnvironmentPage() {
  return <ConfigWorkspace section="environment" />;
}
