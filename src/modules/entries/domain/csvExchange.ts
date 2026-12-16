import type { ImportPreviewRow, ImportRow } from "./port";
import { isBlank, normalizeTranslation } from "./pretranslate";
import type { EntryLanguageCode } from "./types";

/** CSV 固定列（C-02）：产品/分支、词条 ID、源词条、Comment、目标语种、翻译。 */
export const CSV_COLUMNS = [
  "product",
  "entryId",
  "entry",
  "comment",
  "language",
  "translation",
] as const;

export function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

/** 允许表头行；无表头则按固定列顺序。返回带行号的记录。 */
export function parseImportCsv(text: string): ImportRow[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const rows: ImportRow[] = [];
  let start = 0;
  if (lines.length > 0 && lines[0]) {
    const head = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
    if (head[0] === "product" || head[1] === "entryid" || head[2] === "entry") {
      start = 1;
    }
  }
  for (let i = start; i < lines.length; i += 1) {
    const raw = lines[i] ?? "";
    if (raw.trim().length === 0) continue;
    const cells = parseCsvLine(raw);
    rows.push({
      line: i + 1,
      productId: cells[0] || undefined,
      entryId: cells[1] || undefined,
      entryText: cells[2] || undefined,
      comment: cells[3] || undefined,
      language: (cells[4] || undefined) as EntryLanguageCode | undefined,
      translation: cells[5] === undefined ? undefined : cells[5],
      raw,
    });
  }
  return rows;
}

export interface ImportTargetIndex {
  byEntryId: Map<string, { productId: string; entryId: string; entry: string; comment: string }>;
  byEntryText: Map<string, { productId: string; entryId: string }[]>;
}

export function buildImportTargetIndex(
  entries: readonly {
    productId: string;
    id: string;
    entry: string;
    comment: string;
  }[]
): ImportTargetIndex {
  const byEntryId = new Map<
    string,
    { productId: string; entryId: string; entry: string; comment: string }
  >();
  const byEntryText = new Map<string, { productId: string; entryId: string }[]>();
  for (const entry of entries) {
    byEntryId.set(entry.id, {
      productId: entry.productId,
      entryId: entry.id,
      entry: entry.entry,
      comment: entry.comment,
    });
    const key = entry.entry.trim();
    const list = byEntryText.get(key) ?? [];
    list.push({ productId: entry.productId, entryId: entry.id });
    byEntryText.set(key, list);
  }
  return { byEntryId, byEntryText };
}

export interface ValidateImportOptions {
  index: ImportTargetIndex;
  allowedLanguages: readonly EntryLanguageCode[];
  /** 规则校验：返回阻断原因（block 规则命中则不落库）。 */
  validationError?: (
    row: ImportRow,
    target: { productId: string; entryId: string }
  ) => string | null;
}

/**
 * 导入预览（R-02 读法：不支持新增源词条）：
 * - 通过 → update；未匹配/重复/格式错误/block 命中 → 失败行，不覆盖。
 */
export function previewImportRows(
  rows: readonly ImportRow[],
  options: ValidateImportOptions
): ImportPreviewRow[] {
  const previews: ImportPreviewRow[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row.entryId && !row.entryText) {
      previews.push({ ...row, kind: "invalid", reason: "缺少词条 ID 或源词条" });
      continue;
    }
    if (!row.language || !options.allowedLanguages.includes(row.language)) {
      previews.push({ ...row, kind: "invalid", reason: "目标语种缺失或不在配置的目标语种内" });
      continue;
    }
    if (row.translation === undefined) {
      previews.push({ ...row, kind: "invalid", reason: "缺少翻译列" });
      continue;
    }
    let target: { productId: string; entryId: string } | null = null;
    if (row.entryId) {
      const byId = options.index.byEntryId.get(row.entryId);
      if (byId && (!row.productId || byId.productId === row.productId)) {
        target = { productId: byId.productId, entryId: byId.entryId };
      }
    }
    if (!target && row.entryText) {
      const candidates = options.index.byEntryText.get(row.entryText.trim()) ?? [];
      if (candidates.length === 1 && candidates[0]) {
        target = candidates[0];
      } else if (candidates.length > 1) {
        previews.push({
          ...row,
          kind: "duplicate",
          reason: `源词条匹配到 ${candidates.length} 条候选，无法唯一映射`,
          candidates: candidates.map((c) => c.entryId),
        });
        continue;
      }
    }
    if (!target) {
      previews.push({ ...row, kind: "unmatched", reason: "未匹配到已有词条（不支持新增源词条）" });
      continue;
    }
    const dupKey = `${target.productId}::${target.entryId}::${row.language}`;
    if (seen.has(dupKey)) {
      previews.push({
        ...row,
        productId: target.productId,
        entryId: target.entryId,
        kind: "duplicate",
        reason: "同一词条与语种在文件中重复出现，仅首行生效",
      });
      continue;
    }
    if (options.validationError) {
      const error = options.validationError(row, target);
      if (error) {
        previews.push({
          ...row,
          productId: target.productId,
          entryId: target.entryId,
          kind: "blocked",
          reason: error,
        });
        continue;
      }
    }
    seen.add(dupKey);
    previews.push({
      ...row,
      productId: target.productId,
      entryId: target.entryId,
      kind: "update",
    });
  }
  return previews;
}

export function countApplied(previews: readonly ImportPreviewRow[]): number {
  return previews.filter((row) => row.kind === "update").length;
}

export function failedRowsOf(previews: readonly ImportPreviewRow[]): ImportPreviewRow[] {
  return previews.filter((row) => row.kind !== "update");
}

/** 导出失败行表格（CSV/XLSX 文本），仅含失败行（INV-17）。 */
export function buildFailedRowsTable(previews: readonly ImportPreviewRow[]): string {
  const header = "行号,词条ID,源词条,Comment,目标语种,翻译,原因";
  const escapeCell = (cell: string | undefined) => `"${(cell ?? "").replace(/"/g, '""')}"`;
  const lines = failedRowsOf(previews).map((row) =>
    [
      String(row.line),
      row.entryId ?? "",
      row.entryText ?? "",
      row.comment ?? "",
      row.language ?? "",
      row.translation ?? "",
      row.reason ?? "",
    ]
      .map(escapeCell)
      .join(",")
  );
  return [header, ...lines].join("\n");
}

/** 导出弹窗：去重唯一键（默认「词条 + Comment」）。 */
export function dedupeRowsByKey<T>(
  rows: readonly T[],
  keys: readonly string[],
  fieldOf: (row: T, key: string) => string
): T[] {
  if (keys.length === 0) return [...rows];
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    const key = keys.map((k) => fieldOf(row, k)).join("\u0001");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

export { isBlank, normalizeTranslation };
