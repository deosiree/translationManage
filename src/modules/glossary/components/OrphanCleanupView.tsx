import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Undo2, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { getGlossaryPort } from "../adapters";
import { GLOSSARY_LANGUAGES, LANGUAGE_LABELS } from "../domain/constants";
import type {
  GlossaryLanguage,
  OrphanDisposition,
  OrphanSuggestion,
  SimilarityCluster,
  SimilarityObjectKind,
} from "../domain/types";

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
  const [detailClusterId, setDetailClusterId] = useState<string | null>(null);
  const [detailGrouped, setDetailGrouped] = useState(false);

  const [termKeyword, setTermKeyword] = useState("");
  const [translateKeyword, setTranslateKeyword] = useState("");
  const [languages, setLanguages] = useState<GlossaryLanguage[]>([]);
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);
  const [ratioInput, setRatioInput] = useState("");
  const [suggestionFilter, setSuggestionFilter] = useState<"" | OrphanSuggestion>("");
  const languageMenuRef = useRef<HTMLDivElement>(null);

  const scopeCtx = useMemo(
    () => ({ userDepartment, canSwitchScope }),
    [userDepartment, canSwitchScope]
  );

  const cleanupQuery = useQuery({
    queryKey: ["glossary", "orphan-cleanup", objectKind, scopeCtx],
    queryFn: () => getGlossaryPort().queryOrphanCleanup(scopeCtx, objectKind),
  });

  const clustersQuery = useQuery({
    queryKey: ["glossary", "clusters-for-orphan", objectKind, scopeCtx],
    queryFn: () =>
      getGlossaryPort().queryTermClusters(
        { objectKind, threshold: 70, orphanRatioThreshold: 0.5 },
        scopeCtx
      ),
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

  const filtered = useMemo(() => {
    const termQ = termKeyword.trim().toLowerCase();
    const translateQ = translateKeyword.trim().toLowerCase();
    const ratio = ratioInput.trim() === "" ? null : Number(ratioInput);
    return items.filter((item) => {
      if (termQ && !item.term.toLowerCase().includes(termQ)) return false;
      if (translateQ && !item.translate.toLowerCase().includes(translateQ)) return false;
      if (languages.length > 0 && !languages.includes(item.language)) return false;
      if (ratio !== null && Number.isFinite(ratio)) {
        if (item.orphanRatio * 100 < ratio) return false;
      }
      if (suggestionFilter && item.suggestion !== suggestionFilter) return false;
      return true;
    });
  }, [items, termKeyword, translateKeyword, languages, ratioInput, suggestionFilter]);

  const detailCluster = detailClusterId
    ? ((clustersQuery.data ?? []).find((cluster) => cluster.id === detailClusterId) ?? null)
    : null;

  function toggleLanguage(value: GlossaryLanguage) {
    setLanguages((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value]
    );
  }

  function resetQuery() {
    setTermKeyword("");
    setTranslateKeyword("");
    setLanguages([]);
    setRatioInput("");
    setSuggestionFilter("");
  }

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
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="search"
            aria-label="词条"
            placeholder="词条"
            value={termKeyword}
            onChange={(e) => setTermKeyword(e.target.value)}
            className="w-40 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <div className="relative" ref={languageMenuRef}>
            <button
              type="button"
              aria-label="语种"
              aria-expanded={languageMenuOpen}
              onClick={() => setLanguageMenuOpen((v) => !v)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {languages.length === 0
                ? "语种：全部"
                : `语种：${languages.map((lang) => LANGUAGE_LABELS[lang]).join("、")}`}
            </button>
            {languageMenuOpen && (
              <div className="absolute left-0 top-full z-20 mt-1 w-40 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg">
                {GLOSSARY_LANGUAGES.map((lang) => (
                  <label
                    key={lang.value}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={languages.includes(lang.value)}
                      onChange={() => toggleLanguage(lang.value)}
                    />
                    <span>{lang.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <input
            type="search"
            aria-label="翻译"
            placeholder="翻译"
            value={translateKeyword}
            onChange={(e) => setTranslateKeyword(e.target.value)}
            className="w-40 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <label className="flex items-center gap-2 text-slate-600">
            占簇比例：
            <input
              type="number"
              aria-label="占簇比例"
              min={0}
              max={100}
              value={ratioInput}
              onChange={(e) => setRatioInput(e.target.value)}
              placeholder="0"
              className="w-16 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
            />
            %
          </label>
          <select
            aria-label="建议"
            value={suggestionFilter}
            onChange={(e) => setSuggestionFilter(e.target.value as "" | OrphanSuggestion)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">建议：全部</option>
            <option value="delete_suggested">建议删除</option>
            <option value="keep_suggested">建议保留</option>
          </select>
          <button
            type="button"
            onClick={resetQuery}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>重置</span>
          </button>
          <span className="ml-auto text-slate-500">共 {filtered.length} 条</span>
        </div>

        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-slate-50">
              <tr className="border-b border-slate-200 text-slate-600">
                <th className="px-3 py-2.5">词条</th>
                <th className="px-3 py-2.5">翻译</th>
                <th className="w-20 px-3 py-2.5">语种</th>
                <th className="w-24 px-3 py-2.5">占簇比例</th>
                <th className="w-28 px-3 py-2.5">建议</th>
                <th className="w-40 px-3 py-2.5 text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    当前没有空挂术语
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 last:border-none">
                    <td className="px-3 py-2.5 font-medium text-slate-900">{item.term}</td>
                    <td className="px-3 py-2.5 font-mono text-slate-700">{item.translate}</td>
                    <td className="px-3 py-2.5 text-slate-600">{LANGUAGE_LABELS[item.language]}</td>
                    <td className="px-3 py-2.5">{Math.round(item.orphanRatio * 100)}%</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${SUGGESTION_CLASSES[item.suggestion]}`}
                      >
                        {SUGGESTION_LABELS[item.suggestion]}
                      </span>
                    </td>
                    <td className="space-x-2 px-3 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setDetailClusterId(item.clusterId);
                          setDetailGrouped(false);
                        }}
                        className="rounded border border-slate-300 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        详情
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

      {detailCluster && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="空挂簇详情"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="max-h-[85vh] w-full max-w-2xl overflow-auto rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                空挂簇详情（{detailCluster.totalCount} 条 · 空挂 {detailCluster.orphanCount} 条）
              </h3>
              <button
                type="button"
                aria-label="关闭空挂簇详情"
                onClick={() => setDetailClusterId(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">
                语种：{LANGUAGE_LABELS[detailCluster.language]}
              </span>
              <button
                type="button"
                onClick={() => setDetailGrouped((v) => !v)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {detailGrouped ? "取消聚合" : "聚合"}
              </button>
            </div>
            <div className="overflow-auto rounded-lg border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th className="px-3 py-2">词条</th>
                    <th className="px-3 py-2">翻译</th>
                    <th className="px-3 py-2 w-20">引用数</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const rows = detailGrouped
                      ? groupByText(detailCluster).map((row) => ({
                          id: row.id,
                          text: row.term,
                          translate: row.translate,
                          referenceCount: row.referenceCount,
                          count: row.count,
                        }))
                      : detailCluster.members.map((row) => ({ ...row, count: 1 }));
                    return rows.map((row) => (
                      <tr key={row.id} className="border-t border-slate-100">
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {row.text}
                          {row.count > 1 ? ` ×${row.count}` : ""}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-700">{row.translate}</td>
                        <td className="px-3 py-2">{row.referenceCount}</td>
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="确认删除空挂术语"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-4 shadow-xl space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">确认删除空挂术语？</h3>
            <p className="text-xs text-slate-600">删除仅影响术语库数据，不改动词条管理。</p>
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

function groupByText(cluster: SimilarityCluster): Array<{
  id: string;
  term: string;
  translate: string;
  referenceCount: number;
  count: number;
}> {
  const map = new Map<
    string,
    { id: string; term: string; translate: string; referenceCount: number; count: number }
  >();
  for (const member of cluster.members) {
    const key = `${member.text}\u0001${member.translate}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      existing.referenceCount += member.referenceCount;
    } else {
      map.set(key, {
        id: member.id,
        term: member.text,
        translate: member.translate,
        referenceCount: member.referenceCount,
        count: 1,
      });
    }
  }
  return [...map.values()];
}
