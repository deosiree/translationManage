import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";

describe("modules/dashboard frame", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
  });

  it("defaults to Git view and switches DB view, project, and branch with URL sync", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const router = createAppRouter(createMemoryHistory({ initialEntries: ["/dashboard"] }));

    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    expect(await screen.findByText("首页（Wave 1 底座预览）")).toBeInTheDocument();
    expect(await screen.findByText("框架说明（Git 端视图）")).toBeInTheDocument();
    expect(screen.getByText("Git 交付态")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "DB 端" }));
    expect(await screen.findByText("框架说明（DB 端视图）")).toBeInTheDocument();
    expect(screen.getByText("DB 编辑态")).toBeInTheDocument();
    expect(router.state.location.search.source).toBe("db");

    const projectSelect = screen.getByLabelText("选择项目");
    fireEvent.change(projectSelect, { target: { value: "prod-mon-cn" } });

    await waitFor(() => {
      expect(router.state.location.search.project).toBe("prod-mon-cn");
      expect(router.state.location.search.branch).toBe("mon-cn-1.12.1");
    });
    expect(screen.getByLabelText("选择分支")).toHaveValue("mon-cn-1.12.1");

    fireEvent.change(projectSelect, { target: { value: "prod-develop" } });
    await waitFor(() => {
      expect(router.state.location.search.project).toBe("prod-develop");
    });
    const branchSelect = screen.getByLabelText("选择分支");
    fireEvent.change(branchSelect, { target: { value: "release/1.13" } });

    await waitFor(() => {
      expect(router.state.location.search.branch).toBe("release/1.13");
    });
    expect(await screen.findByText(/两侧统计口径保持一致/)).toBeInTheDocument();
  });
});
