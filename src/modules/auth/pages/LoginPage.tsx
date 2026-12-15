import { useNavigate, useSearch } from "@tanstack/react-router";
import { KeyRound, Lock, ShieldCheck, User } from "lucide-react";
import { type FormEvent, useState } from "react";
import { env } from "@/shared/config/env";
import { useRuntimeConfigStore } from "@/shared/config/runtimeConfig";
import type { MockPresetAccount } from "../domain/types";
import { resolveSafeRedirect, useAuthStore } from "../store";

export interface LoginPageProps {
  /** Test override for the DEV-only runtime Mock Auth setting. */
  enableMockAuth?: boolean;
}

export function isMockQuickLoginVisible(isDevelopment: boolean, enabled: boolean): boolean {
  return isDevelopment && enabled;
}

export function LoginPage({ enableMockAuth }: LoginPageProps = {}) {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { redirect?: string };
  const login = useAuthStore((s) => s.login);
  const quickLogin = useAuthStore((s) => s.quickLogin);
  const runtimeMockAuthEnabled = useRuntimeConfigStore((s) => s.mockAuthEnabled);
  const showMockQuickLogin = isMockQuickLoginVisible(
    import.meta.env.DEV,
    enableMockAuth ?? runtimeMockAuthEnabled
  );

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function navigateAfterLogin(hasMenu: boolean) {
    if (!hasMenu) {
      await navigate({ to: "/not-permission" });
      return;
    }
    const target = resolveSafeRedirect(search.redirect);
    await navigate({ to: target });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!username.trim()) {
      setErrorMsg("请输入用户名！");
      return;
    }
    if (!password.trim()) {
      setErrorMsg("请输入密码！");
      return;
    }

    setSubmitting(true);
    try {
      const session = await login({ username: username.trim(), password });
      await navigateAfterLogin(session.menus.length > 0);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "登录失败！");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickLogin(preset: MockPresetAccount) {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const session = await quickLogin(preset);
      await navigateAfterLogin(session.menus.length > 0);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "快捷登录失败！");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200/80 bg-white p-7 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">词条翻译工具</h1>
            <p className="text-xs text-slate-500 mt-1">欢迎登录 · Translation Manage 工作台</p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 border border-blue-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            {env.authProvider === "go" ? "Go 接口认证" : "Mock 本地认证"}
          </span>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {errorMsg}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700" htmlFor="username">
              用户名
            </label>
            <div className="relative">
              <User className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="username"
                type="text"
                placeholder="请输入用户名"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700" htmlFor="password">
              密码
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="password"
                type="password"
                placeholder="请输入密码"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer transition-colors"
          >
            {submitting ? "登录中..." : "登录"}
          </button>
        </form>

        {showMockQuickLogin && (
          <div className="border-t border-slate-200 pt-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
              <KeyRound className="h-3.5 w-3.5 text-amber-600" />
              <span>开发态快捷登录（VITE_ENABLE_MOCK_AUTH=true）</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleQuickLogin("admin")}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
              >
                一键登录（管理员）
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleQuickLogin("translator")}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
              >
                一键登录（普通译员）
              </button>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              任意非空账密可登录；输入 <code className="text-slate-700">noperm</code>{" "}
              可测无权限页，密码输入 <code className="text-slate-700">wrong</code> 可测错误提示。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
