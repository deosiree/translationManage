import type { DashboardDataSource, DashboardIssueRow } from "../domain/types";
export interface ExportIssuesCsvMeta {
  productName: string;
  source: DashboardDataSource;
  branch?: string;
  rangeLabel?: string;
}
function escapeCsvCell(value: string): string {
  const normalized = value.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const safe = normalized !== "-" && /^[=+\-@\t]/.test(normalized) ? `'${normalized}` : normalized;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
function dimensionLabel(row: DashboardIssueRow): string {
  return row.dimension === "completeness"
    ? "完整性"
    : row.dimension === "credibility"
      ? "可信度"
      : "审核状态";
}
function syncLabel(row: DashboardIssueRow): string {
  return row.syncState === "synced" ? "已同步" : "待同步";
}
export function buildIssuesCsv(
  rows: readonly DashboardIssueRow[],
  meta: ExportIssuesCsvMeta
): string {
  const headers = [
    "产品",
    "视角",
    "分支/版本",
    "类型",
    "检查维度",
    "语种",
    "规则",
    "审核状态",
    "问题原因",
    "词条",
    "英文",
    "俄文",
    "西文",
    "中文",
    "缺项语种",
    "文件名",
    "DB 同步状态",
    "tag",
    "comment",
    "相对路径",
    "全部定位",
    "属性明细",
    "词条ID",
  ];
  const sourceLabel = meta.source === "git" ? "Git 端" : "DB 端";
  const versionLabel =
    [meta.branch, meta.rangeLabel].filter(Boolean).join(" / ") ||
    (meta.source === "db" ? "DB 最新工作区" : "-");
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(
      [
        meta.productName,
        sourceLabel,
        versionLabel,
        row.format.toUpperCase(),
        dimensionLabel(row),
        row.languageLabel,
        row.dimension === "credibility" ? row.ruleLabel : "",
        row.dimension === "review" ? row.ruleLabel : "",
        row.reason,
        row.sourceText,
        row.translations.english ?? "",
        row.translations.russian ?? "",
        row.translations.spanish ?? "",
        row.translations.chinese ?? "",
        (row.missingLanguages && row.missingLanguages.length > 0
          ? row.missingLanguages.map((code) =>
              code === "english"
                ? "英文"
                : code === "russian"
                  ? "俄文"
                  : code === "spanish"
                    ? "西文"
                    : "中文"
            )
          : row.dimension === "completeness"
            ? [row.languageLabel]
            : []
        ).join("、"),
        row.fileName,
        syncLabel(row),
        row.tag,
        row.comment,
        row.relativePath,
        row.locations.join("; "),
        row.attributes,
        row.entryId ?? "",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  return `\uFEFF${lines.join("\r\n")}`;
}
export function downloadIssuesCsv(
  rows: readonly DashboardIssueRow[],
  meta: ExportIssuesCsvMeta
): { filename: string; content: string } {
  const content = buildIssuesCsv(rows, meta);
  const safeProduct = meta.productName.replace(/[^a-zA-Z0-9._-]+/g, "_");
  const filename = `translation-issues-${safeProduct}-${meta.source}.csv`;
  if (typeof document !== "undefined" && typeof URL.createObjectURL === "function") {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }
  return { filename, content };
}
