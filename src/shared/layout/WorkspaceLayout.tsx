import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  BookOpen,
  FileText,
  GitCompareArrows,
  LayoutDashboard,
  LogOut,
  RotateCcw,
  Settings,
  UserCheck,
} from "lucide-react";
import { useState } from "react";
import { useAuthStore } from "@/modules/auth";
import { env } from "@/shared/config/env";
import { resetAllMockStores } from "@/shared/mock/storage";

interface NavItem {
  to: "/dashboard" | "/sync" | "/entries" | "/glossary" | "/config";
  label: string;
  icon: typeof GitCompareArrows;
}

const NAV_ITEMS: readonly NavItem[] = [
  { to: "/dashboard", label: "首页", icon: LayoutDashboard },
  { to: "/sync", label: "同步管理", icon: GitCompareArrows },
  { to: "/entries", label: "词条管理", icon: FileText },
  { to: "/glossary", label: "术语库管理", icon: BookOpen },
  { to: "/config", label: "配置管理", icon: Settings },
];

export function WorkspaceLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [resetNotice, setResetNotice] = useState(false);

  const activeItem = NAV_ITEMS.find((item) => pathname.startsWith(item.to));

  async function handleLogout() {
    await logout();
    await navigate({ to: "/login" });
  }

  async function handleResetMockData() {
    resetAllMockStores();
    await queryClient.invalidateQueries();
    setResetNotice(true);
    window.setTimeout(() => setResetNotice(false), 2200);
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <aside className="w-60 shrink-0 bg-slate-900 text-slate-200 flex flex-col justify-between p-4">
        <div className="space-y-6">
          <div className="border-b border-slate-800 pb-4">
            <div className="text-sm font-bold text-white tracking-wide">词条翻译工具</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Translation Manage · 现代工作台</div>
          </div>
          <nav className="flex flex-col gap-1.5 text-xs" aria-label="主功能导航">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-slate-300 hover:bg-slate-800 hover:text-white [&.active]:bg-blue-600 [&.active]:text-white transition-colors"
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-800 pt-3 space-y-2.5 text-xs">
          <div className="flex items-start gap-2 rounded-lg bg-slate-800/70 p-2.5">
            <UserCheck className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="font-medium text-white truncate">
                {user?.displayName || user?.username || "已登录"}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {user?.department || "默认部门"} · {user?.roleNames.join(" / ") || "访客"}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>退出登录</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="border-b border-slate-200 bg-white px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="text-sm font-semibold text-slate-900">
              {activeItem?.label ?? "翻译管理工作台"}
            </h1>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-slate-600 border border-slate-200">
              认证: {env.authProvider === "go" ? "Go" : "Mock"} · 业务:{" "}
              {env.dataProvider === "go" ? "Go" : "Mock"}（可按模块切 Go）
            </span>
          </div>

          <div className="flex items-center gap-2">
            {resetNotice && (
              <span className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1">
                已重置本地 Mock 种子数据
              </span>
            )}
            <button
              type="button"
              onClick={handleResetMockData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>重置 Mock 数据</span>
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
