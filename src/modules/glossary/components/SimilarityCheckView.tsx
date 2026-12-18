import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { getGlossaryPort } from "../adapters";
import type {
  SimilarityCluster,
  SimilarityDisposition,
  SimilarityObjectKind,
  TermClusterQueryParams,
} from "../domain/types";
import { ClusterDetailDrawer } from "./cluster-review/ClusterDetailDrawer";
import { ClusterSummaryTable } from "./cluster-review/ClusterSummaryTable";

interface SimilarityCheckViewProps {
  objectKind?: SimilarityObjectKind;
  userDepartment?: string;
  canSwitchScope?: boolean;
}

interface ClusterFilterDraft {
  keyword: string;
  term: string;
  translate: string;
}

const EMPTY_FILTER_DRAFT: ClusterFilterDraft = { keyword: "", term: "", translate: "" };

function normalizeFilter(draft: ClusterFilterDraft): TermClusterQueryParams["filter"] {
  return {
    keyword: draft.keyword.trim() || undefined,
    term: draft.term.trim() || undefined,
    translate: draft.translate.trim() || undefined,
  };
}

function filteredMemberIds(cluster: SimilarityCluster): Set<string> {
  return new Set(cluster.matchedMemberIds ?? cluster.members.map((member) => member.id));
}

