import type {
  EntryLanguageCode,
  PreTranslateBlankPolicy,
  PreTranslateConflictPolicy,
  PreTranslateStrategy,
} from "./types";

/** 统一 trim；空串/纯空白统一为 ""（INV-11）。 */
export function normalizeTranslation(text: string | undefined | null): string {
  return (text ?? "").trim();
}

export function isBlank(text: string | undefined | null): boolean {
  return normalizeTranslation(text).length === 0;
}

/**
 * 空白策略 + 来源命中的真值表（Spec §4.1、AT-39）：
 * - 自身为空 且 「保留空白」且 来源=自身 → 结果 = ""（预览「将保持空白」）
 * - 自身为空 且 「保留空白」且 来源=来源 → 结果 = source
 * - 自身为空 且 「用非空白填充」 → 结果 = source（source 为空则仍空）
 * - 自身非空 → 取决于冲突方案
 */
export function resolveBlankOutcome(input: {
  self: string;
  source: string;
  blankPolicy: PreTranslateBlankPolicy;
  conflictPolicy: PreTranslateConflictPolicy;
}): { value: string; keptBlank: boolean } {
  const self = normalizeTranslation(input.self);
  const source = normalizeTranslation(input.source);
  if (self.length === 0) {
    if (source.length === 0) return { value: "", keptBlank: false };
    if (input.blankPolicy === "keep_blank") {
      if (input.conflictPolicy === "self") {
        return { value: "", keptBlank: true };
      }
      return { value: source, keptBlank: false };
    }
    return { value: source, keptBlank: false };
  }
  if (source.length === 0) {
    // 来源为空时无冲突：保留自身。
    return { value: self, keptBlank: false };
  }
  if (self === source) return { value: self, keptBlank: false };
  // 双方都有且不同 → 冲突项，由用户逐条/聚合决定；默认取「首个」=来源。
  return {
    value: input.conflictPolicy === "self" ? self : source,
    keptBlank: false,
  };
}

export interface ConflictKey {
  productId: string;
  entryId: string;
  language: EntryLanguageCode;
}

export function conflictKeyOf(c: ConflictKey): string {
  return `${c.productId}::${c.entryId}::${c.language}`;
}

export interface ConflictResolution extends ConflictKey {
  choice: "source" | "self";
}

export interface PlannedWrite extends ConflictKey {
  value: string;
}

export interface PlanResult {
  /** 可直接写入的翻译（不含冲突未决项）。 */
  writes: PlannedWrite[];
  /** 冲突项：不自动写入（INV-12）。 */
  conflicts: (ConflictKey & {
    entryText: string;
    tag: string;
    comment: string;
    sourceTranslation: string;
    selfTranslation: string;
  })[];
  keptBlank: ConflictKey[];
}

/**
 * 一次预翻译计划（纯逻辑，无存储副作用）。
 * 「一致自动写入，不一致进入冲突列表」——冲突项在此不落写。
 */
export function planPreTranslate(
  items: {
    productId: string;
    entryId: string;
    entryText: string;
    tag: string;
    comment: string;
    selfTranslations: Record<EntryLanguageCode, string>;
    sourceTranslations: Partial<Record<EntryLanguageCode, string>>;
    languages: readonly EntryLanguageCode[];
    strategy: PreTranslateStrategy;
  }[]
): PlanResult {
  const writes: PlannedWrite[] = [];
  const conflicts: PlanResult["conflicts"] = [];
  const keptBlank: ConflictKey[] = [];

  for (const item of items) {
    for (const language of item.languages) {
      const self = normalizeTranslation(item.selfTranslations[language]);
      const source = normalizeTranslation(item.sourceTranslations[language]);
      if (source.length === 0) continue; // 来源无翻译 → 不改动
      if (self.length === 0) {
        const outcome = resolveBlankOutcome({
          self,
          source,
          blankPolicy: item.strategy.blankPolicy,
          conflictPolicy: item.strategy.conflictPolicy,
        });
        if (outcome.keptBlank) {
          keptBlank.push({ productId: item.productId, entryId: item.entryId, language });
        } else if (outcome.value.length > 0) {
          writes.push({
            productId: item.productId,
            entryId: item.entryId,
            language,
            value: outcome.value,
          });
        }
        continue;
      }
      if (self === source) continue; // 一致 → 无需写
      conflicts.push({
        productId: item.productId,
        entryId: item.entryId,
        language,
        entryText: item.entryText,
        tag: item.tag,
        comment: item.comment,
        sourceTranslation: source,
        selfTranslation: self,
      });
    }
  }
  return { writes, conflicts, keptBlank };
}

