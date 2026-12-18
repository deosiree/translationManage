import { useQuery } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { useState } from "react";
import { getGlossaryPort } from "../adapters";
import type { EntryTermFilter, TokenTermFilter } from "../domain/types";
import { GlossaryRelationModal } from "./GlossaryRelationModal";

interface TermRecommendPanelProps {
  kind: "entry" | "token";
  userDepartment: string;
  canSwitchScope: boolean;
  /** 当前查询区条件；语义检索保留关键字、Comment、语种、范围和模块。 */
  filter: EntryTermFilter | TokenTermFilter;
  /** 相似度阈值（来自父级查询区）。 */
  threshold: number;
}

interface RecommendationRow {
  id: string;
  label: string;
  translation: string;
  similarity: number;
  referenceCount: number;
}

export function TermRecommendPanel({
  kind,
  userDepartment,
  canSwitchScope,
  filter,
  threshold,
}: TermRecommendPanelProps) {
  const [relationTarget, setRelationTarget] = useState<{ id: string; label: string } | null>(null);
  const [notice, setNotice] = useState("");
  const termKeyword = (filter.keyword ?? "").trim();
  const commentKeyword = (filter.comment ?? "").trim();
  const field = termKeyword ? ("term" as const) : ("comment" as const);
  const keyword = termKeyword || commentKeyword;
  const language = filter.language ?? "";
  const params = {
    keyword,
    language,
    threshold,
    field,
    ...(termKeyword && filter.comment ? { comment: filter.comment } : {}),
    visibleScope: filter.visibleScope || undefined,
    modules: "modules" in filter ? filter.modules : undefined,
  };
  const scope = { userDepartment, canSwitchScope };
  const entryQuery = useQuery({
    queryKey: [
      "glossary",
      "similar-entry-terms",
      keyword,
      language,
      threshold,
      field,
      termKeyword ? filter.comment : undefined,
      filter.visibleScope,
      "modules" in filter ? filter.modules : undefined,
      userDepartment,
      canSwitchScope,
    ],
    enabled: keyword.length > 0 && kind === "entry",
    queryFn: () => getGlossaryPort().querySimilarEntryTerms(params, scope),
  });
  const tokenQuery = useQuery({
    queryKey: [
      "glossary",
      "similar-token-terms",
      keyword,
      language,
      threshold,
      field,
      termKeyword ? filter.comment : undefined,
      filter.visibleScope,
      "modules" in filter ? filter.modules : undefined,
      userDepartment,
      canSwitchScope,
    ],
    enabled: keyword.length > 0 && kind === "token",
    queryFn: () => getGlossaryPort().querySimilarTokenTerms(params, scope),
  });
  const results: RecommendationRow[] =
    kind === "entry"
      ? (entryQuery.data ?? []).map(({ term, similarity }) => ({
          id: term.id,
          label: term.term,
          translation: term.translate,
          similarity,
          referenceCount: term.referenceCount,
        }))
      : (tokenQuery.data ?? []).map(({ term, similarity }) => ({
          id: term.id,
          label: term.token,
          translation: term.standardTranslate,
          similarity,
          referenceCount: term.referenceCount,
        }));

  async function copyText(text: string, message: string) {
    await navigator.clipboard.writeText(text);
    setNotice(message);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4">
      {notice && (
        <div role="status" className="text-xs text-emerald-700">
          {notice}
        </div>
      )}
      {!keyword && (
        <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
          输入关键字按词条检索；只填 Comment 时按 Comment 检索
        </div>
      )}
      {keyword && (
        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-slate-600">
              <tr className="border-b border-slate-200">
                <th className="px-3 py-2.5">标准词条</th>
                <th className="px-3 py-2.5">标准翻译</th>
                <th className="w-24 px-3 py-2.5">相似度</th>
                <th className="w-40 px-3 py-2.5 text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {results.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-400">
                    没有达到阈值的相似术语
                  </td>
                </tr>
              ) : (
                results.slice(0, 100).map((term) => (
                  <tr key={term.id} className="border-b border-slate-100 last:border-none">
                    <td className="px-3 py-2.5 font-medium text-slate-900">{term.label}</td>
                    <td className="px-3 py-2.5 font-mono text-slate-700">{term.translation}</td>
                    <td className="px-3 py-2.5 font-semibold text-blue-700">{term.similarity}%</td>
                    <td className="space-x-3 px-3 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void copyText(term.label, "已复制标准词条")}
                        className="inline-flex items-center gap-1 text-slate-700 hover:underline cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                        复制词条
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyText(term.translation, "已复制标准翻译")}
                        className="inline-flex items-center gap-1 text-blue-600 hover:underline cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                        复制翻译
                      </button>
                      <button
                        type="button"
                        onClick={() => setRelationTarget({ id: term.id, label: term.label })}
                        className="text-slate-700 hover:text-blue-600 hover:underline cursor-pointer"
                      >
                        详情({term.referenceCount})
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
      {relationTarget && (
        <GlossaryRelationModal
          open
          kind={kind}
          termId={relationTarget.id}
          termLabel={relationTarget.label}
          onClose={() => setRelationTarget(null)}
        />
      )}
    </div>
  );
}
