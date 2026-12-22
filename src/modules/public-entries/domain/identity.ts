import { PUBLIC_ENTRY_LANGUAGES } from "./constants";
import type { PublicEntryLanguageCode } from "./types";

/** 公共词条唯一复合主键：词条原文 + Comment（首尾空白归一化）。 */
export function publicEntryIdentityKey(entry: string, comment = ""): string {
  return JSON.stringify([entry.trim(), comment.trim()]);
}

/** 创建包含全部 5 语种键的译文映射，缺失语种补空串。 */
export function createEmptyTranslations(): Record<PublicEntryLanguageCode, string> {
  return {
    english: "",
    russian: "",
    spanish: "",
    french: "",
    chinese: "",
  };
}

/** 归一化 5 语种译文，确保每个语种键都存在且已裁剪首尾空白。 */
export function normalizeTranslations(
  input?: Partial<Record<PublicEntryLanguageCode, string>>
): Record<PublicEntryLanguageCode, string> {
  const result = createEmptyTranslations();
  for (const lang of PUBLIC_ENTRY_LANGUAGES) {
    const raw = input?.[lang.code];
    result[lang.code] = typeof raw === "string" ? raw.trim() : "";
  }
  return result;
}

/** 至少存在一个语种的非空译文。 */
export function hasAnyTranslation(
  translations: Partial<Record<PublicEntryLanguageCode, string>>
): boolean {
  return PUBLIC_ENTRY_LANGUAGES.some((lang) => {
    const value = translations[lang.code];
    return typeof value === "string" && value.trim().length > 0;
  });
}

/** 格式化当前时间戳为 yyyy-MM-dd HH:mm（本地时间）。 */
export function formatPublicEntryTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}
