import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { resolveSafeRedirect, useAuthStore } from "@/modules/auth/store";

describe("public-entries route integration", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
  });

  it("allows /public-entries as a safe redirect target", () => {
    expect(resolveSafeRedirect("/public-entries")).toBe("/public-entries");
  });

  it("redirects unauthenticated visit to /public-entries to /login with redirect query", async () => {
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/public-entries"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByText("词条翻译工具")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
    expect(router.state.location.search.redirect).toBe("/public-entries");
  });

  it("shows 公共词条库 after 词条管理 in sidebar, preserves /glossary, and renders /public-entries cleanly", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/public-entries"] }));
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(
      await screen.findByText("Breaker Opening Interlock", {}, { timeout: 3000 })
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/public-entries");

    const navLinks = screen.getByLabelText("主功能导航").querySelectorAll("a");
    expect(navLinks[0]?.textContent).toBe("首页");
    expect(navLinks[1]?.textContent).toBe("词条管理");
    expect(navLinks[2]?.textContent).toBe("公共词条库");
    expect(navLinks[2]).toHaveAttribute("href", "/public-entries");
    expect(navLinks[3]?.textContent).toBe("术语库管理");
    expect(navLinks[4]?.textContent).toBe("配置管理");

    const breadcrumb = screen.getByLabelText("面包屑导航");
    expect(breadcrumb).toHaveTextContent("工作台");
    expect(breadcrumb).toHaveTextContent("公共词条库");
  });
});
