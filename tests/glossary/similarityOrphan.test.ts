import { beforeEach, describe, expect, it } from "vitest";
import { configCenterMockStore } from "@/modules/config/adapters/mockConfigAdapter";
import { entriesMockStore } from "@/modules/entries/adapters/mockEntriesAdapter";
import { getGeneratedLargeClusterFixture } from "@/modules/glossary/adapters/glossaryGenerator";
import { MockGlossaryAdapter } from "@/modules/glossary/adapters/mockGlossaryAdapter";
import {
  GLOSSARY_SIMILARITY_SCENE_KEYS,
  ORPHAN_DEFAULT_RATIO,
  ORPHAN_DEFAULT_THRESHOLDS,
  resolveSimilarityScene,
  SIMILARITY_HIGH_THRESHOLD,
  suggestOrphanByRatio,
} from "@/modules/glossary/domain/constants";
import {
  buildOrphanRecordsFromClusters,
  buildTermClusters,
  classifySimilaritySignal,
  editSimilarity,
  isOrphan,
} from "@/modules/glossary/domain/similarityEngine";
import type { SimilarityCluster } from "@/modules/glossary/domain/types";
import { resetAllMockStores } from "@/shared/mock/storage";

const scope = { userDepartment: "通用平台部", canSwitchScope: false };

function makeOrphanCluster(members: SimilarityCluster["members"]): SimilarityCluster {
  const orphanCount = members.filter((member) => member.referenceCount === 0).length;
  return {
    id: "cluster:orphan-ranking",
    language: "english",
    languages: ["english"],
    members,
    signalType: "same_entity",
    orphanCount,
    totalCount: members.length,
    orphanRatio: orphanCount / members.length,
    suggestion: "delete_suggested",
    status: "pending",
  };
}

function getFullRankedSimilarTerms(
  cluster: SimilarityCluster,
  sourceId: string
): Array<{ id: string; term: string; translate: string; similarity: number }> {
  const source = cluster.members.find((member) => member.id === sourceId);
  if (!source) throw new Error("Expected the source orphan member");
  return cluster.members
    .filter((member) => member.id !== sourceId)
    .map((member) => ({
      id: member.id,
      term: member.text,
      translate: member.translate,
      similarity: Math.max(
        editSimilarity(source.text, member.text),
        editSimilarity(source.translate, member.translate)
      ),
    }))
    .sort(
      (left, right) =>
        right.similarity - left.similarity ||
        left.term.localeCompare(right.term) ||
        left.id.localeCompare(right.id)
    )
    .slice(0, 5);
}

