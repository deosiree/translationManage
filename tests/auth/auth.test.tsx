import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginPage } from "@/modules/auth";
import { GoAuthAdapter } from "@/modules/auth/adapters/goAuthAdapter";
import { MockAuthAdapter } from "@/modules/auth/adapters/mockAuthAdapter";
import { isMockQuickLoginVisible } from "@/modules/auth/pages/LoginPage";
import { AUTH_STORAGE_KEY, resolveSafeRedirect, useAuthStore } from "@/modules/auth/store";
import { useRuntimeConfigStore } from "@/shared/config/runtimeConfig";
import { AppError, SessionExpiredError } from "@/shared/http/errors";

function renderLoginWithRouter(ui: ReactNode, initialEntry = "/login") {
  const rootRoute = createRootRoute();
  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/login",
    component: () => ui,
  });
  const dashboardRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/dashboard",
    component: () => <div>DASHBOARD_TARGET</div>,
  });
  const syncRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/sync",
    component: () => <div>SYNC_TARGET</div>,
  });
  const notPermRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/not-permission",
    component: () => <div>NOT_PERMISSION_TARGET</div>,
  });

  const testRouter = createRouter({
    routeTree: rootRoute.addChildren([loginRoute, dashboardRoute, syncRoute, notPermRoute]),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  });

  return render(<RouterProvider router={testRouter} />);
}

describe("modules/auth", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().clearSession();
  });

  it("MockAuthAdapter handles admin, translator, noperm, and wrong password", async () => {
    const adapter = new MockAuthAdapter();

    const adminSession = await adapter.login({ username: "admin", password: "123" });
    expect(adminSession.user.isAdmin).toBe(true);
    expect(adminSession.menus.length).toBe(5);
    expect(adminSession.user.permissions).toContain("entries:review");

    const reviewerSession = await adapter.quickLogin("reviewer");
    expect(reviewerSession.user.permissions).toContain("entries:review");

    const translatorSession = await adapter.quickLogin("translator");
    expect(translatorSession.user.permissions).not.toContain("entries:review");
    expect(translatorSession.user.department).toBe("翻译科");

    const businessUser = await adapter.quickLogin("businessUser");
    expect(businessUser.user.department).toBe("业务部门");
    expect(businessUser.user.permissions).toEqual([]);

    const readOnlyAuditor = await adapter.quickLogin("readOnlyAuditor");
    expect(readOnlyAuditor.user.department).toBe("测试科");
    expect(readOnlyAuditor.user.roleNames).toContain("只读审计员");
    expect(readOnlyAuditor.user.permissions).toEqual([]);

    const nopermSession = await adapter.login({ username: "noperm", password: "123" });
    expect(nopermSession.menus).toEqual([]);

    await expect(adapter.login({ username: "user", password: "wrong" })).rejects.toThrow(AppError);
  });

  it("GoAuthAdapter maps snake_case response and handles HTTP 401 expiration", async () => {
    const adapter = new GoAuthAdapter();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          code: 200,
          data: {
            token: "go-jwt-1",
            user: {
              id: "u-9",
              username: "godev",
              display_name: "Go 开发者",
              department: "基础架构",
              role_names: ["系统管理员"],
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const session = await adapter.login({ username: "godev", password: "secret" });
    expect(session.provider).toBe("go");
    expect(session.user.displayName).toBe("Go 开发者");
    expect(session.user.isAdmin).toBe(true);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 401 }));
    await expect(adapter.login({ username: "godev", password: "secret" })).rejects.toThrow(
      SessionExpiredError
    );
  });

  it("persists session in sessionStorage and validates safe redirect targets", async () => {
    await useAuthStore.getState().quickLogin("admin");
    expect(window.sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeTruthy();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);

    await useAuthStore.getState().logout();
    expect(window.sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);

    expect(resolveSafeRedirect("/entries")).toBe("/entries");
    expect(resolveSafeRedirect("//evil.com")).toBe("/dashboard");
    expect(resolveSafeRedirect("/login")).toBe("/dashboard");
  });

  it("renders mock quick-login buttons only when enableMockAuth is true and validates inputs", async () => {
    const first = renderLoginWithRouter(<LoginPage enableMockAuth={false} />);
    await screen.findByText("词条翻译工具");
    expect(screen.queryByText("一键登录（管理员）")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "登录" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("请输入用户名！");

    fireEvent.change(screen.getByLabelText("用户名"), { target: { value: "noperm" } });
    fireEvent.click(screen.getByRole("button", { name: "登录" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("请输入密码！");

    fireEvent.change(screen.getByLabelText("密码"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "登录" }));
    await waitFor(() => {
      expect(screen.getByText("NOT_PERMISSION_TARGET")).toBeInTheDocument();
    });
    first.unmount();

    useAuthStore.getState().clearSession();
    renderLoginWithRouter(<LoginPage enableMockAuth={true} />);
    const quickBtn = await screen.findByRole("button", { name: "一键登录（管理员）" });
    fireEvent.click(quickBtn);
    await waitFor(() => {
      expect(screen.getByText("DASHBOARD_TARGET")).toBeInTheDocument();
    });
  });

  it("keeps the Mock Auth setting independent from business data Mock", () => {
    const before = useRuntimeConfigStore.getState().mockEnabled;
    const nextMockAuth = !useRuntimeConfigStore.getState().mockAuthEnabled;

    useRuntimeConfigStore.getState().setMockAuthEnabled(nextMockAuth);

    expect(useRuntimeConfigStore.getState().mockAuthEnabled).toBe(nextMockAuth);
    expect(useRuntimeConfigStore.getState().mockEnabled).toBe(before);
    expect(JSON.parse(window.localStorage.getItem("tm_runtime_config_v1") ?? "{}")).toMatchObject({
      mockEnabled: before,
      mockAuthEnabled: nextMockAuth,
    });
  });

  it("only exposes quick Mock login in DEV builds", () => {
    expect(isMockQuickLoginVisible(true, true)).toBe(true);
    expect(isMockQuickLoginVisible(true, false)).toBe(false);
    expect(isMockQuickLoginVisible(false, true)).toBe(false);
    expect(isMockQuickLoginVisible(false, false)).toBe(false);
  });

  it("uses the independent runtime Mock Auth setting on the login page", async () => {
    useRuntimeConfigStore.getState().setMockAuthEnabled(true);
    const first = renderLoginWithRouter(<LoginPage />);
    await screen.findByRole("button", { name: "一键登录（管理员）" });
    first.unmount();

    useRuntimeConfigStore.getState().setMockAuthEnabled(false);
    renderLoginWithRouter(<LoginPage />);
    await screen.findByText("词条翻译工具");
    expect(screen.queryByRole("button", { name: "一键登录（管理员）" })).not.toBeInTheDocument();
  });
});
