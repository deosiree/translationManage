export interface TextSearchOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
  useRegex?: boolean;
  exactMatch?: boolean;
}

export interface RegexValidationResult {
  valid: boolean;
  error: string | null;
}

/**
 * 转义正则表达式中的特殊元字符，用于普通文本及全字匹配安全拼接。
 */
export function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 校验正则表达式语法；未启用正则或空串时视为有效。
 */
export function validateRegexPattern(pattern: string, useRegex = false): RegexValidationResult {
  if (!useRegex || pattern.length === 0) {
    return { valid: true, error: null };
  }
  try {
    void new RegExp(pattern, "u");
    return { valid: true, error: null };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : "正则表达式语法错误",
    };
  }
}

/**
 * 创建支持区分大小写、全字匹配（兼容中英文与点号分隔 Key）与正则表达式的匹配器。
 */
export function createTextPatternMatcher(
  expected: string | undefined,
  options?: TextSearchOptions
): (actual: string) => boolean {
  if (!expected) {
    return () => true;
  }
  const useRegex = Boolean(options?.useRegex);
  const query = useRegex ? expected : expected.trim();
  if (query.length === 0) {
    return () => true;
  }

  const caseSensitive = Boolean(options?.caseSensitive);
  const wholeWord = Boolean(options?.wholeWord);

  // 向后兼容历史精确匹配参数（未启用正则与全字时）
  if (options?.exactMatch && !useRegex && !wholeWord) {
    if (options.caseSensitive === false) {
      const lowerQuery = query.toLowerCase();
      return (actual: string) => actual.toLowerCase() === lowerQuery;
    }
    return (actual: string) => actual === query;
  }

  if (useRegex || wholeWord) {
    const core = useRegex ? query : escapeRegExp(query);
    // 词边界使用 Unicode 字母/数字/下划线零宽断言，兼顾英文词组、点号 Key 与中文词条
    const source = wholeWord ? `(?<![\\p{L}\\p{N}_])(?:${core})(?![\\p{L}\\p{N}_])` : core;
    const flags = caseSensitive ? "u" : "iu";
    try {
      const regex = new RegExp(source, flags);
      return (actual: string) => regex.test(actual);
    } catch {
      return () => false;
    }
  }

  if (caseSensitive) {
    return (actual: string) => actual.includes(query);
  }
  const lowerQuery = query.toLowerCase();
  return (actual: string) => actual.toLowerCase().includes(lowerQuery);
}

/**
 * 判断文本是否符合给定查询与高级匹配选项。
 */
export function matchTextPattern(
  actual: string,
  expected: string | undefined,
  options?: TextSearchOptions
): boolean {
  return createTextPatternMatcher(expected, options)(actual);
}

/**
 * 检查是否开启了任意高级模式开关（区分大小写 / 全字匹配 / 正则表达式）。
 */
export function hasActivePatternOptions(options?: TextSearchOptions): boolean {
  return Boolean(options?.caseSensitive || options?.wholeWord || options?.useRegex);
}
