import {
  ORPHAN_DEFAULT_RATIO,
  SIMILARITY_DEFAULT_TOP_K,
  SIMILARITY_HIGH_THRESHOLD,
  suggestOrphanByRatio,
} from "./constants";
import type {
  EntryTermRecord,
  GlossaryLanguage,
  GlossaryScope,
  OrphanTermRecord,
  SimilarityCandidate,
  SimilarityCluster,
  SimilarityClusterMember,
  SimilarityField,
  SimilaritySignalType,
  TokenTermRecord,
} from "./types";

export function normalizedText(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, "");
}

const clusterCache = new Map<string, SimilarityCluster[]>();

function cloneClusters(clusters: readonly SimilarityCluster[]): SimilarityCluster[] {
  return clusters.map((cluster) => ({
    ...cluster,
    languages: [...cluster.languages],
    members: cluster.members.map((member) => ({ ...member })),
    ...(cluster.matchedMemberIds ? { matchedMemberIds: [...cluster.matchedMemberIds] } : {}),
  }));
}

/** Levenshtein-based similarity in 0..100, deterministic. */
export function editSimilarity(left: string, right: string): number {
  return editSimilarityChars(Array.from(normalizedText(left)), Array.from(normalizedText(right)));
}

function editSimilarityChars(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let row = 1; row <= a.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= b.length; column += 1) {
      current[column] = Math.min(
        current[column - 1] + 1,
        previous[column] + 1,
        previous[column - 1] + (a[row - 1] === b[column - 1] ? 0 : 1)
      );
    }
    previous = current;
  }
  return Math.round((1 - previous[b.length] / Math.max(a.length, b.length)) * 100);
}

function similarityUpperBound(left: readonly string[], right: readonly string[]): number {
  if (left.length === 0 || right.length === 0) return 0;
  const maxLength = Math.max(left.length, right.length);
  return Math.round((1 - Math.abs(left.length - right.length) / maxLength) * 100);
}

// Similarity is rounded to an integer before threshold comparison, so the distance
// limit must include values that round up to the threshold.
function maxDistanceAtThreshold(maxLength: number, threshold: number): number {
  return Math.floor(((201 - 2 * threshold) * maxLength) / 200);
}

export function classifySimilaritySignal(
  termSimilarity: number,
  translateSimilarity: number
): SimilaritySignalType {
  const termHigh = termSimilarity >= SIMILARITY_HIGH_THRESHOLD;
  const translateHigh = translateSimilarity >= SIMILARITY_HIGH_THRESHOLD;
  if (!termHigh && !translateHigh) return "unrelated";
  if (termHigh && !translateHigh) return "ambiguous";
  return "same_entity";
}

export interface SimilarityPoolItem {
  id: string;
  text: string;
  translate: string;
  language: GlossaryLanguage;
  comment?: string;
}

export interface SimilarityBuildOptions {
  language: GlossaryLanguage;
  topK?: number;
  sourceId?: string;
  sourceText?: string;
  sourceTranslate?: string;
}

/**
 * Field-targeted candidate builder.
 * `field === "term"`: keyword is matched against the source term text (developer looking up
 * whether a similar term already exists before creating a new one).
 * `field === <language>`: keyword is matched against that language's translation text
 * (translator looking up whether an existing translation can be reused or borrowed).
 * The chosen field gates admission at >= 70; the other signal is still reported so the
 * dual-signal label stays meaningful. Ordering is deterministic.
 */
