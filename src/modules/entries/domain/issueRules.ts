import { ENTRY_LANGUAGES } from "./constants";
import { ISSUE_RULE_LABELS, mergeIssueItems } from "./issueItems";
import type { EntryIssueItem, EntryLanguageCode, EntryRecord } from "./types";

/** 问题项检查固定覆盖词条管理当前 5 个语种（含法文），不读取产品语种配置。 */
export const ISSUE_CHECK_LANGUAGES: readonly EntryLanguageCode[] = [
  "english",
  "russian",
  "spanish",
  "french",
  "chinese",
];

const LANGUAGE_LABEL = new Map<EntryLanguageCode, string>(
  ENTRY_LANGUAGES.map((language) => [language.code, language.label])
);

export function issueLanguageLabel(language: EntryLanguageCode): string {
  return LANGUAGE_LABEL.get(language) ?? language;
}

/** 与 CI `has_visible_content` 一致：忽略空白与 Unicode 类别 Cc/Cf/Z。 */
export function hasVisibleContent(text: string): boolean {
  if (!text) return false;
  for (const character of text) {
    if (/\s/u.test(character)) continue;
    if (/[\p{Cc}\p{Cf}\p{Z}]/u.test(character)) continue;
    return true;
  }
  return false;
}

type PurityScript = "Latin" | "Cyrillic" | "Han" | "Common" | "Inherited";

const PURITY_SCRIPT_PATTERNS: Record<PurityScript, RegExp> = {
  Latin: /^\p{Script=Latin}$/u,
  Cyrillic: /^\p{Script=Cyrillic}$/u,
  Han: /^\p{Script=Han}$/u,
  Common: /^\p{Script=Common}$/u,
  Inherited: /^\p{Script=Inherited}$/u,
};

/** 固定 Unicode Script 白名单：英/西/法 Latin+Common，俄 Cyrillic+Common，中 Han+Common。 */
const PURITY_ALLOWED_SCRIPTS: Readonly<Record<EntryLanguageCode, readonly PurityScript[]>> = {
  english: ["Latin", "Common"],
  spanish: ["Latin", "Common"],
  french: ["Latin", "Common"],
  russian: ["Cyrillic", "Common"],
  chinese: ["Han", "Common"],
};

function pythonCharRepr(character: string): string {
  if (character === "'") return `"'"`;
  if (character === "\\") return "'\\\\'";
  return `'${character}'`;
}

function unicodeCodePoint(character: string): string {
  const codePoint = character.codePointAt(0) ?? 0;
  return `U+${codePoint.toString(16).toUpperCase().padStart(4, "0")}`;
}

/** 复刻 CI `_purity_violations`：Inherited 字符继承前一字符的允许状态。 */
export function findPurityViolations(
  text: string,
  allowedScripts: readonly PurityScript[]
): string[] {
  const allowedPatterns = allowedScripts.map((script) => PURITY_SCRIPT_PATTERNS[script]);
  const inheritedPattern = PURITY_SCRIPT_PATTERNS.Inherited;
  let previousAllowed = true;
  const violations: string[] = [];
  for (const character of text) {
    if (inheritedPattern.test(character)) {
      if (!previousAllowed) violations.push(character);
      continue;
    }
    const allowed = allowedPatterns.some((pattern) => pattern.test(character));
    if (!allowed) violations.push(character);
    previousAllowed = allowed;
  }
  return violations;
}

interface PlaceholderTokenPattern {
  type: string;
  pattern: RegExp;
}

const PLACEHOLDER_TOKEN_PATTERNS: readonly PlaceholderTokenPattern[] = [
  { type: "qt_numerus", pattern: /%n/g },
  { type: "qt_positional", pattern: /%[1-9][0-9]*/g },
  { type: "brace_empty", pattern: /\{\}/g },
];

const TOKEN_TYPE_ORDER: readonly string[] = ["qt_numerus", "qt_positional", "brace_empty"];

type TokenCounts = Map<string, { type: string; value: string; count: number }>;

