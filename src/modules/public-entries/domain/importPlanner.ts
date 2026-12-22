import {
  DEFAULT_PUBLIC_ENTRY_MAX_BYTE,
  PUBLIC_ENTRY_CSV_HEADERS,
  PUBLIC_ENTRY_LANGUAGES,
  PUBLIC_ENTRY_STATUS_LABELS,
} from "./constants";
import { decodeUtf8BomBytes, encodeUtf8BomCsv, parseRfc4180Csv } from "./csvCodec";
import {
  createEmptyTranslations,
  formatPublicEntryTimestamp,
  hasAnyTranslation,
  publicEntryIdentityKey,
} from "./identity";
import type {
  PublicEntryImportPlan,
  PublicEntryImportPreviewItem,
  PublicEntryLanguageCode,
  PublicEntryRecord,
  PublicEntryStatus,
} from "./types";

type CsvFieldKey =
  | "entry"
  | "comment"
  | PublicEntryLanguageCode
  | "tag"
  | "entrySource"
  | "diFileName"
  | "maxByte"
  | "entryStatus";

const HEADER_ALIAS_MAP: Record<string, CsvFieldKey> = {
  词条: "entry",
  entry: "entry",
  原文: "entry",
  comment: "comment",
  备注: "comment",
  英文翻译: "english",
  英文: "english",
  english: "english",
  en: "english",
  俄文翻译: "russian",
  俄文: "russian",
  russian: "russian",
  ru: "russian",
  西文翻译: "spanish",
  西文: "spanish",
  spanish: "spanish",
  es: "spanish",
  法文翻译: "french",
  法文: "french",
  french: "french",
  fr: "french",
  中文翻译: "chinese",
  中文: "chinese",
  chinese: "chinese",
  zh: "chinese",
  tag: "tag",
  标签: "tag",
  词条来源: "entrySource",
  来源: "entrySource",
  entrysource: "entrySource",
  entry_source: "entrySource",
  辞典名称: "diFileName",
  词典名称: "diFileName",
  difilename: "diFileName",
  di_file_name: "diFileName",
  字节限制: "maxByte",
  maxbyte: "maxByte",
  max_byte: "maxByte",
  词条状态: "entryStatus",
  状态: "entryStatus",
  entrystatus: "entryStatus",
  entry_status: "entryStatus",
};

function makeEmptyPlan(fileName: string, fileError: string): PublicEntryImportPlan {
  return {
    fileName,
    fileError,
    totalRows: 0,
    validCount: 0,
    newCount: 0,
    updateCount: 0,
    invalidCount: 0,
    items: [],
  };
}

function parseStatusCell(raw: string): { ok: true; value?: PublicEntryStatus } | { ok: false } {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return { ok: true, value: undefined };
  if (normalized === "active" || normalized === "启用" || normalized === "正常") {
    return { ok: true, value: "active" };
  }
  if (normalized === "disabled" || normalized === "禁用" || normalized === "停用") {
    return { ok: true, value: "disabled" };
  }
  return { ok: false };
}

function parseMaxByteCell(raw: string): { ok: true; value?: number } | { ok: false } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: undefined };
  if (!/^\d+$/.test(trimmed)) return { ok: false };
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return { ok: false };
  return { ok: true, value: parsed };
}

function mapHeaderIndices(headerRow: readonly string[]): Partial<Record<CsvFieldKey, number>> {
  const map: Partial<Record<CsvFieldKey, number>> = {};
  for (let i = 0; i < headerRow.length; i += 1) {
    const rawHeader = (headerRow[i] ?? "").trim().toLowerCase();
    const key = HEADER_ALIAS_MAP[rawHeader];
    if (key && map[key] === undefined) {
      map[key] = i;
    }
  }
  return map;
}

function readCell(
  row: readonly string[],
  headerMap: Partial<Record<CsvFieldKey, number>>,
  field: CsvFieldKey
): string {
  const idx = headerMap[field];
  if (idx === undefined) return "";
  return row[idx] ?? "";
}

