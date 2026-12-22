import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  BookMarked,
  BookOpen,
  ChevronRight,
  FileText,
  LayoutDashboard,
  LogOut,
  Settings,
} from "lucide-react";
import { useAuthStore } from "@/modules/auth";
import { useBreadcrumbStore } from "./breadcrumbStore";

interface NavItem {
  to: "/dashboard" | "/entries" | "/public-entries" | "/glossary" | "/config";
  label: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: readonly NavItem[] = [
  { to: "/dashboard", label: "首页", icon: LayoutDashboard },
  { to: "/entries", label: "词条管理", icon: FileText },
  { to: "/public-entries", label: "公共词条库", icon: BookMarked },
  { to: "/glossary", label: "术语库管理", icon: BookOpen },
  { to: "/config", label: "配置管理", icon: Settings },
];

export function WorkspaceLayout() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const subLabel = useBreadcrumbStore((s) => s.subLabel);
  const breadcrumbItems = useBreadcrumbStore((s) => s.items);
  const breadcrumbHidden = useBreadcrumbStore((s) => s.hidden);

  const activeItem = NAV_ITEMS.find((item) => pathname.startsWith(item.to));
  const currentLabel = activeItem?.label ?? "首页";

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
          </nav>
        </aside>

        <div className="h-full min-h-0 min-w-0 flex-1 flex flex-col">
          {!breadcrumbHidden && (
            <div className="h-10 shrink-0 border-b border-slate-200 bg-white px-6 flex items-center">
              <nav
                aria-label="面包屑导航"
                className="flex items-center gap-1.5 text-xs text-slate-500"
              >
                <Link to="/dashboard" className="hover:text-slate-900 transition-colors">
                  工作台
                </Link>
                {breadcrumbItems.length > 0 ? (
                  breadcrumbItems.map((item, idx) => {
                    const isLast = idx === breadcrumbItems.length - 1;
                    const itemKey = `${item.onClick ? "link" : "text"}-${item.label}`;
                    return (
                      <span key={itemKey} className="flex items-center gap-1.5">
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        {item.onClick && !isLast ? (
                          <button
                            type="button"
                            onClick={item.onClick}
                            className="text-slate-600 hover:text-blue-600 hover:underline cursor-pointer transition-colors"
                          >
                            {item.label}
                          </button>
                        ) : (
                          <span
                            className={isLast ? "font-medium text-slate-900" : "text-slate-600"}
                          >
                            {item.label}
                          </span>
                        )}
                      </span>
                    );
                  })
                ) : (
                  <>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className={subLabel ? "text-slate-600" : "font-medium text-slate-900"}>
                      {currentLabel}
                    </span>
                    {subLabel && (
                      <>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="font-medium text-slate-900">{subLabel}</span>
                      </>
                    )}
                  </>
                )}
              </nav>
            </div>
          )}

          <main className="flex flex-1 min-h-0 min-w-0 flex-col overflow-hidden p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
