import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useAuthStore } from "@/modules/auth/store";

export function WorkspaceLayout() {
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);
  const user = useAuthStore((s) => s.user);

  async function handleLogout() {
    await logout();
    await navigate({ to: "/login" });
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <aside className="w-56 shrink-0 bg-slate-900 text-slate-200 flex flex-col justify-between p-4">
        <div className="space-y-6">
          <div>
            <div className="text-sm font-bold text-white">Translation Manage</div>
            <div className="text-[11px] text-slate-400">React + TS 现代化重构</div>
          </div>
          <nav className="flex flex-col gap-1 text-xs">
            <Link
              to="/sync"
              className="rounded px-3 py-2 hover:bg-slate-800 [&.active]:bg-slate-800 [&.active]:text-white"
            >
              同步管理
            </Link>
            <Link
              to="/entries"
              className="rounded px-3 py-2 hover:bg-slate-800 [&.active]:bg-slate-800 [&.active]:text-white"
            >
              词条管理
            </Link>
            <Link
              to="/glossary"
              className="rounded px-3 py-2 hover:bg-slate-800 [&.active]:bg-slate-800 [&.active]:text-white"
            >
              术语库管理
            </Link>
          </nav>
        </div>
        <div className="border-t border-slate-800 pt-3 flex items-center justify-between text-xs">
          <span className="truncate text-slate-400">{user?.name || "已登录"}</span>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
          >
            退出
          </button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 p-6">
        <Outlet />
      </main>
    </div>
  );
}
