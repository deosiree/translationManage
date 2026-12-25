import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  BookMarked,
  ChevronDown,
  ChevronRight,
  FileText,
  LayoutDashboard,
  ListChecks,
  ListTree,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Settings2,
  Users,
} from "lucide-react";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { useAuthStore } from "@/modules/auth";

const SIDEBAR_COLLAPSE_KEY = "tm_sidebar_collapsed";

interface NavItem {
  to: "/dashboard" | "/entries" | "/public-entries";
  label: string;
  icon: typeof LayoutDashboard;
}

interface ConfigSubNavItem {
  to: "/config/users" | "/config/menus" | "/config/rules" | "/config/environment";
  label: string;
  description: string;
  icon: typeof Users;
  adminOnly?: boolean;
}

const NAV_ITEMS: readonly NavItem[] = [
  { to: "/dashboard", label: "首页", icon: LayoutDashboard },
  { to: "/entries", label: "词条管理", icon: FileText },
  { to: "/public-entries", label: "公共词条库", icon: BookMarked },
];

const CONFIG_SUB_ITEMS: readonly ConfigSubNavItem[] = [
  {
    to: "/config/users",
    label: "用户管理",
    description: "账号与简化 RBAC 权限",
    icon: Users,
  },
  {
    to: "/config/menus",
    label: "菜单管理",
    description: "全局菜单树与页面功能项",
    icon: ListTree,
  },
  {
    to: "/config/rules",
    label: "规则管理",
    description: "产品 0–7 质量门禁",
    icon: ListChecks,
  },
  {
    to: "/config/environment",
    label: "环境管理",
    description: "Mock 开关与数据源",
    icon: Settings2,
    adminOnly: true,
  },
];

function readInitialCollapsed(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeCollapsedPreference(collapsed: boolean): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSE_KEY, collapsed ? "1" : "0");
  } catch {
    // Ignore storage quota or privacy-mode failures.
  }
}

function resolveContextSegments(pathname: string): string[] {
  if (pathname.startsWith("/config")) {
    const activeSub = CONFIG_SUB_ITEMS.find((item) => pathname === item.to);
    return activeSub ? ["配置管理", activeSub.label] : ["配置管理"];
  }
  const activeNav = NAV_ITEMS.find((item) => pathname.startsWith(item.to));
  return [activeNav ? activeNav.label : "工作台"];
}