function countPlaceholderTokens(text: string): TokenCounts {
  const counts: TokenCounts = new Map();
  for (const token of PLACEHOLDER_TOKEN_PATTERNS) {
    const regex = new RegExp(token.pattern.source, "g");
    for (const match of text.matchAll(regex)) {
      const value = match[0];
      const key = `${token.type}\u0000${value}`;
      const existing = counts.get(key);
      if (existing) existing.count += 1;
      else counts.set(key, { type: token.type, value, count: 1 });
    }
  }
  return counts;
}

function tokenCountsEqual(left: TokenCounts, right: TokenCounts): boolean {
  if (left.size !== right.size) return false;
  for (const [key, leftToken] of left) {
    const rightToken = right.get(key);
    if (!rightToken || rightToken.count !== leftToken.count) return false;
  }
  return true;
}

function tokenSortKey(token: { type: string; value: string }): [number, string] {
  const typeIndex = TOKEN_TYPE_ORDER.indexOf(token.type);
  return [typeIndex === -1 ? TOKEN_TYPE_ORDER.length : typeIndex, token.value];
}

function compareTokenSortKeys(left: [number, string], right: [number, string]): number {
  if (left[0] !== right[0]) return left[0] - right[0];
  return left[1].localeCompare(right[1]);
}

/** 对齐 CI `_format_placeholder_reason`：缺少/多余占位符按类型与值汇总。 */
export function formatPlaceholderReason(expected: TokenCounts, actual: TokenCounts): string {
  const missing: { type: string; value: string; count: number }[] = [];
  const extra: { type: string; value: string; count: number }[] = [];
  const keys = new Set([...expected.keys(), ...actual.keys()]);
  for (const key of keys) {
    const expectedCount = expected.get(key)?.count ?? 0;
    const actualCount = actual.get(key)?.count ?? 0;
    if (expectedCount === actualCount) continue;
    const sample = expected.get(key) ?? actual.get(key);
    if (!sample) continue;
    const diff = expectedCount - actualCount;
    if (diff > 0) missing.push({ type: sample.type, value: sample.value, count: diff });
    else extra.push({ type: sample.type, value: sample.value, count: -diff });
  }
  const format = (items: readonly { type: string; value: string; count: number }[]) =>
    [...items]
      .sort((left, right) => compareTokenSortKeys(tokenSortKey(left), tokenSortKey(right)))
      .map((item) => (item.count > 1 ? `${item.value}×${item.count}` : item.value))
      .join("、");
  const segments: string[] = [];
  if (missing.length > 0) segments.push(`缺少占位符 ${format(missing)}`);
  if (extra.length > 0) segments.push(`多余占位符 ${format(extra)}`);
  if (segments.length === 0) return "占位符不一致。";
  return `${segments.join("，")}。`;
}

interface DisplayAnomalyEvidence {
  character: string;
  condition: "present" | "isolated";
  count: number;
}

const DISPLAY_ANOMALIES: readonly { character: string; condition: "present" | "isolated" }[] = [
  { character: "·", condition: "present" },
  { character: "&", condition: "isolated" },
];

const DISPLAY_ALLOWED_SEQUENCES: readonly string[] = ["&&"];

function coveredPositions(text: string, sequences: readonly string[]): Set<number> {
  const covered = new Set<number>();
  for (const sequence of sequences) {
    if (!sequence) continue;
    let start = 0;
    while (start <= text.length) {
      const index = text.indexOf(sequence, start);
      if (index === -1) break;
      for (let offset = 0; offset < sequence.length; offset += 1) {
        covered.add(index + offset);
      }
      start = index + 1;
    }
  }
  return covered;
}

/** 复刻 CI `_display_evidence`：`·` present，`&` 仅孤立出现命中（排除 `&&`）。 */
export function collectDisplayEvidence(text: string): DisplayAnomalyEvidence[] {
  const covered = coveredPositions(text, DISPLAY_ALLOWED_SEQUENCES);
  const evidence: DisplayAnomalyEvidence[] = [];
  for (const anomaly of DISPLAY_ANOMALIES) {
    let count = 0;
    for (let index = 0; index < text.length; index += 1) {
      if (text[index] !== anomaly.character) continue;
      if (anomaly.condition === "present" || !covered.has(index)) count += 1;
    }
    if (count > 0) {
      evidence.push({ character: anomaly.character, condition: anomaly.condition, count });
    }
  }
  return evidence;
}

