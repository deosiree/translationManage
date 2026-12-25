import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";

describe("app/router guards", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
    window.localStorage.removeItem("tm_sidebar_collapsed");
  });

  it("redirects unauthenticated workspace visit to /login with redirect query", async () => {
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/entries"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByText("词条翻译工具")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
    expect(router.state.location.search.redirect).toBe("/entries");
  });

  it("redirects /config to /config/users with secondary nav under 配置管理 and no 2nd left sidebar", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/config"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    await waitFor(() => expect(router.state.location.pathname).toBe("/config/users"));
    expect(await screen.findByRole("group", { name: "配置管理二级导航" })).toBeInTheDocument();
    expect(screen.queryByLabelText("面包屑导航")).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist", { name: "配置中心主导航" })).not.toBeInTheDocument();
    const navLinks = screen.getByLabelText("主功能导航").querySelectorAll("a");
    expect(
      Array.from(navLinks)
        .slice(0, 4)
        .map((el) => el.textContent)
    ).toEqual(["首页", "词条管理", "公共词条库", "配置管理"]);
    expect(navLinks[3]).toHaveClass("active");
    expect(navLinks).toHaveLength(8);
    expect(screen.getByLabelText("主功能导航").parentElement).toHaveClass("w-[220px]");
    expect(screen.getByRole("main")).toHaveClass("min-h-0", "overflow-hidden");
  });

  it("redirects root / to /dashboard and renders 首页 as first sidebar item", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard"));
    expect(screen.queryByLabelText("面包屑导航")).not.toBeInTheDocument();
    const navLinks = screen.getByLabelText("主功能导航").querySelectorAll("a");
    expect(navLinks[0]?.textContent).toBe("首页");
    expect(navLinks[0]).toHaveClass("active");
    expect(navLinks[1]?.textContent).toBe("词条管理");
    expect(screen.queryByRole("link", { name: "同步管理" })).not.toBeInTheDocument();
  });

  it("renders 404 for removed /glossary route with link back to dashboard and no sidebar entry", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/glossary"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByText("页面不存在 (404)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "返回首页" })).toHaveAttribute("href", "/dashboard");
    expect(screen.queryByRole("link", { name: "术语库管理" })).not.toBeInTheDocument();
  });

  it("redirects legacy /sync and /sync/conflict/:taskId to /entries", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ["/sync?product=prod-develop"] })
    );
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 3000 })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/entries");

    await router.navigate({ to: "/sync/conflict/$taskId", params: { taskId: "sync-1067" } });
    expect(await screen.findByRole("region", { name: "冲突解决视图" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/entries");
  });
});
