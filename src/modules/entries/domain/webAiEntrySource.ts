import type { EntryRecord } from "./types";
import type { JiFanDatasetFile, JiFanRawRow } from "./webAiBatch";

export interface WebAiEntryDatasetOptions {
  /** 当前作用域说明（单条 / 已勾选 / 当前筛选全部），用于步骤 5 数据源提示。 */
  scopeLabel?: string;
}

/** 将真实产品词条映射为网页 AI 批处理行，保持原文与字段不被改写。 */
export function entryRecordToWebAiRow(entry: EntryRecord): JiFanRawRow {
  return {
    id: entry.id,
    entry: entry.entry,
    comment: entry.comment,
    tag: entry.tag,
    source: entry.entrySource,
    dict: entry.diFileName,
    en: entry.translations.english ?? "",
    ru: entry.translations.russian ?? "",
    es: entry.translations.spanish ?? "",
  };
}

/** 将真实产品词条作用域转换为确定性批处理数据集。 */
export function buildWebAiDatasetFromEntries(
  entries: readonly EntryRecord[],
  options: WebAiEntryDatasetOptions = {}
): JiFanDatasetFile {
  const rows = entries.map(entryRecordToWebAiRow);
  return {
    sourceFile: "产品词条筛选结果",
    exportedTitle: options.scopeLabel ?? `当前词条范围（${rows.length} 条）`,
    totalRows: rows.length,
    rows,
  };
}
