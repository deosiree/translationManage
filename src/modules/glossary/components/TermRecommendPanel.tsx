import { useQuery } from "@tanstack/react-query";
import { Copy, Search } from "lucide-react";
import { useState } from "react";
import { getGlossaryPort } from "../adapters";
import { GLOSSARY_LANGUAGES } from "../domain/constants";
import type { GlossaryLanguage, SimilarityField } from "../domain/types";
import { GlossaryRelationModal } from "./GlossaryRelationModal";

interface TermRecommendPanelProps {
  kind: "entry" | "token";
  userDepartment: string;
  canSwitchScope: boolean;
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
}: TermRecommendPanelProps) {
  const [draftKeyword, setDraftKeyword] = useState("");
  const [keyword, setKeyword] = useState("");
  const [field, setField] = useState<SimilarityField>("term");
  const [threshold, setThreshold] = useState(60);
  const [relationTarget, setRelationTarget] = useState<{ id: string; label: string } | null>(null);
  const [notice, setNotice] = useState("");
  const language: GlossaryLanguage = field === "term" ? "english" : field;
  const params = { keyword, language, threshold, field };
  const scope = { userDepartment, canSwitchScope };
  const entryQuery = useQuery({
    queryKey: [
      "glossary",
      "similar-entry-terms",
      keyword,
      language,
      threshold,
      field,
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

  async function copyTranslation(translation: string) {
    await navigator.clipboard.writeText(translation);
    setNotice("已复制标准译文");
  }

  async function copyTerm(label: string) {
    await navigator.clipboard.writeText(label);
    setNotice("已复制标准词条");
  }

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-auto p-4">
      <p className="text-xs text-slate-500">
        开发员新增词条前先查相似术语：有可复用的就不再新造词条；翻译人员修改译文前先查相似术语，可复用或借鉴其中部分译文。
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label={kind === "entry" ? "输入待查词条" : "输入待查词元"}
          placeholder={kind === "entry" ? "输入词条..." : "输入词元..."}
          value={draftKeyword}
          onChange={(event) => setDraftKeyword(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") setKeyword(draftKeyword.trim());
          }}
          className="w-64 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
        />
        <select
          aria-label="推荐对比字段"
          value={field}
          onChange={(event) => {
            setField(event.target.value as SimilarityField);
            setKeyword("");
          }}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="term">词条原文</option>
          {GLOSSARY_LANGUAGES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}译文
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-xs text-slate-600">
          相似度阈值 {threshold}%
          <input
            aria-label="相似度阈值"
            type="range"
            min={50}
            max={90}
            step={5}
            value={threshold}
            onChange={(event) => setThreshold(Number(event.target.value))}
          />
        </label>
        <button
          type="button"
          disabled={!draftKeyword.trim()}
          onClick={() => setKeyword(draftKeyword.trim())}
          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
        >
          <Search className="h-3.5 w-3.5" />
          查询相似术语
        </button>
      </div>
      {notice && (
        <div role="status" className="text-xs text-emerald-700">
          {notice}
        </div>
      )}
      {keyword && (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2.5">标准词条</th>
                <th className="px-3 py-2.5">标准译文</th>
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
                        onClick={() => void copyTerm(term.label)}
                        className="inline-flex items-center gap-1 text-slate-700 hover:underline cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                        复制词条
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyTranslation(term.translation)}
                        className="inline-flex items-center gap-1 text-blue-600 hover:underline cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                        复制译文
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
