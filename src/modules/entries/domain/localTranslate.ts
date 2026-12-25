import type {
  EntryLanguageCode,
  EntryRecord,
  MachineTranslateEngine,
  PreTranslateConfig,
  PreTranslateStrategy,
} from "./types";

export type LocalTranslateSourceId = "public_entries" | "product" | "machine";

export interface LocalTranslateSourceStep {
  id: LocalTranslateSourceId;
  enabled: boolean;
  /** 仅 id === "product" 时生效：参考的源产品 ID 列表。 */
  productSourceIds?: readonly string[];
  /** 仅 id === "machine" 时生效：机翻引擎。 */
  machineEngine?: MachineTranslateEngine;
}

export const LOCAL_TRANSLATE_SOURCE_META: Record<
  LocalTranslateSourceId,
  { label: string; hint: string }
> = {
  public_entries: {
    label: "公共词条库",
    hint: "按「词条 + Comment」命中公共词条库现有翻译（默认第一优先级）",
  },
  product: {
    label: "具体产品",
    hint: "复用所选产品中同标识或同身份证词条的现有翻译",
  },
  machine: {
    label: "机器翻译",
    hint: "按所选机翻引擎补全剩余空缺译文",
  },
};

/** 默认翻译顺序：公共词条库优先（默认勾选），产品与机翻可勾选并调整优先级顺序。 */
export const DEFAULT_LOCAL_TRANSLATE_STEPS: readonly LocalTranslateSourceStep[] = [
  { id: "public_entries", enabled: true },
  { id: "product", enabled: false, productSourceIds: [] },
  { id: "machine", enabled: false, machineEngine: "deepl" },
];

export function moveLocalTranslateStep(
  steps: readonly LocalTranslateSourceStep[],
  id: LocalTranslateSourceId,
  direction: "up" | "down"
): LocalTranslateSourceStep[] {
  const index = steps.findIndex((step) => step.id === id);
  if (index < 0) return [...steps];
  const target = direction === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= steps.length) return [...steps];
  const next = [...steps];
  const [moved] = next.splice(index, 1);
  if (moved) next.splice(target, 0, moved);
  return next;
}

export function buildLocalTranslateConfig(input: {
  steps: readonly LocalTranslateSourceStep[];
  languages: readonly EntryLanguageCode[];
  strategy: PreTranslateStrategy;
}): PreTranslateConfig {
  const enabledSteps = input.steps.filter((s) => s.enabled);
  const productStep = enabledSteps.find((s) => s.id === "product");
  const machineStep = enabledSteps.find((s) => s.id === "machine");
  return {
    source: "combo",
    languages: input.languages,
    productSourceIds: productStep?.productSourceIds,
    machineEngine: machineStep?.machineEngine,
    localSteps: input.steps,
    strategy: input.strategy,
    status: "pending_review",
  };
}

export function publicEntryLookupKey(
  language: EntryLanguageCode,
  entry: string,
  comment: string
): string {
  return `${language}::${JSON.stringify([entry.trim(), comment.trim()])}`;
}

/** 按启用且排好序的本地翻译来源依次解析，每个语种命中首个非空来源即止。 */
export function resolveLocalSourceTranslations(input: {
  entry: EntryRecord;
  languages: readonly EntryLanguageCode[];
  steps: readonly LocalTranslateSourceStep[];
  publicIndex: ReadonlyMap<string, string> | null;
  resolveFromProducts: (
    entry: EntryRecord,
    language: EntryLanguageCode,
    productSourceIds: readonly string[]
  ) => string;
}): Partial<Record<EntryLanguageCode, string>> {
  const result: Partial<Record<EntryLanguageCode, string>> = {};
  const enabledSteps = input.steps.filter((step) => step.enabled);

  for (const language of input.languages) {
    for (const step of enabledSteps) {
      let candidate = "";
      if (step.id === "public_entries") {
        const exactKey = publicEntryLookupKey(language, input.entry.entry, input.entry.comment);
        const fallbackKey = publicEntryLookupKey(language, input.entry.entry, "");
        candidate = input.publicIndex?.get(exactKey) ?? input.publicIndex?.get(fallbackKey) ?? "";
      } else if (step.id === "product") {
        candidate = input.resolveFromProducts(input.entry, language, step.productSourceIds ?? []);
      } else if (step.id === "machine") {
        candidate = `[${step.machineEngine ?? "deepl"}] ${input.entry.entry}`;
      }
      if (candidate.trim().length > 0) {
        result[language] = candidate.trim();
        break;
      }
    }
  }
  return result;
}
