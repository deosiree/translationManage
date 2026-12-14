import { useNavigate } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { useAuthStore } from "../store";

export function NotPermissionPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  async function handleSwitchAccount() {
    await logout();
    await navigate({ to: "/login" });
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-7 shadow-sm text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 border border-amber-200">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-slate-900">暂无工作台访问权限 (403)</h1>
          <p className="text-xs text-slate-500">
            当前账号「{user?.displayName || user?.username || "未知用户"}」未分配任何可用菜单权限。
          </p>
        </div>
        <button
          type="button"
          onClick={handleSwitchAccount}
          className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
        >
          退出并切换账号
        </button>
      </div>
    </div>
  );
}
