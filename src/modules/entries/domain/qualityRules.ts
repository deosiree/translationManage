import { DEFAULT_QUALITY_RULES } from "./configConsume";
import type { EntryLanguageCode, EntryRecord, QualityRuleHit, QualityRuleSummary } from "./types";

const PLACEHOLDER_PATTERN = /\{[^{}]*\}|%[sdif]|\$\{[^{}]*\}/g;
function hasAbnormalControlChar(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if ((code >= 0 && code <= 8) || code === 11 || code === 12 || (code >= 14 && code <= 31)) {
      return true;
    }
  }
  return false;
}
const CJK_PATTERN = /[\u4e00-\u9fff]/;

function placeholdersOf(text: string): string[] {
  const found = text.match(PLACEHOLDER_PATTERN) ?? [];
  return [...found].sort();
}

/** 0..7 规则（FR-07 / AT-14）。词条页只读消费配置，不增删改规则。 */
export function evaluateQualityRules(
  entry: EntryRecord,
  language: EntryLanguageCode,
  rules: readonly QualityRuleSummary[] = DEFAULT_QUALITY_RULES
): QualityRuleHit[] {
  const hits: QualityRuleHit[] = [];
  const translation = (entry.translations[language] ?? "").trim();
  const source = entry.entry;
  const push = (rule: QualityRuleSummary, message: string) => {
    hits.push({
      ruleId: rule.id,
      ruleName: rule.name,
      severity: rule.severity,
      language,
      entryId: entry.id,
      productId: entry.productId,
      message,
    });
  };
  for (const rule of rules) {
    switch (rule.id) {
      case 1: {
        // 缺译：英文基准或当前语种为空
        if (translation.length === 0) {
          push(rule, `${language} 翻译为空`);
        }
        break;
      }
      case 2: {
        if (translation.length === 0) break;
        const src = placeholdersOf(source);
        const dst = placeholdersOf(translation);
        if (src.join("|") !== dst.join("|")) {
          push(rule, `占位符不一致：源 ${src.join(",") || "无"} / 译 ${dst.join(",") || "无"}`);
        }
        break;
      }
      case 3: {
        if (hasAbnormalControlChar(translation)) {
          push(rule, "翻译含异常控制字符");
        }
        break;
      }
      case 4: {
        if (/ {2,}/.test(translation)) {
          push(rule, "翻译含连续空格");
        }
        break;
      }
      case 5: {
        // 纯度：非中文语种仍含大量中文
        if (language !== "chinese" && translation.length > 0) {
          const cjk = translation.match(CJK_PATTERN)?.length ?? 0;
          if (cjk / translation.length > 0.3) {
            push(rule, "翻译纯度不足：目标语种中中文占比过高");
          }
        }
        break;
      }
      case 7: {
        if (entry.maxByte > 0 && new TextEncoder().encode(translation).length > entry.maxByte) {
          push(rule, `超出字节限制 ${entry.maxByte} B`);
        }
        break;
      }
      default:
        break;
    }
  }
  return hits;
}

/** block 规则命中 → 阻断保存/导入。 */
export function blockingHits(hits: readonly QualityRuleHit[]): QualityRuleHit[] {
  return hits.filter((hit) => hit.severity === "block");
}

export function firstBlockingMessage(hits: readonly QualityRuleHit[]): string | null {
  const first = blockingHits(hits)[0];
  if (!first) return null;
  return `规则「${first.ruleName}」阻断：${first.message}`;
}
