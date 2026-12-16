import type { SimilarityCandidate, SimilarityIndexState, SimilarityResult } from "./types";

/** 编辑距离（本地降级算法，INV-16）。 */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min((prev[j] ?? 0) + 1, (curr[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j] ?? 0;
  }
  return prev[b.length] ?? 0;
}

export function editSimilarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  if (max === 0) return 1;
  return Math.max(0, 1 - levenshtein(a, b) / max);
}

export interface SimilaritySource {
  term: string;
  translation: string;
  entryId?: string;
  glossaryTermId?: string;
}

export interface SimilarityQueryOptions {
  query: string;
  threshold: number;
  topK: number;
  indexState: SimilarityIndexState;
  timeoutMs: number;
  /** 模拟耗时（ms），用于超时降级分支测试。 */
  simulatedElapsedMs?: number;
}

export interface SimilarityQueryOutcome {
  result: SimilarityResult;
  requested: boolean;
}

/**
 * 相似推荐（INV-16 / AT-13 / AT-27）：
 * - trim 后空输入 → 零请求（requested=false）
 * - UNINDEXED / BUILDING → 不伪造命中，候选为空
 * - 耗时 > timeoutMs（默认 3000ms）→ 标记 DEGRADED，退到本地编辑距离
 * - 结果按 similarity 降序，截断 topK
 */
export function querySimilarity(
  corpus: readonly SimilaritySource[],
  options: SimilarityQueryOptions
): SimilarityQueryOutcome {
  const query = options.query.trim();
  const base: SimilarityResult = {
    state: options.indexState,
    degraded: false,
    candidates: [],
    threshold: options.threshold,
    topK: options.topK,
  };
  if (query.length === 0) {
    return { result: base, requested: false };
  }
  if (options.indexState === "UNINDEXED" || options.indexState === "BUILDING") {
    return { result: base, requested: true };
  }
  const timedOut =
    options.simulatedElapsedMs !== undefined && options.simulatedElapsedMs > options.timeoutMs;
  const state: SimilarityIndexState = timedOut ? "DEGRADED" : options.indexState;
  const candidates: SimilarityCandidate[] = corpus
    .map((item) => {
      const similarity = editSimilarity(query.toLowerCase(), item.term.toLowerCase());
      return {
        term: item.term,
        translation: item.translation,
        similarity,
        matchedFragment: query,
        entryId: item.entryId,
        glossaryTermId: item.glossaryTermId,
      };
    })
    .filter((candidate) => candidate.similarity >= options.threshold)
    .sort((left, right) => right.similarity - left.similarity)
    .slice(0, Math.max(0, options.topK));
  return {
    result: { ...base, state, degraded: timedOut, candidates },
    requested: true,
  };
}
