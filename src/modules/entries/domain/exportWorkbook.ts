import { aggregateEntriesByFixedRule } from "./aggregation";
import { ENTRY_LANGUAGES, type EntryColumnKey, TABLE_COLUMN_DEFS } from "./constants";
import type { EntryRecord } from "./types";

export interface ExportSheetData {
  name: string;
  headers: string[];
  rows: string[][];
}

export interface DualSheetExportWorkbook {
  fileName: string;
  isAggregated: boolean;
  totalEntries: number;
  totalAggregateGroups: number;
  fullSheet: ExportSheetData;
  aggregateSheet: ExportSheetData;
}

const COLUMN_LABEL_MAP = new Map(TABLE_COLUMN_DEFS.map((col) => [col.key, col.label]));

function cellValueForColumn(entry: EntryRecord, key: EntryColumnKey): string {
  switch (key) {
    case "comment":
      return entry.comment ?? "";
    case "entry":
      return entry.entry ?? "";
    case "english":
      return entry.translations.english ?? "";
    case "russian":
      return entry.translations.russian ?? "";
    case "spanish":
      return entry.translations.spanish ?? "";
    case "french":
      return entry.translations.french ?? "";
    case "chinese":
      return entry.translations.chinese ?? "";
    case "tag":
      return entry.tag ?? "";
    case "entrySource":
      return entry.entrySource ?? "";
    case "diFileName":
      return entry.diFileName ?? "";
    case "updater":
      return entry.updater ?? "";
    case "updatedAt":
      return entry.updatedAt ?? "";
    default:
      if (key.startsWith("review:")) {
        const lang = key.slice("review:".length) as keyof EntryRecord["reviewByLanguage"];
        return entry.reviewByLanguage[lang] ?? "";
      }
      if (key.startsWith("diff:")) {
        const lang = key.slice("diff:".length) as keyof NonNullable<
          EntryRecord["diffStatusByLanguage"]
        >;
        return entry.diffStatusByLanguage?.[lang] ?? "synced";
      }
      return "";
  }
}

function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, "_").trim() || "entries";
}

/**
 * 构建统一双 Sheet 导出模型（DP-07 / INV-03）：
 * - Sheet 1「完整词条」：所有待导出词条明细（保留产品与词条 ID 以便精准普通回填）
 * - Sheet 2「聚合代表项」：按固定规则「词条 + Comment + 英文」去重后的代表项（含聚合数量与聚合列表）
 * - 文件名按当前聚合态打标区分（`<产品>_聚合.xls` / `<产品>_普通.xls`），用户无感操作
 */
export function buildDualSheetExportWorkbook(input: {
  productName: string;
  entries: readonly EntryRecord[];
  columns: readonly EntryColumnKey[];
  isAggregated: boolean;
}): DualSheetExportWorkbook {
  const safeCols = input.columns.filter((col) => col !== "index");
  const fullHeaders = [
    "产品",
    "词条 ID",
    ...safeCols.map((col) => COLUMN_LABEL_MAP.get(col) ?? col),
  ];
  const fullRows = input.entries.map((entry) => [
    entry.productId,
    entry.id,
    ...safeCols.map((col) => cellValueForColumn(entry, col)),
  ]);

  const groups = aggregateEntriesByFixedRule(input.entries);
  const aggregateHeaders = [
    "聚合数量",
    "词条",
    "Comment",
    ...ENTRY_LANGUAGES.map((l) => `${l.label}翻译`),
    "聚合列表",
  ];
  const aggregateRows = groups.flatMap((group) => {
    const head = group.rows[0];
    if (!head) return [];
    return [
      [
        String(group.count),
        head.entry,
        head.comment,
        ...ENTRY_LANGUAGES.map((l) => head.translations[l.code] ?? ""),
        group.rows.map((r) => r.id).join(";"),
      ],
    ];
  });

  const tag = input.isAggregated ? "聚合" : "普通";
  return {
    fileName: `${sanitizeFileName(input.productName)}_${tag}.xls`,
    isAggregated: input.isAggregated,
    totalEntries: input.entries.length,
    totalAggregateGroups: groups.length,
    fullSheet: {
      name: "完整词条",
      headers: fullHeaders,
      rows: fullRows,
    },
    aggregateSheet: {
      name: "聚合代表项",
      headers: aggregateHeaders,
      rows: aggregateRows,
    },
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function renderWorksheetXml(sheet: ExportSheetData): string {
  const allRows = [sheet.headers, ...sheet.rows];
  const rowXml = allRows
    .map(
      (cells) =>
        `<Row>${cells
          .map((cell) => `<Cell><Data ss:Type="String">${escapeXml(cell)}</Data></Cell>`)
          .join("")}</Row>`
    )
    .join("\n");
  return `<Worksheet ss:Name="${escapeXml(sheet.name)}">\n<Table>\n${rowXml}\n</Table>\n</Worksheet>`;
}

/** 序列化为 Excel 原生可打开的双 Sheet SpreadsheetML XML（零三方依赖，且可被导入引擎往返识别）。 */
export function serializeDualSheetWorkbookXml(workbook: DualSheetExportWorkbook): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<?mso-application progid="Excel.Sheet"?>',
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
    renderWorksheetXml(workbook.fullSheet),
    renderWorksheetXml(workbook.aggregateSheet),
    "</Workbook>",
  ].join("\n");
}

export function triggerDualSheetWorkbookDownload(workbook: DualSheetExportWorkbook): void {
  const xml = serializeDualSheetWorkbookXml(workbook);
  const blob = new Blob([`\uFEFF${xml}`], {
    type: "application/vnd.ms-excel;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = workbook.fileName;
  link.click();
  URL.revokeObjectURL(url);
}