export function SimilarityCheckView({
  objectKind = "entry",
  userDepartment = "通用平台部",
  canSwitchScope = true,
}: SimilarityCheckViewProps) {
  const queryClient = useQueryClient();
  const [filterDraft, setFilterDraft] = useState<ClusterFilterDraft>(EMPTY_FILTER_DRAFT);
  const [appliedFilter, setAppliedFilter] = useState<TermClusterQueryParams["filter"]>({});
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);
  const [removedMemberIdsByCluster, setRemovedMemberIdsByCluster] = useState<
    ReadonlyMap<string, ReadonlySet<string>>
  >(() => new Map());
  const [notice, setNotice] = useState<string | null>(null);

  const scopeCtx = useMemo(
    () => ({ userDepartment, canSwitchScope }),
    [userDepartment, canSwitchScope]
  );
  const queryKey = useMemo(
    () => ["glossary", "clusters", objectKind, appliedFilter, scopeCtx],
    [appliedFilter, objectKind, scopeCtx]
  );

  const clustersQuery = useQuery({
    queryKey,
    queryFn: () =>
      getGlossaryPort().queryTermClusters({ objectKind, filter: appliedFilter }, scopeCtx),
  });

  const invalidateClusterQueries = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ["glossary", "clusters", objectKind] }),
    [objectKind, queryClient]
  );

  const reclusterMutation = useMutation({
    mutationFn: () => getGlossaryPort().reclusterTerms(objectKind, scopeCtx),
    onSuccess: async () => {
      setSelectedClusterId(null);
      setRemovedMemberIdsByCluster(new Map());
      setNotice("已按配置管理规则重新聚类；此前忽略的簇仍保留忽略状态");
      await Promise.all([
        invalidateClusterQueries(),
        queryClient.invalidateQueries({ queryKey: ["glossary", "orphan-cleanup", objectKind] }),
        queryClient.invalidateQueries({
          queryKey: ["glossary", "clusters-for-orphan", objectKind],
        }),
      ]);
    },
  });

  const resetIgnoredMutation = useMutation({
    mutationFn: () => getGlossaryPort().resetIgnoredClusters(objectKind, scopeCtx),
    onSuccess: async (result) => {
      setNotice(`已恢复 ${result.affectedCount.toLocaleString()} 个忽略簇，重新加入待处理队列`);
      await invalidateClusterQueries();
    },
  });

  const disposeMutation = useMutation({
    mutationFn: (payload: { clusterId: string; disposition: SimilarityDisposition }) =>
      getGlossaryPort().disposeCluster(payload.clusterId, payload.disposition),
    onSuccess: async (_result, payload) => {
      if (payload.disposition === "ignore") setSelectedClusterId(null);
      setNotice(
        `已${payload.disposition === "merge" ? "标记合并" : payload.disposition === "distinguish" ? "标记区分" : "忽略"}该簇`
      );
      await invalidateClusterQueries();
    },
  });

  const rawClusters = clustersQuery.data ?? [];
  const clusters = rawClusters
    .filter((cluster) => cluster.status !== "ignore")
    .map((cluster) => {
      const removedIds = removedMemberIdsByCluster.get(cluster.id) ?? new Set<string>();
      const members = cluster.members.filter((member) => !removedIds.has(member.id));
      const matchedIds = new Set(
        [...filteredMemberIds(cluster)].filter((memberId) => !removedIds.has(memberId))
      );
      return {
        ...cluster,
        members,
        totalCount: members.length,
        orphanCount: members.filter((member) => member.referenceCount === 0).length,
        matchedMemberIds: [...matchedIds],
        matchedMemberCount: matchedIds.size,
      };
    })
    .filter((cluster) => cluster.members.length >= 2 && cluster.matchedMemberCount > 0);
  const matchedMemberIdsByCluster = new Map(
    clusters.map((cluster) => [cluster.id, filteredMemberIds(cluster)] as const)
  );
  const matchedMemberCount = clusters.reduce(
    (total, cluster) => total + (cluster.matchedMemberCount ?? cluster.members.length),
    0
  );
  const selectedCluster = clusters.find((cluster) => cluster.id === selectedClusterId) ?? null;

  function updateDraft(field: keyof ClusterFilterDraft, value: string): void {
    setFilterDraft((current) => ({ ...current, [field]: value }));
  }

  function submitFilters(): void {
    setAppliedFilter(normalizeFilter(filterDraft));
    setSelectedClusterId(null);
    setNotice(null);
  }

  function resetFilters(): void {
    setFilterDraft(EMPTY_FILTER_DRAFT);
    setAppliedFilter({});
    setSelectedClusterId(null);
    setNotice("已清空过滤条件");
  }

  function removeMembers(clusterId: string, memberIds: string[]): void {
    setRemovedMemberIdsByCluster((current) => {
      const next = new Map(current);
      const removed = new Set(next.get(clusterId) ?? []);
      for (const memberId of memberIds) removed.add(memberId);
      next.set(clusterId, removed);
      return next;
    });
    setNotice(
      `已将 ${memberIds.length.toLocaleString()} 条成员移出本次聚类工作区；未修改术语库记录`
    );
  }

  const isBusy = reclusterMutation.isPending || resetIgnoredMutation.isPending;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden">
      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800"
        >
          <span>{notice}</span>
          <button
            type="button"
            aria-label="关闭提示"
            className="rounded px-1 text-emerald-700 hover:bg-emerald-100"
            onClick={() => setNotice(null)}
          >
            ×
          </button>
        </div>
      )}

      <section className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden rounded-xl border border-slate-200 bg-white p-4">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            submitFilters();
          }}
        >
          <label className="flex min-w-36 flex-1 flex-col gap-1 text-[11px] font-medium text-slate-600">
            关键字
            <input
              type="search"
              aria-label="聚类关键字"
              value={filterDraft.keyword}
              onChange={(event) => updateDraft("keyword", event.target.value)}
              className="h-8 rounded-lg border border-slate-300 px-2.5 text-xs font-normal text-slate-800 outline-none focus:border-blue-500"
            />
          </label>
          <label className="flex min-w-36 flex-1 flex-col gap-1 text-[11px] font-medium text-slate-600">
            词条
            <input
              type="search"
              aria-label="过滤词条"
              value={filterDraft.term}
              onChange={(event) => updateDraft("term", event.target.value)}
              className="h-8 rounded-lg border border-slate-300 px-2.5 text-xs font-normal text-slate-800 outline-none focus:border-blue-500"
            />
          </label>
          <label className="flex min-w-36 flex-1 flex-col gap-1 text-[11px] font-medium text-slate-600">
            翻译
            <input
              type="search"
              aria-label="过滤翻译"
              value={filterDraft.translate}
              onChange={(event) => updateDraft("translate", event.target.value)}
              className="h-8 rounded-lg border border-slate-300 px-2.5 text-xs font-normal text-slate-800 outline-none focus:border-blue-500"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => reclusterMutation.mutate()}
              className="h-8 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              重新聚类
            </button>
            <button
              type="submit"
              className="h-8 rounded-lg border border-blue-300 bg-blue-50 px-3 text-xs font-medium text-blue-700 hover:bg-blue-100"
            >
              查询
            </button>
            <button
              type="button"
              onClick={resetFilters}
              className="h-8 rounded-lg border border-slate-300 px-3 text-xs text-slate-700 hover:bg-slate-50"
            >
              重置
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => resetIgnoredMutation.mutate()}
              className="h-8 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
            >
              重置忽略
            </button>
          </div>
        </form>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <span>
              当前用户可见部门全库（含归档产品）· {clusters.length.toLocaleString()} 个待审簇 · 命中{" "}
              {matchedMemberCount.toLocaleString()} 条成员
            </span>
            <span>仅展示成员数不少于 2 的簇；已忽略项可用“重置忽略”恢复</span>
          </div>
          <div className="relative min-h-0 flex-1 overflow-hidden">
            {clustersQuery.isLoading ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                正在读取配置并加载聚类结果…
              </div>
            ) : clustersQuery.isError ? (
              <div
                role="alert"
                className="flex h-full flex-col items-center justify-center gap-2 text-xs text-rose-700"
              >
                <span>聚类结果加载失败。</span>
                <button
                  type="button"
                  className="rounded border border-rose-300 px-2.5 py-1 text-rose-700"
                  onClick={() => void clustersQuery.refetch()}
                >
                  重试
                </button>
              </div>
            ) : (
              <ClusterSummaryTable
                clusters={clusters}
                matchedMemberIdsByCluster={matchedMemberIdsByCluster}
                removedMemberIdsByCluster={removedMemberIdsByCluster}
                onOpenCluster={(cluster) => setSelectedClusterId(cluster.id)}
                onSetDisposition={(clusterId, disposition) =>
                  disposeMutation.mutate({ clusterId, disposition })
                }
                isDispositionPending={disposeMutation.isPending}
              />
            )}
            {selectedCluster && (
              <ClusterDetailDrawer
                key={selectedCluster.id}
                cluster={selectedCluster}
                matchedMemberIds={matchedMemberIdsByCluster.get(selectedCluster.id) ?? new Set()}
                onClose={() => setSelectedClusterId(null)}
                onRemoveMembers={(memberIds) => removeMembers(selectedCluster.id, memberIds)}
                onSetDisposition={(disposition) =>
                  disposeMutation.mutate({ clusterId: selectedCluster.id, disposition })
                }
                isDispositionPending={disposeMutation.isPending}
              />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
