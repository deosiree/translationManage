import { ArrowLeft, Columns3, Download, GitBranch, History } from "lucide-react";
import { useMemo, useState } from "react";
import { ENTRY_LANGUAGES } from "../domain/constants";
import type { GitVersionDiffItem, GitVersionDiffResult } from "../domain/port";

export interface EntriesHistoryDiffViewProps {
  productName: string;
  moduleName: string | null;
  diff: GitVersionDiffResult | null;
  loading?: boolean;
  onBack?: () => void;
  onSelectBaseCommit: (commitHash: string) => void;
  onSelectTargetCommit: (commitHash: string) => void;
}

type HistoryColumnKey =
  | "entry"
  | "tag"
  | "comment"
  | "entrySource"
  | "language"
  | "baseTranslation"
  | "changeType"
  | "targetTranslation";

const HISTORY_COLUMNS: readonly {
  key: HistoryColumnKey;
  label: string;
  defaultVisible: boolean;
}[] = [
  { key: "entry", label: "词条", defaultVisible: true },
  { key: "tag", label: "Tag", defaultVisible: false },
  { key: "comment", label: "Comment", defaultVisible: true },
  { key: "entrySource", label: "词条来源", defaultVisible: false },
  { key: "language", label: "语种", defaultVisible: true },
  { key: "baseTranslation", label: "基线版本译文", defaultVisible: true },
  { key: "changeType", label: "变更", defaultVisible: true },
  { key: "targetTranslation", label: "目标版本译文", defaultVisible: true },
];

const CHANGE_LABEL: Record<GitVersionDiffItem["changeType"], string> = {
  added: "新增",
  modified: "修改",
  deleted: "删除",
};

const LANG_LABEL = new Map(ENTRY_LANGUAGES.map((l) => [l.code, l.label]));