/**
 * 「应用 N 条」：把已解决冲突转为写入，只落用户选定的项（INV-12）。
 */
export function applyConflictResolutions(
  conflicts: readonly (ConflictKey & {
    sourceTranslation: string;
    selfTranslation: string;
  })[],
  resolutions: readonly ConflictResolution[],
  defaultChoice: "source" | "self" = "source"
): PlannedWrite[] {
  const byKey = new Map(resolutions.map((r) => [conflictKeyOf(r), r.choice] as const));
  const writes: PlannedWrite[] = [];
  for (const conflict of conflicts) {
    const key = conflictKeyOf(conflict);
    const choice = byKey.get(key) ?? defaultChoice;
    const value = normalizeTranslation(
      choice === "self" ? conflict.selfTranslation : conflict.sourceTranslation
    );
    if (value.length > 0) {
      writes.push({
        productId: conflict.productId,
        entryId: conflict.entryId,
        language: conflict.language,
        value,
      });
    }
  }
  return writes;
}

/**
 * 「基于产品」匹配键（FR-04 / AT-38）：
 * 优先 DB ID 精确匹配；无 ID 时按词条身份证 = 词条 + Tag + Comment + 模块名 + 文件类型。
 */
export function entryIdentityKey(input: {
  entry: string;
  tag: string;
  comment: string;
  moduleName: string;
  fileType: string;
}): string {
  return JSON.stringify([
    input.entry.trim(),
    input.tag.trim(),
    input.comment.trim(),
    input.moduleName.trim(),
    input.fileType.trim(),
  ]);
}

export function fileTypeOf(source: string, diFileName: string): string {
  const sourceMatch = /\.([a-zA-Z0-9]+)$/.exec(source);
  if (sourceMatch) return sourceMatch[1].toLowerCase();
  const diMatch = /\.([a-zA-Z0-9]+)$/.exec(diFileName);
  return diMatch ? diMatch[1].toLowerCase() : "dic";
}

export function moduleNameOf(entrySource: string, diFileName: string): string {
  const segments = entrySource.split("/").filter(Boolean);
  const fileName = segments[segments.length - 1] ?? diFileName;
  const modulePath =
    segments.length > 1 ? segments.slice(0, -1).join("/") : fileName.replace(/\.[^.]+$/, "");
  return modulePath || diFileName;
}

/** 术语库身份证 = 词条 + Comment（AT §4.1）。 */
export function glossaryIdentityKey(term: string, comment: string): string {
  return JSON.stringify([term.trim(), comment.trim()]);
}

/** 「综合优先级」：多引擎取出现次数最多的结果；并列时按引擎顺序取先出现的。 */
export function aggregateMachineResult(
  engineOutputs: readonly (readonly { engine: string; translation: string }[])[]
): string {
  const counts = new Map<string, { count: number; first: number }>();
  let order = 0;
  for (const outputs of engineOutputs) {
    for (const output of outputs) {
      const value = normalizeTranslation(output.translation);
      if (!value) continue;
      const current = counts.get(value);
      if (current) {
        current.count += 1;
      } else {
        counts.set(value, { count: 1, first: order });
        order += 1;
      }
    }
  }
  let best: { value: string; count: number; first: number } | null = null;
  for (const [value, meta] of counts) {
    if (
      !best ||
      meta.count > best.count ||
      (meta.count === best.count && meta.first < best.first)
    ) {
      best = { value, count: meta.count, first: meta.first };
    }
  }
  return best ? best.value : "";
}
