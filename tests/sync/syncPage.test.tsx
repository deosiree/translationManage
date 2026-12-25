import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import { resetAllMockStores } from "@/shared/mock/storage";

function renderAt(path: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return { router, ...view };
}

describe("modules/sync route closure (Issue #26)", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
    resetAllMockStores();
  });

  it("redirects /sync to /entries workspace", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderAt("/sync");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/entries");
    });
    expect(await screen.findByRole("toolbar", { name: "词条工具栏" })).toBeInTheDocument();
  });

  it("redirects /sync/conflict/:taskId to /entries conflict mode", async () => {
    await useAuthStore.getState().quickLogin("admin");
    const { router } = renderAt("/sync/conflict/sync-1067");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/entries");
    });
    expect(await screen.findByRole("region", { name: "冲突解决视图" })).toBeInTheDocument();
  });
});
