import { beforeEach, describe, expect, it } from "vitest";
import { entriesMockStore } from "@/modules/entries/adapters/mockEntriesAdapter";
import { MockGlossaryAdapter } from "@/modules/glossary/adapters/mockGlossaryAdapter";
import { resetAllMockStores } from "@/shared/mock/storage";
import { createEmptySelection, toggleSelectAll } from "@/shared/selection/crossPageSelection";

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

  it("supports one-step pending approval syncing into entry terms and entriesMockStore", async () => {
    const pendingBefore = await adapter.queryPendingReviewEntries({
      filter: {},
      page: 1,
      pageSize: 20,
    });
    expect(pendingBefore.total).toBeGreaterThan(0);
    const target = pendingBefore.items[0];

    const approveRes = await adapter.approvePendingEntries(
      { mode: "include", ids: new Set([target.id]) },
      {},
      "系统管理员",
      "通用平台部"
    );
    expect(approveRes.approvedCount).toBe(1);

    const termsAfter = await adapter.queryEntryTerms({
      filter: { keyword: target.term },
      page: 1,
      pageSize: 20,
      userDepartment: "通用平台部",
      canSwitchScope: false,
    });
    expect(termsAfter.items.some((item) => item.term === target.term)).toBe(true);
    expect(
      entriesMockStore.get().patches[target.productId]?.[target.entryId]?.translateStatus
    ).toBe("approved");
  });

  it("groups conflicts by term+comment lexicographically, auto-resolves on align, keeps rejected in pending, and toggles exempt", async () => {
    const filter = {
      productId: "prod-develop",
      language: "english" as const,
      view: "pending" as const,
    };
    const page1 = await adapter.queryEntryConflicts({ filter, page: 1, pageSize: 20 });
    expect(page1.pendingCount).toBe(1008);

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
});
