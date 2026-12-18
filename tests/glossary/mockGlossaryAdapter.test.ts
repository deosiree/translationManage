import { beforeEach, describe, expect, it } from "vitest";
import { configCenterMockStore } from "@/modules/config/adapters/mockConfigAdapter";
import { entriesMockStore } from "@/modules/entries/adapters/mockEntriesAdapter";
import { MockGlossaryAdapter } from "@/modules/glossary/adapters/mockGlossaryAdapter";
import { resetAllMockStores } from "@/shared/mock/storage";
import { createEmptySelection, toggleSelectAll } from "@/shared/selection/crossPageSelection";

function groupConflictItems<T extends { groupKey: string }>(items: readonly T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(item.groupKey) ?? [];
    group.push(item);
    groups.set(item.groupKey, group);
  }
  return Array.from(groups.values());
}

describe("modules/glossary MockGlossaryAdapter", () => {
  const adapter = new MockGlossaryAdapter();

  beforeEach(() => {
    resetAllMockStores();
  });

  it("seeds 1001 entry terms for 通用平台部 without translateStatus and isolates scope by RBAC capability", async () => {
    const lockedRes = await adapter.queryEntryTerms({
      filter: { visibleScope: "公共库" },
      page: 1,
      pageSize: 20,
      userDepartment: "通用平台部",
      canSwitchScope: false,
    });
    expect(lockedRes.total).toBe(1001);
    expect("translateStatus" in lockedRes.items[0]).toBe(false);

    const switchedRes = await adapter.queryEntryTerms({
      filter: { visibleScope: "公共库" },
      page: 1,
      pageSize: 20,
      userDepartment: "通用平台部",
      canSwitchScope: true,
    });
    expect(switchedRes.total).toBe(30);
  });

  it("stores token comments and applies the Comment filter against real term data", async () => {
    const result = await adapter.queryTokenTerms({
      filter: { comment: "开关控制术语说明" },
      page: 1,
      pageSize: 100,
      userDepartment: "通用平台部",
      canSwitchScope: false,
    });
    expect(result.total).toBeGreaterThan(0);
    expect(result.items.every((term) => term.comment.includes("开关控制术语说明"))).toBe(true);
    expect(result.items.some((term) => term.id === "tok-0001")).toBe(true);

    const created = await adapter.createTokenTerm({
      token: "测试 Comment 词元",
      standardTranslate: "Comment Test Token",
      forbiddenTranslates: [],
      language: "english",
      domain: "开关控制",
      comment: "用于验证词元 Comment 写入",
      visibleScope: "通用平台部",
    });
    expect(created.comment).toBe("用于验证词元 Comment 写入");
  });

  it("includes singleton clusters only when requested for orphan details", async () => {
    const normalClusters = await adapter.queryTermClusters(
      { objectKind: "entry", filter: {} },
      {
        userDepartment: "通用平台部",
        canSwitchScope: true,
      }
    );
    const orphanClusters = await adapter.queryTermClusters(
      { objectKind: "entry", filter: {}, includeSingletons: true },
      { userDepartment: "通用平台部", canSwitchScope: true }
    );

    expect(
      normalClusters.some((cluster) => cluster.members.some((member) => member.id === "orphan-09"))
    ).toBe(false);
    expect(
      orphanClusters.find((cluster) => cluster.members.some((member) => member.id === "orphan-09"))
        ?.members
    ).toHaveLength(1);
  });

  it("rounds the configured clustering threshold to an integer percentage", async () => {
    configCenterMockStore.update((current) => ({
      ...current,
      vectorScenes: current.vectorScenes.map((scene) =>
        scene.key === "glossary.cluster_qc" ? { ...scene, threshold: 0.55 } : scene
      ),
    }));
    await adapter.createTokenTerm({
      token: "abcdefghijklmnopqrst",
      standardTranslate: "01234567890123456789",
      forbiddenTranslates: [],
      language: "english",
      domain: "测试",
      visibleScope: "通用平台部",
    });
    await adapter.createTokenTerm({
      token: "abcdefghijkXXXXXXXXX",
      standardTranslate: "abcdefghijzzzzzzzzzz",
      forbiddenTranslates: [],
      language: "english",
      domain: "测试",
      visibleScope: "通用平台部",
    });

    const clusters = await adapter.reclusterTerms("token", {
      userDepartment: "通用平台部",
      canSwitchScope: true,
    });

    expect(
      clusters.some(
        (cluster) =>
          cluster.members.some((member) => member.text === "abcdefghijklmnopqrst") &&
          cluster.members.some((member) => member.text === "abcdefghijkXXXXXXXXX")
      )
    ).toBe(true);
  });

  it("does not expose cached cluster member or language references", async () => {
    const scope = { userDepartment: "通用平台部", canSwitchScope: true };
    const first = await adapter.queryTermClusters({ objectKind: "entry", filter: {} }, scope);
    expect(first.length).toBeGreaterThan(0);
    const firstCluster = first[0];
    if (!firstCluster) throw new Error("Expected an entry cluster");
    const firstMember = firstCluster.members[0];
    if (!firstMember) throw new Error("Expected a member in the entry cluster");
    const originalLanguages = [...firstCluster.languages];
    firstMember.text = "被外部修改";
    firstCluster.languages.push("russian");

    const second = await adapter.queryTermClusters({ objectKind: "entry", filter: {} }, scope);

    expect(second.length).toBeGreaterThan(0);
    const secondCluster = second[0];
    if (!secondCluster) throw new Error("Expected a cached entry cluster");
    const secondMember = secondCluster.members[0];
    if (!secondMember) throw new Error("Expected a cached member in the entry cluster");
    expect(secondMember.text).not.toBe("被外部修改");
    expect(secondCluster.languages).toEqual(originalLanguages);
  });

  it("approves conflict-free entry translations and returns QA row IDs for glossary conflicts", async () => {
    const before = await adapter.queryEntryConflicts({
      filter: { productId: "prod-develop", language: "english", view: "pending" },
      page: 1,
      pageSize: 20,
    });
    const conflict = before.items.find((item) => item.id === "ec-prod-develop-en-0001");
    expect(conflict).toBeDefined();
    if (!conflict) throw new Error("Expected the first generated glossary conflict");

    const result = await adapter.approveEntryTranslations([
      {
        productId: "prod-develop",
        entryId: conflict.entryId,
        term: conflict.term,
        language: "english",
        translation: conflict.productTranslate,
        comment: conflict.comment,
        source: conflict.source,
        updater: "审核员",
        updatedAt: "2026-12-14 12:00",
      },
      {
        productId: "prod-develop",
        entryId: "prod-develop-entry-0003",
        term: "新审核词条",
        language: "english",
        translation: "New Reviewed Entry",
        comment: "review contract",
        source: "review.ts",
        updater: "审核员",
        updatedAt: "2026-12-14 12:01",
      },
    ]);

    expect(result.approvedCount).toBe(1);
    expect(result.conflicts).toEqual([
      {
        productId: "prod-develop",
        entryId: conflict.entryId,
        conflictId: conflict.id,
      },
    ]);
    expect(
      entriesMockStore.get().patches["prod-develop"]?.["prod-develop-entry-0003"]?.translateStatus
    ).toBe("approved");
    expect(
      entriesMockStore.get().patches["prod-develop"]?.[conflict.entryId]?.translateStatus
    ).toBeUndefined();
    const termResult = await adapter.queryEntryTerms({
      filter: { keyword: "新审核词条", language: "english" },
      page: 1,
      pageSize: 20,
      userDepartment: "通用平台部",
      canSwitchScope: false,
    });
    expect(termResult.items).toHaveLength(1);

    const alternateEntryId = "prod-develop-entry-0008";
    const alternateResult = await adapter.approveEntryTranslations([
      {
        productId: "prod-develop",
        entryId: alternateEntryId,
        term: conflict.term,
        language: "english",
        translation: conflict.productTranslate,
        comment: "same glossary term, another product entry",
        source: "protection/soft-plate.ts",
        updater: "审核员",
        updatedAt: "2026-12-14 12:02",
      },
    ]);
    const dynamicConflictId = `ec-review-prod-develop-${alternateEntryId}-english`;
    expect(alternateResult.conflicts).toEqual([
      { productId: "prod-develop", entryId: alternateEntryId, conflictId: dynamicConflictId },
    ]);
    const selectedConflict = await adapter.queryEntryConflicts({
      filter: {
        productId: "prod-develop",
        language: "english",
        view: "pending",
        selectedIds: [dynamicConflictId],
      },
      page: 1,
      pageSize: 20,
    });
    expect(selectedConflict.items).toHaveLength(1);
    expect(selectedConflict.items[0]?.entryId).toBe(alternateEntryId);
  });

  it("builds and filters QA modules from entrySource paths", async () => {
    const tree = await adapter.getQaScopeTree();
    const products = tree
      .flatMap((company) => company.children ?? [])
      .flatMap((department) => department.children ?? []);
    const develop = products.find((product) => product.id === "prod-develop");
    expect(develop?.children?.some((module) => module.name === "develop/alarm_panel")).toBe(true);
    expect(develop?.children?.some((module) => module.name === "alarm_dict")).toBe(false);

    const scoped = await adapter.queryEntryConflicts({
      filter: {
        productId: "prod-develop",
        language: "english",
        view: "pending",
        moduleIds: ["prod-develop:alarm_panel"],
      },
      page: 1,
      pageSize: 20,
    });
    expect(scoped.total).toBeGreaterThan(0);
    expect(scoped.total).toBeLessThan(1008);
  });

  it("groups conflicts by term+comment lexicographically, auto-resolves on align, keeps rejected in pending, and toggles exempt", async () => {
    const filter = {
      productId: "prod-develop",
      language: "english" as const,
      view: "pending" as const,
    };
    const page1 = await adapter.queryEntryConflicts({ filter, page: 1, pageSize: 20 });
    expect(page1.pendingCount).toBe(1008);
    const excludedId = page1.items[0]?.id;
    expect(excludedId).toBeDefined();
    if (!excludedId) throw new Error("Expected at least one pending QA row");
    const withOneExcluded = await adapter.queryEntryConflicts({
      filter: { ...filter, excludedIds: [excludedId] },
      page: 1,
      pageSize: 20,
    });
    expect(withOneExcluded.total).toBe(page1.total - 1);
    expect(withOneExcluded.items.some((item) => item.id === excludedId)).toBe(false);

    // Lexicographical sorting by term+comment keeps same-(term, comment) items adjacent
    const firstGroupItems = page1.items.filter((i) => i.groupSize > 1);
    expect(firstGroupItems.length).toBeGreaterThanOrEqual(2);
    const first = firstGroupItems[0];
    const second = firstGroupItems[1];
    expect(first.groupKey).toBe(second.groupKey);

    // Reject keeps item inside pending list with translateStatus === "rejected"
    await adapter.rejectEntryConflicts({ mode: "include", ids: new Set([second.id]) }, filter);
    const afterReject = await adapter.queryEntryConflicts({ filter, page: 1, pageSize: 20 });
    expect(afterReject.pendingCount).toBe(1008);
    expect(afterReject.items.find((i) => i.id === second.id)?.translateStatus).toBe("rejected");

    // Align removes item from pending (auto-resolved) and writes dirty patch to entriesMockStore
    await adapter.alignEntryConflictsToStandard(
      { mode: "include", ids: new Set([first.id]) },
      filter
    );
    const afterAlign = await adapter.queryEntryConflicts({ filter, page: 1, pageSize: 20 });
    expect(afterAlign.pendingCount).toBe(1007);
    expect(afterAlign.syncedToEntriesCount).toBe(1);
    expect(entriesMockStore.get().dirtyByProduct["prod-develop"]).toContain(first.entryId);

    // Exempt moves item out of pending into exempt view
    await adapter.exemptEntryConflicts(
      { mode: "include", ids: new Set([second.id]) },
      filter,
      true
    );
    const exemptRes = await adapter.queryEntryConflicts({
      filter: { ...filter, view: "exempt" },
      page: 1,
      pageSize: 20,
    });
    expect(exemptRes.exemptCount).toBe(1);
    expect(exemptRes.items.some((i) => i.id === second.id)).toBe(true);
  });

  it("paginates entry and token QA by whole entity groups", async () => {
    const entryFilter = {
      productId: "prod-develop",
      language: "english" as const,
      view: "pending" as const,
    };
    const allEntryConflicts = await adapter.queryEntryConflicts({
      filter: entryFilter,
      page: 1,
      pageSize: 2000,
    });
    const entryGroups = groupConflictItems(allEntryConflicts.items);
    expect(entryGroups).toHaveLength(allEntryConflicts.groupTotal);
    const entryGroupPosition = entryGroups.findIndex(
      (group, index) => index > 0 && group.length > 1
    );
    expect(entryGroupPosition).toBeGreaterThan(0);
    const multiRowEntry = entryGroups[entryGroupPosition];
    if (!multiRowEntry) {
      throw new Error("Expected a multi-row entry QA group after the first group");
    }
    const firstEntryItem = multiRowEntry[0];
    if (!firstEntryItem) throw new Error("Expected an entry QA group item");

    const entryPageSize = 1;
    const entryPage = Math.floor(entryGroupPosition / entryPageSize) + 1;
    expect(entryPage).toBeGreaterThan(1);
    expect(entryPage).toBeLessThanOrEqual(Math.ceil(allEntryConflicts.groupTotal / entryPageSize));
    const entryGroupPage = await adapter.queryEntryConflicts({
      filter: entryFilter,
      page: entryPage,
      pageSize: entryPageSize,
    });
    expect(entryGroupPage.total).toBe(allEntryConflicts.total);
    expect(entryGroupPage.groupTotal).toBe(allEntryConflicts.groupTotal);
    expect(entryGroupPage.page).toBe(entryPage);
    expect(entryGroupPage.items).toHaveLength(multiRowEntry.length);
    expect(new Set(entryGroupPage.items.map((item) => item.groupKey))).toEqual(
      new Set([firstEntryItem.groupKey])
    );

    const tokenFilter = {
      productId: "prod-develop",
      language: "english" as const,
      view: "pending" as const,
    };
    const allTokenConflicts = await adapter.queryTokenConflicts({
      filter: tokenFilter,
      page: 1,
      pageSize: 2000,
    });
    const tokenGroups = groupConflictItems(allTokenConflicts.items);
    expect(tokenGroups).toHaveLength(allTokenConflicts.groupTotal);
    const tokenGroupPosition = tokenGroups.findIndex(
      (group, index) => index > 0 && group.length > 1
    );
    expect(tokenGroupPosition).toBeGreaterThan(0);
    const multiRowToken = tokenGroups[tokenGroupPosition];
    if (!multiRowToken) {
      throw new Error("Expected a multi-row token QA group after the first group");
    }
    const firstTokenItem = multiRowToken[0];
    if (!firstTokenItem) throw new Error("Expected a token QA group item");

    const tokenPageSize = 1;
    const tokenPage = Math.floor(tokenGroupPosition / tokenPageSize) + 1;
    expect(tokenPage).toBeGreaterThan(1);
    expect(tokenPage).toBeLessThanOrEqual(Math.ceil(allTokenConflicts.groupTotal / tokenPageSize));
    const tokenGroupPage = await adapter.queryTokenConflicts({
      filter: tokenFilter,
      page: tokenPage,
      pageSize: tokenPageSize,
    });
    expect(tokenGroupPage.total).toBe(allTokenConflicts.total);
    expect(tokenGroupPage.groupTotal).toBe(allTokenConflicts.groupTotal);
    expect(tokenGroupPage.page).toBe(tokenPage);
    expect(tokenGroupPage.items).toHaveLength(multiRowToken.length);
    expect(new Set(tokenGroupPage.items.map((item) => item.groupKey))).toEqual(
      new Set([firstTokenItem.groupKey])
    );
  });

  it("runs manual cluster discovery, accepts 光字牌 with forbidden words, and keeps localStorage lightweight", async () => {
    const before = await adapter.getClusterDiscoveryState();
    expect(before.snapshot.pendingCandidateCount).toBe(6);

    const afterRun = await adapter.runClusterDiscovery([], 10);
    expect(afterRun.snapshot.pendingCandidateCount).toBe(8);
    expect(afterRun.snapshot.runCount).toBe(1);

    const createdToken = await adapter.acceptClusterCandidate({
      candidateId: "cl-01",
      entityResolution: "new_token",
      selectedTranslates: {
        english: "Annunciator",
        russian: "Табло сигнализации",
        spanish: "Anunciador",
        french: "Voyant d'alarme",
      },
      addRejectedToForbidden: true,
      visibleScope: "通用平台部",
      domain: "告警信号",
    });

    expect(createdToken.token).toBe("光字牌");
    expect(createdToken.standardTranslate).toBe("Annunciator");
    expect(createdToken.forbiddenTranslates).toEqual(["Light Signal Board"]);

    // Cross-page delete 1001 entry terms & verify storage compactness + reset recovery
    const allSel = toggleSelectAll(createEmptySelection(), 1001);
    const delRes = await adapter.deleteEntryTerms(
      allSel,
      {},
      {
        userDepartment: "通用平台部",
        canSwitchScope: false,
      }
    );
    expect(delRes.deletedCount).toBe(1001);

    const rawStored = window.localStorage.getItem("tm_glossary_v1") ?? "";
    expect(rawStored.length).toBeLessThan(20_000);

    resetAllMockStores();
    const restored = await adapter.queryEntryTerms({
      filter: {},
      page: 1,
      pageSize: 20,
      userDepartment: "通用平台部",
      canSwitchScope: false,
    });
    expect(restored.total).toBe(1001);
  });

  it("keeps glossary writes available while blocking entries writes for archived QA products", async () => {
    const entryFilter = {
      productId: "prod-mon-cn-195",
      language: "english" as const,
      view: "pending" as const,
    };
    const entryPage = await adapter.queryEntryConflicts({
      filter: entryFilter,
      page: 1,
      pageSize: 20,
    });
    const entryConflict = entryPage.items[0];
    if (!entryConflict) throw new Error("Expected an archived entry conflict");

    const tokenFilter = {
      productId: "prod-mon-cn-195",
      language: "english" as const,
      view: "pending" as const,
    };
    const tokenPage = await adapter.queryTokenConflicts({
      filter: tokenFilter,
      page: 1,
      pageSize: 20,
    });
    const tokenConflict = tokenPage.items[0];
    if (!tokenConflict) throw new Error("Expected an archived token conflict");

    const entriesBefore = JSON.stringify(entriesMockStore.get());
    const archivedTerm = "归档产品术语库写入验证";
    const approval = await adapter.approveEntryTranslations([
      {
        productId: entryConflict.productId,
        entryId: entryConflict.entryId,
        term: archivedTerm,
        language: entryConflict.language,
        translation: "archived glossary only",
        comment: entryConflict.comment,
        source: entryConflict.source,
        updater: "测试",
        updatedAt: "2026-12-17 00:00",
      },
    ]);
    const aligned = await adapter.alignEntryConflictsToStandard(
      { mode: "include", ids: new Set([entryConflict.id]) },
      entryFilter
    );
    const rejectedEntry = await adapter.rejectEntryConflicts(
      { mode: "include", ids: new Set([entryConflict.id]) },
      entryFilter
    );
    const tweaked = await adapter.tweakEntryConflict(entryConflict.id, "改写后翻译");
    const calibrated = await adapter.calibrateTokenConflicts(
      { mode: "include", ids: new Set([tokenConflict.id]) },
      tokenFilter
    );
    const rejectedToken = await adapter.rejectTokenConflicts(
      { mode: "include", ids: new Set([tokenConflict.id]) },
      tokenFilter
    );

    expect(approval.approvedCount).toBe(1);
    const archivedTermResult = await adapter.queryEntryTerms({
      filter: { keyword: archivedTerm },
      page: 1,
      pageSize: 10,
      userDepartment: "通用平台部",
      canSwitchScope: true,
    });
    expect(archivedTermResult.items).toHaveLength(1);
    expect(archivedTermResult.items[0]?.translate).toBe("archived glossary only");
    expect(aligned.affectedCount).toBe(0);
    expect(rejectedEntry.affectedCount).toBe(0);
    expect(tweaked.affectedCount).toBe(0);
    expect(calibrated.affectedCount).toBe(0);
    expect(rejectedToken.affectedCount).toBe(0);
    expect(JSON.stringify(entriesMockStore.get())).toBe(entriesBefore);
  });

  it("returns the active configured orphan ratio", async () => {
    const configuredRatio = 0.63;
    configCenterMockStore.update((current) => ({
      ...current,
      vectorScenes: current.vectorScenes.map((scene) =>
        scene.key === "glossary.cluster_qc"
          ? {
              ...scene,
              clusterOptions: {
                ...scene.clusterOptions,
                orphanRatioThreshold: configuredRatio,
              },
            }
          : scene
      ),
    }));

    const result = await adapter.queryOrphanCleanup({
      userDepartment: "通用平台部",
      canSwitchScope: false,
    });

    expect(result.thresholds.ratio).toBe(configuredRatio);
  });

  it("keeps Comment-only semantic results across all selected languages while honoring other filters", async () => {
    const entries = await adapter.querySimilarEntryTerms(
      {
        keyword: "通道通讯状态",
        language: "",
        threshold: 100,
        field: "comment",
        visibleScope: "通用平台部",
      },
      { userDepartment: "通用平台部", canSwitchScope: false }
    );
    const russianEntries = await adapter.querySimilarEntryTerms(
      {
        keyword: "通道通讯状态",
        language: "russian",
        threshold: 100,
        field: "comment",
        visibleScope: "通用平台部",
      },
      { userDepartment: "通用平台部", canSwitchScope: false }
    );
    const tokens = await adapter.querySimilarTokenTerms(
      {
        keyword: "自动控制相关术语说明",
        language: "",
        threshold: 100,
        field: "comment",
        visibleScope: "通用平台部",
        modules: ["自动控制"],
      },
      { userDepartment: "通用平台部", canSwitchScope: false }
    );

    expect(entries.some(({ term }) => term.language === "russian")).toBe(true);
    expect(russianEntries.length).toBeGreaterThan(0);
    expect(russianEntries.every(({ term }) => term.language === "russian")).toBe(true);
    expect(tokens.some(({ term }) => term.language === "russian")).toBe(true);
    expect(tokens.every(({ term }) => term.visibleScope === "通用平台部")).toBe(true);
    expect(tokens.every(({ term }) => term.domain === "自动控制")).toBe(true);
  });
});
