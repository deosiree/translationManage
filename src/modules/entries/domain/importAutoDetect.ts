import { buildAggregateKeyFromParts, buildEntryAggregateKey } from "./aggregation";
import {
  buildImportTargetIndex,
  parseCsvLine,
  parseImportCsv,
  previewImportRows,
} from "./csvExchange";
import type { ImportPreviewRow, ImportRow } from "./port";
import type { EntryLanguageCode, EntryRecord } from "./types";

export type DetectedImportFileKind = "plain" | "aggregate";

export interface ParsedAggregateImportRow {
  line: number;
  entryText: string;
  comment: string;
  englishKey: string;
  translations: Partial<Record<EntryLanguageCode, string>>;
  raw: string;
}

export interface ParsedImportContent {
  detectedKind: DetectedImportFileKind;
  plainRows: ImportRow[];
  aggregateRows: ParsedAggregateImportRow[];
  sourceLabel: string;
}

export interface AutoImportPreviewResult {
  detectedKind: DetectedImportFileKind;
  sourceLabel: string;
  rows: ImportPreviewRow[];
  updateCount: number;
  failedCount: number;
  matchedGroupCount: number;
}

const LANGUAGE_HEADER_MAP: Record<string, EntryLanguageCode> = {
  english: "english",
  en: "english",
  英文: "english",
  英文翻译: "english",
  russian: "russian",
  ru: "russian",
  俄文: "russian",
  俄文翻译: "russian",
  spanish: "spanish",
  es: "spanish",
  西文: "spanish",
  西文翻译: "spanish",
  french: "french",
  fr: "french",
  法文: "french",
  法文翻译: "french",
  chinese: "chinese",
  zh: "chinese",
  中文: "chinese",
  中文翻译: "chinese",
};

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function parseSpreadsheetMlSheets(xmlText: string): Map<string, string[][]> {
  const sheets = new Map<string, string[][]>();
  const wsRegex = /<Worksheet\b[^>]*ss:Name="([^"]+)"[^>]*>([\s\S]*?)<\/Worksheet>/gi;
  for (const wsMatch of xmlText.matchAll(wsRegex)) {
    const name = decodeXmlEntities(wsMatch[1] ?? "");
    const body = wsMatch[2] ?? "";
    const rows: string[][] = [];
    const rowRegex = /<Row\b[^>]*>([\s\S]*?)<\/Row>/gi;
    for (const rowMatch of body.matchAll(rowRegex)) {
      const rowBody = rowMatch[1] ?? "";
      const cells: string[] = [];
      const cellRegex = /<Cell\b[^>]*>[\s\S]*?<Data\b[^>]*>([\s\S]*?)<\/Data>[\s\S]*?<\/Cell>/gi;
      for (const cellMatch of rowBody.matchAll(cellRegex)) {
        cells.push(decodeXmlEntities(cellMatch[1] ?? "").trim());
      }
      if (cells.length > 0) rows.push(cells);
    }
    sheets.set(name, rows);
  }
  return sheets;
}

function parseMatrixAsAggregateRows(matrix: readonly string[][]): ParsedAggregateImportRow[] {
  if (matrix.length < 2) return [];
  const header = (matrix[0] ?? []).map((h) => h.trim());
  const lower = header.map((h) => h.toLowerCase());
  const entryIdx = lower.findIndex((h) => h === "词条" || h === "entry" || h === "源词条");
  const commentIdx = lower.findIndex((h) => h === "comment" || h === "注释");
  const englishIdx = lower.findIndex(
    (h) => h === "英文翻译" || h === "英文" || h === "english" || h === "en"
  );

  const langCols: { index: number; lang: EntryLanguageCode }[] = [];
  for (let i = 0; i < header.length; i += 1) {
    const mapped = LANGUAGE_HEADER_MAP[lower[i] ?? ""] ?? LANGUAGE_HEADER_MAP[header[i] ?? ""];
    if (mapped) {
      langCols.push({ index: i, lang: mapped });
    }
  }

  const out: ParsedAggregateImportRow[] = [];
  for (let r = 1; r < matrix.length; r += 1) {
    const cells = matrix[r] ?? [];
    if (cells.every((c) => c.trim().length === 0)) continue;
    const translations: Partial<Record<EntryLanguageCode, string>> = {};
    for (const col of langCols) {
      const value = cells[col.index];
      if (value !== undefined && value.trim().length > 0) {
        translations[col.lang] = value.trim();
      }
    }
    out.push({
      line: r + 1,
      entryText: entryIdx >= 0 ? (cells[entryIdx] ?? "").trim() : "",
      comment: commentIdx >= 0 ? (cells[commentIdx] ?? "").trim() : "",
      englishKey: englishIdx >= 0 ? (cells[englishIdx] ?? "").trim() : "",
      translations,
      raw: cells.join(","),
    });
  }
  return out;
}

