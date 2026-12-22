/** 机翻原始 Excel 导出的单行词条结构。 */
export interface JiFanRawRow {
  id: string;
  entry: string;
  comment: string;
  tag: string;
  source: string;
  dict: string;
  en: string;
  ru: string;
  es: string;
}

/** public/mock/ji-fan-entries.json 数据集文件结构。 */
export interface JiFanDatasetFile {
  sourceFile: string;
  exportedTitle: string;
  totalRows: number;
  rows: JiFanRawRow[];
}

export type WebAiBatchMode = "edge_cases_first" | "all_trilingual" | "ru_es_only";
export type WebAiBatchKind = "trilingual" | "bilingual";

/** 行业术语表条目。 */
export interface WebAiGlossaryTerm {
  zh: string;
  en: string;
  ru: string;
  es: string;
}

/** 确定性去重后的唯一待翻任务。 */
export interface WebAiDedupTask {
  taskKey: string;
  entry: string;
  comment: string;
  existingEn: string;
  kind: WebAiBatchKind;
  sourceRowIndices: number[];
  sourceIds: string[];
  hasPlaceholder: boolean;
  hasNewline: boolean;
  hasSpecialChars: boolean;
  riskScore: number;
}

/** 全量数据集去重与边界特征统计（dedupSavedRate 为 0~1 比例）。 */
export interface WebAiBatchStats {
  totalRows: number;
  validSourceCount: number;
  skippedEmptyCount: number;
  uniqueTaskCount: number;
  deduplicatedSavedCount: number;
  dedupSavedRate: number;
  trilingualCount: number;
  trilingualRowCoverage: number;
  bilingualCount: number;
  bilingualRowCoverage: number;
  placeholderRowCount: number;
  newlineRowCount: number;
  pipeRowCount: number;
  quoteRowCount: number;
}

/** 单个可粘贴给网页 AI 的批次切片（同批内 kind 严格单一）。 */
export interface WebAiBatchSlice {
  batchId: string;
  batchNumber: number;
  kind: WebAiBatchKind;
  mode: WebAiBatchMode;
  tasks: readonly WebAiDedupTask[];
  sourceRowCoverage: number;
  highRiskCount: number;
}

export type WebAiRowIssueCode =
  | "missing_row"
  | "parse_error"
  | "wrong_column_count"
  | "placeholder_mismatch"
  | "chinese_leak"
  | "empty_translation"
  | "duplicate_index";

/** 单行解析并自动纠偏后的三语译文。 */
export interface WebAiParsedRow {
  index: number;
  en: string;
  ru: string;
  es: string;
  autoFixedNewline: boolean;
}

/** 单行确定性校验结果。 */
export interface WebAiRowValidation {
  index: number;
  task: WebAiDedupTask;
  status: "passed" | "failed" | "missing";
  parsed?: WebAiParsedRow;
  issues: { code: WebAiRowIssueCode; message: string }[];
  glossaryWarnings: string[];
}

/** 整批 AI 返回文本的解析与校验汇总。 */
export interface WebAiParseValidationResult {
  expectedCount: number;
  parsedLineCount: number;
  passedCount: number;
  failedCount: number;
  missingCount: number;
  parseErrorLines: { lineNumber: number; raw: string; error: string }[];
  autoFixedNewlineCount: number;
  autoFixedIndices: number[];
  rows: WebAiRowValidation[];
  isAllPassed: boolean;
  retryPrompt: string | null;
  retryTaskCount: number;
}

/** 已保存批次进度（用于持久化与全量扇出导出）。 */
export interface WebAiSavedBatchResult {
  batchId: string;
  kind: WebAiBatchKind;
  savedAt: string;
  passedCount: number;
  totalCount: number;
  autoFixedNewlineCount: number;
  translationsByTaskKey: Record<string, { en: string; ru: string; es: string }>;
}

