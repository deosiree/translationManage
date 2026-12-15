import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  type RouterHistory,
  redirect,
} from "@tanstack/react-router";
import { LoginPage, NotPermissionPage, resolveSafeRedirect, useAuthStore } from "@/modules/auth";
import { ConfigPage } from "@/modules/config";
import { type DashboardDataSource, DashboardPage } from "@/modules/dashboard";
import { EntriesPage } from "@/modules/entries";
import { GlossaryPage } from "@/modules/glossary";
import { SyncConflictPage, SyncPage } from "@/modules/sync";
import type { EntriesJumpSearch } from "@/shared/contracts/entriesJump";
import { WorkspaceLayout } from "@/shared/layout/WorkspaceLayout";

function NotFoundView() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm space-y-3 max-w-sm w-full">
        <h1 className="text-base font-semibold text-slate-900">页面不存在 (404)</h1>
        <p className="text-xs text-slate-500">当前访问的路径未注册，请返回工作台继续操作。</p>
        <Link
          to="/dashboard"
          className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
        >
          返回首页
        </Link>
      </div>
    </div>
  );
}

const rootRoute = createRootRoute({
  notFoundComponent: NotFoundView,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  beforeLoad: ({ search }) => {
    const state = useAuthStore.getState();
    if (!state.isAuthenticated || !state.token) {
      return;
    }
    if (state.menus.length === 0) {
      throw redirect({ to: "/not-permission" });
    }
    throw redirect({ to: resolveSafeRedirect(search.redirect) });
  },
  component: () => <LoginPage />,
});

const notPermissionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/not-permission",
  beforeLoad: () => {
    const state = useAuthStore.getState();
    if (!state.isAuthenticated || !state.token) {
      throw redirect({ to: "/login" });
    }
    if (state.menus.length > 0) {
      throw redirect({ to: "/dashboard" });
    }
  },
  component: NotPermissionPage,
});

const workspaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "workspace",
  beforeLoad: ({ location }) => {
    const state = useAuthStore.getState();
    if (!state.isAuthenticated || !state.token) {
      throw redirect({
        to: "/login",
        search: { redirect: location.pathname },
      });
    }
    if (state.menus.length === 0) {
      throw redirect({ to: "/not-permission" });
    }
  },
  component: WorkspaceLayout,
});

const indexRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});

const dashboardRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/dashboard",
  validateSearch: (
    search: Record<string, unknown>
  ): { project?: string; source?: DashboardDataSource; branch?: string } => ({
    project: typeof search.project === "string" ? search.project : undefined,
    source: search.source === "git" || search.source === "db" ? search.source : undefined,
    branch: typeof search.branch === "string" ? search.branch : undefined,
  }),
  component: DashboardPage,
});

const syncRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/sync",
  validateSearch: (search: Record<string, unknown>): { product?: string } => ({
    product: typeof search.product === "string" ? search.product : undefined,
  }),
  component: SyncPage,
});

const syncConflictRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/sync/conflict/$taskId",
  component: SyncConflictPage,
});

const entriesRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/entries",
  validateSearch: (search: Record<string, unknown>): EntriesJumpSearch => ({
    product: typeof search.product === "string" ? search.product : undefined,
    selectedIds: Array.isArray(search.selectedIds)
      ? search.selectedIds.filter((item): item is string => typeof item === "string")
      : typeof search.selectedIds === "string"
        ? [search.selectedIds]
        : undefined,
    selectionRef: typeof search.selectionRef === "string" ? search.selectionRef : undefined,
    onlySelected: search.onlySelected === true || search.onlySelected === "true" ? true : undefined,
    from: search.from === "sync" || search.from === "dashboard" ? search.from : undefined,
    filterSummary: typeof search.filterSummary === "string" ? search.filterSummary : undefined,
  }),
  component: EntriesPage,
});

export type GlossaryRouteView =
  "overview" | "entry-sediment" | "entry-qa" | "token-sediment" | "token-qa";

const glossaryRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/glossary",
  validateSearch: (search: Record<string, unknown>): { view?: GlossaryRouteView } => {
    const v = search.view;
    if (
      v === "overview" ||
      v === "entry-sediment" ||
      v === "entry-qa" ||
      v === "token-sediment" ||
      v === "token-qa"
    ) {
      return { view: v };
    }
    return { view: undefined };
  },
  component: GlossaryPage,
});

const configRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/config",
  validateSearch: (search: Record<string, unknown>): { product?: string; tab?: string } => ({
    product: typeof search.product === "string" ? search.product : undefined,
    tab: typeof search.tab === "string" ? search.tab : undefined,
  }),
  component: ConfigPage,
});

const routeTree = rootRoute.addChildren([
  loginRoute,
  notPermissionRoute,
  workspaceRoute.addChildren([
    indexRoute,
    dashboardRoute,
    syncRoute,
    syncConflictRoute,
    entriesRoute,
    glossaryRoute,
    configRoute,
  ]),
]);

export function createAppRouter(history?: RouterHistory) {
  return createRouter({ routeTree, history });
}

export const router = createAppRouter();

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