export function buildSimilarityByField(
  pool: readonly SimilarityPoolItem[],
  keyword: string,
  field: SimilarityField,
  topK: number = SIMILARITY_DEFAULT_TOP_K
): SimilarityCandidate[] {
  const needle = keyword.trim();
  if (!needle) return [];
  const candidates: SimilarityCandidate[] = [];
  for (const item of pool) {
    const termSimilarity = editSimilarity(needle, item.text);
    const translateSimilarity = editSimilarity(needle, item.translate);
    const primary = field === "term" ? termSimilarity : translateSimilarity;
    if (primary < SIMILARITY_HIGH_THRESHOLD) continue;
    candidates.push({
      id: `${field}:${needle}::${item.id}`,
      sourceId: `kw:${field}:${needle}`,
      sourceText: field === "term" ? needle : item.text,
      sourceTranslate: field === "term" ? item.translate : needle,
      candidateId: item.id,
      candidateText: item.text,
      candidateTranslate: item.translate,
      language: field === "term" ? item.language : field,
      termSimilarity,
      translateSimilarity,
      signalType: classifySimilaritySignal(termSimilarity, translateSimilarity),
      status: "pending",
    });
  }
  candidates.sort((left, right) => {
    const leftScore = Math.max(left.termSimilarity, left.translateSimilarity);
    const rightScore = Math.max(right.termSimilarity, right.translateSimilarity);
    return rightScore - leftScore || left.candidateText.localeCompare(right.candidateText);
  });
  return candidates.slice(0, Math.max(1, topK));
}

/**
 * Deterministic dual-signal candidate builder.
 * Only same-language pairs are compared; unrelated pairs are excluded.
 * Ordered by similarity desc, then candidate text asc (localeCompare tie-break).
 */
export function buildSimilarityCandidates(
  pool: readonly SimilarityPoolItem[],
  source: SimilarityPoolItem,
  topK: number = SIMILARITY_DEFAULT_TOP_K
): SimilarityCandidate[] {
  const candidates: SimilarityCandidate[] = [];
  for (const item of pool) {
    if (item.language !== source.language) continue;
    if (item.id === source.id) continue;
    const termSimilarity = editSimilarity(source.text, item.text);
    const translateSimilarity = editSimilarity(source.translate, item.translate);
    const signalType = classifySimilaritySignal(termSimilarity, translateSimilarity);
    if (signalType === "unrelated") continue;
    candidates.push({
      id: `${source.id}::${item.id}`,
      sourceId: source.id,
      sourceText: source.text,
      sourceTranslate: source.translate,
      candidateId: item.id,
      candidateText: item.text,
      candidateTranslate: item.translate,
      language: item.language,
      termSimilarity,
      translateSimilarity,
      signalType,
      status: "pending",
    });
  }
  candidates.sort((left, right) => {
    const leftScore = Math.max(left.termSimilarity, left.translateSimilarity);
    const rightScore = Math.max(right.termSimilarity, right.translateSimilarity);
    return rightScore - leftScore || left.candidateText.localeCompare(right.candidateText);
  });
  return candidates.slice(0, Math.max(1, topK));
}

export function entryTermPool(terms: readonly EntryTermRecord[]): SimilarityPoolItem[] {
  return terms.map((term) => ({
    id: term.id,
    text: term.term,
    translate: term.translate,
    language: term.language,
  }));
}

export function tokenTermPool(terms: readonly TokenTermRecord[]): SimilarityPoolItem[] {
  return terms.map((term) => ({
    id: term.id,
    text: term.token,
    translate: term.standardTranslate,
    language: term.language,
    comment: term.comment,
  }));
}

export function isOrphan(term: { deptReferenceCount?: number; referenceCount: number }): boolean {
  return (term.deptReferenceCount ?? term.referenceCount) === 0;
}

export interface ClusterSourceItem {
  id: string;
  text: string;
  translate: string;
  language: GlossaryLanguage;
  comment: string;
  visibleScope: GlossaryScope;
  referenceCount: number;
  /** 部门内所有产品（含归档）的引用数合计；缺省时回退到 referenceCount。 */
  deptReferenceCount?: number;
}

export interface ClusterCheckOptions {
  useComment: boolean;
  useLanguage: boolean;
  languages: readonly GlossaryLanguage[];
  forceRebuild?: boolean;
}

export interface ClusterBuildStats {
  distanceComparisons: number;
  cacheHit: boolean;
  disableSameClusterSkipForBaseline?: boolean;
}