function escapeCsvCell(value: string): string {
  const needsQuote = /[",\r\n]/.test(value);
  const escaped = value.replace(/"/g, '""');
  return needsQuote ? `"${escaped}"` : escaped;
}

function downloadGitVersionDiffCsv(diff: GitVersionDiffResult) {
  const baseShort = diff.baseCommit?.shortHash ?? "base";
  const targetShort = diff.targetCommit?.shortHash ?? "target";
  const header = [
    "词条",
    "Tag",
    "Comment",
    "词条来源",
    "语种",
    `基线版本 (${baseShort})`,
    "变更",
    `目标版本 (${targetShort})`,
  ];
  const lines = [header.map(escapeCsvCell).join(",")];
  for (const row of diff.items) {
    lines.push(
      [
        row.entry,
        row.tag,
        row.comment,
        row.entrySource,
        LANG_LABEL.get(row.language) ?? row.language,
        row.baseVersionTranslation || "-",
        CHANGE_LABEL[row.changeType],
        row.targetVersionTranslation || "-",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${diff.productName}-git-diff-${baseShort}-to-${targetShort}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * 历史比对视图（DP-06 彻底重写）：
 * - 严格只做 Git 端版本之间差异比较（基线 Commit vs 目标 Commit）
 * - 不含 DB 端列、不含冲突操作列、不含推送按钮（INV-06）
 */
export function EntriesHistoryDiffView({
  productName,
  moduleName,
  diff,
  loading = false,
  onBack,
  onSelectBaseCommit,
  onSelectTargetCommit,
}: EntriesHistoryDiffViewProps) {
  const [keyword, setKeyword] = useState("");
  const [changeFilter, setChangeFilter] = useState<"" | GitVersionDiffItem["changeType"]>("");
  const [colsOpen, setColsOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState<HistoryColumnKey[]>(() =>
    HISTORY_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.key)
  );

  const visibleSet = useMemo(() => new Set(visibleCols), [visibleCols]);

  const filteredItems = useMemo(() => {
    const items = diff?.items ?? [];
    const kw = keyword.trim().toLowerCase();
    return items.filter((item) => {
      if (changeFilter && item.changeType !== changeFilter) return false;
      if (!kw) return true;
      return (
        item.entry.toLowerCase().includes(kw) ||
        item.comment.toLowerCase().includes(kw) ||
        item.baseVersionTranslation.toLowerCase().includes(kw) ||
        item.targetVersionTranslation.toLowerCase().includes(kw)
      );
    });
  }, [diff?.items, keyword, changeFilter]);

  function toggleCol(key: HistoryColumnKey) {
    setVisibleCols((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  const baseShort = diff?.baseCommit?.shortHash ?? "-";
  const targetShort = diff?.targetCommit?.shortHash ?? "-";

  return (
    <section
      aria-label="历史比对视图"
      className="flex flex-1 min-h-0 min-w-0 flex-col gap-3 overflow-hidden"
    >
      <div className="shrink-0 rounded-xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>后退</span>
            </button>
          )}
          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
            <History className="h-4 w-4 text-blue-600" />
            <span>历史比对（Git 版本差异）</span>
          </div>
          {diff?.isGitBound && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-slate-700">
              <GitBranch className="h-3 w-3" />
              <span>{diff.branch}</span>
            </span>
          )}
          {moduleName && (
            <span className="rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] text-blue-700">
              模块：{moduleName}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {diff?.isGitBound && diff.commits.length > 0 && (
            <>
              <label className="inline-flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">基线版本</span>
                <select
                  aria-label="选择基线 Git 版本"
                  value={diff.baseCommit?.hash ?? ""}
                  onChange={(e) => onSelectBaseCommit(e.target.value)}
                  className="max-w-[200px] rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-blue-600 focus:outline-none"
                >
                  {diff.commits.map((commit) => (
                    <option key={commit.hash} value={commit.hash}>
                      {commit.shortHash} · {commit.message}
                    </option>
                  ))}
                </select>
              </label>

              <span className="text-slate-400">vs</span>

              <label className="inline-flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">目标版本</span>
                <select
                  aria-label="选择目标 Git 版本"
                  value={diff.targetCommit?.hash ?? ""}
                  onChange={(e) => onSelectTargetCommit(e.target.value)}
                  className="max-w-[200px] rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-blue-600 focus:outline-none"
                >
                  {diff.commits.map((commit) => (
                    <option key={commit.hash} value={commit.hash}>
                      {commit.shortHash} · {commit.message}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {diff?.isGitBound && diff.items.length > 0 && (
            <button
              type="button"
              onClick={() => downloadGitVersionDiffCsv(diff)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>导出</span>
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              aria-label="列设置"
              onClick={() => setColsOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span>列设置</span>
            </button>
            {colsOpen && (
              <div className="absolute right-0 top-full mt-1.5 z-20 w-44 rounded-xl border border-slate-200 bg-white p-2.5 shadow-lg space-y-1">
                {HISTORY_COLUMNS.map((col) => (
                  <label
                    key={col.key}
                    className="flex items-center gap-2 text-xs text-slate-700 py-0.5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={visibleSet.has(col.key)}
                      onChange={() => toggleCol(col.key)}
                    />
                    <span>{col.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {diff?.isGitBound && (
        <div className="shrink-0 rounded-xl border border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              aria-label="筛选历史差异词条或译文"
              placeholder="搜索词条、Comment 或译文..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              className="w-60 rounded-md border border-slate-300 px-2.5 py-1 text-xs focus:border-blue-600 focus:outline-none"
            />
            <select
              aria-label="变更类型筛选"
              value={changeFilter}
              onChange={(e) => setChangeFilter(e.target.value as typeof changeFilter)}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
            >
              <option value="">全部变更</option>
              <option value="added">新增</option>
              <option value="modified">修改</option>
              <option value="deleted">删除</option>
            </select>
          </div>
          <span className="text-slate-500">
            共 <strong className="text-slate-800">{filteredItems.length}</strong> 条 Git 版本差异（
            <code className="font-mono">{baseShort}</code> →{" "}
            <code className="font-mono">{targetShort}</code>）
          </span>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-auto rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-400">正在计算 Git 版本差异...</div>
        ) : !diff?.isGitBound ? (
          <div className="p-10 text-center space-y-2">
            <History className="h-8 w-8 text-slate-300 mx-auto" />
            <div className="text-sm font-medium text-slate-800">
              产品「{productName}」未绑定 Git 仓库
            </div>
            <p className="text-xs text-slate-500">
              历史比对仅比较 Git 端版本之间的词条差异，请先为该产品绑定 Git。
            </p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            所选两个 Git 版本（{baseShort} vs {targetShort}）之间无词条差异。
          </div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                {visibleSet.has("entry") && <th className="py-2.5 px-4 min-w-[180px]">词条</th>}
                {visibleSet.has("tag") && <th className="py-2.5 px-3 w-24">Tag</th>}
                {visibleSet.has("comment") && (
                  <th className="py-2.5 px-3 min-w-[130px]">Comment</th>
                )}
                {visibleSet.has("entrySource") && (
                  <th className="py-2.5 px-3 min-w-[120px]">词条来源</th>
                )}
                {visibleSet.has("language") && <th className="py-2.5 px-3 w-20">语种</th>}
                {visibleSet.has("baseTranslation") && (
                  <th className="py-2.5 px-3 min-w-[200px]">基线版本译文（{baseShort}）</th>
                )}
                {visibleSet.has("changeType") && <th className="py-2.5 px-3 w-20">变更</th>}
                {visibleSet.has("targetTranslation") && (
                  <th className="py-2.5 px-3 min-w-[200px]">目标版本译文（{targetShort}）</th>
                )}
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((row) => (
                <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                  {visibleSet.has("entry") && (
                    <td className="py-2.5 px-4 font-medium text-slate-900">{row.entry}</td>
                  )}
                  {visibleSet.has("tag") && (
                    <td className="py-2.5 px-3 text-slate-600">{row.tag || "-"}</td>
                  )}
                  {visibleSet.has("comment") && (
                    <td className="py-2.5 px-3 text-slate-600">{row.comment || "-"}</td>
                  )}
                  {visibleSet.has("entrySource") && (
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                      {row.entrySource || "-"}
                    </td>
                  )}
                  {visibleSet.has("language") && (
                    <td className="py-2.5 px-3 text-slate-700">
                      {LANG_LABEL.get(row.language) ?? row.language}
                    </td>
                  )}
                  {visibleSet.has("baseTranslation") && (
                    <td className="py-2.5 px-3 text-slate-600 break-words">
                      {row.baseVersionTranslation || "-"}
                    </td>
                  )}
                  {visibleSet.has("changeType") && (
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          row.changeType === "added"
                            ? "bg-emerald-50 text-emerald-700"
                            : row.changeType === "deleted"
                              ? "bg-red-50 text-red-700"
                              : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        {CHANGE_LABEL[row.changeType]}
                      </span>
                    </td>
                  )}
                  {visibleSet.has("targetTranslation") && (
                    <td className="py-2.5 px-3 text-slate-800 break-words">
                      {row.targetVersionTranslation || "-"}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
