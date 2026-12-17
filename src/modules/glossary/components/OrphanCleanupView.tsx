import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { getGlossaryPort } from "../adapters";
import { ORPHAN_DEFAULT_RATIO } from "../domain/constants";
import type { OrphanDisposition, OrphanSuggestion, SimilarityObjectKind } from "../domain/types";

const SUGGESTION_LABELS: Record<OrphanSuggestion, string> = {
  delete_suggested: "建议删除",
  keep_suggested: "建议保留",
};

const SUGGESTION_CLASSES: Record<OrphanSuggestion, string> = {
  delete_suggested: "border-red-200 bg-red-50 text-red-700",
  keep_suggested: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

interface OrphanCleanupViewProps {
  userDepartment?: string;
  canSwitchScope?: boolean;
  objectKind?: SimilarityObjectKind;
}

export function OrphanCleanupView({
  userDepartment = "通用平台部",
  canSwitchScope = true,
  objectKind = "entry",
}: OrphanCleanupViewProps) {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const scopeCtx = useMemo(
    () => ({ userDepartment, canSwitchScope }),
    [userDepartment, canSwitchScope]
  );

  const cleanupQuery = useQuery({
    queryKey: ["glossary", "orphan-cleanup", objectKind, scopeCtx],
    queryFn: () => getGlossaryPort().queryOrphanCleanup(scopeCtx, objectKind),
  });

  const disposeMutation = useMutation({
    mutationFn: (payload: { termId: string; disposition: OrphanDisposition }) =>
      getGlossaryPort().disposeOrphanTerm(payload.termId, payload.disposition, objectKind),
    onSuccess: async (_res, variables) => {
      await queryClient.invalidateQueries({ queryKey: ["glossary"] });
      setConfirmDeleteId(null);
      setNotice(
        variables.disposition === "delete"
          ? "已删除空挂术语（术语库侧，未改动词条管理）"
          : variables.disposition === "keep"
            ? "已保留该空挂术语"
            : "已解除该空挂术语的引用记录"
      );
    },
  });

  const items = cleanupQuery.data?.items ?? [];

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
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            范围：当前用户可见部门下所有产品（含已归档）· 空挂判据：部门引用数 === 0 ·
            建议规则：空挂占簇比例 &lt; {Math.round(ORPHAN_DEFAULT_RATIO * 100)}% 建议删除 / ≥{" "}
            {Math.round(ORPHAN_DEFAULT_RATIO * 100)}% 建议保留
          </span>
          <span>共 {items.length} 条空挂术语（人工处置，不自动删除）</span>
        </div>

        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-slate-50">
              <tr className="border-b border-slate-200 text-slate-600">
                <th className="px-3 py-2.5">空挂词条</th>
                <th className="px-3 py-2.5">译文</th>
                <th className="w-20 px-3 py-2.5">部门引用</th>
                <th className="w-28 px-3 py-2.5">占簇比例</th>
                <th className="w-28 px-3 py-2.5">建议</th>
                <th className="px-3 py-2.5">同簇证据</th>
                <th className="w-56 px-3 py-2.5 text-right">处置</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    当前没有空挂术语
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 last:border-none">
                    <td className="px-3 py-2.5 font-medium text-slate-900">{item.term}</td>
                    <td className="px-3 py-2.5 font-mono text-slate-700">{item.translate}</td>
                    <td className="px-3 py-2.5">{item.referenceCount}</td>
                    <td className="px-3 py-2.5">
                      {item.orphanCount}/{item.clusterTotal}（{Math.round(item.orphanRatio * 100)}
                      %）
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${SUGGESTION_CLASSES[item.suggestion]}`}
                      >
                        {SUGGESTION_LABELS[item.suggestion]}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {item.similarTerms.length === 0
                        ? "簇内无其他词条"
                        : item.similarTerms
                            .slice(0, 3)
                            .map((similar) => `${similar.term}（${similar.similarity}%）`)
                            .join("、")}
                    </td>
                    <td className="space-x-2 px-3 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={disposeMutation.isPending}
                        onClick={() =>
                          disposeMutation.mutate({ termId: item.id, disposition: "keep" })
                        }
                        className="rounded border border-slate-300 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-45"
                      >
                        保留
                      </button>
                      <button
                        type="button"
                        disabled={disposeMutation.isPending}
                        onClick={() =>
                          disposeMutation.mutate({ termId: item.id, disposition: "release" })
                        }
                        className="rounded border border-blue-300 px-2 py-0.5 text-[11px] text-blue-700 hover:bg-blue-50 cursor-pointer disabled:opacity-45"
                      >
                        解除引用
                      </button>
                      <button
                        type="button"
                        disabled={disposeMutation.isPending}
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="rounded border border-red-300 px-2 py-0.5 text-[11px] text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-45"
                      >
                        删除
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {confirmDeleteId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="确认删除空挂术语"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-4 shadow-xl space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">确认删除空挂术语？</h3>
            <p className="text-xs text-slate-600">删除仅影响术语库 Mock 数据，不改动词条管理。</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              >
                取消
              </button>
              <button
                type="button"
                disabled={disposeMutation.isPending}
                onClick={() =>
                  disposeMutation.mutate({ termId: confirmDeleteId, disposition: "delete" })
                }
                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
