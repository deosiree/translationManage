import type { DashboardDataSource, DashboardIssueRow } from "../domain/types";

export interface ExportIssuesCsvMeta {
  productName: string;
  source: DashboardDataSource;
  branch?: string;
  rangeLabel?: string;
}

function escapeCsvCell(value: string): string {
  const normalized = value.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (/[",\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

function formatSeverityLabel(row: DashboardIssueRow): string {
  return row.severity === "blocking" ? "阻断" : "仅报告";
}

function formatSyncStateLabel(row: DashboardIssueRow): string {
  return row.syncState === "synced" ? "已同步DB" : "待同步(Git未入库)";
}

export function buildIssuesCsv(
  rows: readonly DashboardIssueRow[],
  meta: ExportIssuesCsvMeta
): string {
  const headers = [
    "产品",
    "视角",
    "分支/断面",
    "格式",
    "词条范围",
    "模块",
    "逻辑文件名",
    "仓库相对路径",
    "原文(Source)",
    "tag",
    "comment",
    "源码定位",
    "语种",
    "当前译文",
    "检查类别",
    "规则/审核项",
    "分级",
    "问题原因",
    "DB同步状态",
    "词条ID",
  ];

  const sourceLabel = meta.source === "git" ? "Git端(发包基准)" : "DB端(日常治理)";
  const branchText =
    meta.source === "git"
      ? [meta.branch, meta.rangeLabel].filter(Boolean).join(" / ") || "-"
      : "DB当前工作区";

  const lines: string[] = [headers.map(escapeCsvCell).join(",")];

  for (const row of rows) {
    const scopeLabel =
      row.completenessScope === "internal_zh" ? "中文词条(内部实现)" : "其他词条(第三方库)";
    const categoryLabel = row.issueCategory === "eval" ? "翻译Eval体检" : "DB审核状态";
    const cells = [
      meta.productName,
      sourceLabel,
      branchText,
      row.format.toUpperCase(),
      scopeLabel,
      row.moduleName,
      row.fileName,
      row.relativePath,
      row.sourceText,
      row.tag,
      row.comment,
      row.locations.join("; "),
      row.languageLabel,
      row.translation,
      categoryLabel,
      row.ruleLabel,
      formatSeverityLabel(row),
      row.reason,
      formatSyncStateLabel(row),
      row.entryId ?? "",
    ];
    lines.push(cells.map(escapeCsvCell).join(","));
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
