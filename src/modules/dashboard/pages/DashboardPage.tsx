import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { buildEntriesJumpSearch } from "@/shared/contracts/dashboardJump";
import { useBreadcrumbStore } from "@/shared/layout/breadcrumbStore";
import { getDashboardPort } from "../adapters";
import { CompletenessCard } from "../components/CompletenessCard";
import { CredibilityAndReviewCards } from "../components/CredibilityAndReviewCards";
import { DashboardToolbar } from "../components/DashboardToolbar";
import { IssueDrilldownPanel } from "../components/IssueDrilldownPanel";
import type { DashboardCompletenessScope, DashboardDataSource } from "../domain/types";
export function DashboardPage() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as {
    product?: string;
    project?: string;
    source?: DashboardDataSource;
    version?: string;
  };
  const setSubLabel = useBreadcrumbStore((state) => state.setSubLabel);
  const productId = search.product ?? search.project ?? "prod-develop";
  const source: DashboardDataSource = search.source === "db" ? "db" : "git";
  const [scope, setScope] = useState<DashboardCompletenessScope>("internal_zh");
  const [overviewOpen, setOverviewOpen] = useState(true);
  const snapshotQuery = useQuery({
    queryKey: ["dashboard", "quality", productId, source, search.version ?? ""],
    queryFn: () =>
      getDashboardPort().getQualitySnapshot({ productId, source, rangeId: search.version }),
  });
  const snapshot = snapshotQuery.data;
  useEffect(() => {
    if (snapshot)
      setSubLabel(`${snapshot.product.name} · ${source === "git" ? "Git 端" : "DB 端"}`);
  }, [snapshot, source, setSubLabel]);
  useEffect(() => {
    if (snapshot && search.version !== snapshot.range?.id) {
      void navigate({
        to: "/dashboard",
        search: { product: productId, source, version: snapshot.range?.id },
        replace: true,
      });
    }
  }, [snapshot, search.version, navigate, productId, source]);
  useEffect(() => () => setSubLabel(null), [setSubLabel]);
  const update = (next: { product?: string; source?: DashboardDataSource; version?: string }) =>
    void navigate({ to: "/dashboard", search: next, replace: true });
  const defaultVersion = (nextSource: DashboardDataSource) =>
    nextSource === "git" ? "git-latest" : "db-unpushed";
  const jump = (entryIds: string[], filterSummary: string) => {
    if (!snapshot) return;
    void navigate({
      to: "/entries",
      search: buildEntriesJumpSearch({
        productId: snapshot.product.id,
        entryIds,
        source,
        branch: snapshot.branch?.name,
        filterSummary,
        createdAt: new Date().toISOString(),
      }),
    });
  };
  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-hidden">
      {snapshotQuery.isLoading || !snapshot ? (
        <div className="shrink-0 rounded-xl border bg-white p-5 text-xs text-slate-500">
          正在加载翻译质量仪表盘...
        </div>
      ) : (
        <>
          <DashboardToolbar
            snapshot={snapshot}
            selectedSource={source}
            onChangeProduct={(id) =>
              update({ product: id, source, version: defaultVersion(source) })
            }
            onChangeSource={(next) =>
              update({ product: productId, source: next, version: defaultVersion(next) })
            }
            onChangeVersion={(version) => update({ product: productId, source, version })}
            overviewOpen={overviewOpen}
            onToggleOverview={() => setOverviewOpen(!overviewOpen)}
          />
          {overviewOpen && !snapshot.isEmptyProduct && (
            <div
              className={
                "grid shrink-0 grid-cols-1 gap-3 items-stretch " +
                (source === "db" ? "lg:grid-cols-3" : "lg:grid-cols-2")
              }
            >
              <CompletenessCard
                activeScope={scope}
                completeness={snapshot.completeness}
                onChangeScope={setScope}
              />
              <CredibilityAndReviewCards
                credibility={snapshot.credibility}
                reviewSummary={snapshot.reviewSummary}
                totalEntries={snapshot.product.entryCount}
              />
            </div>
          )}
          {snapshot.isEmptyProduct && (
            <div className="shrink-0 rounded border border-dashed border-slate-300 bg-white p-3 text-center text-sm text-slate-500">
              产品「{snapshot.product.name}」暂无词条
            </div>
          )}
          <IssueDrilldownPanel
            key={`${snapshot.product.id}|${source}|${snapshot.range?.id}`}
            snapshot={snapshot}
            onJumpToEntries={jump}
          />
        </>
      )}
    </section>
  );
}
