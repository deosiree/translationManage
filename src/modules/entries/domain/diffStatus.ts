import { ENTRY_LANGUAGES } from "./constants";
import type { EntryDiffStatus, EntryDiffStatusFilterValue, EntryLanguageCode } from "./types";

export interface EntryDiffStateInput {
  /** 产品是否绑定 Git；未绑定统一视为已同步。 */
  isGitBound: boolean;
  /** 该词条存在未解决冲突的语种。 */
  conflictLangs: readonly EntryLanguageCode[];
  /** 该词条本地待提交修改的语种。 */
  modifiedLangs: readonly EntryLanguageCode[];
  /** 该词条本地已提交未推送的语种。 */
  committedLangs: readonly EntryLanguageCode[];
}

/** 单语种差异状态判定：conflict > modified > committed > synced；未绑定 Git 恒为 synced。 */
export function resolveEntryDiffStatus(
  input: EntryDiffStateInput,
  language: EntryLanguageCode
): EntryDiffStatus {
  if (!input.isGitBound) return "synced";
  if (input.conflictLangs.includes(language)) return "conflict";
  if (input.modifiedLangs.includes(language)) return "modified";
  if (input.committedLangs.includes(language)) return "committed";
  return "synced";
}

/** 计算词条在 5 个语种上的差异状态。 */
export function computeDiffStatusByLanguage(
  input: EntryDiffStateInput
): Record<EntryLanguageCode, EntryDiffStatus> {
  const result = {} as Record<EntryLanguageCode, EntryDiffStatus>;
  for (const lang of ENTRY_LANGUAGES) {
    result[lang.code] = resolveEntryDiffStatus(input, lang.code);
  }
  return result;
}

/**
 * 将差异状态筛选值展开为原子态集合。
 * - 空选择 / 包含 all ⇒ null（不过滤）
 * - unsynced ⇒ committed | modified | conflict
 */
export function expandDiffStatusFilter(
  values: readonly EntryDiffStatusFilterValue[]
): ReadonlySet<EntryDiffStatus> | null {
  if (values.length === 0 || values.includes("all")) return null;
  const expanded = new Set<EntryDiffStatus>();
  for (const value of values) {
    if (value === "all") return null;
    if (value === "unsynced") {
      expanded.add("committed");
      expanded.add("modified");
      expanded.add("conflict");
      continue;
    }
    expanded.add(value);
  }
  return expanded;
}