function displayEvidenceMatchesSource(
  source: readonly DisplayAnomalyEvidence[],
  translation: DisplayAnomalyEvidence
): boolean {
  return source.some(
    (item) =>
      item.character === translation.character &&
      item.condition === translation.condition &&
      item.count >= translation.count
  );
}

export interface SpaceEvidence {
  count: number;
  sequences: string[];
}

/** 复刻 CI `_space_evidence`：至少 2 个连续 U+0020 普通空格。 */
export function collectSpaceEvidence(text: string): SpaceEvidence | null {
  const matches = text.match(/ {2,}/g);
  if (!matches) return null;
  return { count: matches.length, sequences: matches };
}

function spaceEvidenceMatchesSource(
  source: SpaceEvidence | null,
  translation: SpaceEvidence
): boolean {
  if (!source) return false;
  const sourceCounts = new Map<number, number>();
  for (const sequence of source.sequences) {
    sourceCounts.set(sequence.length, (sourceCounts.get(sequence.length) ?? 0) + 1);
  }
  const translationCounts = new Map<number, number>();
  for (const sequence of translation.sequences) {
    translationCounts.set(sequence.length, (translationCounts.get(sequence.length) ?? 0) + 1);
  }
  for (const [length, count] of translationCounts) {
    if ((sourceCounts.get(length) ?? 0) < count) return false;
  }
  return true;
}

function formatOf(entry: EntryRecord): string {
  const source = entry.entrySource || "";
  const extension = source.includes(".") ? (source.split(".").pop() ?? "").toLowerCase() : "";
  if (extension === "ts") return "ts";
  if (extension === "dic" || extension === "json") return "dic";
  return extension || "ts";
}

function fileNameOf(entry: EntryRecord): string {
  return entry.entrySource || entry.diFileName || "";
}

function translationOf(entry: EntryRecord, language: EntryLanguageCode): string {
  return entry.translations[language] ?? "";
}

function makeIssueItem(
  ruleId: EntryIssueItem["ruleId"],
  languages: readonly EntryLanguageCode[],
  reason: string
): EntryIssueItem {
  return {
    ruleId,
    ruleLabel: ISSUE_RULE_LABELS[ruleId],
    languages,
    reason,
  };
}

/**
 * 完整重算一个产品全部词条的 7 类问题项（复刻 translation-ci 规则口径）。
 * 输出包含全部词条（无问题项为空数组），写回由适配器负责。
 */