function parseWidePlainMatrix(matrix: readonly string[][]): ImportRow[] {
  if (matrix.length < 2) return [];
  const header = (matrix[0] ?? []).map((h) => h.trim());
  const lower = header.map((h) => h.toLowerCase());
  const productIdx = lower.findIndex((h) => h === "product" || h === "产品" || h === "产品id");
  const entryIdIdx = lower.findIndex(
    (h) => h === "entryid" || h === "词条id" || h === "词条 id" || h === "id"
  );
  const entryIdx = lower.findIndex((h) => h === "entry" || h === "词条" || h === "源词条");
  const commentIdx = lower.findIndex((h) => h === "comment" || h === "注释");

  const langCols: { index: number; lang: EntryLanguageCode }[] = [];
  for (let i = 0; i < header.length; i += 1) {
    const mapped = LANGUAGE_HEADER_MAP[lower[i] ?? ""] ?? LANGUAGE_HEADER_MAP[header[i] ?? ""];
    if (mapped) langCols.push({ index: i, lang: mapped });
  }

  const rows: ImportRow[] = [];
  for (let r = 1; r < matrix.length; r += 1) {
    const cells = matrix[r] ?? [];
    if (cells.every((c) => c.trim().length === 0)) continue;
    for (const col of langCols) {
      const value = cells[col.index];
      if (value === undefined || value.trim().length === 0) continue;
      rows.push({
        line: r + 1,
        productId: productIdx >= 0 ? cells[productIdx] || undefined : undefined,
        entryId: entryIdIdx >= 0 ? cells[entryIdIdx] || undefined : undefined,
        entryText: entryIdx >= 0 ? cells[entryIdx] || undefined : undefined,
        comment: commentIdx >= 0 ? cells[commentIdx] || undefined : undefined,
        language: col.lang,
        translation: value.trim(),
        raw: cells.join(","),
      });
    }
  }
  return rows;
}

/**
 * 后台自动识别导入文件属性（普通文件 vs 聚合文件）：
 * 1. 若为本系统导出的双 Sheet SpreadsheetML（.xls/.xml）：优先读取「聚合代表项」识别为聚合文件（若文件名含「普通」且无聚合表则走「完整词条」普通表）。
 * 2. 若为 CSV：表头含「聚合数量 / aggregateCount / 聚合标识 / aggregateKey」或无 entryId 但含「词条 + Comment + 英文」列 → 自动判定为聚合文件；否则为普通文件。
 */
export function detectAndParseImportContent(text: string, fileName = ""): ParsedImportContent {
  const cleaned = text.replace(/^\uFEFF/, "").trim();
  if (cleaned.startsWith("<?xml") || cleaned.includes("<Workbook")) {
    const sheets = parseSpreadsheetMlSheets(cleaned);
    const aggSheet = sheets.get("聚合代表项");
    const fullSheet = sheets.get("完整词条");
    const preferAggregate =
      Boolean(aggSheet && aggSheet.length > 1) &&
      (!fullSheet || fileName.includes("聚合") || !fileName.includes("普通"));

    if (preferAggregate && aggSheet) {
      return {
        detectedKind: "aggregate",
        plainRows: [],
        aggregateRows: parseMatrixAsAggregateRows(aggSheet),
        sourceLabel: "聚合文件（自动识别 · 聚合代表项 Sheet）",
      };
    }
    if (fullSheet && fullSheet.length > 1) {
      return {
        detectedKind: "plain",
        plainRows: parseWidePlainMatrix(fullSheet),
        aggregateRows: [],
        sourceLabel: "普通文件（自动识别 · 完整词条 Sheet）",
      };
    }
  }

  const lines = cleaned.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    return {
      detectedKind: "plain",
      plainRows: [],
      aggregateRows: [],
      sourceLabel: "普通文件（空内容）",
    };
  }

  const headerCells = parseCsvLine(lines[0] ?? "");
  const lowerHeader = headerCells.map((h) => h.trim().toLowerCase());
  const hasEntryIdCol = lowerHeader.some(
    (h) => h === "entryid" || h === "词条id" || h === "词条 id"
  );
  const hasAggregateMarkerCol = lowerHeader.some(
    (h) =>
      h === "聚合数量" ||
      h === "aggregatecount" ||
      h === "聚合标识" ||
      h === "aggregatekey" ||
      h === "聚合列表"
  );
  const hasEntryAndEnglishCols =
    lowerHeader.some((h) => h === "词条" || h === "entry") &&
    lowerHeader.some((h) => h === "英文翻译" || h === "英文" || h === "english" || h === "en");

  if (hasAggregateMarkerCol || (!hasEntryIdCol && hasEntryAndEnglishCols)) {
    const matrix = lines.map((line) => parseCsvLine(line));
    return {
      detectedKind: "aggregate",
      plainRows: [],
      aggregateRows: parseMatrixAsAggregateRows(matrix),
      sourceLabel: "聚合文件（自动识别 · 按「词条 + Comment + 英文」回填）",
    };
  }

  // 宽表普通 CSV（含 entryId + 多语种列）vs 标准长表 CSV（product,entryId,entry,comment,language,translation）
  const hasLanguageCol = lowerHeader.some(
    (h) => h === "language" || h === "目标语种" || h === "语种"
  );
  if (hasEntryIdCol && !hasLanguageCol && hasEntryAndEnglishCols) {
    const matrix = lines.map((line) => parseCsvLine(line));
    return {
      detectedKind: "plain",
      plainRows: parseWidePlainMatrix(matrix),
      aggregateRows: [],
      sourceLabel: "普通文件（自动识别 · 按词条 ID 宽表回填）",
    };
  }

  return {
    detectedKind: "plain",
    plainRows: parseImportCsv(cleaned),
    aggregateRows: [],
    sourceLabel: "普通文件（自动识别 · 按词条 ID 回填）",
  };
}

