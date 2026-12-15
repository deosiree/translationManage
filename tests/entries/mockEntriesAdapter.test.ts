import { describe, expect, it } from "vitest";
import { MockEntriesAdapter } from "@/modules/entries/adapters/mockEntriesAdapter";
import { resetAllMockStores } from "@/shared/mock/storage";

describe("entries MockEntriesAdapter", () => {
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

  it("filters strictly by real entry IDs when includeIds is present", async () => {
    const adapter = new MockEntriesAdapter();
    const initial = await adapter.queryEntries({
      productId: "prod-develop",
      filter: {},
      page: 1,
      pageSize: 2,
    });
    const entryId = initial.items[0]?.id;
    expect(entryId).toBeDefined();
    if (!entryId) return;
    const filtered = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { includeIds: [entryId, "not-a-real-entry-id"] },
      page: 1,
      pageSize: 20,
    });
    expect(filtered.items.map((entry) => entry.id)).toEqual([entryId]);
    expect(filtered.total).toBe(1);
  });
});
