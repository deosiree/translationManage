import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { getGlossaryPort } from "../adapters";
import { SIMILARITY_HIGH_THRESHOLD } from "../domain/constants";
import type {
  SimilarityDisposition,
  SimilarityObjectKind,
  SimilaritySignalType,
} from "../domain/types";

const SIGNAL_LABELS: Record<SimilaritySignalType, string> = {
  same_entity: "同实体候选",
  ambiguous: "多义待区分",
  unrelated: "无关",
};

const DISPOSITION_LABELS: Record<SimilarityDisposition, string> = {
  merge: "合并",
  distinguish: "区分",
  ignore: "忽略",
};

interface SimilarityCheckViewProps {
  objectKind?: SimilarityObjectKind;
  userDepartment?: string;
  canSwitchScope?: boolean;
}

export function SimilarityCheckView({
  objectKind = "entry",
  userDepartment = "通用平台部",
  canSwitchScope = true,
}: SimilarityCheckViewProps) {
  const queryClient = useQueryClient();
  const [threshold, setThreshold] = useState(SIMILARITY_HIGH_THRESHOLD);
  const [keyword, setKeyword] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const scopeCtx = useMemo(
    () => ({ userDepartment, canSwitchScope }),
    [userDepartment, canSwitchScope]
  );

  const clustersQuery = useQuery({
    queryKey: ["glossary", "clusters", objectKind, threshold, scopeCtx],
    queryFn: () =>
      getGlossaryPort().queryTermClusters(
        { objectKind, threshold, orphanRatioThreshold: 0.5 },
        scopeCtx
      ),
  });

  const disposeMutation = useMutation({
    mutationFn: (payload: { clusterId: string; disposition: SimilarityDisposition }) =>
      getGlossaryPort().disposeCluster(payload.clusterId, payload.disposition),
    onSuccess: async (_res, variables) => {
      await queryClient.invalidateQueries({ queryKey: ["glossary", "clusters"] });
      setNotice(`已处置候选簇：${DISPOSITION_LABELS[variables.disposition]}`);
    },
  });

  const clusters = clustersQuery.data ?? [];
  const needle = keyword.trim().toLowerCase();
  const filtered = needle
    ? clusters.filter((cluster) =>
        cluster.members.some(
          (member) =>
            member.text.toLowerCase().includes(needle) ||
            member.translate.toLowerCase().includes(needle)
        )
      )
    : clusters;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden">
      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800"
        >
          {notice}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-2 text-slate-600">
              聚类阈值 {threshold}%
              <input
                aria-label="聚类相似度阈值"
                type="range"
                min={50}
                max={90}
                step={5}
                value={threshold}
                onChange={(event) => {
                  setThreshold(Number(event.target.value));
                  setNotice(null);
                }}
              />
            </label>
            <input
              type="search"
              aria-label="筛选相似候选簇"
              placeholder="按词条或译文关键词筛选..."
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              className="w-56 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                setThreshold(SIMILARITY_HIGH_THRESHOLD);
                setKeyword("");
                setNotice("已重新聚类（全库快照已刷新）");
                void queryClient.invalidateQueries({ queryKey: ["glossary", "clusters"] });
              }}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
            >
              重新聚类
            </button>
          </div>
          <span className="text-xs text-slate-500">
            全库聚类（当前用户可见部门范围）· 仅展示成员数 ≥ 2 的簇 · 共 {filtered.length} 簇
          </span>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-auto">
          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
              当前阈值下没有成员数 ≥ 2 的相似簇
            </div>
          ) : (
            filtered.map((cluster) => (
              <section
                key={cluster.id}
                className="rounded-lg border border-slate-200 bg-white"
                aria-label={`相似簇 ${cluster.members[0]?.text ?? cluster.id}`}
              >
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-xs">
                  <span className="flex items-center gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                        cluster.signalType === "same_entity"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-amber-200 bg-amber-50 text-amber-700"
                      }`}
                    >
                      {SIGNAL_LABELS[cluster.signalType]}
                    </span>
                    <span className="text-slate-600">
                      {cluster.language} · {cluster.totalCount} 条 · 空挂 {cluster.orphanCount} 条
                    </span>
                  </span>
                  <span className="space-x-2">
                    {(["merge", "distinguish", "ignore"] as const).map((disposition) => (
                      <button
                        key={disposition}
                        type="button"
                        disabled={disposeMutation.isPending}
                        onClick={() =>
                          disposeMutation.mutate({ clusterId: cluster.id, disposition })
                        }
                        className={`rounded border px-2 py-0.5 text-[11px] cursor-pointer disabled:opacity-45 ${
                          cluster.status === disposition
                            ? "border-blue-400 bg-blue-50 text-blue-700"
                            : "border-slate-300 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {DISPOSITION_LABELS[disposition]}
                      </button>
                    ))}
                  </span>
                </header>
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2">词条</th>
                      <th className="px-3 py-2">译文</th>
                      <th className="w-20 px-3 py-2">引用数</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cluster.members.map((member) => (
                      <tr key={member.id} className="border-t border-slate-100">
                        <td className="px-3 py-2 font-medium text-slate-900">{member.text}</td>
                        <td className="px-3 py-2 font-mono text-slate-700">{member.translate}</td>
                        <td className="px-3 py-2">{member.referenceCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
