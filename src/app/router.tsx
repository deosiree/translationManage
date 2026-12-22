import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  lazyRouteComponent,
  type RouterHistory,
  redirect,
} from "@tanstack/react-router";
import { LoginPage, NotPermissionPage, resolveSafeRedirect, useAuthStore } from "@/modules/auth";
import type { ConfigTabId } from "@/modules/config/domain/types";
import type { DashboardDataSource } from "@/modules/dashboard";
import type { EntriesJumpSearch } from "@/shared/contracts/dashboardJump";
import { WorkspaceLayout } from "@/shared/layout/WorkspaceLayout";

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

const CONFIG_TAB_IDS: readonly ConfigTabId[] = [
  "permissions",
  "rules",
  "templates",
  "automation",
  "vectors",
  "environment",
];

export type LegacyConfigTab = "tasks" | "users" | "roles" | "dictionaries";

export interface ConfigRouteSearch {
  product?: string;
  tab?: ConfigTabId | LegacyConfigTab;
  id?: string;
  mode?: "view" | "edit";
  from?: "sync" | "dashboard";
}

function normalizeConfigTab(value: unknown): ConfigTabId | undefined {
  if (typeof value !== "string") return undefined;
  if (value === "roles" || value === "users") return "permissions";
  if (value === "tasks") return "automation";
  if (value === "dictionaries") return "templates";
  return CONFIG_TAB_IDS.find((tab) => tab === value);
}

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
  component: LoginPage,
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
  ): { product?: string; source?: DashboardDataSource; version?: string } => ({
    product: nonEmptyString(search.product) ?? nonEmptyString(search.project),
    source: search.source === "git" || search.source === "db" ? search.source : undefined,
    version: nonEmptyString(search.version),
  }),
  component: lazyRouteComponent(
    () => import("@/modules/dashboard/pages/DashboardPage"),
    "DashboardPage"
  ),
});

const syncRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/sync",
  validateSearch: (search: Record<string, unknown>): { product?: string } => ({
    product: nonEmptyString(search.product),
  }),
  beforeLoad: ({ search }) => {
    throw redirect({
      to: "/entries",
      search: search.product ? { product: search.product } : {},
    });
  },
  component: lazyRouteComponent(() => import("@/modules/sync/pages/SyncPage"), "SyncPage"),
});

const syncConflictRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/sync/conflict/$taskId",
  beforeLoad: () => {
    throw redirect({
      to: "/entries",
      search: { entriesView: "conflict" },
    });
  },
  component: lazyRouteComponent(
    () => import("@/modules/sync/pages/SyncConflictPage"),
    "SyncConflictPage"
  ),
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
      selectedIds: selectedIds?.length ? selectedIds : undefined,
      selectionRef: nonEmptyString(search.selectionRef),
      onlySelected:
        search.onlySelected === true ||
        search.onlySelected === "true" ||
        search.onlySelected === 1 ||
        search.onlySelected === "1"
          ? true
          : undefined,
      from: search.from === "sync" || search.from === "dashboard" ? search.from : undefined,
      filterSummary: nonEmptyString(search.filterSummary),
      entriesView:
        search.entriesView === "conflict" ||
        search.entriesView === "history" ||
        search.entriesView === "table"
          ? search.entriesView
          : search.view === "conflict" || search.view === "history" || search.view === "table"
            ? search.view
            : undefined,
    };
  },
  component: lazyRouteComponent(() => import("@/modules/entries/pages/EntriesPage"), "EntriesPage"),
});

export type GlossaryRouteView =
  "overview" | "entry-sediment" | "entry-qa" | "token-sediment" | "token-qa";

export interface GlossaryRouteSearch {
  view?: GlossaryRouteView;
  selectedIds?: string[];
  productIds?: string[];
  onlySelected?: boolean;
}

const publicEntriesRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/public-entries",
  component: lazyRouteComponent(
    () => import("@/modules/public-entries/pages/PublicEntriesPage"),
    "PublicEntriesPage"
  ),
});

const glossaryRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/glossary",
  validateSearch: (search: Record<string, unknown>): GlossaryRouteSearch => {
    const v = search.view;
    const selectedIds = Array.isArray(search.selectedIds)
      ? search.selectedIds.filter((id): id is string => typeof id === "string")
      : typeof search.selectedIds === "string"
        ? [search.selectedIds]
        : undefined;
    const productIds = Array.isArray(search.productIds)
      ? search.productIds.filter((id): id is string => typeof id === "string")
      : typeof search.productIds === "string"
        ? [search.productIds]
        : undefined;
    if (
      v === "overview" ||
      v === "entry-sediment" ||
      v === "entry-qa" ||
      v === "token-sediment" ||
      v === "token-qa"
    ) {
      return {
        view: v,
        selectedIds,
        productIds,
        onlySelected: search.onlySelected === true || search.onlySelected === "true",
      };
    }
    return {
      view: undefined,
      selectedIds,
      productIds,
      onlySelected: search.onlySelected === true || search.onlySelected === "true",
    };
  },
  component: lazyRouteComponent(
    () => import("@/modules/glossary/pages/GlossaryPage"),
    "GlossaryPage"
  ),
});

const configRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/config",
  validateSearch: (search: Record<string, unknown>): ConfigRouteSearch => ({
    product: nonEmptyString(search.product),
    tab: normalizeConfigTab(search.tab),
    id: nonEmptyString(search.id),
    mode: search.mode === "view" || search.mode === "edit" ? search.mode : undefined,
    from: search.from === "sync" || search.from === "dashboard" ? search.from : undefined,
  }),
  component: lazyRouteComponent(() => import("@/modules/config/pages/ConfigPage"), "ConfigPage"),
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
    publicEntriesRoute,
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