/** 默认工业软件本地化术语表（与真实豆包实测译法对齐）。 */
export const DEFAULT_WEB_AI_GLOSSARY: readonly WebAiGlossaryTerm[] = [
  {
    zh: "告警项",
    en: "Alarm Item",
    ru: "Элемент тревоги",
    es: "Elemento de alarma",
  },
  {
    zh: "升级包",
    en: "Upgrade Package",
    ru: "Пакет обновления",
    es: "Paquete de actualización",
  },
  {
    zh: "循环表",
    en: "Circular Table",
    ru: "Циклическая таблица",
    es: "Tabla circular",
  },
  {
    zh: "维护包",
    en: "Maintenance Package",
    ru: "Пакет обслуживания",
    es: "Paquete de mantenimiento",
  },
  {
    zh: "图形模板",
    en: "Graphic Template",
    ru: "Графический шаблон",
    es: "Plantilla gráfica",
  },
  {
    zh: "运行库",
    en: "Runtime Database",
    ru: "База данных выполнения",
    es: "Base de datos en ejecución",
  },
  {
    zh: "断路器",
    en: "Circuit Breaker",
    ru: "Автоматический выключатель",
    es: "Interruptor automático",
  },
  {
    zh: "点对点",
    en: "Point-to-Point",
    ru: "Точка-точка",
    es: "Punto a punto",
  },
];

// 将复合占位符（<%1>、%L1、{{name}}）置于基础占位符之前，避免重复匹配
const PLACEHOLDER_REGEX = /<%[1-9]>|%L[1-9]|%[1-9]|%[sdf]|\{\{[^{}\r\n]+\}\}|\{[0-9]\}/g;
const CHINESE_CHAR_REGEX = /[\u4e00-\u9fff]/;
const FENCED_BLOCK_REGEX = /```([a-zA-Z0-9_-]*)[ \t]*\r?\n([\s\S]*?)```/g;

/** 提取文本中的占位符序列（保留出现顺序与频次，用于多重集比对）。 */
export function extractPlaceholders(text: string): string[] {
  const regex = new RegExp(PLACEHOLDER_REGEX.source, "g");
  const matches: string[] = [];
  for (let match = regex.exec(text); match !== null; match = regex.exec(text)) {
    matches.push(match[0]);
  }
  return matches;
}

/** 检测文本是否包含中文汉字（\u4e00-\u9fff）。 */
export function hasChineseChars(text: string): boolean {
  return CHINESE_CHAR_REGEX.test(text);
}

/** 生成确定性任务唯一键：保留 row.entry 原始首尾空白，仅 trim comment 与 en。 */
function buildTaskKey(entry: string, comment: string, existingEn: string): string {
  return JSON.stringify([entry, comment.trim(), existingEn.trim()]);
}

function computeRiskScore(
  hasNewline: boolean,
  placeholderCount: number,
  entry: string,
  duplicateCount: number
): number {
  let score = 0;
  if (hasNewline) score += 10;
  if (placeholderCount > 0) score += 5 + placeholderCount;
  if (entry.includes("|")) score += 8;
  if (entry.includes('"')) score += 6;
  if (entry.includes("<") || entry.includes(">")) score += 4;
  if (duplicateCount > 1) score += Math.min(duplicateCount - 1, 5);
  return score;
}

