import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { PackageX } from "lucide-react";
import { useEffect, useState } from "react";
import { buildEntriesJumpSearch } from "@/shared/contracts/dashboardJump";
import { useBreadcrumbStore } from "@/shared/layout/breadcrumbStore";
import { getDashboardPort } from "../adapters";
import { CompletenessCard } from "../components/CompletenessCard";
import { CredibilityAndReviewCards } from "../components/CredibilityAndReviewCards";
import { DashboardProductTree } from "../components/DashboardProductTree";
import { DashboardToolbar } from "../components/DashboardToolbar";
import {
  type IssueDrilldownFilterState,
  IssueDrilldownPanel,
} from "../components/IssueDrilldownPanel";
import type {
  DashboardCompletenessScope,
  DashboardDataSource,
  DashboardIssueRuleId,
  DashboardReviewStatusId,
} from "../domain/types";

const INITIAL_DRILLDOWN_FILTER: IssueDrilldownFilterState = {
  filePath: null,
  moduleName: null,
  ruleId: null,
  reviewStatusId: null,
  category: "all",
  severity: "all",
  language: "",
  keyword: "",
};

export function DashboardPage() {
  const navigate = useNavigate();
  const setSubLabel = useBreadcrumbStore((s) => s.setSubLabel);
  const search = useSearch({ strict: false }) as {
    product?: string;
    project?: string;
    source?: DashboardDataSource;
    branch?: string;
    range?: string;
  };

  const selectedProductId = search.product ?? search.project ?? "prod-develop";
  const selectedSource: DashboardDataSource = search.source === "db" ? "db" : "git";

  const [completenessScope, setCompletenessScope] =
    useState<DashboardCompletenessScope>("internal_zh");
  const [drillFilter, setDrillFilter] =
    useState<IssueDrilldownFilterState>(INITIAL_DRILLDOWN_FILTER);

  const treeQuery = useQuery({
    queryKey: ["dashboard", "tree"],
    queryFn: () => getDashboardPort().getProductTree(),
  });

  const snapshotQuery = useQuery({
    queryKey: [
      "dashboard",
      "quality",
      selectedProductId,
      selectedSource,
      search.branch ?? "",
      search.range ?? "",
    ],
    queryFn: () =>
      getDashboardPort().getQualitySnapshot({
        productId: selectedProductId,
        source: selectedSource,
        branch: search.branch,
        rangeId: search.range,
      }),
  });

  const snapshot = snapshotQuery.data;

  useEffect(() => {
    if (!snapshot) {
      return;
    }
    const sourceLabel = snapshot.source === "git" ? "Git 端" : "DB 端";
    setSubLabel(`${snapshot.product.name} · ${sourceLabel}`);
  }, [snapshot, setSubLabel]);

  useEffect(() => {
    return () => {
      setSubLabel(null);
    };
  }, [setSubLabel]);

  function updateRouteSearch(next: {
    product?: string;
    source?: DashboardDataSource;
    branch?: string;
    range?: string;
  }) {
    void navigate({
      to: "/dashboard",
      search: next,
      replace: true,
    });
  }

  function handleSelectProduct(productId: string) {
    setDrillFilter(INITIAL_DRILLDOWN_FILTER);
    updateRouteSearch({
      product: productId,
      source: selectedSource,
    });
  }

  function handleChangeSource(source: DashboardDataSource) {
    setDrillFilter((prev) => ({
      ...prev,
      reviewStatusId: source === "git" ? null : prev.reviewStatusId,
      category: source === "git" && prev.category === "review" ? "all" : prev.category,
    }));
    updateRouteSearch({
      product: selectedProductId,
      source,
      branch: source === "git" ? snapshot?.branch?.name : undefined,
      range: source === "git" ? snapshot?.range?.id : undefined,
    });
  }

  function handleChangeBranch(branchName: string) {
    setDrillFilter(INITIAL_DRILLDOWN_FILTER);
    updateRouteSearch({
      product: selectedProductId,
      source: "git",
      branch: branchName,
      range: "latest",
    });
  }

  function handleChangeRange(rangeId: string) {
    setDrillFilter(INITIAL_DRILLDOWN_FILTER);
    updateRouteSearch({
      product: selectedProductId,
      source: "git",
      branch: snapshot?.branch?.name,
      range: rangeId,
    });
  }

  function handleSelectRule(ruleId: DashboardIssueRuleId) {
    setDrillFilter((prev) => {
      const nextRule = prev.ruleId === ruleId ? null : ruleId;
      return {
        ...prev,
        ruleId: nextRule,
        reviewStatusId: null,
        category: nextRule ? "eval" : "all",
      };
    });
  }

  function handleSelectReviewStatus(statusId: DashboardReviewStatusId) {
    setDrillFilter((prev) => {
      const nextStatus = prev.reviewStatusId === statusId ? null : statusId;
      return {
        ...prev,
        reviewStatusId: nextStatus,
        ruleId: null,
        category: nextStatus ? "review" : "all",
      };
    });
  }

  function handleSelectModule(moduleName: string) {
    setDrillFilter((prev) => ({
      ...prev,
      moduleName: prev.moduleName === moduleName ? null : moduleName,
      filePath: null,
    }));
  }

  function handleJumpToEntries(entryIds: string[], filterSummary: string) {
    if (!snapshot) return;
    const jumpSearch = buildEntriesJumpSearch({
      productId: snapshot.product.id,
      entryIds,
      source: snapshot.source,
      branch: snapshot.branch?.name,
      filterSummary,
      createdAt: new Date().toISOString(),
    });
    void navigate({
      to: "/entries",
      search: jumpSearch,
    });
  }

  return (
    <section className="flex items-start gap-4">
      <DashboardProductTree
        tree={treeQuery.data ?? []}
        selectedProductId={snapshot?.product.id ?? selectedProductId}
        onSelectProduct={handleSelectProduct}
        loading={treeQuery.isLoading}
      />

      <div className="flex-1 min-w-0 space-y-4">
        {snapshotQuery.isLoading || !snapshot ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
            正在加载翻译质量仪表盘...
          </div>
        ) : (
          <>
            <DashboardToolbar
              snapshot={snapshot}
              selectedSource={selectedSource}
              onChangeSource={handleChangeSource}
              onChangeBranch={handleChangeBranch}
              onChangeRange={handleChangeRange}
            />

            {snapshot.isEmptyProduct ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-3">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                  <PackageX className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900">
                  产品「{snapshot.product.name}」暂无词条与翻译体检记录
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">{snapshot.note}</p>
                <div className="flex items-center justify-center gap-3 pt-1 text-xs">
                  <Link
                    to="/sync"
                    search={{ product: snapshot.product.name }}
                    className="rounded-lg bg-blue-600 px-3.5 py-1.5 font-medium text-white hover:bg-blue-700"
                  >
                    前往同步管理绑定分支
                  </Link>
                  <Link
                    to="/entries"
                    search={{ product: snapshot.product.id }}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    查看词条管理
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                  <div className="xl:col-span-6">
                    <CompletenessCard
                      activeScope={completenessScope}
                      completeness={snapshot.completeness}
                      selectedModuleName={drillFilter.moduleName}
                      onChangeScope={setCompletenessScope}
                      onSelectModule={handleSelectModule}
                    />
                  </div>
                  <div className="xl:col-span-6">
                    <CredibilityAndReviewCards
                      source={snapshot.source}
                      credibility={snapshot.credibility}
                      reviewSummary={snapshot.reviewSummary}
                      activeRuleId={drillFilter.ruleId}
                      activeReviewStatusId={drillFilter.reviewStatusId}
                      onSelectRule={handleSelectRule}
                      onSelectReviewStatus={handleSelectReviewStatus}
                    />
                  </div>
                </div>

                <IssueDrilldownPanel
                  key={`${snapshot.product.id}|${snapshot.source}|${snapshot.branch?.name ?? ""}|${snapshot.range?.id ?? ""}`}
                  snapshot={snapshot}
                  filter={drillFilter}
                  onUpdateFilter={(patch) => setDrillFilter((prev) => ({ ...prev, ...patch }))}
                  onClearFilter={() => setDrillFilter(INITIAL_DRILLDOWN_FILTER)}
                  onJumpToEntries={handleJumpToEntries}
                />
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
