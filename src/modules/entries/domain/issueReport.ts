import { ISSUE_RULE_LABELS, mergeIssueItems } from "./issueItems";
import type { EntryIssueItem, EntryIssueRuleId, EntryLanguageCode } from "./types";

/** CI 报告「词条明细」中的一行（对象或带表头的数组行）。 */
export type EntryIssueReportRow = Record<string, unknown>;

export interface ParseEntryIssueReportOptions {
  /** 数组行缺少表头行时，显式传入表头。 */
  headers?: readonly string[];
}

const HEADER_HINTS = new Set([
  "词条",
  "唯一性id",
  "不合格语言",
  "缺项语言",
  "待消歧语言",
  "规则",
  "问题原因",
]);

const LANGUAGE_ALIASES: Readonly<Record<string, EntryLanguageCode>> = {
  英文: "english",
  英语: "english",
  english: "english",
  en: "english",
  en_us: "english",
  "en-us": "english",
  俄文: "russian",
  俄语: "russian",
  russian: "russian",
  ru: "russian",
  ru_ru: "russian",
  "ru-ru": "russian",
  西文: "spanish",
  西班牙文: "spanish",
  西班牙语: "spanish",
  spanish: "spanish",
  es: "spanish",
  es_es: "spanish",
  "es-es": "spanish",
  法文: "french",
  法语: "french",
  french: "french",
  fr: "french",
  fr_fr: "french",
  "fr-fr": "french",
  中文: "chinese",
  汉语: "chinese",
  chinese: "chinese",
  zh: "chinese",
  zh_cn: "chinese",
  "zh-cn": "chinese",
};

const RULE_ALIASES: Readonly<Record<string, EntryIssueRuleId>> = {
  全部缺译: "missing_translation",
  部分缺译: "missing_translation",
  缺少翻译: "missing_translation",
  缺译: "missing_translation",
  all_missing_translation: "missing_translation",
  partial_missing_translation: "missing_translation",
  missing_translation: "missing_translation",
  译文纯度: "language_purity",
  翻译纯度: "language_purity",
  language_purity: "language_purity",
  占位符一致性: "placeholder_consistency",
  placeholder_consistency: "placeholder_consistency",
  显示异常字符: "display_anomalies",
  异常字符: "display_anomalies",
  display_anomalies: "display_anomalies",
  连续普通空格: "consecutive_spaces",
  连续空格: "consecutive_spaces",
  consecutive_spaces: "consecutive_spaces",
  词条唯一性: "entry_uniqueness",
  entry_uniqueness: "entry_uniqueness",
  实体消歧: "entity_disambiguation",
  entity_disambiguation: "entity_disambiguation",
};

const RULE_ALIAS_KEYS = Object.keys(RULE_ALIASES).sort((left, right) => right.length - left.length);

const DEFAULT_REASONS: Readonly<Record<EntryIssueRuleId, string>> = {
  missing_translation: "必需语言译文缺失或聚合文本为空。",
  language_purity: "混写了其他语言。",
  placeholder_consistency: "占位符不一致。",
  display_anomalies: "包含异常字符。",
  consecutive_spaces: "包含多个连续空格。",
  entry_uniqueness: "同一文件同语言内词条身份重复出现。",
  entity_disambiguation: "相同 source、comment 的重复词条存在不同译文。",
};

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(cellText).filter(Boolean).join("\n");
  return String(value);
}

function parseLanguages(value: unknown): EntryLanguageCode[] {
  const text = cellText(value).trim();
  if (!text) return [];
  const tokens = text
    .split(/[、,，;；\r\n\t ]+/)
    .map((token) => token.trim())
    .filter(Boolean);
  const languages: EntryLanguageCode[] = [];
  for (const token of tokens) {
    const normalized = token.toLowerCase();
    const mapped = LANGUAGE_ALIASES[token] ?? LANGUAGE_ALIASES[normalized];
    if (mapped && !languages.includes(mapped)) languages.push(mapped);
  }
  return languages;
}

function stripRuleNumbering(line: string): { number?: number; text: string } {
  const match = line.match(/^\s*(\d+)\s*[.、)]\s*(.*)$/);
  if (!match) return { text: line.trim() };
  return { number: Number(match[1]), text: (match[2] ?? "").trim() };
}

function resolveRuleId(text: string): EntryIssueRuleId | null {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return null;
  const direct = RULE_ALIASES[text.trim()] ?? RULE_ALIASES[normalized];
  if (direct) return direct;
  for (const alias of RULE_ALIAS_KEYS) {
    if (normalized.includes(alias.toLowerCase())) return RULE_ALIASES[alias] ?? null;
  }
  return null;
}

interface ParsedRuleLine {
  ruleId: EntryIssueRuleId;
  number?: number;
}

function parseRuleLines(value: unknown): ParsedRuleLine[] {
  const lines = cellText(value)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const result: ParsedRuleLine[] = [];
  for (const line of lines) {
    const { number, text } = stripRuleNumbering(line);
    const ruleId = resolveRuleId(text);
    if (!ruleId) continue;
    result.push({ ruleId, number });
  }
  return result;
}

interface ReasonBlock {
  number?: number;
  text: string;
}

function parseReasonBlocks(value: unknown): ReasonBlock[] {
  const lines = cellText(value).split(/\r?\n/);
  const blocks: ReasonBlock[] = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^\s*(\d+)\s*[.、)]\s*(.*)$/);
    if (match) {
      blocks.push({ number: Number(match[1]), text: (match[2] ?? "").trim() });
    } else if (blocks.length > 0) {
      const last = blocks[blocks.length - 1];
      if (last) last.text = last.text ? `${last.text}\n${line}` : line;
    } else {
      blocks.push({ text: line });
    }
  }
  return blocks;
}

