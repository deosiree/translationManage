import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { getGlossaryPort } from "../adapters";

interface GlossaryRelationModalProps {
  open: boolean;
  termId: string | null;
  termLabel: string;
  kind: "entry" | "token";
  onClose: () => void;
}

export function GlossaryRelationModal({
  open,
  termId,
  termLabel,
  kind,
  onClose,
}: GlossaryRelationModalProps) {
  const { data: relations = [], isLoading } = useQuery({
    queryKey: ["glossary", "relations", kind, termId],
    enabled: open && Boolean(termId),
    queryFn: () => getGlossaryPort().listTermRelations(termId ?? "", kind),
  });

  if (!open || !termId) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="关联词条详情"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="w-full max-w-4xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              「{termLabel}」关联产品词条（共 {relations.length} 条）
            </h3>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
              6 列只读溯源
            </span>
          </div>
          <button
            type="button"
            aria-label="关闭关联词条弹窗"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-4">
          {isLoading ? (
            <div className="py-10 text-center text-xs text-slate-500">正在加载关联词条...</div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2 px-3">产品 / 分类</th>
                  <th className="py-2 px-3">词条 & 状态</th>
                  <th className="py-2 px-3">译文 & 状态</th>
                  <th className="py-2 px-3">来源 / 辞典</th>
                  <th className="py-2 px-3">版本 / Tag</th>
                  <th className="py-2 px-3">创建人 / 时间</th>
                </tr>
              </thead>
              <tbody>
                {relations.map((row) => (
                  <tr key={row.id} className="border-b border-slate-100 last:border-none">
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900">{row.productName}</div>
                      <div className="text-[11px] text-slate-500">{row.category}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-slate-900">{row.entry}</div>
                      <span
                        className={`inline-block mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          row.entryStatus === "启用"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {row.entryStatus}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-slate-800">{row.translate}</div>
                      <span className="inline-block mt-0.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                        {row.translateStatus}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-slate-800">{row.source}</div>
                      <div className="text-[11px] text-slate-500">辞典：{row.dictionaryName}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">
                      <div className="text-slate-800">{row.version}</div>
                      <div className="text-slate-500">{row.tag}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-slate-800">{row.creator}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{row.createdAt}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