export function recalculateProductIssueItems(
  entries: readonly EntryRecord[]
): Map<string, EntryIssueItem[]> {
  const findings = new Map<string, EntryIssueItem[]>();
  const add = (entryId: string, item: EntryIssueItem) => {
    const list = findings.get(entryId);
    if (list) list.push(item);
    else findings.set(entryId, [item]);
  };

  // 1. 缺少翻译（固定 5 语种，含法文）
  for (const entry of entries) {
    const missingLanguages = ISSUE_CHECK_LANGUAGES.filter(
      (language) => !hasVisibleContent(translationOf(entry, language))
    );
    if (missingLanguages.length > 0) {
      add(
        entry.id,
        makeIssueItem("missing_translation", missingLanguages, "必需语言译文缺失或聚合文本为空。")
      );
    }
  }

  // 2. 词条唯一性（同 format / file_name / language / source / tag / comment）
  const uniquenessGroups = new Map<string, EntryRecord[]>();
  for (const entry of entries) {
    const format = formatOf(entry);
    const fileName = fileNameOf(entry);
    for (const language of ISSUE_CHECK_LANGUAGES) {
      const key = [format, fileName, language, entry.entry, entry.tag, entry.comment].join(
        "\u0000"
      );
      const group = uniquenessGroups.get(key);
      if (group) group.push(entry);
      else uniquenessGroups.set(key, [entry]);
    }
  }
  for (const [key, group] of uniquenessGroups) {
    if (group.length < 2) continue;
    const language = key.split("\u0000")[2] as EntryLanguageCode;
    const total = group.length;
    group.forEach((entry, index) => {
      const occurrence = index + 1;
      add(
        entry.id,
        makeIssueItem(
          "entry_uniqueness",
          [language],
          `同一文件同语言内词条身份重复出现（第 ${occurrence} 次，共 ${total} 次）。`
        )
      );
    });
  }

  // 3-6. 正确性规则（仅检查译文有可见内容的语种）
  for (const entry of entries) {
    const sourceText = entry.entry;
    for (const language of ISSUE_CHECK_LANGUAGES) {
      const translation = translationOf(entry, language);
      if (!hasVisibleContent(translation)) continue;

      // 翻译纯度
      const violations = findPurityViolations(translation, PURITY_ALLOWED_SCRIPTS[language]);
      if (violations.length > 0) {
        const first = violations[0] ?? "";
        add(
          entry.id,
          makeIssueItem(
            "language_purity",
            [language],
            `译文含有不属于允许文字系统的字符 ${pythonCharRepr(first)}（${unicodeCodePoint(first)}）。`
          )
        );
      }

      // 占位符一致性
      const expectedTokens = countPlaceholderTokens(sourceText);
      const actualTokens = countPlaceholderTokens(translation);
      if (!tokenCountsEqual(expectedTokens, actualTokens)) {
        add(
          entry.id,
          makeIssueItem(
            "placeholder_consistency",
            [language],
            formatPlaceholderReason(expectedTokens, actualTokens)
          )
        );
      }

      // 显示异常字符（原文同规则证据豁免）
      const sourceDisplay = collectDisplayEvidence(sourceText);
      const translationDisplay = collectDisplayEvidence(translation);
      for (const evidence of translationDisplay) {
        if (displayEvidenceMatchesSource(sourceDisplay, evidence)) continue;
        add(
          entry.id,
          makeIssueItem(
            "display_anomalies",
            [language],
            `包含异常字符 ${pythonCharRepr(evidence.character)}（${unicodeCodePoint(evidence.character)}）。`
          )
        );
      }

      // 连续空格（原文同规则证据豁免）
      const sourceSpaces = collectSpaceEvidence(sourceText);
      const translationSpaces = collectSpaceEvidence(translation);
      if (translationSpaces && !spaceEvidenceMatchesSource(sourceSpaces, translationSpaces)) {
        add(
          entry.id,
          makeIssueItem("consecutive_spaces", [language], "包含 2 个或更多连续 U+0020 普通空格。")
        );
      }
    }
  }

  // 7. 实体消歧（同 format / language / source / comment 非空译文 > 1 时仅标记代表词条）
  const entityGroups = new Map<string, EntryRecord[]>();
  for (const entry of entries) {
    const format = formatOf(entry);
    for (const language of ISSUE_CHECK_LANGUAGES) {
      if (!hasVisibleContent(translationOf(entry, language))) continue;
      const key = [format, language, entry.entry, entry.comment].join("\u0000");
      const group = entityGroups.get(key);
      if (group) group.push(entry);
      else entityGroups.set(key, [entry]);
    }
  }
  for (const [key, group] of entityGroups) {
    if (group.length < 2) continue;
    const language = key.split("\u0000")[1] as EntryLanguageCode;
    const distinctTranslations = new Set(group.map((entry) => translationOf(entry, language)));
    if (distinctTranslations.size <= 1) continue;
    const representative = group[0];
    if (!representative) continue;
    add(
      representative.id,
      makeIssueItem(
        "entity_disambiguation",
        [language],
        "相同 source、comment 的重复词条存在不同译文。"
      )
    );
  }

  const result = new Map<string, EntryIssueItem[]>();
  for (const entry of entries) {
    result.set(entry.id, mergeIssueItems(findings.get(entry.id) ?? []));
  }
  return result;
}
