import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";

describe("app/router guards", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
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

  it("renders breadcrumb without legacy mock badges on /config workspace", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/config"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByRole("tab", { name: /权限配置/ })).toBeInTheDocument();
    const breadcrumb = screen.getByLabelText("面包屑导航");
    expect(breadcrumb).toHaveTextContent("工作台");
    expect(breadcrumb).toHaveTextContent("配置管理");
    expect(breadcrumb).toHaveTextContent("权限配置");
    expect(screen.queryByText("重置 Mock 数据")).not.toBeInTheDocument();
    expect(screen.queryByText(/底座预览/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("主功能导航").parentElement).toHaveClass("w-[120px]");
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

    expect(await screen.findByLabelText("面包屑导航")).toHaveTextContent("首页");
    expect(router.state.location.pathname).toBe("/dashboard");
    const breadcrumb = screen.getByLabelText("面包屑导航");
    expect(breadcrumb).toHaveTextContent("工作台");
    expect(breadcrumb).toHaveTextContent("首页");
    const navLinks = screen.getByLabelText("主功能导航").querySelectorAll("a");
    expect(navLinks[0]?.textContent).toBe("首页");
    expect(navLinks[1]?.textContent).toBe("词条管理");
    expect(screen.queryByRole("link", { name: "同步管理" })).not.toBeInTheDocument();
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
