import { createRootRoute, createRoute, createRouter, redirect } from "@tanstack/react-router";
import { LoginPage } from "@/modules/auth/LoginPage";
import { EntriesPage } from "@/modules/entries/EntriesPage";
import { GlossaryPage } from "@/modules/glossary/GlossaryPage";
import { SyncPage } from "@/modules/sync/SyncPage";
import { authStorage } from "@/shared/api/client";
import { WorkspaceLayout } from "@/shared/layout/WorkspaceLayout";

const rootRoute = createRootRoute();
const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  component: LoginPage,
});
const workspaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "workspace",
  beforeLoad: () => {
    if (!authStorage.getToken()) throw redirect({ to: "/login" });
  },
  component: WorkspaceLayout,
});
const indexRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/sync" });
  },
});
const syncRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/sync",
  component: SyncPage,
});
const entriesRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/entries",
  component: EntriesPage,
});
const glossaryRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/glossary",
  component: GlossaryPage,
});
const routeTree = rootRoute.addChildren([
  loginRoute,
  workspaceRoute.addChildren([indexRoute, syncRoute, entriesRoute, glossaryRoute]),
]);
export const router = createRouter({ routeTree });
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
