import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  type RouterHistory,
  redirect,
} from "@tanstack/react-router";
import { LoginPage, NotPermissionPage, resolveSafeRedirect, useAuthStore } from "@/modules/auth";
import type { ConfigTabId } from "@/modules/config";
import { ConfigPage } from "@/modules/config";
import { type DashboardDataSource, DashboardPage } from "@/modules/dashboard";
import { EntriesPage } from "@/modules/entries";
import { GlossaryPage } from "@/modules/glossary";
import { SyncPage } from "@/modules/sync";
import type { EntriesJumpSearch } from "@/shared/contracts/dashboardJump";
import { WorkspaceLayout } from "@/shared/layout/WorkspaceLayout";

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

const CONFIG_TAB_IDS: readonly ConfigTabId[] = [
  "tasks",
  "users",
  "roles",
  "dictionaries",
  "environment",
];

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
  ): { product?: string; source?: DashboardDataSource; branch?: string; range?: string } => ({
    product: nonEmptyString(search.product) ?? nonEmptyString(search.project),
    source: search.source === "git" || search.source === "db" ? search.source : undefined,
    branch: nonEmptyString(search.branch),
    range: nonEmptyString(search.range),
  }),
  component: DashboardPage,
});

const syncRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/sync",
  validateSearch: (search: Record<string, unknown>): { product?: string } => ({
    product: nonEmptyString(search.product),
  }),
  component: SyncPage,
});

const entriesRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/entries",
  validateSearch: (search: Record<string, unknown>): EntriesJumpSearch => {
    const selectedIds = Array.isArray(search.selectedIds)
      ? search.selectedIds
          .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
          .map((id) => id.trim())
      : typeof search.selectedIds === "string"
        ? search.selectedIds
            .split(",")
            .map((id) => id.trim())
            .filter(Boolean)
        : undefined;
    return {
      product: nonEmptyString(search.product),
      selectionRef: nonEmptyString(search.selectionRef),
      filterSummary: nonEmptyString(search.filterSummary),
      selectedIds: selectedIds?.length ? selectedIds : undefined,
      onlySelected:
        search.onlySelected === true ||
        search.onlySelected === "true" ||
        search.onlySelected === 1 ||
        search.onlySelected === "1"
          ? true
          : undefined,
      from: search.from === "dashboard" ? "dashboard" : undefined,
    };
  },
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
  validateSearch: (search: Record<string, unknown>): { product?: string; tab?: ConfigTabId } => ({
    product: nonEmptyString(search.product),
    tab: CONFIG_TAB_IDS.find((tab) => tab === search.tab),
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
