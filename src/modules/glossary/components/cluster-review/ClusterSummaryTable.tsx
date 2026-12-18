import { useMemo, useState } from "react";
import { LANGUAGE_LABELS } from "../../domain/constants";
import type {
  SimilarityCluster,
  SimilarityDisposition,
  SimilaritySignalType,
} from "../../domain/types";

const SIGNAL_LABELS: Record<SimilaritySignalType, string> = {
  same_entity: "同实体候选",
  ambiguous: "多义待区分",
  unrelated: "无关",
};

const DISPOSITION_LABELS: Record<SimilarityDisposition, string> = {
  merge: "已合并",
  distinguish: "已区分",
  ignore: "已忽略",
};

interface ClusterSummaryTableProps {
  clusters: SimilarityCluster[];
  matchedMemberIdsByCluster: ReadonlyMap<string, ReadonlySet<string>>;
  removedMemberIdsByCluster: ReadonlyMap<string, ReadonlySet<string>>;
  onOpenCluster: (cluster: SimilarityCluster) => void;
  onSetDisposition: (clusterId: string, disposition: SimilarityDisposition) => void;
  isDispositionPending: boolean;
}

function representativeOf(cluster: SimilarityCluster) {
  return [...cluster.members].sort(
    (left, right) => right.referenceCount - left.referenceCount || left.id.localeCompare(right.id)
  )[0];
}

export function ClusterSummaryTable({
  clusters,
  matchedMemberIdsByCluster,
  removedMemberIdsByCluster,
  onOpenCluster,
  onSetDisposition,
  isDispositionPending,
}: ClusterSummaryTableProps) {
  const [sizeDescending, setSizeDescending] = useState(true);
  const sortedClusters = useMemo(
    () =>
      [...clusters].sort((left, right) => {
        const leftSize = left.members.filter(
          (member) => !removedMemberIdsByCluster.get(left.id)?.has(member.id)
        ).length;
        const rightSize = right.members.filter(
          (member) => !removedMemberIdsByCluster.get(right.id)?.has(member.id)
        ).length;
        return (
          (sizeDescending ? rightSize - leftSize : leftSize - rightSize) ||
          (representativeOf(left)?.text ?? left.id).localeCompare(
            representativeOf(right)?.text ?? right.id
          )
        );
      }),
    [clusters, removedMemberIdsByCluster, sizeDescending]
  );

  if (sortedClusters.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-xs text-slate-500">
        当前过滤条件下没有符合条件的聚类簇
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto">
      <table className="w-full min-w-[940px] border-collapse text-left text-xs">
        <thead className="sticky top-0 z-[1] bg-slate-50 text-[11px] text-slate-600 shadow-[0_1px_0_#e2e8f0]">
          <tr>
            <th className="px-3 py-2.5 font-medium">代表词条</th>
            <th className="px-3 py-2.5 font-medium">代表翻译</th>
            <th className="px-3 py-2.5 font-medium">语种</th>
            <th className="px-3 py-2.5 font-medium">
              <button
                type="button"
                aria-label={`按簇规模${sizeDescending ? "升序" : "降序"}排序`}
                className="inline-flex items-center gap-1 font-medium hover:text-slate-900"
                onClick={() => setSizeDescending((current) => !current)}
              >
                簇规模 <span aria-hidden="true">{sizeDescending ? "↓" : "↑"}</span>
              </button>
            </th>
            <th className="px-3 py-2.5 font-medium">翻译变体</th>
            <th className="px-3 py-2.5 font-medium">类型</th>
            <th className="px-3 py-2.5 font-medium">空挂</th>
            <th className="px-3 py-2.5 font-medium">状态</th>
            <th className="px-3 py-2.5 font-medium">操作</th>
          </tr>
        </thead>
        <tbody>
          {sortedClusters.map((cluster) => {
            const representative = representativeOf(cluster);
            const removedMemberIds = removedMemberIdsByCluster.get(cluster.id) ?? new Set<string>();
            const activeMembers = cluster.members.filter(
              (member) => !removedMemberIds.has(member.id)
            );
            const translationVariantCount = new Set(activeMembers.map((member) => member.translate))
              .size;
            const matchedCount =
              matchedMemberIdsByCluster.get(cluster.id)?.size ?? cluster.totalCount;
            return (
              <tr
                key={cluster.id}
                className="border-t border-slate-100 hover:bg-blue-50/40"
                onDoubleClick={() => onOpenCluster(cluster)}
              >
                <td className="max-w-48 px-3 py-2.5">
                  <button
                    type="button"
                    className="block max-w-full truncate text-left font-medium text-slate-900 hover:text-blue-700"
                    title={representative?.text}
                    onClick={() => onOpenCluster(cluster)}
                  >
                    {representative?.text ?? cluster.id}
                  </button>
                </td>
                <td
                  className="max-w-56 truncate px-3 py-2.5 font-mono text-slate-700"
                  title={representative?.translate}
                >
                  {representative?.translate ?? "—"}
                </td>
                <td className="px-3 py-2.5 text-slate-600">
                  {(cluster.languages.length > 0 ? cluster.languages : [cluster.language])
                    .map((language) => LANGUAGE_LABELS[language])
                    .join("、")}
                </td>
                <td className="px-3 py-2.5">
                  <div className="font-semibold tabular-nums text-slate-900">
                    {activeMembers.length.toLocaleString()} 条
                  </div>
                  <div className="text-[10px] text-slate-500">
                    命中 {matchedCount.toLocaleString()} 条
                  </div>
                </td>
                <td className="px-3 py-2.5 tabular-nums text-slate-700">
                  {translationVariantCount}
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                      cluster.signalType === "same_entity"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-amber-200 bg-amber-50 text-amber-700"
                    }`}
                  >
                    {SIGNAL_LABELS[cluster.signalType]}
                  </span>
                </td>
                <td className="px-3 py-2.5 tabular-nums text-slate-700">
                  {cluster.orphanCount.toLocaleString()} 条
                </td>
                <td className="px-3 py-2.5 text-[10px] text-slate-600">
                  {cluster.status === "pending" ? "待处理" : DISPOSITION_LABELS[cluster.status]}
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-1 whitespace-nowrap">
                    <button
                      type="button"
                      className="rounded border border-blue-200 bg-white px-2 py-1 text-[10px] font-medium text-blue-700 hover:bg-blue-50"
                      onClick={() => onOpenCluster(cluster)}
                    >
                      查看明细
                    </button>
                    {(["merge", "distinguish", "ignore"] as const).map((disposition) => (
                      <button
                        key={disposition}
                        type="button"
                        disabled={isDispositionPending}
                        title={DISPOSITION_LABELS[disposition]}
                        aria-label={`${DISPOSITION_LABELS[disposition]}：${representative?.text ?? cluster.id}`}
                        className={`rounded border px-1.5 py-1 text-[10px] disabled:opacity-40 ${
                          cluster.status === disposition
                            ? "border-blue-300 bg-blue-50 text-blue-700"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                        onClick={() => onSetDisposition(cluster.id, disposition)}
                      >
                        {disposition === "merge"
                          ? "合并"
                          : disposition === "distinguish"
                            ? "区分"
                            : "忽略"}
                      </button>
                    ))}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
