import { Download, GitBranch, History } from "lucide-react";
import type { EntriesHistoryDiffResult } from "../domain/port";

interface EntriesHistoryDiffViewProps {
  productName: string;
  moduleName: string | null;
  diff: EntriesHistoryDiffResult | null;
  loading?: boolean;
  onSelectCommit: (commitHash: string) => void;
}

function escapeCsvCell(value: string): string {
  const needsQuote = /[",\r\n]/.test(value);
  const escaped = value.replace(/"/g, '""');
  return needsQuote ? `"${escaped}"` : escaped;
}

function downloadDiffCsv(diff: EntriesHistoryDiffResult) {
  const header = ["词条", "模块", "原文", "语种", "变更类型", "基线翻译", "当前翻译"];
  const lines = [header.map(escapeCsvCell).join(",")];
  for (const row of diff.items) {
    lines.push(
      [
        row.key,
        row.moduleName,
        row.sourceText,
        row.language,
        row.changeType === "added" ? "新增" : row.changeType === "deleted" ? "删除" : "修改",
        row.baseTranslation,
        row.currentTranslation,
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${diff.productName}-history-${diff.selectedCommit?.shortHash ?? "diff"}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function EntriesHistoryDiffView({
  productName,
  moduleName,
  diff,
  loading = false,
  onSelectCommit,
}: EntriesHistoryDiffViewProps) {
  const addedCount = diff?.items.filter((i) => i.changeType === "added").length ?? 0;
  const modifiedCount = diff?.items.filter((i) => i.changeType === "modified").length ?? 0;
  const deletedCount = diff?.items.filter((i) => i.changeType === "deleted").length ?? 0;

  return (
    <section
      aria-label="历史版本比对视图"
      className="flex flex-1 min-h-0 min-w-0 flex-col gap-3 overflow-hidden"
    >
      <div className="shrink-0 rounded-xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="font-semibold text-slate-800">
            {moduleName ? `${productName} / ${moduleName}` : productName}
          </span>
          {diff?.isGitBound && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-slate-700">
              <GitBranch className="h-3 w-3" />
              <span>{diff.branch}</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {diff?.isGitBound && diff.commits.length > 0 && (
            <label className="inline-flex items-center gap-2">
              <span className="text-slate-600 font-medium">基线 Commit</span>
              <select
                aria-label="选择历史基线 Commit"
                value={diff.selectedCommit?.hash ?? ""}
                onChange={(event) => onSelectCommit(event.target.value)}
                className="max-w-xs rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
              >
                {diff.commits.map((commit) => (
                  <option key={commit.hash} value={commit.hash}>
                    {commit.shortHash} · {commit.message} ({commit.author})
                  </option>
                ))}
              </select>
            </label>
          )}

          {diff?.isGitBound && diff.items.length > 0 && (
            <button
              type="button"
              onClick={() => downloadDiffCsv(diff)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>导出差异</span>
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
          正在计算历史版本差异...
        </div>
      ) : !diff?.isGitBound ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-2">
          <History className="h-8 w-8 text-slate-300 mx-auto" />
          <div className="text-sm font-medium text-slate-800">当前产品未绑定 Git</div>
          <p className="text-xs text-slate-500">
            未绑定 Git 仓库的产品暂无历史 Commit 记录，可在左侧树右键编辑开启绑定 Git。
          </p>
        </div>
      ) : (
        <>
          <div className="shrink-0 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
              <div className="text-slate-500">当前对比基线</div>
              <div className="mt-1 font-mono font-semibold text-slate-900">
                {diff.selectedCommit?.shortHash ?? "-"}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                {diff.selectedCommit?.message ?? "暂无提交"}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 px-4 py-3">
              <div className="text-emerald-700">新增词条</div>
              <div className="mt-1 text-lg font-semibold text-emerald-800">{addedCount}</div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 px-4 py-3">
              <div className="text-amber-700">修改词条</div>
              <div className="mt-1 text-lg font-semibold text-amber-800">{modifiedCount}</div>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50/40 px-4 py-3">
              <div className="text-red-700">删除词条</div>
              <div className="mt-1 text-lg font-semibold text-red-800">{deletedCount}</div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 min-w-[180px]">词条</th>
                  <th className="py-2.5 px-3 min-w-[130px]">模块</th>
                  <th className="py-2.5 px-3 min-w-[160px]">源词条</th>
                  <th className="py-2.5 px-3 w-20">语种</th>
                  <th className="py-2.5 px-3 w-20">变更</th>
                  <th className="py-2.5 px-3 min-w-[200px]">基线翻译</th>
                  <th className="py-2.5 px-4 min-w-[200px]">当前翻译</th>
                </tr>
              </thead>
              <tbody>
                {diff.items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      当前范围与所选基线 Commit 无翻译差异
                    </td>
                  </tr>
                ) : (
                  diff.items.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100 hover:bg-slate-50/80">
                      <td className="py-2.5 px-4 font-mono text-slate-800">{item.key}</td>
                      <td className="py-2.5 px-3 text-slate-600">{item.moduleName}</td>
                      <td className="py-2.5 px-3 text-slate-800">{item.sourceText}</td>
                      <td className="py-2.5 px-3 text-slate-600">{item.language}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            item.changeType === "added"
                              ? "bg-emerald-100 text-emerald-800"
                              : item.changeType === "deleted"
                                ? "bg-red-100 text-red-700"
                                : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {item.changeType === "added"
                            ? "新增"
                            : item.changeType === "deleted"
                              ? "删除"
                              : "修改"}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500">{item.baseTranslation || "-"}</td>
                      <td className="py-2.5 px-4 text-slate-800 font-medium">
                        {item.currentTranslation || "-"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
