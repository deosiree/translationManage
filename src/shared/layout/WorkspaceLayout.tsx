import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  BookMarked,
  BookOpen,
  ChevronDown,
  ChevronRight,
  FileText,
  LayoutDashboard,
  ListChecks,
  ListTree,
  LogOut,
  Settings,
  Settings2,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/modules/auth";

interface NavItem {
  to: "/dashboard" | "/entries" | "/public-entries" | "/glossary";
  label: string;
  icon: typeof LayoutDashboard;
}

interface ConfigSubNavItem {
  to: "/config/users" | "/config/menus" | "/config/rules" | "/config/environment";
  label: string;
  icon: typeof Users;
  adminOnly?: boolean;
}

const NAV_ITEMS: readonly NavItem[] = [
  { to: "/dashboard", label: "首页", icon: LayoutDashboard },
  { to: "/entries", label: "词条管理", icon: FileText },
  { to: "/public-entries", label: "公共词条库", icon: BookMarked },
  { to: "/glossary", label: "术语库管理", icon: BookOpen },
];

const CONFIG_SUB_ITEMS: readonly ConfigSubNavItem[] = [
  { to: "/config/users", label: "用户管理", icon: Users },
  { to: "/config/menus", label: "菜单管理", icon: ListTree },
  { to: "/config/rules", label: "规则管理", icon: ListChecks },
  { to: "/config/environment", label: "环境管理", icon: Settings2, adminOnly: true },
];

export function WorkspaceLayout() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const isAdmin = Boolean(user?.isAdmin);
  const isConfigRoute = pathname.startsWith("/config");
  const [configExpanded, setConfigExpanded] = useState(isConfigRoute);

  useEffect(() => {
    if (isConfigRoute) {
      setConfigExpanded(true);
    }
  }, [isConfigRoute]);

  const visibleConfigSubItems = CONFIG_SUB_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  async function handleLogout() {
    await logout();
    await navigate({ to: "/login" });
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-50 text-slate-900">
      <header className="h-12 shrink-0 bg-blue-500 px-4 text-white shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded bg-white/20">
            <FileText className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-wide">词条翻译工具</span>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <div className="hidden text-right sm:block">
            <div className="font-medium">{user?.department || "默认部门"}</div>
            <div className="text-blue-100">{user?.displayName || user?.username || "已登录"}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="退出登录"
            className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-blue-50 hover:bg-white/15 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">退出</span>
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden">
        <aside className="h-full w-[120px] shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-100 px-2 py-3 text-slate-700">
          <nav className="flex flex-col gap-1.5 text-xs" aria-label="主功能导航">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-lg px-1.5 py-2 text-center text-[11px] text-slate-600 hover:bg-white hover:text-slate-900 [&.active]:bg-blue-500 [&.active]:text-white transition-colors"
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span className="leading-tight">{item.label}</span>
                </Link>
              );
            })}

            <div className="flex flex-col gap-1">
              <div className="relative flex items-center">
                <Link
                  to="/config/users"
                  onClick={() => setConfigExpanded(true)}
                  className={`flex min-h-16 w-full flex-col items-center justify-center gap-1.5 rounded-lg px-1.5 py-2 text-center text-[11px] transition-colors ${
                    isConfigRoute
                      ? "active bg-blue-500 text-white"
                      : "text-slate-600 hover:bg-white hover:text-slate-900"
                  }`}
                >
                  <Settings className="h-5 w-5 shrink-0" />
                  <span className="leading-tight">配置管理</span>
                </Link>
                <button
                  type="button"
                  aria-label={configExpanded ? "收起配置管理菜单" : "展开配置管理菜单"}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setConfigExpanded((prev) => !prev);
                  }}
                  className={`absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded transition-colors cursor-pointer ${
                    isConfigRoute
                      ? "text-white/85 hover:bg-white/20"
                      : "text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                  }`}
                >
                  {configExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {configExpanded && (
                <fieldset
                  aria-label="配置管理二级导航"
                  className="m-0 flex min-w-0 flex-col gap-1 rounded-lg border border-slate-200/80 bg-white/70 p-1"
                >
                  {visibleConfigSubItems.map((sub) => {
                    const SubIcon = sub.icon;
                    const active = pathname === sub.to;
                    return (
                      <Link
                        key={sub.to}
                        to={sub.to}
                        className={`flex items-center justify-center gap-1.5 rounded-md px-1.5 py-1.5 text-[11px] font-medium transition-colors ${
                          active
                            ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200"
                            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        }`}
                      >
                        <SubIcon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{sub.label}</span>
                      </Link>
                    );
                  })}
                </fieldset>
              )}
            </div>
          </nav>
        </aside>

        <div className="h-full min-h-0 min-w-0 flex-1 flex flex-col">
          <main className="flex flex-1 min-h-0 min-w-0 flex-col overflow-hidden p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