/** 对原始词条执行确定性去重并统计高危字符与覆盖行数。 */
export function deduplicateJiFanRows(rows: readonly JiFanRawRow[]): {
  stats: WebAiBatchStats;
  tasks: WebAiDedupTask[];
} {
  let validSourceCount = 0;
  let skippedEmptyCount = 0;
  let trilingualRowCoverage = 0;
  let bilingualRowCoverage = 0;
  let placeholderRowCount = 0;
  let newlineRowCount = 0;
  let pipeRowCount = 0;
  let quoteRowCount = 0;

  const taskMap = new Map<string, WebAiDedupTask>();

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row) continue;

    // 有效源文判定忽略纯空白，但唯一键必须保留 row.entry 原始空白
    if (row.entry.trim() === "") {
      skippedEmptyCount += 1;
      continue;
    }

    validSourceCount += 1;
    const existingEn = row.en.trim();
    const kind: WebAiBatchKind = existingEn !== "" ? "bilingual" : "trilingual";
    if (kind === "trilingual") {
      trilingualRowCoverage += 1;
    } else {
      bilingualRowCoverage += 1;
    }

    const placeholders = extractPlaceholders(row.entry);
    const hasPlaceholder = placeholders.length > 0;
    const hasNewline = row.entry.includes("\n") || row.entry.includes("\r");
    const hasPipe = row.entry.includes("|");
    const hasQuote = row.entry.includes('"');
    const hasSpecialChars =
      hasPipe || hasQuote || row.entry.includes("<") || row.entry.includes(">");

    if (hasPlaceholder) placeholderRowCount += 1;
    if (hasNewline) newlineRowCount += 1;
    if (hasPipe) pipeRowCount += 1;
    if (hasQuote) quoteRowCount += 1;

    const taskKey = buildTaskKey(row.entry, row.comment, existingEn);
    const existing = taskMap.get(taskKey);
    if (existing) {
      existing.sourceRowIndices.push(i);
      existing.sourceIds.push(row.id);
      existing.riskScore = computeRiskScore(
        existing.hasNewline,
        placeholders.length,
        existing.entry,
        existing.sourceRowIndices.length
      );
      continue;
    }

    taskMap.set(taskKey, {
      taskKey,
      entry: row.entry,
      comment: row.comment.trim(),
      existingEn,
      kind,
      sourceRowIndices: [i],
      sourceIds: [row.id],
      hasPlaceholder,
      hasNewline,
      hasSpecialChars,
      riskScore: computeRiskScore(hasNewline, placeholders.length, row.entry, 1),
    });
  }

  const tasks = [...taskMap.values()];
  let trilingualCount = 0;
  let bilingualCount = 0;
  for (const task of tasks) {
    if (task.kind === "trilingual") {
      trilingualCount += 1;
    } else {
      bilingualCount += 1;
    }
  }

  const uniqueTaskCount = tasks.length;
  const deduplicatedSavedCount = validSourceCount - uniqueTaskCount;
  const dedupSavedRate = validSourceCount === 0 ? 0 : deduplicatedSavedCount / validSourceCount;

  return {
    stats: {
      totalRows: rows.length,
      validSourceCount,
      skippedEmptyCount,
      uniqueTaskCount,
      deduplicatedSavedCount,
      dedupSavedRate,
      trilingualCount,
      trilingualRowCoverage,
      bilingualCount,
      bilingualRowCoverage,
      placeholderRowCount,
      newlineRowCount,
      pipeRowCount,
      quoteRowCount,
    },
    tasks,
  };
}

function sortTasksByRiskStable(tasks: readonly WebAiDedupTask[]): WebAiDedupTask[] {
  return tasks
    .map((task, originIndex) => ({ task, originIndex }))
    .sort((a, b) => {
      if (b.task.riskScore !== a.task.riskScore) {
        return b.task.riskScore - a.task.riskScore;
      }
      return a.originIndex - b.originIndex;
    })
    .map((item) => item.task);
}

function sliceGroupIntoBatches(
  groupTasks: readonly WebAiDedupTask[],
  kind: WebAiBatchKind,
  mode: WebAiBatchMode,
  batchSize: 30 | 50,
  startBatchNumber: number
): WebAiBatchSlice[] {
  const batches: WebAiBatchSlice[] = [];
  for (let offset = 0; offset < groupTasks.length; offset += batchSize) {
    const chunk = groupTasks.slice(offset, offset + batchSize);
    const batchNumber = startBatchNumber + batches.length;
    let sourceRowCoverage = 0;
    let highRiskCount = 0;
    for (const task of chunk) {
      sourceRowCoverage += task.sourceRowIndices.length;
      if (task.hasPlaceholder || task.hasNewline || task.hasSpecialChars) {
        highRiskCount += 1;
      }
    }
    batches.push({
      batchId: `${mode}-${kind}-b${String(batchNumber).padStart(3, "0")}`,
      batchNumber,
      kind,
      mode,
      tasks: chunk,
      sourceRowCoverage,
      highRiskCount,
    });
  }
  return batches;
}