function reasonForRule(
  rule: ParsedRuleLine,
  index: number,
  blocks: readonly ReasonBlock[]
): string {
  if (rule.number !== undefined) {
    const matched = blocks.find((block) => block.number === rule.number);
    if (matched) return matched.text.trim();
  }
  return blocks[index]?.text.trim() ?? "";
}

function toRecordRows(
  rows: readonly (readonly unknown[] | Record<string, unknown>)[],
  options?: ParseEntryIssueReportOptions
): Record<string, unknown>[] {
  if (rows.length === 0) return [];
  const first = rows[0];
  if (!first) return [];
  if (Array.isArray(first)) {
    let headers: readonly string[] | undefined = options?.headers
      ? [...options.headers]
      : undefined;
    let startIndex = 0;
    const firstTexts = first.map((cell) => cellText(cell).trim());
    if (!headers) {
      if (firstTexts.some((cell) => HEADER_HINTS.has(cell))) {
        headers = firstTexts;
        startIndex = 1;
      }
    } else if (
      firstTexts.length === headers.length &&
      firstTexts.every((cell, index) => cell === headers?.[index]?.trim())
    ) {
      startIndex = 1;
    }
    if (!headers) return [];
    const result: Record<string, unknown>[] = [];
    for (let index = startIndex; index < rows.length; index += 1) {
      const row = rows[index];
      if (!Array.isArray(row)) continue;
      const record: Record<string, unknown> = {};
      headers.forEach((header, columnIndex) => {
        record[header.trim()] = row[columnIndex];
      });
      result.push(record);
    }
    return result;
  }
  return rows.filter((row): row is Record<string, unknown> => !Array.isArray(row));
}

function addItem(map: Map<string, EntryIssueItem[]>, key: string, item: EntryIssueItem): void {
  const list = map.get(key);
  if (list) list.push(item);
  else map.set(key, [item]);
}

/**
 * 解析 CI 报告行并聚合为 `entryKey -> EntryIssueItem[]`。
 * - 支持对象行与带表头的数组行；
 * - 识别 `唯一性id`/`词条`、`不合格语言`/`缺项语言`/`待消歧语言`、`规则`、`问题原因`；
 * - `唯一性id` 为纯数字（CI 的 occurrence）时回退用 `词条` 作为键；
 * - 缺译报表 / 实体消歧报表无 `规则` 列时按列名推断规则。
 */
export function parseEntryIssueReportRows(
  rows: readonly (readonly unknown[] | Record<string, unknown>)[],
  options?: ParseEntryIssueReportOptions
): Map<string, EntryIssueItem[]> {
  const records = toRecordRows(rows, options);
  const collected = new Map<string, EntryIssueItem[]>();

  for (const record of records) {
    const rawId = cellText(record["唯一性id"] ?? record["entryId"] ?? record["词条id"]).trim();
    const entryText = cellText(record["词条"] ?? record["entry"]).trim();
    const key = rawId && !/^\d+$/.test(rawId) ? rawId : entryText;
    if (!key) continue;

    const failedLanguages = parseLanguages(
      record["不合格语言"] ?? record["languages"] ?? record["languageCodes"]
    );
    const missingLanguages = parseLanguages(record["缺项语言"]);
    const entityLanguages = parseLanguages(record["待消歧语言"]);
    const languages =
      failedLanguages.length > 0
        ? failedLanguages
        : missingLanguages.length > 0
          ? missingLanguages
          : entityLanguages;
    if (languages.length === 0) continue;

    const reasonCell = record["问题原因"] ?? record["reason"];
    const reasonBlocks = parseReasonBlocks(reasonCell);
    const ruleCell = record["规则"] ?? record["rule"] ?? record["ruleId"];
    const ruleLines = parseRuleLines(ruleCell);

    if (ruleLines.length > 0) {
      ruleLines.forEach((rule, index) => {
        const reason = reasonForRule(rule, index, reasonBlocks) || DEFAULT_REASONS[rule.ruleId];
        addItem(collected, key, {
          ruleId: rule.ruleId,
          ruleLabel: ISSUE_RULE_LABELS[rule.ruleId],
          languages,
          reason,
        });
      });
      continue;
    }

    if (entityLanguages.length > 0) {
      addItem(collected, key, {
        ruleId: "entity_disambiguation",
        ruleLabel: ISSUE_RULE_LABELS.entity_disambiguation,
        languages: entityLanguages,
        reason: reasonBlocks[0]?.text.trim() || DEFAULT_REASONS.entity_disambiguation,
      });
      continue;
    }

    if (missingLanguages.length > 0) {
      addItem(collected, key, {
        ruleId: "missing_translation",
        ruleLabel: ISSUE_RULE_LABELS.missing_translation,
        languages: missingLanguages,
        reason: reasonBlocks[0]?.text.trim() || DEFAULT_REASONS.missing_translation,
      });
      continue;
    }

    const typeText = cellText(record["类型"] ?? record["type"]);
    if (typeText.includes("缺译")) {
      addItem(collected, key, {
        ruleId: "missing_translation",
        ruleLabel: ISSUE_RULE_LABELS.missing_translation,
        languages,
        reason: reasonBlocks[0]?.text.trim() || DEFAULT_REASONS.missing_translation,
      });
    }
  }

  const result = new Map<string, EntryIssueItem[]>();
  for (const [key, items] of collected) {
    result.set(key, mergeIssueItems(items));
  }
  return result;
}
