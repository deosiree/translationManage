import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { hasPermission, useAuthStore } from "@/modules/auth";
import { getGlossaryPort } from "../adapters";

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