/** 按模式与批大小切分批次；edge_cases_first 严格先切三语再切双语，绝不混装。 */
export function buildWebAiBatches(
  tasks: readonly WebAiDedupTask[],
  mode: WebAiBatchMode,
  batchSize: 30 | 50
): WebAiBatchSlice[] {
  const trilingual = sortTasksByRiskStable(tasks.filter((task) => task.kind === "trilingual"));
  const bilingual = sortTasksByRiskStable(tasks.filter((task) => task.kind === "bilingual"));

  if (mode === "all_trilingual") {
    return sliceGroupIntoBatches(trilingual, "trilingual", mode, batchSize, 1);
  }
  if (mode === "ru_es_only") {
    return sliceGroupIntoBatches(bilingual, "bilingual", mode, batchSize, 1);
  }

  const triBatches = sliceGroupIntoBatches(trilingual, "trilingual", mode, batchSize, 1);
  const biBatches = sliceGroupIntoBatches(
    bilingual,
    "bilingual",
    mode,
    batchSize,
    triBatches.length + 1
  );
  return [...triBatches, ...biBatches];
}

/** 提取当前批次任务命中的术语子集。 */
export function matchGlossaryTerms(
  tasks: readonly WebAiDedupTask[],
  glossary: readonly WebAiGlossaryTerm[] = DEFAULT_WEB_AI_GLOSSARY
): WebAiGlossaryTerm[] {
  const matched: WebAiGlossaryTerm[] = [];
  const seen = new Set<string>();
  for (const term of glossary) {
    if (seen.has(term.zh)) continue;
    if (tasks.some((task) => task.entry.includes(term.zh))) {
      seen.add(term.zh);
      matched.push(term);
    }
  }
  return matched;
}

/** 生成紧凑数组 JSONL 批次提示词（含防元宝双转义 \\n 与 6 条强制规则）。 */
export function buildBatchPrompt(
  slice: WebAiBatchSlice,
  glossary: readonly WebAiGlossaryTerm[] = DEFAULT_WEB_AI_GLOSSARY
): string {
  const count = slice.tasks.length;
  const matched = matchGlossaryTerms(slice.tasks, glossary);
  const isTrilingual = slice.kind === "trilingual";

  const targetDesc = isTrilingual ? "英文(en)、俄文(ru)、西文(es)" : "俄文(ru)、西文(es)";
  const inputFormat = isTrilingual ? "[序号, 原文]" : "[序号, 原文, 已有en]";
  const outputFormat = isTrilingual ? '[序号, "en", "ru", "es"]' : '[序号, "ru", "es"]';

  const glossaryLines =
    matched.length > 0
      ? matched.map((term) =>
          isTrilingual
            ? `- ${term.zh} => en: ${term.en} | ru: ${term.ru} | es: ${term.es}`
            : `- ${term.zh} => ru: ${term.ru} | es: ${term.es}`
        )
      : ["- （本批未命中固定术语，请按通用工业软件行业标准翻译）"];

  const itemLines = slice.tasks.map((task, idx) =>
    isTrilingual
      ? JSON.stringify([idx + 1, task.entry])
      : JSON.stringify([idx + 1, task.entry, task.existingEn])
  );

  return [
    `你是工业软件本地化翻译专家。请将下方待翻列表中的全部 ${count} 条词条翻译为：${targetDesc}。`,
    "",
    "【强制输出规则（违反任意一条将被程序拒收）】",
    "1. 只输出一个 ```jsonl 代码块，块外不要有任何解释、寒暄或总结。",
    `2. 代码块内严格输出 ${count} 行，每行一个合法 JSON 数组：${outputFormat}，序号必须 1~${count} 完整连续，禁止省略、合并或跳过。`,
    "3. 严禁修改、删除或翻译占位符（如 %1、%2、%L1、<%1>、%s、%d、%f、{0}、{{name}} 等），数量与编号必须与原文完全一致。",
    "4. 原文 JSON 字符串中的换行符 \\n 必须在译文对应位置只写单个 \\n；严禁双转义写成 \\\\n，禁止把单条词条拆成多行。",
    isTrilingual
      ? "5. 非中文译文（en/ru/es）严禁残留任何中文汉字；若原文已是英文或命令符号，en 列直接保留原文并补全 ru、es。"
      : "5. 非中文译文（ru/es）严禁残留任何中文汉字；请结合原文与已有英文译文保证术语和语义准确一致。",
    "6. 必须优先遵循下方术语表；未命中术语表的词条按通用工业软件行业标准翻译。",
    "",
    "【本批命中术语表】",
    ...glossaryLines,
    "",
    `【待翻词条（共 ${count} 条，格式：${inputFormat}）】`,
    ...itemLines,
  ].join("\n");
}

