import { useQuery } from "@tanstack/react-query";
import { Copy, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { getGlossaryPort } from "@/modules/glossary/adapters";
import { GLOSSARY_LANGUAGES } from "@/modules/glossary/domain/constants";
import type { EntryTermRecord, SimilarityField } from "@/modules/glossary/domain/types";

export interface SimilarQuerySource {
  entryId: string;
  entry: string;
}

interface SimilarQueryModalProps {
  selectedEntries: readonly SimilarQuerySource[];
  userDepartment: string;
  canSwitchScope: boolean;
  onClose: () => void;
}

interface SimilarRow {
  id: string;
  term: string;
  translate: string;
  similarity: number;
  referenceCount: number;
}

/**
 * 词条管理「相似查询」弹窗：结果只在弹窗内展示，绝不改写主表格当前筛选结果集。
 * 若主表格已有勾选行，先二次确认，确认后以勾选集合为查询源。
 */
export function SimilarQueryModal({
  selectedEntries,
  userDepartment,
  canSwitchScope,
  onClose,
}: SimilarQueryModalProps) {
  const [confirmed, setConfirmed] = useState(selectedEntries.length === 0);
  const [field, setField] = useState<SimilarityField>("term");
  const [draftKeyword, setDraftKeyword] = useState("");
  const [keyword, setKeyword] = useState("");
  const [threshold, setThreshold] = useState(60);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (selectedEntries.length > 0) setConfirmed(false);
  }, [selectedEntries.length]);

  const language = field === "term" ? "english" : field;
  const scope = { userDepartment, canSwitchScope };
  const querySources =
    confirmed && selectedEntries.length > 0
      ? selectedEntries.map((item) => item.entry)
      : keyword
        ? [keyword]
        : [];

  const resultQuery = useQuery({
    queryKey: [
      "glossary",
      "entries-similar-query",
      querySources.join("\u0000"),
      field,
      language,
      threshold,
      userDepartment,
      canSwitchScope,
    ],
    enabled: confirmed && querySources.length > 0,
    queryFn: async () => {
      const results: SimilarRow[] = [];
      for (const source of querySources) {
        const rows = await getGlossaryPort().querySimilarEntryTerms(
          { keyword: source, language, threshold, field },
          scope
        );
        for (const { term, similarity } of rows as Array<{
          term: EntryTermRecord;
          similarity: number;
        }>) {
          results.push({
            id: term.id,
            term: term.term,
            translate: term.translate,
            similarity,
            referenceCount: term.referenceCount,
          });
        }
      }
      return results.slice(0, 50);
    },
  });

  const rows = resultQuery.data ?? [];

  async function copyText(text: string, label: string) {
    await navigator.clipboard.writeText(text);
    setNotice(label);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="相似查询"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="w-full max-w-4xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <h3 className="text-sm font-semibold text-slate-900">相似查询（检索重排）</h3>
            <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] text-blue-700">
              结果仅在弹窗展示，不改主表格
            </span>
          </div>
          <button
            type="button"
            aria-label="关闭相似查询弹窗"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!confirmed ? (
          <div className="p-5 space-y-4 text-xs">
            <p className="text-slate-700">
              相似查询将取用你当前勾选的 <strong>{selectedEntries.length}</strong>{" "}
              条词条作为查询源，是否继续？
            </p>
            <p className="text-slate-500">
              确认后结果只在弹窗内展示，主表格当前筛选结果不变；取消则不执行。
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => setConfirmed(true)}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                继续相似查询
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="相似查询对比字段"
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
              <input
                type="search"
                aria-label="输入待查词条"
                placeholder="输入待查词条..."
                value={draftKeyword}
                disabled={selectedEntries.length > 0}
                onChange={(event) => setDraftKeyword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") setKeyword(draftKeyword.trim());
                }}
                className="w-64 rounded-lg border border-slate-300 px-3 py-1.5 text-xs disabled:bg-slate-50"
              />
              <label className="flex items-center gap-2 text-slate-600">
                相似度阈值 {threshold}%
                <input
                  aria-label="相似查询阈值"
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
                disabled={selectedEntries.length === 0 && !draftKeyword.trim()}
                onClick={() => setKeyword(draftKeyword.trim())}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
              >
                <Search className="h-3.5 w-3.5" />
                查询相似术语
              </button>
              {selectedEntries.length > 0 && (
                <span className="text-slate-500">
                  查询源：已勾选 {selectedEntries.length} 条词条
                </span>
              )}
            </div>

            {notice && (
              <div role="status" className="text-xs text-emerald-700">
                {notice}
              </div>
            )}

            <div className="max-h-[60vh] overflow-auto rounded-lg border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">标准词条</th>
                    <th className="px-3 py-2.5">标准译文</th>
                    <th className="w-24 px-3 py-2.5">相似度</th>
                    <th className="px-3 py-2.5 text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {querySources.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-400">
                        输入关键词后查询相似术语
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-400">
                        没有达到阈值的相似术语
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr key={row.id} className="border-t border-slate-100">
                        <td className="px-3 py-2.5 font-medium text-slate-900">{row.term}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-700">{row.translate}</td>
                        <td className="px-3 py-2.5 font-semibold text-blue-700">
                          {row.similarity}%
                        </td>
                        <td className="space-x-3 px-3 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => void copyText(row.term, "已复制标准词条")}
                            className="inline-flex items-center gap-1 text-slate-700 hover:underline cursor-pointer"
                          >
                            <Copy className="h-3 w-3" />
                            复制词条
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyText(row.translate, "已复制标准译文")}
                            className="inline-flex items-center gap-1 text-blue-600 hover:underline cursor-pointer"
                          >
                            <Copy className="h-3 w-3" />
                            复制译文
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
