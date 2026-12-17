import { beforeEach, describe, expect, it } from "vitest";
import { entriesMockStore } from "@/modules/entries/adapters/mockEntriesAdapter";
import { MockGlossaryAdapter } from "@/modules/glossary/adapters/mockGlossaryAdapter";
import {
  ARCHIVED_PRODUCT_IDS,
  buildAlertActionPolicy,
  GLOSSARY_ARCHIVED_TOOLTIP,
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
import { resetAllMockStores } from "@/shared/mock/storage";

const scope = { userDepartment: "通用平台部", canSwitchScope: false };

describe("glossary v0.5 相似检查 / 空挂清理 / 销警边界", () => {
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

  it("T3 whole-library clusters are permutation invariant and drop singletons", () => {
    const pool = [
      {
        id: "a",
        text: "Breaker Interlock",
        translate: "分闸闭锁",
        language: "english" as const,
        visibleScope: "通用平台部" as const,
        referenceCount: 3,
      },
      {
        id: "b",
        text: "Breaker Interlocks",
        translate: "分闸闭锁",
        language: "english" as const,
        visibleScope: "通用平台部" as const,
        referenceCount: 0,
      },
      {
        id: "c",
        text: "Breaker Interlock",
        translate: "分闸闭锁",
        language: "russian" as const,
        visibleScope: "通用平台部" as const,
        referenceCount: 2,
      },
      {
        id: "d",
        text: "Totally Different",
        translate: "完全不同",
        language: "english" as const,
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

    // 阈值 100：只有完全一致才算簇；b 的词条与译文均差一字符 -> 不再成簇
    const strictPool = [pool[0], { ...pool[1], translate: "分闸闭锁X" }, pool[2], pool[3]];
    expect(buildTermClusters(strictPool, 100)).toHaveLength(0);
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
        visibleScope: "通用平台部" as const,
        referenceCount: 27,
      },
      {
        id: "o1",
        text: "断路器分闸闭锁（旧）",
        translate: "Breaker Open Interlock",
        language: "english" as const,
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

  it("T8/T9/T10 multi-product alert merge, archived read-only policy, disabled tooltip", async () => {
    expect(ARCHIVED_PRODUCT_IDS.has("prod-mon-cn-195")).toBe(true);
    const historyBefore = await adapter.queryAlertHistory(["prod-develop", "prod-mon-cn-1120"]);
    expect(historyBefore).toEqual([]);

    const result = await adapter.resolveAlertsGlossarySide(["prod-develop", "prod-mon-cn-1120"]);
    expect(result.affectedCount).toBeGreaterThan(0);
    const history = await adapter.queryAlertHistory(["prod-develop", "prod-mon-cn-1120"]);
    expect(history.length).toBe(2);

    const archivedHistory = await adapter.resolveAlertsGlossarySide(["prod-mon-cn-195"]);
    expect(archivedHistory.affectedCount).toBe(0);

    const policy = buildAlertActionPolicy(true);
    const byKey = Object.fromEntries(policy.map((item) => [item.key, item]));
    expect(byKey.product_to_glossary?.enabled).toBe(true);
    expect(byKey.view_history?.enabled).toBe(true);
    expect(byKey.resolve_glossary_side?.enabled).toBe(true);
    expect(byKey.standard_to_entries?.enabled).toBe(false);
    expect(byKey.edit_entry?.enabled).toBe(false);
    expect(byKey.trigger_sync?.enabled).toBe(false);
    expect(byKey.standard_to_entries?.tooltip).toBe(GLOSSARY_ARCHIVED_TOOLTIP);
  });

  it("T11 similarity clusters are exposed for similarity check and exclude singletons", async () => {
    const clusters = await adapter.queryTermClusters(
      { objectKind: "entry", threshold: 70, orphanRatioThreshold: 0.5 },
      scope
    );
    expect(clusters.length).toBeGreaterThan(0);
    expect(clusters.every((cluster) => cluster.members.length >= 2)).toBe(true);
    expect(clusters.every((cluster) => cluster.signalType !== "unrelated")).toBe(true);

    const first = clusters[0];
    if (!first) throw new Error("expected cluster");
    await adapter.disposeCluster(first.id, "merge");
    const again = await adapter.queryTermClusters(
      { objectKind: "entry", threshold: 70, orphanRatioThreshold: 0.5 },
      scope
    );
    expect(again.find((cluster) => cluster.id === first.id)?.status).toBe("merge");
  });
});