export function buildAutoImportPreview(
  parsed: ParsedImportContent,
  options: {
    entries: readonly EntryRecord[];
    allowedLanguages: readonly EntryLanguageCode[];
    validationError?: (
      row: ImportRow,
      target: { productId: string; entryId: string }
    ) => string | null;
  }
): AutoImportPreviewResult {
  if (parsed.detectedKind === "plain") {
    const index = buildImportTargetIndex(options.entries);
    const rows = previewImportRows(parsed.plainRows, {
      index,
      allowedLanguages: options.allowedLanguages,
      validationError: options.validationError,
    });
    const updateCount = rows.filter((r) => r.kind === "update").length;
    return {
      detectedKind: "plain",
      sourceLabel: parsed.sourceLabel,
      rows,
      updateCount,
      failedCount: rows.length - updateCount,
      matchedGroupCount: 0,
    };
  }

  // 聚合文件：按固定聚合键「词条 + Comment + 英文」扇出回填同组所有成员（INV-02 / INV-04）
  const entriesByAggKey = new Map<string, EntryRecord[]>();
  for (const entry of options.entries) {
    const key = buildEntryAggregateKey(entry);
    const list = entriesByAggKey.get(key) ?? [];
    list.push(entry);
    entriesByAggKey.set(key, list);
  }

  const rows: ImportPreviewRow[] = [];
  const matchedGroups = new Set<string>();
  const seenWrites = new Set<string>();

  for (const aggRow of parsed.aggregateRows) {
    if (!aggRow.entryText) {
      rows.push({
        line: aggRow.line,
        entryText: aggRow.entryText,
        comment: aggRow.comment,
        raw: aggRow.raw,
        kind: "invalid",
        reason: "缺少源词条列",
      });
      continue;
    }

    const aggKey = buildAggregateKeyFromParts(aggRow.entryText, aggRow.comment, aggRow.englishKey);
    const members = entriesByAggKey.get(aggKey);
    if (!members || members.length === 0) {
      rows.push({
        line: aggRow.line,
        entryText: aggRow.entryText,
        comment: aggRow.comment,
        raw: aggRow.raw,
        kind: "unmatched",
        reason: "未匹配到「词条 + Comment + 英文」相同的已有聚合组（不支持新增源词条）",
      });
      continue;
    }

    const targetLangEntries = Object.entries(aggRow.translations).filter(([lang, val]) => {
      const code = lang as EntryLanguageCode;
      if (!options.allowedLanguages.includes(code)) return false;
      // 聚合键本身依赖英文作为匹配锚点；仅当英文与键不同或有其他语种译文时写入
      if (code === "english" && (val ?? "").trim() === aggRow.englishKey.trim()) {
        return false;
      }
      return (val ?? "").trim().length > 0;
    }) as [EntryLanguageCode, string][];

    if (targetLangEntries.length === 0) {
      rows.push({
        line: aggRow.line,
        entryText: aggRow.entryText,
        comment: aggRow.comment,
        raw: aggRow.raw,
        kind: "invalid",
        reason: "该聚合行未提供可更新的目标语种译文",
      });
      continue;
    }

    matchedGroups.add(aggKey);
    for (const member of members) {
      for (const [language, translation] of targetLangEntries) {
        const writeKey = `${member.productId}::${member.id}::${language}`;
        if (seenWrites.has(writeKey)) {
          rows.push({
            line: aggRow.line,
            productId: member.productId,
            entryId: member.id,
            entryText: member.entry,
            comment: member.comment,
            language,
            translation,
            raw: aggRow.raw,
            kind: "duplicate",
            reason: "同一词条与语种在导入文件中重复出现，仅首行生效",
          });
          continue;
        }
        const candidateRow: ImportRow = {
          line: aggRow.line,
          productId: member.productId,
          entryId: member.id,
          entryText: member.entry,
          comment: member.comment,
          language,
          translation,
          raw: aggRow.raw,
        };
        if (options.validationError) {
          const error = options.validationError(candidateRow, {
            productId: member.productId,
            entryId: member.id,
          });
          if (error) {
            rows.push({ ...candidateRow, kind: "blocked", reason: error });
            continue;
          }
        }
        seenWrites.add(writeKey);
        rows.push({ ...candidateRow, kind: "update" });
      }
    }
  }

  const updateCount = rows.filter((r) => r.kind === "update").length;
  return {
    detectedKind: "aggregate",
    sourceLabel: parsed.sourceLabel,
    rows,
    updateCount,
    failedCount: rows.length - updateCount,
    matchedGroupCount: matchedGroups.size,
  };
}
