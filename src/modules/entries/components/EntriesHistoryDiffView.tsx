import { Download, GitBranch } from "lucide-react";
import { useMemo } from "react";
import type { ConflictFileGroup } from "@/shared/contracts/workspace";
import type { EntriesHistoryDiffItem, EntriesHistoryDiffResult } from "../domain/port";
import { EntriesConflictView } from "./EntriesConflictView";

interface EntriesHistoryDiffViewProps {
  productName: string;
  moduleName: string | null;
  diff: EntriesHistoryDiffResult | null;
  loading?: boolean;
  onBack?: () => void;
  onSelectCommit: (commitHash: string) => void;
  onPush: () => void;
  pushBusy?: boolean;
}

const CHANGE_TYPE_LABELS = {
  added: "新增",
  modified: "修改",
  deleted: "删除",
} as const;

function historyChangeLabel(item: EntriesHistoryDiffItem): string {
  if (item.isConflict && (item.resolution ?? "unresolved") === "unresolved") {
    return "冲突";
  }
  return CHANGE_TYPE_LABELS[item.changeType];
}

function escapeCsvCell(value: string): string {
  const needsQuote = /[",\r\n]/.test(value);
  const escaped = value.replace(/"/g, '""');
  return needsQuote ? `"${escaped}"` : escaped;
}

function downloadDiffCsv(diff: EntriesHistoryDiffResult) {
  const header = [
    "词条",
    "词条标识",
    "Tag",
    "Comment",
    "词条来源",
    "语种",
    "Git 端翻译",
    "变更",
    "DB 端翻译",
  ];
  const lines = [header.map(escapeCsvCell).join(",")];
  for (const row of diff.items) {
    lines.push(
      [
        row.sourceText || row.key,
        row.key,
        row.tag ?? "",
        row.comment ?? "",
        row.entrySource || row.moduleName,
        row.lang || row.language,
        row.baseTranslation || "-",
        historyChangeLabel(row),
        row.currentTranslation || "-",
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
  onBack,
  onSelectCommit,
  onPush,
  pushBusy = false,
}: EntriesHistoryDiffViewProps) {
  const groups = useMemo<ConflictFileGroup[]>(() => {
    if (!diff) return [];
    const byModule = new Map<string, ConflictFileGroup>();
    for (const item of diff.items) {
      const source = item.entrySource || item.moduleName || "-";
      let group = byModule.get(source);
      if (!group) {
        group = {
          fileId: `history:${source}`,
          fileName: source,
          moduleName: source,
          unresolvedCount: 0,
          items: [],
        };
        byModule.set(source, group);
      }
      group.items.push({
        entryId: item.id,
        key: item.key,
        entry: item.sourceText,
        tag: item.tag,
        comment: item.comment,
        entrySource: source,
        lang: item.lang || item.language,
        gitValue: item.baseTranslation || "-",
        dbValue: item.currentTranslation || "-",
        resolution: item.resolution ?? "unresolved",
        changeType: item.changeType,
        isConflict: item.isConflict,
      });
    }
    return [...byModule.values()].map((group) => ({
      ...group,
      unresolvedCount: group.items.filter(
        (item) => item.isConflict && item.resolution === "unresolved"
      ).length,
    }));
  }, [diff]);

  const isGitBound = loading ? true : (diff?.isGitBound ?? false);
  const canPush = Boolean(
    diff?.isGitBound &&
      diff.unresolvedConflictCount === 0 &&
      diff.aheadCount > 0 &&
      diff.items.length > 0
  );

  const headerActions = diff?.isGitBound ? (
    <>
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-slate-700">
        <GitBranch className="h-3 w-3" />
        <span>{diff.branch}</span>
      </span>

      {diff.commits.length > 0 && (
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

      {diff.items.length > 0 && (
        <button
          type="button"
          onClick={() => downloadDiffCsv(diff)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>导出差异</span>
        </button>
      )}
    </>
  ) : null;

  return (
    <EntriesConflictView
      mode="history"
      productName={productName}
      moduleName={moduleName}
      isGitBound={isGitBound}
      groups={groups}
      loading={loading}
      onBack={onBack}
      headerActions={headerActions}
      pushVisible={canPush}
      onPush={onPush}
      pushBusy={pushBusy}
    />
  );
}