/** 从原始字节生成 UTF-8 BOM CSV 导入校验与合并预览计划（零副作用）。 */
export function planPublicEntryImportFromBytes(
  bytes: Uint8Array,
  fileName: string,
  existingRecords: readonly PublicEntryRecord[]
): PublicEntryImportPlan {
  if (!fileName.toLowerCase().endsWith(".csv")) {
    return makeEmptyPlan(fileName, "仅支持上传 .csv 后缀的 UTF-8 BOM 文件");
  }

  const decoded = decodeUtf8BomBytes(bytes);
  if (!decoded.ok) {
    return makeEmptyPlan(fileName, decoded.error);
  }

  const parsed = parseRfc4180Csv(decoded.text);
  if (!parsed.ok) {
    return makeEmptyPlan(fileName, parsed.error);
  }

  if (parsed.rows.length === 0) {
    return makeEmptyPlan(fileName, "文件内容为空，请至少包含表头和 1 条数据行");
  }

  const headerRow = parsed.rows[0] ?? [];
  const headerMap = mapHeaderIndices(headerRow);
  if (headerMap.entry === undefined) {
    return makeEmptyPlan(fileName, "缺少必需列头「词条」（或 entry），请下载标准模板核对");
  }

  const dataRows = parsed.rows.slice(1);
  if (dataRows.length === 0) {
    return makeEmptyPlan(fileName, "仅检测到表头，未包含任何数据行");
  }

  const existingByKey = new Map<string, PublicEntryRecord>();
  for (const record of existingRecords) {
    existingByKey.set(publicEntryIdentityKey(record.entry, record.comment), record);
  }

  const seenRowByKey = new Map<string, number>();
  const items: PublicEntryImportPreviewItem[] = [];
  let newCount = 0;
  let updateCount = 0;
  let invalidCount = 0;

  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i] ?? [];
    const rowNumber = i + 2;
    const entry = readCell(row, headerMap, "entry").trim();
    const comment = readCell(row, headerMap, "comment").trim();
    const translations = createEmptyTranslations();
    for (const lang of PUBLIC_ENTRY_LANGUAGES) {
      translations[lang.code] = readCell(row, headerMap, lang.code).trim();
    }
    const tag = readCell(row, headerMap, "tag").trim();
    const entrySource = readCell(row, headerMap, "entrySource").trim();
    const diFileName = readCell(row, headerMap, "diFileName").trim();
    const maxByteRaw = readCell(row, headerMap, "maxByte");
    const statusRaw = readCell(row, headerMap, "entryStatus");

    const parsedMaxByte = parseMaxByteCell(maxByteRaw);
    const parsedStatus = parseStatusCell(statusRaw);

    const errors: string[] = [];
    if (!entry) {
      errors.push("词条内容不能为空");
    }
    if (!hasAnyTranslation(translations)) {
      errors.push("至少需要填写 1 个语种的翻译");
    }
    if (!parsedMaxByte.ok) {
      errors.push(`字节限制非法（${maxByteRaw.trim()}），需为正整数`);
    }
    if (!parsedStatus.ok) {
      errors.push(`词条状态非法（${statusRaw.trim()}），仅支持 正常/禁用/active/disabled`);
    }

    const identity = entry ? publicEntryIdentityKey(entry, comment) : "";
    if (identity) {
      const firstRowNumber = seenRowByKey.get(identity);
      if (firstRowNumber !== undefined) {
        errors.push(`文件内复合主键重复（与第 ${firstRowNumber} 行相同）`);
      } else {
        seenRowByKey.set(identity, rowNumber);
      }
    }

    if (errors.length > 0) {
      invalidCount += 1;
      items.push({
        rowNumber,
        entry,
        comment,
        translations,
        tag,
        entrySource,
        diFileName,
        maxByte: parsedMaxByte.ok ? parsedMaxByte.value : undefined,
        entryStatus: parsedStatus.ok ? parsedStatus.value : undefined,
        action: "invalid",
        errorMessage: errors.join("；"),
      });
      continue;
    }

    const matched = existingByKey.get(identity);
    if (matched) {
      updateCount += 1;
      items.push({
        rowNumber,
        entry,
        comment,
        translations,
        tag,
        entrySource,
        diFileName,
        maxByte: parsedMaxByte.ok ? parsedMaxByte.value : undefined,
        entryStatus: parsedStatus.ok ? parsedStatus.value : undefined,
        action: "update",
        existingId: matched.id,
      });
    } else {
      newCount += 1;
      items.push({
        rowNumber,
        entry,
        comment,
        translations,
        tag,
        entrySource,
        diFileName,
        maxByte: parsedMaxByte.ok ? parsedMaxByte.value : undefined,
        entryStatus: parsedStatus.ok ? parsedStatus.value : undefined,
        action: "new",
      });
    }
  }

  return {
    fileName,
    fileError: null,
    totalRows: items.length,
    validCount: newCount + updateCount,
    newCount,
    updateCount,
    invalidCount,
    items,
  };
}