const DEFAULT_CLUSTER_CHECK_OPTIONS: ClusterCheckOptions = {
  useComment: true,
  useLanguage: true,
  languages: [],
};

function compareMembers(left: SimilarityClusterMember, right: SimilarityClusterMember): number {
  return (
    left.language.localeCompare(right.language) ||
    left.text.localeCompare(right.text) ||
    left.translate.localeCompare(right.translate) ||
    left.id.localeCompare(right.id)
  );
}

export function buildTermClusters(
  pool: readonly ClusterSourceItem[],
  threshold: number = SIMILARITY_HIGH_THRESHOLD,
  orphanRatioThreshold: number = ORPHAN_DEFAULT_RATIO,
  includeSingletons = false,
  checkOptions: ClusterCheckOptions = DEFAULT_CLUSTER_CHECK_OPTIONS,
  stats?: ClusterBuildStats
): SimilarityCluster[] {
  if (stats) {
    stats.distanceComparisons = 0;
    stats.cacheHit = false;
  }
  const selectedLanguages = new Set(checkOptions.languages);
  const includedPool = pool.filter(
    (item) => selectedLanguages.size === 0 || selectedLanguages.has(item.language)
  );
  const cacheKey = `${threshold}|${orphanRatioThreshold}|${includeSingletons}|${checkOptions.useComment}|${checkOptions.useLanguage}|${Array.from(selectedLanguages).sort().join(",")}|${includedPool
    .map(
      (item) =>
        `${item.id}\u0001${item.text}\u0001${item.translate}\u0001${item.language}\u0001${item.comment}\u0001${item.deptReferenceCount ?? item.referenceCount}`
    )
    .join("\u0002")}`;
  const cached =
    checkOptions.forceRebuild || stats?.disableSameClusterSkipForBaseline
      ? undefined
      : clusterCache.get(cacheKey);
  if (cached) {
    if (stats) stats.cacheHit = true;
    return cloneClusters(cached);
  }
  const sorted = [...includedPool].sort(
    (left, right) =>
      (checkOptions.useLanguage ? left.language.localeCompare(right.language) : 0) ||
      left.text.localeCompare(right.text) ||
      left.translate.localeCompare(right.translate) ||
      left.id.localeCompare(right.id)
  );
  const normTexts = sorted.map((item) => Array.from(normalizedText(item.text)));
  const normTranslates = sorted.map((item) => Array.from(normalizedText(item.translate)));
  const lengths = normTexts.map((item) => item.length);
  const charCounts = normTexts.map((chars) => {
    const counts = new Map<string, number>();
    for (const ch of chars) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    return counts;
  });
  const translateCharCounts = normTranslates.map((chars) => {
    const counts = new Map<string, number>();
    for (const ch of chars) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    return counts;
  });
  function multisetIntersection(
    left: ReadonlyMap<string, number>,
    right: ReadonlyMap<string, number>
  ): number {
    let shared = 0;
    for (const [ch, count] of left) {
      const other = right.get(ch);
      if (other !== undefined) shared += Math.min(count, other);
    }
    return shared;
  }
  let scratchA = new Int32Array(0);
  let scratchB = new Int32Array(0);
  function ensureScratch(size: number): void {
    if (scratchA.length < size) {
      scratchA = new Int32Array(size);
      scratchB = new Int32Array(size);
    }
  }
  function fastSim(a: readonly string[], b: readonly string[]): number {
    if (stats) stats.distanceComparisons += 1;
    const maxLen = Math.max(a.length, b.length);
    if (maxLen === 0) return 100;
    const limit = maxDistanceAtThreshold(maxLen, threshold);
    if (Math.abs(a.length - b.length) > limit) return 0;
    const INF = limit + 1;
    ensureScratch(b.length + 1);
    let prev = scratchA;
    let cur = scratchB;
    for (let index = 0; index <= b.length; index += 1) {
      prev[index] = index <= limit ? index : INF;
    }
    for (let row = 1; row <= a.length; row += 1) {
      const start = Math.max(1, row - limit);
      const end = Math.min(b.length, row + limit);
      cur[0] = row <= limit ? row : INF;
      for (let column = 0; column < start; column += 1) cur[column] = INF;
      for (let column = end + 1; column <= b.length; column += 1) cur[column] = INF;
      let rowMin = cur[0] ?? INF;
      for (let column = start; column <= end; column += 1) {
        const deletion = (prev[column] ?? INF) + 1;
        const insertion = (cur[column - 1] ?? INF) + 1;
        const substitution = (prev[column - 1] ?? INF) + (a[row - 1] === b[column - 1] ? 0 : 1);
        const value = Math.min(deletion, insertion, substitution);
        cur[column] = value;
        if (value < rowMin) rowMin = value;
      }
      if (rowMin > limit) return 0;
      const swap = prev;
      prev = cur;
      cur = swap;
    }
    const distance = prev[b.length] ?? INF;
    if (distance > limit) return 0;
    return Math.round((1 - distance / maxLen) * 100);
  }
  const parent = Array.from({ length: sorted.length }, (_, index) => index);
  const signalMask = new Uint8Array(sorted.length);
  const edgeTermHigh = new Array<boolean>(sorted.length).fill(false);
  const edgeTransHigh = new Array<boolean>(sorted.length).fill(false);
  function find(index: number): number {
    let root = index;
    while ((parent[root] ?? root) !== root) {
      root = parent[root] ?? root;
    }
    let cursor = index;
    while (cursor !== root) {
      const next = parent[cursor] ?? root;
      parent[cursor] = root;
      cursor = next;
    }
    return root;
  }
  function union(left: number, right: number): void {
    const a = find(left);
    const b = find(right);
    if (a === b) return;
    if (a < b) {
      parent[b] = a;
      signalMask[a] = (signalMask[a] ?? 0) | (signalMask[b] ?? 0);
      edgeTermHigh[a] = (edgeTermHigh[a] ?? false) || (edgeTermHigh[b] ?? false);
      edgeTransHigh[a] = (edgeTransHigh[a] ?? false) || (edgeTransHigh[b] ?? false);
    } else {
      parent[a] = b;
      signalMask[b] = (signalMask[a] ?? 0) | (signalMask[b] ?? 0);
      edgeTermHigh[b] = (edgeTermHigh[a] ?? false) || (edgeTermHigh[b] ?? false);
      edgeTransHigh[b] = (edgeTransHigh[a] ?? false) || (edgeTransHigh[b] ?? false);
    }
  }
  // Group by language, then only compare each item with items in the same language whose
  // length is within the max edit distance allowed at `threshold`.
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < sorted.length; i += 1) {
    const item = sorted[i];
    if (!item) continue;
    const bucketKey = checkOptions.useLanguage ? item.language : "all-languages";
    const bucket = buckets.get(bucketKey) ?? [];
    bucket.push(i);
    buckets.set(bucketKey, bucket);
  }
  for (const bucket of buckets.values()) {
    for (let a = 0; a < bucket.length; a += 1) {
      const i = bucket[a];
      if (i === undefined) continue;
      const leftText = normTexts[i] ?? [];
      const leftLen = lengths[i] ?? 0;
      const leftTextCounts = charCounts[i];
      const leftTransCounts = translateCharCounts[i];
      for (let b = a + 1; b < bucket.length; b += 1) {
        const j = bucket[b];
        if (j === undefined) continue;
        const rootBeforeCompare = find(i);
        if (
          !stats?.disableSameClusterSkipForBaseline &&
          rootBeforeCompare === find(j) &&
          ((signalMask[rootBeforeCompare] ?? 0) & 3) === 3
        ) {
          continue;
        }
        const rightLen = lengths[j] ?? 0;
        const maxLen = Math.max(leftLen, rightLen);
        const sharedText =
          leftTextCounts && charCounts[j] ? multisetIntersection(leftTextCounts, charCounts[j]) : 0;
        const termLimit = maxDistanceAtThreshold(maxLen, threshold);
        if (
          maxLen > 0 &&
          Math.abs(rightLen - leftLen) <= termLimit &&
          maxLen - sharedText <= termLimit
        ) {
          if (fastSim(leftText, normTexts[j] ?? []) >= threshold) {
            union(i, j);
            const root = find(i);
            signalMask[root] = (signalMask[root] ?? 0) | 1;
            edgeTermHigh[root] = true;
          }
        }
        const sharedTrans =
          leftTransCounts && translateCharCounts[j]
            ? multisetIntersection(leftTransCounts, translateCharCounts[j])
            : 0;
        const transA = normTranslates[i] ?? [];
        const transB = normTranslates[j] ?? [];
        const transMaxLen = Math.max(transA.length, transB.length);
        const transLimit = maxDistanceAtThreshold(transMaxLen, threshold);
        if (
          transMaxLen > 0 &&
          transMaxLen - sharedTrans <= transLimit &&
          Math.abs(transA.length - transB.length) <= transLimit
        ) {
          if (fastSim(transA, transB) >= threshold) {
            union(i, j);
            const root = find(i);
            signalMask[root] = (signalMask[root] ?? 0) | 2;
            edgeTransHigh[root] = true;
          }
        }
      }
    }
  }

  const grouped = new Map<number, SimilarityClusterMember[]>();
  const clusterHasTerm = new Map<number, boolean>();
  const clusterHasTrans = new Map<number, boolean>();
  for (let i = 0; i < sorted.length; i += 1) {
    const item = sorted[i];
    if (!item) continue;
    const root = find(i);
    const members = grouped.get(root) ?? [];
    members.push({
      id: item.id,
      text: item.text,
      translate: item.translate,
      language: item.language,
      comment: item.comment,
      referenceCount: item.deptReferenceCount ?? item.referenceCount,
    });
    grouped.set(root, members);
    if (edgeTermHigh[root]) clusterHasTerm.set(root, true);
    if (edgeTransHigh[root]) clusterHasTrans.set(root, true);
  }

  const clusters: SimilarityCluster[] = [];
  for (const [root, members] of grouped.entries()) {
    if (members.length < 2 && !includeSingletons) continue;
    const sortedMembers = [...members].sort(compareMembers);
    const totalCount = sortedMembers.length;
    const orphanCount = sortedMembers.filter((member) => member.referenceCount === 0).length;
    const orphanRatio = orphanCount / totalCount;
    const first = sortedMembers[0];
    const language = first?.language ?? "english";
    let commentMismatch = false;
    if (checkOptions.useComment && ((signalMask[root] ?? 0) & 3) === 3) {
      const comments = Array.from(
        new Set(
          sortedMembers
            .map((member) => normalizedText(member.comment))
            .filter((comment) => comment.length > 0)
        )
      );
      const representative = comments[0];
      if (representative) {
        commentMismatch = comments
          .slice(1)
          .some((comment) => fastSim(Array.from(representative), Array.from(comment)) < threshold);
      }
    }
    const signalType: SimilaritySignalType = commentMismatch
      ? "ambiguous"
      : clusterHasTrans.get(root)
        ? "same_entity"
        : clusterHasTerm.get(root)
          ? "ambiguous"
          : "unrelated";
    clusters.push({
      id: `cluster:${language}:${sortedMembers.map((member) => member.id).join("|")}`,
      language,
      languages: Array.from(new Set(sortedMembers.map((member) => member.language))).sort(),
      members: sortedMembers,
      signalType,
      orphanCount,
      totalCount,
      orphanRatio,
      suggestion:
        orphanCount > 0
          ? suggestOrphanByRatio(orphanCount, totalCount, orphanRatioThreshold)
          : null,
      status: "pending",
    });
  }

  clusters.sort(
    (left, right) =>
      left.language.localeCompare(right.language) ||
      (left.members[0]?.id ?? "").localeCompare(right.members[0]?.id ?? "")
  );
  clusterCache.set(cacheKey, clusters);
  if (clusterCache.size > 32) {
    const firstKey = clusterCache.keys().next().value;
    if (firstKey !== undefined) clusterCache.delete(firstKey);
  }
  return cloneClusters(clusters);
}

