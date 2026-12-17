import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getGlossaryPort } from "../adapters";
import { ARCHIVED_PRODUCT_IDS, buildAlertActionPolicy } from "../domain/constants";
import type { AlertActionPolicy, GlossaryProductOption } from "../domain/types";

interface AlertResolutionPanelProps {
  productOptions: readonly GlossaryProductOption[];
}

export function AlertResolutionPanel({ productOptions }: AlertResolutionPanelProps) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState("prod-develop");
  const [notice, setNotice] = useState<string | null>(null);

  const selectedIds = selectedId ? [selectedId] : [];
  const historyQuery = useQuery({
    queryKey: ["glossary", "alert-history", selectedIds],
    enabled: selectedIds.length > 0,
    queryFn: () => getGlossaryPort().queryAlertHistory(selectedIds),
  });

  const resolveMutation = useMutation({
    mutationFn: () => getGlossaryPort().resolveAlertsGlossarySide(selectedIds),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["glossary"] });
      setNotice(`已在术语库侧销警 ${result.affectedCount} 条（不写回词条管理）`);
    },
  });

  const archivedSelected = selectedIds.some((id) => ARCHIVED_PRODUCT_IDS.has(id));
  const policy: AlertActionPolicy[] = buildAlertActionPolicy(archivedSelected);

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-slate-900">销警（术语库侧）</h3>
        <select
          aria-label="销警产品"
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
        >
          {productOptions.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name}
              {ARCHIVED_PRODUCT_IDS.has(product.id) ? "（归档·只读）" : ""}
            </option>
          ))}
        </select>
        {archivedSelected && (
          <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
            归档·只读
          </span>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-800"
        >
          {notice}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {policy.map((action) => (
          <button
            key={action.key}
            type="button"
            disabled={!action.enabled || action.key !== "resolve_glossary_side"}
            title={action.tooltip}
            aria-disabled={!action.enabled}
            onClick={() => resolveMutation.mutate()}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
              action.enabled
                ? "border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                : "border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed"
            }`}
          >
            {action.label}
          </button>
        ))}
      </div>

      <div>
        <h4 className="mb-1 text-xs font-semibold text-slate-700">历史告警</h4>
        <div className="overflow-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-slate-50">
              <tr className="border-b border-slate-200 text-slate-600">
                <th className="px-3 py-2">产品</th>
                <th className="px-3 py-2">状态</th>
                <th className="px-3 py-2">销警数</th>
                <th className="px-3 py-2">时间</th>
              </tr>
            </thead>
            <tbody>
              {(historyQuery.data ?? []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-slate-400">
                    暂无历史告警记录
                  </td>
                </tr>
              ) : (
                (historyQuery.data ?? []).map((record) => (
                  <tr key={record.id} className="border-b border-slate-100 last:border-none">
                    <td className="px-3 py-2">{record.productName}</td>
                    <td className="px-3 py-2">{record.archived ? "归档" : "活跃"}</td>
                    <td className="px-3 py-2">{record.resolvedCount}</td>
                    <td className="px-3 py-2">{record.resolvedAt}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