describe("glossary v0.6 聚类规则与空挂边界", () => {
  const adapter = new MockGlossaryAdapter();

  beforeEach(() => {
    resetAllMockStores();
  });

  it("T1 maps similarity modes onto the two fixed glossary scene keys only", () => {
    expect(resolveSimilarityScene("entry")).toBe("glossary.search_recommend");
    expect(resolveSimilarityScene("translation")).toBe("glossary.cluster_qc");
    expect(Object.keys(GLOSSARY_SIMILARITY_SCENE_KEYS).sort()).toEqual([
      "glossary.cluster_qc",
      "glossary.search_recommend",
    ]);
  });

  it("T2 dual-signal matrix, boundary 69/70", () => {
    expect(classifySimilaritySignal(70, 70)).toBe("same_entity");
    expect(classifySimilaritySignal(69, 70)).toBe("same_entity");
    expect(classifySimilaritySignal(70, 69)).toBe("ambiguous");
    expect(classifySimilaritySignal(69, 69)).toBe("unrelated");
    expect(SIMILARITY_HIGH_THRESHOLD).toBe(70);
    expect(editSimilarity("断路器分闸闭锁", "断路器分闸闭锁")).toBe(100);
  });

  it.each([
    { threshold: 80, left: "abcde", right: "abcdx", similarity: 80 },
    { threshold: 90, left: "abcdefghij", right: "abcdefghiX", similarity: 90 },
  ])(
    "keeps exact rounded threshold matches at $threshold percent",
    ({ threshold, left, right, similarity }) => {
      expect(editSimilarity(left, right)).toBe(similarity);
      const clusters = buildTermClusters(
        [left, right].map((text, index) => ({
          id: `rounded-boundary-${threshold}-${index}`,
          text,
          translate: index === 0 ? "x" : "yyyy",
          language: "english" as const,
          comment: "",
          visibleScope: "通用平台部" as const,
          referenceCount: 1,
        })),
        threshold,
        0,
        false,
        { useComment: false, useLanguage: true, languages: [], forceRebuild: true }
      );
      expect(clusters).toHaveLength(1);
      expect(clusters[0]?.members).toHaveLength(2);
    }
  );

  it.each([
    { threshold: 70, shared: 139, distance: 61, maxLength: 200, similarity: 70 },
    { threshold: 80, shared: 39, distance: 10, maxLength: 49, similarity: 80 },
    { threshold: 90, shared: 26, distance: 3, maxLength: 29, similarity: 90 },
  ])(
    "keeps rounded $threshold percent boundary clusters for term and translation signals",
    ({ threshold, shared, distance, maxLength, similarity }) => {
      const matchingLeft = `${"a".repeat(shared)}${"b".repeat(distance)}`;
      const matchingRight = `${"a".repeat(shared)}${"c".repeat(distance)}`;
      const unrelatedLeft = "x".repeat(maxLength);
      const unrelatedRight = "y".repeat(maxLength);
      expect(maxLength).toBe(shared + distance);

      for (const matchingField of ["term", "translation"] as const) {
        const left = matchingField === "term" ? matchingLeft : unrelatedLeft;
        const right = matchingField === "term" ? matchingRight : unrelatedRight;
        const leftTranslate = matchingField === "translation" ? matchingLeft : unrelatedLeft;
        const rightTranslate = matchingField === "translation" ? matchingRight : unrelatedRight;
        const matchingLeftText = matchingField === "term" ? left : leftTranslate;
        const matchingRightText = matchingField === "term" ? right : rightTranslate;
        const unrelatedLeftText = matchingField === "term" ? leftTranslate : left;
        const unrelatedRightText = matchingField === "term" ? rightTranslate : right;
        expect(editSimilarity(matchingLeftText, matchingRightText)).toBe(similarity);
        expect(editSimilarity(unrelatedLeftText, unrelatedRightText)).toBe(0);

        const clusters = buildTermClusters(
          [
            { text: left, translate: leftTranslate },
            { text: right, translate: rightTranslate },
          ].map((item, index) => ({
            id: `rounded-multiset-${matchingField}-${threshold}-${index}`,
            ...item,
            language: "english" as const,
            comment: "",
            visibleScope: "通用平台部" as const,
            referenceCount: 1,
          })),
          threshold,
          0,
          false,
          { useComment: false, useLanguage: true, languages: [], forceRebuild: true }
        );

        expect(clusters).toHaveLength(1);
        expect(clusters[0]?.members).toHaveLength(2);
      }
    }
  );

  it("T3 whole-library clusters are permutation invariant and drop singletons", () => {
    const pool = [
      {
        id: "a",
        text: "Breaker Interlock",
        translate: "分闸闭锁",
        language: "english" as const,
        comment: "breaker interlock",
        visibleScope: "通用平台部" as const,
        referenceCount: 3,
      },
      {
        id: "b",
        text: "Breaker Interlocks",
        translate: "分闸闭锁",
        language: "english" as const,
        comment: "breaker interlock",
        visibleScope: "通用平台部" as const,
        referenceCount: 0,
      },
      {
        id: "c",
        text: "Breaker Interlock",
        translate: "分闸闭锁",
        language: "russian" as const,
        comment: "breaker interlock",
        visibleScope: "通用平台部" as const,
        referenceCount: 2,
      },
      {
        id: "d",
        text: "Totally Different",
        translate: "完全不同",
        language: "english" as const,
        comment: "unrelated",
        visibleScope: "通用平台部" as const,
        referenceCount: 1,
      },
    ];
    const baseline = buildTermClusters(pool, 60);
    const shuffled = buildTermClusters([pool[3], pool[1], pool[2], pool[0]], 60);
    expect(baseline).toEqual(shuffled);
    expect(baseline).toHaveLength(1);
    expect(baseline[0]?.members.map((m) => m.id)).toEqual(["a", "b"]);
    expect(baseline[0]?.signalType).toBe("same_entity");

    // 阈值 100：只有完全一致才算簇；b 的词条与翻译均差一字符 -> 不再成簇
    const strictPool = [pool[0], { ...pool[1], translate: "分闸闭锁X" }, pool[2], pool[3]];
    expect(buildTermClusters(strictPool, 100)).toHaveLength(0);
  });

  it("uses non-empty Comment only as context after both primary signals qualify", () => {
    const pool = [
      {
        id: "comment-a",
        text: "Breaker Interlock",
        translate: "分闸闭锁",
        language: "english" as const,
        comment: "开关控制逻辑",
        visibleScope: "通用平台部" as const,
        referenceCount: 1,
      },
      {
        id: "comment-b",
        text: "Breaker Interlock",
        translate: "分闸闭锁",
        language: "english" as const,
        comment: "保护装置告警信号",
        visibleScope: "通用平台部" as const,
        referenceCount: 1,
      },
    ];
    const enabled = buildTermClusters(pool, 70, 0.5, false, {
      useComment: true,
      useLanguage: true,
      languages: [],
      forceRebuild: true,
    });
    const disabled = buildTermClusters(pool, 70, 0.5, false, {
      useComment: false,
      useLanguage: true,
      languages: [],
      forceRebuild: true,
    });
    expect(enabled[0]?.signalType).toBe("ambiguous");
    expect(disabled[0]?.signalType).toBe("same_entity");
    expect(
      buildTermClusters(
        [
          { ...pool[0], comment: "" },
          { ...pool[1], comment: "" },
        ],
        70,
        0.5,
        false,
        { useComment: true, useLanguage: true, languages: [], forceRebuild: true }
      )[0]?.signalType
    ).toBe("same_entity");
  });

  it("compares across languages only when the configured language rule is disabled", () => {
    const pool = [
      {
        id: "lang-en",
        text: "Breaker Interlock",
        translate: "Interlock",
        language: "english" as const,
        comment: "breaker",
        visibleScope: "通用平台部" as const,
        referenceCount: 1,
      },
      {
        id: "lang-ru",
        text: "Breaker Interlock",
        translate: "Interlock",
        language: "russian" as const,
        comment: "breaker",
        visibleScope: "通用平台部" as const,
        referenceCount: 1,
      },
    ];
    expect(
      buildTermClusters(pool, 70, 0.5, false, {
        useComment: true,
        useLanguage: true,
        languages: [],
        forceRebuild: true,
      })
    ).toHaveLength(0);
    const crossLanguage = buildTermClusters(pool, 70, 0.5, false, {
      useComment: true,
      useLanguage: false,
      languages: [],
      forceRebuild: true,
    });
    expect(crossLanguage).toHaveLength(1);
    expect(crossLanguage[0]?.languages).toEqual(["english", "russian"]);
  });

  it("T4 orphan ratio two-tier rule and boundary 0.49/0.5/0.51/1.0", () => {
    expect(ORPHAN_DEFAULT_RATIO).toBe(0.5);
    expect(suggestOrphanByRatio(1, 2)).toBe("keep_suggested"); // 0.5 >= 0.5
    expect(suggestOrphanByRatio(49, 100)).toBe("delete_suggested"); // 0.49 < 0.5
    expect(suggestOrphanByRatio(50, 100)).toBe("keep_suggested");
    expect(suggestOrphanByRatio(51, 100)).toBe("keep_suggested");
    expect(suggestOrphanByRatio(1, 1)).toBe("keep_suggested"); // 孤立单条 100%
    expect(suggestOrphanByRatio(0, 5)).toBe("keep_suggested");
    expect(suggestOrphanByRatio(1, 3, 0.4)).toBe("delete_suggested"); // 覆盖阈值
  });

  it("T5 orphan predicate and department-scoped cleanup state", async () => {
    expect(isOrphan({ referenceCount: 0 })).toBe(true);
    expect(isOrphan({ referenceCount: 1 })).toBe(false);
    expect(isOrphan({ referenceCount: 5, deptReferenceCount: 0 })).toBe(true);

    const state = await adapter.queryOrphanCleanup(scope);
    expect(state.items.length).toBeGreaterThanOrEqual(8);
    expect(state.thresholds).toEqual(ORPHAN_DEFAULT_THRESHOLDS);
    expect(state.items.every((item) => item.referenceCount === 0)).toBe(true);
    expect(state.items.every((item) => item.visibleScope === "通用平台部")).toBe(true);
    expect(state.items.every((item) => item.clusterTotal >= 1)).toBe(true);
    expect(
      state.items.every(
        (item) => item.suggestion === "delete_suggested" || item.suggestion === "keep_suggested"
      )
    ).toBe(true);

    const idsA = state.items.map((item) => item.id);
    const stateAgain = await adapter.queryOrphanCleanup(scope);
    expect(stateAgain.items.map((item) => item.id)).toEqual(idsA);

    // 不同部门不会看到通用平台部的空挂种子
    const otherDept = await adapter.queryOrphanCleanup({
      userDepartment: "测试部",
      canSwitchScope: false,
    });
    expect(otherDept.items.every((item) => item.visibleScope === "测试部")).toBe(true);
  });

  it("T6 buildOrphanRecordsFromClusters maps cluster ratio onto records", () => {
    const pool = [
      {
        id: "e1",
        text: "断路器分闸闭锁",
        translate: "Breaker Opening Interlock",
        language: "english" as const,
        comment: "Breaker Interlock",
        visibleScope: "通用平台部" as const,
        referenceCount: 27,
      },
      {
        id: "o1",
        text: "断路器分闸闭锁（旧）",
        translate: "Breaker Open Interlock",
        language: "english" as const,
        comment: "Breaker Interlock",
        visibleScope: "通用平台部" as const,
        referenceCount: 0,
      },
    ];
    const clusters = buildTermClusters(pool, 60);
    const byId = new Map(pool.map((item) => [item.id, item]));
    const records = buildOrphanRecordsFromClusters(clusters, byId);
    expect(records).toHaveLength(1);
    expect(records[0]?.id).toBe("o1");
    expect(records[0]?.clusterTotal).toBe(2);
    expect(records[0]?.orphanCount).toBe(1);
    expect(records[0]?.orphanRatio).toBe(0.5);
    expect(records[0]?.suggestion).toBe("keep_suggested");
  });

  it("ranks exact full-set orphan similarities when one signal has a long length gap", () => {
    const members: SimilarityCluster["members"] = [
      {
        id: "orphan-skewed-source",
        text: "target",
        translate: "A",
        language: "english",
        comment: "",
        referenceCount: 0,
      },
      ...Array.from({ length: 30 }, (_, index) => ({
        id: `a-decoy-${String(index).padStart(2, "0")}`,
        text: "xxxxxxx",
        translate: "B",
        language: "english" as const,
        comment: "",
        referenceCount: 1,
      })),
      {
        id: "z-best-term-signal",
        text: "target",
        translate: "Z".repeat(30),
        language: "english",
        comment: "",
        referenceCount: 1,
      },
    ];
    const cluster = makeOrphanCluster(members);
    const byId = new Map(
      members.map((member) => [member.id, { ...member, visibleScope: "通用平台部" as const }])
    );
    const records = buildOrphanRecordsFromClusters([cluster], byId);
    const orphan = records.find((record) => record.id === "orphan-skewed-source");

    expect(orphan?.similarTerms).toEqual(
      getFullRankedSimilarTerms(cluster, "orphan-skewed-source")
    );
    expect(orphan?.similarTerms[0]?.id).toBe("z-best-term-signal");
  });

  it("keeps exact ranking with more than 24 tied length bounds and member permutations", () => {
    const members: SimilarityCluster["members"] = [
      {
        id: "orphan-tied-source",
        text: "aaa",
        translate: "bbb",
        language: "english",
        comment: "",
        referenceCount: 0,
      },
      ...Array.from({ length: 30 }, (_, index) => ({
        id: `a-tied-decoy-${String(index).padStart(2, "0")}`,
        text: "qqq",
        translate: "xxx",
        language: "english" as const,
        comment: "",
        referenceCount: 1,
      })),
      {
        id: "z-exact-term-match",
        text: "aaa",
        translate: "zzz",
        language: "english",
        comment: "",
        referenceCount: 1,
      },
    ];
    const cluster = makeOrphanCluster(members);
    const permutedCluster = makeOrphanCluster([...members].reverse());
    const buildRecords = (candidateCluster: SimilarityCluster) => {
      const byId = new Map(
        candidateCluster.members.map((member) => [
          member.id,
          { ...member, visibleScope: "通用平台部" as const },
        ])
      );
      return buildOrphanRecordsFromClusters([candidateCluster], byId).find(
        (record) => record.id === "orphan-tied-source"
      );
    };
    const first = buildRecords(cluster);
    const permuted = buildRecords(permutedCluster);

    expect(first?.similarTerms).toEqual(getFullRankedSimilarTerms(cluster, "orphan-tied-source"));
    expect(permuted?.similarTerms).toEqual(first?.similarTerms);
    expect(first?.similarTerms[0]?.id).toBe("z-exact-term-match");
  });

  it("uses department reference counts in clusters and isolates returned cache values", () => {
    const pool = [
      {
        id: "dept-reference-active-unique",
        text: "相同词条 A",
        translate: "Same Translation A",
        language: "english" as const,
        comment: "",
        visibleScope: "通用平台部" as const,
        referenceCount: 0,
        deptReferenceCount: 9,
      },
      {
        id: "dept-reference-orphan-unique",
        text: "相同词条 A",
        translate: "Same Translation A",
        language: "english" as const,
        comment: "",
        visibleScope: "通用平台部" as const,
        referenceCount: 7,
        deptReferenceCount: 2,
      },
    ];
    const activeCluster = buildTermClusters(pool, 100).find(
      (cluster) => cluster.members.length === 2
    );
    expect(activeCluster?.orphanCount).toBe(0);
    expect(activeCluster?.members.map((member) => member.referenceCount)).toEqual([9, 2]);

    const changedPool = pool.map((item) =>
      item.id === "dept-reference-orphan-unique" ? { ...item, deptReferenceCount: 0 } : item
    );
    const orphanCluster = buildTermClusters(changedPool, 100).find(
      (cluster) => cluster.members.length === 2
    );
    expect(orphanCluster?.orphanCount).toBe(1);
    if (!orphanCluster) throw new Error("Expected the rebuilt two-member cluster");
    const missResultMember = orphanCluster.members[0];
    if (!missResultMember) throw new Error("Expected a cluster member after cache miss");
    const originalText = missResultMember.text;
    missResultMember.text = "mutated cache-miss result";

    const cachedCluster = buildTermClusters(changedPool, 100).find(
      (cluster) => cluster.members.length === 2
    );
    if (!cachedCluster) throw new Error("Expected the cached two-member cluster");
    const hitResultMember = cachedCluster.members[0];
    if (!hitResultMember) throw new Error("Expected a cluster member after cache hit");
    expect(hitResultMember.text).toBe(originalText);
    hitResultMember.text = "mutated cache-hit result";
    const afterMutation = buildTermClusters(changedPool, 100).find(
      (cluster) => cluster.members.length === 2
    );

    expect(afterMutation?.members[0]?.text).toBe(originalText);
    expect(afterMutation?.members[0]).not.toBe(hitResultMember);
  });

  it("can query comment similarity without also filtering to an exact comment substring", async () => {
    const results = await adapter.querySimilarEntryTerms(
      {
        keyword: "开关控制闭锁逻辑",
        language: "english",
        threshold: 100,
        field: "comment",
      },
      scope
    );

    expect(results.some(({ term }) => term.term === "断路器分闸闭锁")).toBe(true);
    expect(results.every(({ similarity }) => similarity === 100)).toBe(true);
  });

  it("preserves the selected language filter for Comment-only semantic retrieval", async () => {
    const entryResults = await adapter.querySimilarEntryTerms(
      {
        keyword: "主变非电量保护",
        language: "russian",
        threshold: 100,
        field: "comment",
      },
      scope
    );
    const tokenResults = await adapter.querySimilarTokenTerms(
      {
        keyword: "自动控制相关术语说明",
        language: "russian",
        threshold: 50,
        field: "comment",
      },
      scope
    );

    expect(entryResults.length).toBeGreaterThan(0);
    expect(entryResults.every(({ term }) => term.language === "russian")).toBe(true);
    expect(tokenResults.length).toBeGreaterThan(0);
    expect(tokenResults.every(({ term }) => term.language === "russian")).toBe(true);
  });

  it("T7 orphan disposition only writes glossary store, entries snapshot unchanged", async () => {
    const entriesBefore = JSON.stringify(entriesMockStore.get());
    const before = await adapter.queryOrphanCleanup(scope);
    const target = before.items[0];
    if (!target) throw new Error("expected orphan seed");

    await adapter.disposeOrphanTerm(target.id, "delete");
    const after = await adapter.queryOrphanCleanup(scope);
    expect(after.items.find((item) => item.id === target.id)).toBeUndefined();
    expect(JSON.stringify(entriesMockStore.get())).toBe(entriesBefore);
  });

  it("T11 similarity clusters are exposed for similarity check and exclude singletons", async () => {
    const clusters = await adapter.queryTermClusters({ objectKind: "entry", filter: {} }, scope);
    expect(clusters.length).toBeGreaterThan(0);
    expect(clusters.every((cluster) => cluster.members.length >= 2)).toBe(true);
    expect(clusters.every((cluster) => cluster.signalType !== "unrelated")).toBe(true);

    const first = clusters[0];
    if (!first) throw new Error("expected cluster");
    await adapter.disposeCluster(first.id, "merge");
    const again = await adapter.queryTermClusters({ objectKind: "entry", filter: {} }, scope);
    expect(again.find((cluster) => cluster.id === first.id)?.status).toBe("merge");
  });

  it("filters the full cluster snapshot without splitting its members", async () => {
    const all = await adapter.queryTermClusters(
      { objectKind: "entry", filter: { keyword: "超大簇工作台验收演示样例" } },
      scope
    );
    const large = all.find((cluster) => cluster.members.length === 1001);
    expect(large).toBeDefined();
    if (!large) throw new Error("expected the 1001 member fixture cluster");
    const filtered = await adapter.queryTermClusters(
      { objectKind: "entry", filter: { translate: "ZXQ Cluster Variant Noise" } },
      scope
    );
    const selected = filtered.find((cluster) => cluster.id === large.id);
    expect(selected?.totalCount).toBe(1001);
    expect(selected?.matchedMemberCount).toBe(200);
    expect(selected?.members).toHaveLength(1001);
  });

  it("recluster reads current config, while reset ignored preserves other dispositions", async () => {
    const configBefore = configCenterMockStore.get();
    const currentScene = configBefore.vectorScenes.find(
      (item) => item.key === "glossary.cluster_qc"
    );
    if (currentScene?.key !== "glossary.cluster_qc") throw new Error("cluster scene missing");
    configCenterMockStore.update((current) => ({
      ...current,
      vectorScenes: current.vectorScenes.map((scene) =>
        scene.key === "glossary.cluster_qc"
          ? { ...scene, clusterOptions: { ...scene.clusterOptions, orphanRatioThreshold: 0 } }
          : scene
      ),
    }));
    const strict = await adapter.reclusterTerms("entry", scope);
    expect(strict.find((cluster) => cluster.members.length === 1001)?.suggestion).toBe(
      "keep_suggested"
    );
    configCenterMockStore.set(configBefore);
    const clusters = await adapter.reclusterTerms("entry", scope);
    const ignored = clusters.find((cluster) => cluster.members.length === 1001);
    const merge = clusters.find((cluster) => cluster.id !== ignored?.id);
    const distinguish = clusters.find(
      (cluster) => cluster.id !== ignored?.id && cluster.id !== merge?.id
    );
    expect(ignored).toBeDefined();
    expect(merge).toBeDefined();
    expect(distinguish).toBeDefined();
    if (!ignored || !merge || !distinguish) throw new Error("expected three distinct clusters");
    await adapter.disposeCluster(ignored.id, "ignore");
    await adapter.disposeCluster(merge.id, "merge");
    await adapter.disposeCluster(distinguish.id, "distinguish");
    const reclustered = await adapter.reclusterTerms("entry", scope);
    expect(reclustered.find((cluster) => cluster.id === ignored.id)?.status).toBe("ignore");
    expect(reclustered.find((cluster) => cluster.id === merge.id)?.status).toBe("merge");
    expect(reclustered.find((cluster) => cluster.id === distinguish.id)?.status).toBe(
      "distinguish"
    );
    const reset = await adapter.resetIgnoredClusters("entry", scope);
    expect(reset.affectedCount).toBe(1);
    const afterReset = await adapter.queryTermClusters({ objectKind: "entry", filter: {} }, scope);
    expect(afterReset.find((cluster) => cluster.id === ignored.id)?.status).toBe("pending");
    expect(afterReset.find((cluster) => cluster.id === merge.id)?.status).toBe("merge");
    expect(afterReset.find((cluster) => cluster.id === distinguish.id)?.status).toBe("distinguish");
  });

  it("reduces edit distance calls for the fixed 1001 member cluster", () => {
    const fixture = getGeneratedLargeClusterFixture();
    expect(fixture).toHaveLength(1001);
    const baselineStats = {
      distanceComparisons: 0,
      cacheHit: false,
      disableSameClusterSkipForBaseline: true,
    };
    const optimizedStats = { distanceComparisons: 0, cacheHit: false };
    const baseline = buildTermClusters(
      fixture,
      70,
      0.5,
      false,
      { useComment: true, useLanguage: true, languages: [], forceRebuild: true },
      baselineStats
    );
    const optimized = buildTermClusters(
      fixture,
      70,
      0.5,
      false,
      { useComment: true, useLanguage: true, languages: [], forceRebuild: true },
      optimizedStats
    );
    expect(baseline).toEqual(optimized);
    expect(baseline[0]?.members).toHaveLength(1001);
    expect(optimizedStats.distanceComparisons).toBeLessThan(baselineStats.distanceComparisons);
    expect(optimizedStats.distanceComparisons).toBeLessThanOrEqual(2000);
  });
});