export function WorkspaceLayout() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const isAdmin = Boolean(user?.isAdmin);
  const isConfigRoute = pathname.startsWith("/config");

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readInitialCollapsed);
  const [configExpanded, setConfigExpanded] = useState<boolean>(isConfigRoute);
  const [flyoutOpen, setFlyoutOpen] = useState<boolean>(false);
  const [flyoutPos, setFlyoutPos] = useState<{ top: number; left: number } | null>(null);

  const configTriggerRef = useRef<HTMLAnchorElement | null>(null);
  const flyoutRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isConfigRoute) {
      setConfigExpanded(true);
    }
  }, [isConfigRoute]);

  useEffect(() => {
    void pathname;
    void sidebarCollapsed;
    setFlyoutOpen(false);
  }, [pathname, sidebarCollapsed]);

  useEffect(() => {
    if (!flyoutOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setFlyoutOpen(false);
      }
    }

    function handlePointerDown(event: globalThis.MouseEvent) {
      const target = event.target as Node | null;
      if (
        target &&
        (flyoutRef.current?.contains(target) || configTriggerRef.current?.contains(target))
      ) {
        return;
      }
      setFlyoutOpen(false);
    }

    function handleResize() {
      setFlyoutOpen(false);
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [flyoutOpen]);

  const visibleConfigSubItems = CONFIG_SUB_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const contextSegments = resolveContextSegments(pathname);

  function toggleSidebarCollapse() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      writeCollapsedPreference(next);
      return next;
    });
    setFlyoutOpen(false);
  }

  function handleCollapsedConfigClick(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    setFlyoutOpen((prev) => {
      if (prev) {
        return false;
      }
      const rect = configTriggerRef.current?.getBoundingClientRect();
      const right = rect && rect.right > 0 ? rect.right : 64;
      const top = rect && rect.top > 0 ? rect.top : 180;
      const maxTop = typeof window !== "undefined" ? Math.max(52, window.innerHeight - 240) : 400;
      setFlyoutPos({
        left: right + 10,
        top: Math.max(52, Math.min(top, maxTop)),
      });
      return true;
    });
  }

  async function handleLogout() {
    await logout();
    await navigate({ to: "/login" });
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-50 text-slate-900">
      <header className="h-11 shrink-0 border-b border-slate-200 bg-white px-4 text-slate-900 flex items-center justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-900 text-white">
            <FileText className="h-3.5 w-3.5" />
          </div>
          <span className="shrink-0 text-[13px] font-semibold tracking-tight text-slate-900">
            词条翻译工具
          </span>
          <span aria-hidden="true" className="hidden h-3.5 w-px bg-slate-200 sm:block" />
          <div className="hidden items-center gap-1.5 truncate rounded-md bg-slate-50 px-2 py-0.5 text-xs text-slate-600 ring-1 ring-slate-200/70 sm:flex">
            {contextSegments.map((segment, index) => (
              <span key={segment} className="inline-flex items-center gap-1.5">
                {index > 0 && <span className="text-slate-300">/</span>}
                <span
                  className={
                    index === contextSegments.length - 1
                      ? "font-medium text-slate-900"
                      : "text-slate-500"
                  }
                >
                  {segment}
                </span>
              </span>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5 text-xs">
          <div className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 sm:flex">
            <span className="font-medium text-slate-800">
              {user?.displayName || user?.username || "已登录"}
            </span>
            <span aria-hidden="true" className="h-3 w-px bg-slate-200" />
            <span className="text-slate-500">{user?.department || "默认部门"}</span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="退出登录"
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">退出</span>
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden">
        <aside
          className={`h-full shrink-0 flex flex-col border-r border-slate-200 bg-[#FAFAFA] text-slate-700 transition-[width] duration-[180ms] ease-out motion-reduce:transition-none ${
            sidebarCollapsed ? "w-[64px]" : "w-[220px]"
          }`}
        >
          <nav
            aria-label="主功能导航"
            className={
              sidebarCollapsed
                ? "flex flex-1 min-h-0 flex-col items-center gap-1.5 overflow-y-auto px-2 py-3"
                : "flex flex-1 min-h-0 flex-col overflow-y-auto px-2.5 py-3"
            }
          >
            {sidebarCollapsed ? (
              <>
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      title={item.label}
                      className="flex h-[40px] w-[44px] shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-900 [&.active]:bg-slate-900 [&.active]:text-white"
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0" />
                      <span className="sr-only">{item.label}</span>
                    </Link>
                  );
                })}

                <div aria-hidden="true" className="my-1.5 h-px w-7 shrink-0 bg-slate-200" />

                <Link
                  ref={configTriggerRef}
                  to="/config/users"
                  title="配置管理"
                  onClick={handleCollapsedConfigClick}
                  className={`relative flex h-[40px] w-[44px] shrink-0 items-center justify-center rounded-lg transition-colors ${
                    isConfigRoute
                      ? "active bg-slate-900 text-white"
                      : flyoutOpen
                        ? "bg-slate-200/80 text-slate-900"
                        : "text-slate-500 hover:bg-slate-200/60 hover:text-slate-900"
                  }`}
                >
                  <Settings className="h-[18px] w-[18px] shrink-0" />
                  <span className="sr-only">配置管理</span>
                  {isConfigRoute && (
                    <span
                      aria-hidden="true"
                      className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-blue-500"
                    />
                  )}
                </Link>
              </>
            ) : (
              <>
                <div className="mb-1 px-2 text-[10px] font-semibold tracking-[0.06em] text-slate-400">
                  工作区
                </div>
                <div className="flex flex-col gap-0.5">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        className="flex h-[34px] items-center gap-2.5 rounded-md px-2.5 text-[13px] text-slate-600 transition-colors hover:bg-slate-200/50 hover:text-slate-900 [&.active]:bg-slate-200/75 [&.active]:font-semibold [&.active]:text-slate-900"
                      >
                        <Icon className="h-[15px] w-[15px] shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>

                <div className="mt-4 mb-1 px-2 text-[10px] font-semibold tracking-[0.06em] text-slate-400">
                  系统
                </div>
                <div className="flex flex-col">
                  <div className="relative flex items-center">
                    <Link
                      to="/config/users"
                      onClick={() => setConfigExpanded(true)}
                      className={`flex h-[34px] w-full items-center gap-2.5 rounded-md pl-2.5 pr-8 text-[13px] transition-colors ${
                        isConfigRoute
                          ? "active bg-slate-200/75 font-semibold text-slate-900"
                          : "text-slate-600 hover:bg-slate-200/50 hover:text-slate-900"
                      }`}
                    >
                      <Settings className="h-[15px] w-[15px] shrink-0" />
                      <span className="truncate">配置管理</span>
                    </Link>
                    <button
                      type="button"
                      aria-label={configExpanded ? "收起配置管理菜单" : "展开配置管理菜单"}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setConfigExpanded((prev) => !prev);
                      }}
                      className="absolute right-1 flex h-6 w-6 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-200/80 hover:text-slate-700 cursor-pointer"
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
                      className="nav-submenu-enter m-0 mt-1 ml-[17px] flex min-w-0 flex-col gap-0.5 border-0 border-l border-slate-200 p-0 py-0.5 pl-2.5"
                    >
                      {visibleConfigSubItems.map((sub) => {
                        const SubIcon = sub.icon;
                        const active = pathname === sub.to;
                        return (
                          <Link
                            key={sub.to}
                            to={sub.to}
                            className={`relative flex h-[32px] items-center gap-2 rounded-md px-2.5 text-[12.5px] transition-colors ${
                              active
                                ? "bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                                : "text-slate-600 hover:bg-slate-200/50 hover:text-slate-900"
                            }`}
                          >
                            {active && (
                              <span
                                aria-hidden="true"
                                className="absolute -left-[11px] top-1.5 bottom-1.5 w-[2px] rounded-full bg-blue-600"
                              />
                            )}
                            <SubIcon className="h-[14px] w-[14px] shrink-0" />
                            <span className="truncate">{sub.label}</span>
                          </Link>
                        );
                      })}
                    </fieldset>
                  )}
                </div>
              </>
            )}
          </nav>

          <div
            className={
              sidebarCollapsed
                ? "shrink-0 border-t border-slate-200 px-2 py-2 flex justify-center"
                : "shrink-0 border-t border-slate-200 px-2.5 py-2"
            }
          >
            <button
              type="button"
              onClick={toggleSidebarCollapse}
              aria-label={sidebarCollapsed ? "展开侧栏" : "收起侧栏"}
              title={sidebarCollapsed ? "展开侧栏" : "收起侧栏"}
              className={
                sidebarCollapsed
                  ? "flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-900 cursor-pointer"
                  : "flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-900 cursor-pointer"
              }
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4 shrink-0" />
                  <span>收起侧栏</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {sidebarCollapsed && flyoutOpen && flyoutPos && (
          <div
            ref={flyoutRef}
            role="menu"
            aria-label="配置管理悬浮子菜单"
            style={{ top: flyoutPos.top, left: flyoutPos.left }}
            className="nav-flyout-enter fixed z-50 w-[236px] rounded-xl border border-slate-200/90 bg-white p-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.06)]"
          >
            <div className="px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.06em] text-slate-400">
              配置管理
            </div>
            <div className="flex flex-col gap-0.5">
              {visibleConfigSubItems.map((sub) => {
                const SubIcon = sub.icon;
                const active = pathname === sub.to;
                return (
                  <Link
                    key={sub.to}
                    role="menuitem"
                    to={sub.to}
                    onClick={() => setFlyoutOpen(false)}
                    className={`flex items-start gap-2.5 rounded-lg px-2.5 py-2 transition-colors ${
                      active
                        ? "bg-[#EFF6FF] text-[#1D4ED8]"
                        : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <SubIcon
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        active ? "text-[#1D4ED8]" : "text-slate-400"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-medium leading-tight">{sub.label}</div>
                      <div
                        className={`mt-0.5 truncate text-[11px] leading-tight ${
                          active ? "text-blue-600/80" : "text-slate-400"
                        }`}
                      >
                        {sub.description}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        <div className="h-full min-h-0 min-w-0 flex-1 flex flex-col">
          <main className="flex flex-1 min-h-0 min-w-0 flex-col overflow-hidden p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