interface ExtractedPayload {
  lines: { lineNumber: number; text: string }[];
  fromFence: boolean;
}

/** 优先提取 ```jsonl / ```json / ``` 围栏代码块，无围栏则容错扫描以 [ 开头的行。 */
function extractJsonlLines(rawText: string): ExtractedPayload {
  const regex = new RegExp(FENCED_BLOCK_REGEX.source, "g");
  const blocks: { lang: string; content: string; startLine: number }[] = [];

  for (let match = regex.exec(rawText); match !== null; match = regex.exec(rawText)) {
    const lang = (match[1] ?? "").trim().toLowerCase();
    const content = match[2] ?? "";
    const prefix = rawText.slice(0, match.index);
    const startLine = prefix.split(/\r?\n/).length + 1;
    blocks.push({ lang, content, startLine });
  }

  const pickBlock =
    blocks.find((b) => (b.lang === "jsonl" || b.lang === "json") && b.content.includes("[")) ??
    blocks.find((b) => b.content.includes("[")) ??
    blocks[0];

  if (pickBlock) {
    const rawLines = pickBlock.content.split(/\r?\n/);
    const lines: { lineNumber: number; text: string }[] = [];
    for (let i = 0; i < rawLines.length; i += 1) {
      const text = (rawLines[i] ?? "").trim();
      if (text === "") continue;
      lines.push({ lineNumber: pickBlock.startLine + i, text });
    }
    return { lines, fromFence: true };
  }

  const rawLines = rawText.split(/\r?\n/);
  const lines: { lineNumber: number; text: string }[] = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const text = (rawLines[i] ?? "").trim();
    if (text.startsWith("[")) {
      lines.push({ lineNumber: i + 1, text });
    }
  }
  return { lines, fromFence: false };
}

/** 将元宝等平台双转义的字面量 \\n / \\r 还原为真实换行符。 */
function fixDoubleEscapedNewlines(value: string): { text: string; fixed: boolean } {
  if (!value.includes("\\r") && !value.includes("\\n")) {
    return { text: value, fixed: false };
  }
  const replaced = value
    .replace(/\\r\\n/g, "\r\n")
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r");
  return { text: replaced, fixed: replaced !== value };
}