export function buildOrphanRecordsFromClusters(
  clusters: readonly SimilarityCluster[],
  termsById: ReadonlyMap<string, ClusterSourceItem>,
  ratioThreshold: number = ORPHAN_DEFAULT_RATIO
): OrphanTermRecord[] {
  const resultLimit = 5;
  const records: OrphanTermRecord[] = [];
  for (const cluster of clusters) {
    if (cluster.orphanCount === 0) continue;
    const candidateMembers = cluster.members.map((member) => ({
      member,
      textChars: Array.from(normalizedText(member.text)),
      translateChars: Array.from(normalizedText(member.translate)),
    }));
    const candidatesById = new Map(
      candidateMembers.map((candidate) => [candidate.member.id, candidate])
    );
    for (const member of cluster.members) {
      if (member.referenceCount !== 0) continue;
      const source = termsById.get(member.id);
      if (!source) continue;
      const sourceChars = candidatesById.get(member.id);
      if (!sourceChars) continue;

      const orderedCandidates = candidateMembers
        .filter((candidate) => candidate.member.id !== member.id)
        .map((candidate) => ({
          ...candidate,
          upperBound: Math.max(
            similarityUpperBound(sourceChars.textChars, candidate.textChars),
            similarityUpperBound(sourceChars.translateChars, candidate.translateChars)
          ),
        }))
        .sort(
          (left, right) =>
            right.upperBound - left.upperBound ||
            left.member.text.localeCompare(right.member.text) ||
            left.member.id.localeCompare(right.member.id)
        );
      const nearestCandidates: Array<{
        member: SimilarityCluster["members"][number];
        similarity: number;
      }> = [];
      for (const candidate of orderedCandidates) {
        const worst = nearestCandidates[resultLimit - 1];
        if (worst) {
          if (candidate.upperBound < worst.similarity) break;
          if (
            candidate.upperBound === worst.similarity &&
            (candidate.member.text.localeCompare(worst.member.text) > 0 ||
              (candidate.member.text === worst.member.text &&
                candidate.member.id.localeCompare(worst.member.id) >= 0))
          ) {
            break;
          }
        }

        const similarity = Math.max(
          editSimilarityChars(sourceChars.textChars, candidate.textChars),
          editSimilarityChars(sourceChars.translateChars, candidate.translateChars)
        );
        const next = { member: candidate.member, similarity };
        let index = 0;
        while (index < nearestCandidates.length) {
          const current = nearestCandidates[index];
          if (!current) break;
          const nextRanksBeforeCurrent =
            similarity > current.similarity ||
            (similarity === current.similarity &&
              (candidate.member.text.localeCompare(current.member.text) < 0 ||
                (candidate.member.text === current.member.text &&
                  candidate.member.id.localeCompare(current.member.id) < 0)));
          if (nextRanksBeforeCurrent) break;
          index += 1;
        }
        nearestCandidates.splice(index, 0, next);
        if (nearestCandidates.length > resultLimit) nearestCandidates.pop();
      }
      const similarTerms = nearestCandidates.map(({ member: other, similarity }) => ({
        id: other.id,
        term: other.text,
        translate: other.translate,
        similarity,
      }));
      records.push({
        id: member.id,
        term: member.text,
        translate: member.translate,
        comment: member.comment,
        language: member.language,
        visibleScope: source.visibleScope,
        referenceCount: 0,
        clusterId: cluster.id,
        clusterTotal: cluster.totalCount,
        orphanCount: cluster.orphanCount,
        orphanRatio: cluster.orphanRatio,
        suggestion: suggestOrphanByRatio(cluster.orphanCount, cluster.totalCount, ratioThreshold),
        status: "pending",
        similarTerms,
      });
    }
  }
  return records.sort(
    (left, right) => left.language.localeCompare(right.language) || left.id.localeCompare(right.id)
  );
}
