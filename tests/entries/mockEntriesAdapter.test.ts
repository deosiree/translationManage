import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MockEntriesAdapter } from "@/modules/entries/adapters/mockEntriesAdapter";
import {
  glossaryMockStore,
  MockGlossaryAdapter,
} from "@/modules/glossary/adapters/mockGlossaryAdapter";
import { resetAllMockStores } from "@/shared/mock/storage";

describe("entries MockEntriesAdapter", () => {
  beforeEach(() => {
    resetAllMockStores();
  });

  afterEach(() => {
    resetAllMockStores();
  });

  it("provides 3-tier tree with 3x1001 products and empty remaining products", async () => {
    const adapter = new MockEntriesAdapter();
    const tree = await adapter.getProductTree();
    expect(tree.map((c) => c.name)).toEqual(["思源宏瑞", "清能", "中研院"]);

    for (const pid of ["prod-develop", "prod-mon-cn-1120", "prod-mon-620"]) {
      const res = await adapter.queryEntries({
        productId: pid,
        filter: {},
        page: 1,
        pageSize: 20,
      });
      expect(res.total).toBe(1001);
      expect(res.items.length).toBe(20);
    }

    const emptyRes = await adapter.queryEntries({
      productId: "prod-cloud",
      filter: {},
      page: 1,
      pageSize: 20,
    });
    expect(emptyRes.total).toBe(0);
    expect(emptyRes.items).toEqual([]);
  });

  it("filters by includeIds using exact entry IDs", async () => {
    const adapter = new MockEntriesAdapter();
    const all = await adapter.queryEntries({
      productId: "prod-develop",
      filter: {},
      page: 1,
      pageSize: 3,
    });
    const first = all.items[0];
    const third = all.items[2];
    expect(first).toBeDefined();
    expect(third).toBeDefined();
    if (!first || !third) return;

    const included = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { includeIds: [first.id, third.id, `${first.id}-extra`] },
      page: 1,
      pageSize: 20,
    });

    expect(included.items.map((entry) => entry.id)).toEqual([first.id, third.id]);
    expect(included.total).toBe(2);
  });

  it("filters by combination including byte length and stores lightweight patches", async () => {
    const adapter = new MockEntriesAdapter();
    const filtered = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { entry: "电压", language: "english", maxByteLimit: 70 },
      page: 1,
      pageSize: 20,
    });
    expect(filtered.total).toBeGreaterThan(0);
    expect(filtered.items.every((item) => item.entry.includes("电压"))).toBe(true);

    const first = filtered.items[0];
    await adapter.updateEntryPatch("prod-develop", first.id, {
      translations: { english: "Updated busbar voltage" },
    });

    const afterEdit = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { entry: first.key, exactMatch: true },
      page: 1,
      pageSize: 20,
    });
    expect(afterEdit.dirtyCount).toBe(1);
    expect(afterEdit.items[0]?.translations.english).toBe("Updated busbar voltage");

    const storedPayload = window.localStorage.getItem("tm_entries_v1") ?? "";
    expect(storedPayload.length).toBeLessThan(5000);

    const committed = await adapter.commitProductChanges("prod-develop", "freeze");
    expect(committed.committedCount).toBe(1);

    const afterCommit = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { entry: first.key, exactMatch: true },
      page: 1,
      pageSize: 20,
    });
    expect(afterCommit.dirtyCount).toBe(0);
    expect(afterCommit.items[0]?.translations.english).toBe("Updated busbar voltage");

    resetAllMockStores();
    const afterReset = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { entry: first.key, exactMatch: true },
      page: 1,
      pageSize: 20,
    });
    expect(afterReset.items[0]?.translations.english).not.toBe("Updated busbar voltage");
  });

  it("filters by product module and returns rejected translations to pending review after edits", async () => {
    const adapter = new MockEntriesAdapter();
    const modules = await adapter.getProductModules("prod-develop");
    expect(modules.length).toBeGreaterThan(1);

    const modulePage = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { moduleNames: [modules[0] ?? ""] },
      page: 1,
      pageSize: 100,
    });
    expect(modulePage.total).toBeGreaterThan(0);
    expect(
      modulePage.items.every((item) => item.entrySource.replace(/\.[^.]+$/, "") === modules[0])
    ).toBe(true);

    const rejectedPage = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { translateStatus: "rejected" },
      page: 1,
      pageSize: 1,
    });
    const rejected = rejectedPage.items[0];
    expect(rejected).toBeDefined();
    if (!rejected) return;

    const updated = await adapter.updateEntryPatch("prod-develop", rejected.id, {
      translations: { english: `${rejected.translations.english} revised` },
    });
    expect(updated.translateStatus).toBe("pending_review");
  });

  it("pre-translates selected entries with a review status without storing generated selections", async () => {
    const adapter = new MockEntriesAdapter();
    const entry = (
      await adapter.queryEntries({
        productId: "prod-develop",
        filter: {},
        page: 1,
        pageSize: 1,
      })
    ).items[0];
    expect(entry).toBeDefined();
    if (!entry) return;

    const result = await adapter.preTranslateEntries(
      "prod-develop",
      [entry.id],
      ["english"],
      "pending_review"
    );
    expect(result.updatedCount).toBe(1);
    const updated = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { entry: entry.key, exactMatch: true },
      page: 1,
      pageSize: 1,
    });
    expect(updated.items[0]?.translateStatus).toBe("pending_review");
    expect(updated.items[0]?.translations.english).toContain("Mock english:");
    expect((window.localStorage.getItem("tm_entries_v1") ?? "").length).toBeLessThan(5000);
  });

  it("requires at least one target language before applying a review status", async () => {
    const adapter = new MockEntriesAdapter();
    const entry = (
      await adapter.queryEntries({
        productId: "prod-develop",
        filter: {},
        page: 1,
        pageSize: 1,
      })
    ).items[0];
    expect(entry).toBeDefined();
    if (!entry) return;

    await expect(
      adapter.preTranslateEntries(entry.productId, [entry.id], [], "approved")
    ).rejects.toThrow("请至少选择一个目标语种");
    const after = await adapter.queryEntries({
      productId: entry.productId,
      filter: { entry: entry.key, exactMatch: true },
      page: 1,
      pageSize: 1,
    });
    expect(after.items[0]?.translateStatus).toBe(entry.translateStatus);
  });

  it("checks every selected language before approving a pre-translation", async () => {
    const adapter = new MockEntriesAdapter();
    const glossary = new MockGlossaryAdapter();
    const entry = (
      await adapter.queryEntries({
        productId: "prod-develop",
        filter: {},
        page: 1,
        pageSize: 1,
      })
    ).items[0];
    expect(entry).toBeDefined();
    if (!entry) return;

    const languages = ["english", "russian"] as const;
    const injectedTerms = languages.map((language) => ({
      id: `review-multilang-${language}`,
      term: entry.entry,
      translate: `Standard ${language}`,
      language,
      visibleScope: "通用平台部" as const,
      reviewer: "审核员",
      referenceCount: 1,
      comment: entry.comment,
      updatedAt: entry.updatedAt,
    }));
    glossaryMockStore.update((state) => ({
      ...state,
      addedEntryTerms: [...injectedTerms, ...state.addedEntryTerms],
    }));

    const result = await adapter.preTranslateEntries(
      entry.productId,
      [entry.id],
      languages,
      "approved"
    );

    expect(result.conflicts).toHaveLength(languages.length);
    expect(new Set(result.conflicts.map((conflict) => conflict.conflictId)).size).toBe(
      languages.length
    );
    const updated = await adapter.queryEntries({
      productId: entry.productId,
      filter: { entry: entry.key, exactMatch: true },
      page: 1,
      pageSize: 1,
    });
    expect(updated.items[0]?.translateStatus).toBe("pending_review");

    for (const language of languages) {
      const qa = await glossary.queryEntryConflicts({
        filter: { productId: entry.productId, language, view: "pending" },
        page: 1,
        pageSize: 2000,
      });
      expect(qa.items.some((item) => item.entryId === entry.id)).toBe(true);
    }
  });
});