/** 计算占位符多重集差异，顺序无关、频次敏感。 */
function diffPlaceholderMultiset(
  expected: readonly string[],
  actual: readonly string[]
): { missing: string[]; extra: string[] } {
  const counts = new Map<string, number>();
  for (const token of expected) {
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  const extra: string[] = [];
  for (const token of actual) {
    const left = counts.get(token) ?? 0;
    if (left > 0) {
      counts.set(token, left - 1);
    } else {
      extra.push(token);
    }
  }
  const missing: string[] = [];
  for (const [token, left] of counts.entries()) {
    for (let i = 0; i < left; i += 1) {
      missing.push(token);
    }
  }
  return { missing, extra };
}

function tryParseJsonArray(
  line: string
): { ok: true; value: unknown[] } | { ok: false; error: string } {
  const tryParse = (candidate: string): unknown => JSON.parse(candidate);
  try {
    const parsed = tryParse(line);
    if (!Array.isArray(parsed)) {
      return { ok: false, error: "行内容不是 JSON 数组" };
    }
    return { ok: true, value: parsed };
  } catch (err) {
    // 兼容 AI 习惯在 JSONL 行尾误加逗号的情况
    if (line.endsWith(",")) {
      try {
        const parsed = tryParse(line.slice(0, -1).trim());
        if (!Array.isArray(parsed)) {
          return { ok: false, error: "行内容不是 JSON 数组" };
        }
        return { ok: true, value: parsed };
      } catch {
        // 忽略回退解析错误，返回原始报错信息
      }
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : "JSON 解析失败",
    };
  }
}

function collectGlossaryWarnings(
  task: WebAiDedupTask,
  parsed: WebAiParsedRow,
  kind: WebAiBatchKind,
  glossary: readonly WebAiGlossaryTerm[]
): string[] {
  const warnings: string[] = [];
  for (const term of glossary) {
    if (!task.entry.includes(term.zh)) continue;
    if (kind === "trilingual" && !parsed.en.toLowerCase().includes(term.en.toLowerCase())) {
      warnings.push(`术语「${term.zh}」建议 en 包含 "${term.en}"`);
    }
    if (!parsed.ru.toLowerCase().includes(term.ru.toLowerCase())) {
      warnings.push(`术语「${term.zh}」建议 ru 包含 "${term.ru}"`);
    }
    if (!parsed.es.toLowerCase().includes(term.es.toLowerCase())) {
      warnings.push(`术语「${term.zh}」建议 es 包含 "${term.es}"`);
    }
  }
  return warnings;
}

/** 解析并校验网页 AI 返回文本：支持围栏提取、抗截断逐行解析、元宝 \\n 还原、5 项硬校验与补漏包生成。 */
export function parseAndValidateWebAiResponse(
  rawText: string,
  slice: WebAiBatchSlice,
  glossary: readonly WebAiGlossaryTerm[] = DEFAULT_WEB_AI_GLOSSARY
): WebAiParseValidationResult {
  const expectedCount = slice.tasks.length;
  const expectedCols = slice.kind === "trilingual" ? 4 : 3;
  const extracted = extractJsonlLines(rawText);

  const parseErrorLines: { lineNumber: number; raw: string; error: string }[] = [];
  const firstByIndex = new Map<number, { value: unknown[]; lineNumber: number; raw: string }>();
  const duplicateIndices = new Set<number>();

  let parsedLineCount = 0;

  for (const item of extracted.lines) {
    if (extracted.fromFence && !item.text.startsWith("[")) {
      parseErrorLines.push({
        lineNumber: item.lineNumber,
        raw: item.text,
        error: "非 JSON 数组行",
      });
      continue;
    }

    const res = tryParseJsonArray(item.text);
    if (!res.ok) {
      parseErrorLines.push({
        lineNumber: item.lineNumber,
        raw: item.text,
        error: res.error,
      });
      continue;
    }

    const rawIndex = res.value[0];
    if (typeof rawIndex !== "number" || !Number.isInteger(rawIndex)) {
      parseErrorLines.push({
        lineNumber: item.lineNumber,
        raw: item.text,
        error: "首列序号必须是整数",
      });
      continue;
    }

    parsedLineCount += 1;

    if (rawIndex < 1 || rawIndex > expectedCount) {
      parseErrorLines.push({
        lineNumber: item.lineNumber,
        raw: item.text,
        error: `序号 ${rawIndex} 超出期望范围 1~${expectedCount}`,
      });
      continue;
    }

    if (firstByIndex.has(rawIndex)) {
      duplicateIndices.add(rawIndex);
      continue;
    }

    firstByIndex.set(rawIndex, {
      value: res.value,
      lineNumber: item.lineNumber,
      raw: item.text,
    });
  }

  const rows: WebAiRowValidation[] = [];
  const autoFixedIndices: number[] = [];
  const retryEntries: { originalIndex: number; task: WebAiDedupTask; reason: string }[] = [];

  let passedCount = 0;
  let failedCount = 0;
  let missingCount = 0;

  for (let idx = 1; idx <= expectedCount; idx += 1) {
    const task = slice.tasks[idx - 1];
    if (!task) continue;

    const entryRecord = firstByIndex.get(idx);
    if (!entryRecord) {
      missingCount += 1;
      rows.push({
        index: idx,
        task,
        status: "missing",
        issues: [{ code: "missing_row", message: `缺失序号 ${idx} 的译文行` }],
        glossaryWarnings: [],
      });
      retryEntries.push({ originalIndex: idx, task, reason: "missing_row" });
      continue;
    }

    const arr = entryRecord.value;
    const issues: { code: WebAiRowIssueCode; message: string }[] = [];

    if (duplicateIndices.has(idx)) {
      issues.push({
        code: "duplicate_index",
        message: `序号 ${idx} 重复出现，已按首次结果校验但需人工去重`,
      });
    }

    if (arr.length !== expectedCols) {
      issues.push({
        code: "wrong_column_count",
        message: `列数错误：期望 ${expectedCols} 列，实际 ${arr.length} 列`,
      });
    }

    const readStringCell = (cellIndex: number, label: string): string => {
      const cell = arr[cellIndex];
      if (typeof cell !== "string") {
        if (arr.length === expectedCols) {
          issues.push({
            code: "parse_error",
            message: `${label} 列必须为字符串`,
          });
        }
        return "";
      }
      return cell;
    };

    let rawEn: string;
    let rawRu: string;
    let rawEs: string;
    if (slice.kind === "trilingual") {
      rawEn = readStringCell(1, "en");
      rawRu = readStringCell(2, "ru");
      rawEs = readStringCell(3, "es");
    } else {
      rawEn = task.existingEn;
      rawRu = readStringCell(1, "ru");
      rawEs = readStringCell(2, "es");
    }

    const fixedEn =
      slice.kind === "trilingual" ? fixDoubleEscapedNewlines(rawEn) : { text: rawEn, fixed: false };
    const fixedRu = fixDoubleEscapedNewlines(rawRu);
    const fixedEs = fixDoubleEscapedNewlines(rawEs);
    const autoFixedNewline = fixedEn.fixed || fixedRu.fixed || fixedEs.fixed;

    if (autoFixedNewline) {
      autoFixedIndices.push(idx);
    }

    const parsed: WebAiParsedRow = {
      index: idx,
      en: fixedEn.text,
      ru: fixedRu.text,
      es: fixedEs.text,
      autoFixedNewline,
    };

    // 非空译文校验
    const langPairs: { label: "en" | "ru" | "es"; value: string }[] =
      slice.kind === "trilingual"
        ? [
            { label: "en", value: parsed.en },
            { label: "ru", value: parsed.ru },
            { label: "es", value: parsed.es },
          ]
        : [
            { label: "ru", value: parsed.ru },
            { label: "es", value: parsed.es },
          ];

    for (const pair of langPairs) {
      if (pair.value.trim() === "") {
        issues.push({
          code: "empty_translation",
          message: `${pair.label} 译文为空`,
        });
      }
    }

    // 占位符多重集比对：优先以源文 entry 为基准，双语模式下若 entry 无占位符则回退 existingEn
    const entryPlaceholders = extractPlaceholders(task.entry);
    const basePlaceholders =
      slice.kind === "bilingual" && entryPlaceholders.length === 0
        ? extractPlaceholders(task.existingEn)
        : entryPlaceholders;

    for (const pair of langPairs) {
      const actualPlaceholders = extractPlaceholders(pair.value);
      const diff = diffPlaceholderMultiset(basePlaceholders, actualPlaceholders);
      if (diff.missing.length > 0 || diff.extra.length > 0) {
        const parts: string[] = [];
        if (diff.missing.length > 0) parts.push(`缺失 ${diff.missing.join(", ")}`);
        if (diff.extra.length > 0) parts.push(`多余 ${diff.extra.join(", ")}`);
        issues.push({
          code: "placeholder_mismatch",
          message: `${pair.label} 占位符不一致：${parts.join("；")}`,
        });
      }
    }

    // 非中文译文汉字残留检查（双语同时兜底检查已有 en 防止异常脏数据）
    const cjkCheckPairs: { label: "en" | "ru" | "es"; value: string }[] = [
      { label: "en", value: parsed.en },
      { label: "ru", value: parsed.ru },
      { label: "es", value: parsed.es },
    ];
    for (const pair of cjkCheckPairs) {
      if (hasChineseChars(pair.value)) {
        issues.push({
          code: "chinese_leak",
          message: `${pair.label} 译文残留中文汉字`,
        });
      }
    }

    const glossaryWarnings = collectGlossaryWarnings(task, parsed, slice.kind, glossary);

    if (issues.length > 0) {
      failedCount += 1;
      rows.push({
        index: idx,
        task,
        status: "failed",
        parsed,
        issues,
        glossaryWarnings,
      });
      retryEntries.push({
        originalIndex: idx,
        task,
        reason: [...new Set(issues.map((item) => item.code))].join("+"),
      });
    } else {
      passedCount += 1;
      rows.push({
        index: idx,
        task,
        status: "passed",
        parsed,
        issues: [],
        glossaryWarnings,
      });
    }
  }

  let retryPrompt: string | null = null;
  if (retryEntries.length > 0) {
    const retrySlice: WebAiBatchSlice = {
      batchId: `${slice.batchId}-retry`,
      batchNumber: slice.batchNumber,
      kind: slice.kind,
      mode: slice.mode,
      tasks: retryEntries.map((item) => item.task),
      sourceRowCoverage: retryEntries.reduce(
        (sum, item) => sum + item.task.sourceRowIndices.length,
        0
      ),
      highRiskCount: retryEntries.filter(
        (item) => item.task.hasPlaceholder || item.task.hasNewline || item.task.hasSpecialChars
      ).length,
    };
    const mappingLines = retryEntries.map(
      (item, i) => `- 补漏 #${i + 1}（原批次 #${item.originalIndex}，原因：${item.reason}）`
    );
    retryPrompt = [
      `【补漏重翻包】上一轮共有 ${retryEntries.length} 条缺失或校验失败，请仅重翻以下词条并严格遵守 JSONL 格式。`,
      ...mappingLines,
      "",
      buildBatchPrompt(retrySlice, glossary),
    ].join("\n");
  }

  const isAllPassed =
    expectedCount > 0 &&
    passedCount === expectedCount &&
    failedCount === 0 &&
    missingCount === 0 &&
    parseErrorLines.length === 0;

  return {
    expectedCount,
    parsedLineCount,
    passedCount,
    failedCount,
    missingCount,
    parseErrorLines,
    autoFixedNewlineCount: autoFixedIndices.length,
    autoFixedIndices,
    rows,
    isAllPassed,
    retryPrompt,
    retryTaskCount: retryEntries.length,
  };
}

function escapeCsvCell(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n") || value.includes("\r")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

const FAN_OUT_CSV_HEADER = [
  "id",
  "词条",
  "comment",
  "tag",
  "词条来源",
  "辞典名称",
  "英文翻译",
  "俄文翻译",
  "西文翻译",
];

/** 将已保存批次译文按唯一键扇出覆盖全部重复源行，并生成带 UTF-8 BOM 的 CSV。 */
export function fanOutExportCsv(
  rows: readonly JiFanRawRow[],
  savedBatches: Record<string, WebAiSavedBatchResult>
): { csv: string; filledRowCount: number; totalRows: number } {
  const translationMap = new Map<string, { en: string; ru: string; es: string }>();
  const orderedBatches = Object.values(savedBatches).sort((a, b) =>
    a.savedAt.localeCompare(b.savedAt)
  );
  for (const batch of orderedBatches) {
    for (const [taskKey, tr] of Object.entries(batch.translationsByTaskKey)) {
      translationMap.set(taskKey, tr);
    }
  }

  let filledRowCount = 0;
  const csvLines: string[] = [FAN_OUT_CSV_HEADER.map(escapeCsvCell).join(",")];

  for (const row of rows) {
    let en = row.en;
    let ru = row.ru;
    let es = row.es;

    if (row.entry.trim() !== "") {
      const taskKey = buildTaskKey(row.entry, row.comment, row.en);
      const matched = translationMap.get(taskKey);
      if (matched) {
        en = matched.en !== "" ? matched.en : row.en;
        ru = matched.ru !== "" ? matched.ru : row.ru;
        es = matched.es !== "" ? matched.es : row.es;
        filledRowCount += 1;
      }
    }

    csvLines.push(
      [row.id, row.entry, row.comment, row.tag, row.source, row.dict, en, ru, es]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  return {
    csv: `\uFEFF${csvLines.join("\r\n")}`,
    filledRowCount,
    totalRows: rows.length,
  };
}
