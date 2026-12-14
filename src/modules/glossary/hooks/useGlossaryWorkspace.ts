import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { hasPermission, useAuthStore } from "@/modules/auth";
import { getGlossaryPort } from "../adapters";
import type { GlossaryViewMode } from "../domain/types";

export const VIEW_BREADCRUMB_MAP: Record<GlossaryViewMode, string | null> = {
  overview: null,
  "entry-sediment": "词条 · 术语沉淀",
  "entry-qa": "词条 · 术语质检",
  "token-sediment": "词元 · 术语沉淀",
  "token-qa": "词元 · 术语质检",
};

export function useGlossaryWorkspace() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const userDepartment = user?.department ?? "通用平台部";
  const canSwitchScope = hasPermission(user, "glossary:switchScope");
  const canDelete = hasPermission(user, "glossary:delete");
  const reviewerName = user?.displayName || user?.username || "系统管理员";

  const scopeCtx = { userDepartment, canSwitchScope };

  const overviewQuery = useQuery({
    queryKey: ["glossary", "overview", userDepartment, canSwitchScope],
    queryFn: () => getGlossaryPort().getOverviewStats(scopeCtx),
  });

  const productsQuery = useQuery({
    queryKey: ["glossary", "products"],
    queryFn: () => getGlossaryPort().listProductOptions(),
  });

  const invalidateGlossaryAndEntries = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["glossary"] }),
      queryClient.invalidateQueries({ queryKey: ["entries", "list"] }),
    ]);
  }, [queryClient]);

  return {
    userDepartment,
    reviewerName,
    canSwitchScope,
    canDelete,
    scopeCtx,
    overviewStats: overviewQuery.data,
    loadingOverview: overviewQuery.isLoading,
    productOptions: productsQuery.data ?? [],
    invalidateGlossaryAndEntries,
  };
}