export interface ApplyPublicEntryImportOptions {
  updater: string;
  updatedAt?: string;
  createId?: (seq: number) => string;
}

export interface AppliedPublicEntryImport {
  nextRecords: PublicEntryRecord[];
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
}

/** 将校验计划以非破坏性合并策略应用到记录集（空白单元格绝不清空已有非空值）。 */
export function applyPublicEntryImportPlan(
  existingRecords: readonly PublicEntryRecord[],
  plan: PublicEntryImportPlan,
  options: ApplyPublicEntryImportOptions
): AppliedPublicEntryImport {
  if (plan.fileError || plan.validCount === 0) {
    return {
      nextRecords: [...existingRecords],
      addedCount: 0,
      updatedCount: 0,
      skippedCount: plan.invalidCount,
    };
  }

  const updatedAt = options.updatedAt ?? formatPublicEntryTimestamp();
  const nextRecords = existingRecords.map((record) => ({
    ...record,
    translations: { ...record.translations },
  }));
  const indexById = new Map<string, number>();
  nextRecords.forEach((record, index) => {
    indexById.set(record.id, index);
  });

  const makeId = options.createId ?? ((seq: number) => `pe-imp-${Date.now()}-${seq}`);
  let seq = 1;
  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (const item of plan.items) {
    if (item.action === "invalid") {
      skippedCount += 1;
      continue;
    }

    if (item.action === "update" && item.existingId) {
      const idx = indexById.get(item.existingId);
      const current = idx !== undefined ? nextRecords[idx] : undefined;
      if (current && idx !== undefined) {
        const mergedTranslations = { ...current.translations };
        for (const lang of PUBLIC_ENTRY_LANGUAGES) {
          const nextValue = item.translations[lang.code];
          if (nextValue.length > 0) {
            mergedTranslations[lang.code] = nextValue;
          }
        }
        nextRecords[idx] = {
          ...current,
          translations: mergedTranslations,
          tag: item.tag.length > 0 ? item.tag : current.tag,
          entrySource: item.entrySource.length > 0 ? item.entrySource : current.entrySource,
          diFileName: item.diFileName.length > 0 ? item.diFileName : current.diFileName,
          maxByte: item.maxByte ?? current.maxByte,
          entryStatus: item.entryStatus ?? current.entryStatus,
          updater: options.updater,
          updatedAt,
        };
        updatedCount += 1;
        continue;
      }
    }

    const created: PublicEntryRecord = {
      id: makeId(seq),
      entry: item.entry,
      comment: item.comment,
      translations: { ...item.translations },
      entryStatus: item.entryStatus ?? "active",
      tag: item.tag,
      entrySource: item.entrySource,
      diFileName: item.diFileName,
      maxByte: item.maxByte ?? DEFAULT_PUBLIC_ENTRY_MAX_BYTE,
      updater: options.updater,
      updatedAt,
    };
    seq += 1;
    nextRecords.unshift(created);
    addedCount += 1;
  }

  return {
    nextRecords,
    addedCount,
    updatedCount,
    skippedCount,
  };
}

/** 导出公共词条列表为 UTF-8 BOM CSV 字节流（默认防公式注入）。 */
export function exportPublicEntriesToCsvBytes(records: readonly PublicEntryRecord[]): Uint8Array {
  const rows: string[][] = [[...PUBLIC_ENTRY_CSV_HEADERS]];
  for (const record of records) {
    rows.push([
      record.entry,
      record.comment,
      record.translations.english,
      record.translations.russian,
      record.translations.spanish,
      record.translations.french,
      record.translations.chinese,
      record.tag,
      record.entrySource,
      record.diFileName,
      String(record.maxByte),
      PUBLIC_ENTRY_STATUS_LABELS[record.entryStatus],
    ]);
  }
  return encodeUtf8BomCsv(rows, { neutralizeFormulas: true });
}

/** 生成标准 UTF-8 BOM CSV 导入模板字节流（含 1 条示例行）。 */
export function buildPublicEntryTemplateCsvBytes(): Uint8Array {
  return encodeUtf8BomCsv(
    [
      [...PUBLIC_ENTRY_CSV_HEADERS],
      [
        "示例词条：确定",
        "通用按钮",
        "OK",
        "ОК",
        "Aceptar",
        "OK",
        "确定",
        "ui",
        "common_button.ts",
        "common_dict",
        "64",
        "正常",
      ],
    ],
    { neutralizeFormulas: true }
  );
}
