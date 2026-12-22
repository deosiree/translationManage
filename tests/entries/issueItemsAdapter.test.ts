import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  entriesIssueItemsStore,
  entriesMockStore,
  MockEntriesAdapter,
} from "@/modules/entries/adapters/mockEntriesAdapter";
import type { EntryIssueRuleFilterValue, EntryQueryFilter } from "@/modules/entries/domain/types";
import { resetAllMockStores } from "@/shared/mock/storage";

async function queryAll(
  adapter: MockEntriesAdapter,
  filter: EntryQueryFilter,
  productId = "prod-develop"
) {
  return adapter.queryEntries({ productId, filter, page: 1, pageSize: 2000 });
}

describe("entries issue items adapter integration", () => {
  beforeEach(() => {
    resetAllMockStores();
  });

  afterEach(() => {
    resetAllMockStores();
  });

  it("exposes seed issue items without changing generated entry text or translations", async () => {
    const adapter = new MockEntriesAdapter();
    const all = await queryAll(adapter, {});
    const entry = all.items.find((item) => item.id === "prod-develop-entry-0002");
    expect(entry?.issueItems).toEqual([
      {
        ruleId: "missing_translation",
        ruleLabel: "缺少翻译",
        languages: ["russian", "spanish"],
        reason: "必需语言译文缺失或聚合文本为空。",
      },
    ]);
    expect(entry?.translations.russian.length).toBeGreaterThan(0);
    expect(entry?.translations.spanish.length).toBeGreaterThan(0);
  });

  it("filters all 8 issue rule options with OR, any and language intersection semantics", async () => {
    const adapter = new MockEntriesAdapter();
    const any = await queryAll(adapter, { issueRules: ["any"] });
    expect(any.total).toBe(8);
    expect(any.items.map((item) => item.id).sort()).toEqual([
      "prod-develop-entry-0002",
      "prod-develop-entry-0003",
      "prod-develop-entry-0004",
      "prod-develop-entry-0005",
      "prod-develop-entry-0006",
      "prod-develop-entry-0007",
      "prod-develop-entry-0008",
      "prod-develop-entry-0009",
    ]);

    const missing = await queryAll(adapter, { issueRules: ["missing_translation"] });
    expect(missing.items.map((item) => item.id).sort()).toEqual([
      "prod-develop-entry-0002",
      "prod-develop-entry-0004",
    ]);

    const orResult = await queryAll(adapter, {
      issueRules: ["missing_translation", "consecutive_spaces"],
    });
    expect(orResult.items.map((item) => item.id).sort()).toEqual([
      "prod-develop-entry-0002",
      "prod-develop-entry-0003",
      "prod-develop-entry-0004",
    ]);

    const eachRule: [EntryIssueRuleFilterValue, string][] = [
      ["display_anomalies", "prod-develop-entry-0005"],
      ["language_purity", "prod-develop-entry-0006"],
      ["placeholder_consistency", "prod-develop-entry-0007"],
      ["entry_uniqueness", "prod-develop-entry-0008"],
      ["entity_disambiguation", "prod-develop-entry-0009"],
    ];
    for (const [ruleId, expectedId] of eachRule) {
      const result = await queryAll(adapter, { issueRules: [ruleId] });
      expect(result.items.map((item) => item.id)).toContain(expectedId);
    }

    const anyFrench = await queryAll(adapter, { issueRules: ["any"], languages: ["french"] });
    expect(anyFrench.items.map((item) => item.id).sort()).toEqual([
      "prod-develop-entry-0004",
      "prod-develop-entry-0005",
    ]);

    const missingFrench = await queryAll(adapter, {
      issueRules: ["missing_translation"],
      languages: ["french"],
    });
    expect(missingFrench.items.map((item) => item.id)).toEqual(["prod-develop-entry-0004"]);

    const spacesFrench = await queryAll(adapter, {
      issueRules: ["consecutive_spaces"],
      languages: ["french"],
    });
    expect(spacesFrench.total).toBe(0);
  });

  it("ignores legacy completeness filter fields", async () => {
    const adapter = new MockEntriesAdapter();
    const legacy = { completeness: "missing" } as unknown as EntryQueryFilter;
    const result = await queryAll(adapter, legacy);
    expect(result.total).toBe(1001);
  });

  it("recalculates the whole product after an inline edit and overwrites seed items", async () => {
    const adapter = new MockEntriesAdapter();
    await adapter.updateEntryPatch("prod-develop", "prod-develop-entry-0001", {
      translations: { english: "Edited  two  spaces" },
    });

    const after = await queryAll(adapter, {});
    const edited = after.items.find((item) => item.id === "prod-develop-entry-0001");
    expect(edited?.issueItems?.some((item) => item.ruleId === "consecutive_spaces")).toBe(true);
    const seedOverwritten = after.items.find((item) => item.id === "prod-develop-entry-0002");
    expect(seedOverwritten?.issueItems?.some((item) => item.ruleId === "missing_translation")).toBe(
      false
    );
    const stored = entriesIssueItemsStore.get();
    expect(stored.overrides["prod-develop"]?.["prod-develop-entry-0002"]).toBeDefined();
    expect(stored.imported["prod-develop"]).toBeUndefined();

    const untouchedProduct = await adapter.queryEntries({
      productId: "prod-mon-620",
      filter: { issueRules: ["any"] },
      page: 1,
      pageSize: 2000,
    });
    expect(untouchedProduct.total).toBe(0);
  });

  it("keeps entries store small and recalculates once per batch write", async () => {
    const adapter = new MockEntriesAdapter();
    const updateSpy = vi.spyOn(entriesIssueItemsStore, "update");
    const updated = await adapter.updateEntryPatches("prod-develop", [
      {
        entryId: "prod-develop-entry-0001",
        patch: { translations: { english: "Batch  one" } },
      },
      {
        entryId: "prod-develop-entry-0002",
        patch: { translations: { english: "Batch  two" } },
      },
    ]);
    expect(updated).toHaveLength(2);
    expect(updateSpy).toHaveBeenCalledTimes(1);
    updateSpy.mockRestore();
    const after = await queryAll(adapter, {});
    const edited = after.items.filter(
      (item) => item.id === "prod-develop-entry-0001" || item.id === "prod-develop-entry-0002"
    );
    expect(
      edited.every((entry) =>
        entry.issueItems?.some((item) => item.ruleId === "consecutive_spaces")
      )
    ).toBe(true);
    const entriesStored = window.localStorage.getItem("tm_entries_v1") ?? "";
    expect(entriesStored.length).toBeLessThan(5000);
    expect(JSON.parse(entriesStored).version).toBe(3);
    expect(window.localStorage.getItem("tm_entries_issue_items_v1")).toContain('"version":1');
    expect(
      entriesMockStore.get().patches["prod-develop"]?.["prod-develop-entry-0001"]
    ).toBeDefined();
  });

  it("syncs CI report rows into entry issue items and imports once on first Git sync", async () => {
    const adapter = new MockEntriesAdapter();
    const rows = await adapter.loadIssueReportRows("prod-develop");
    expect(rows.length).toBe(4);
    const result = await adapter.syncIssueReportToEntries("prod-develop");
    expect(result.issueEntryCount).toBe(4);
    expect(entriesIssueItemsStore.get().imported["prod-develop"]).toBe(true);

    const page = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { issueRules: ["any"] },
      page: 1,
      pageSize: 2000,
    });
    const byId = new Map(page.items.map((item) => [item.id, item.issueItems ?? []]));
    expect(byId.get("prod-develop-entry-0001")?.[0]).toMatchObject({
      ruleId: "missing_translation",
      languages: ["russian"],
    });
    expect(byId.get("prod-develop-entry-0002")?.[0]).toMatchObject({
      ruleId: "consecutive_spaces",
      languages: ["english", "spanish"],
    });
    expect(byId.get("prod-develop-entry-0003")?.[0]).toMatchObject({
      ruleId: "display_anomalies",
      languages: ["french"],
    });
    expect(byId.get("prod-develop-entry-0004")?.[0]).toMatchObject({
      ruleId: "entity_disambiguation",
      languages: ["english"],
    });

    const fresh = new MockEntriesAdapter();
    await fresh.syncWithGit("prod-mon-620");
    expect(entriesIssueItemsStore.get().imported["prod-mon-620"]).toBe(true);
    const synced = await fresh.queryEntries({
      productId: "prod-mon-620",
      filter: { issueRules: ["any"] },
      page: 1,
      pageSize: 10,
    });
    expect(synced.total).toBeGreaterThan(0);
  });

  it("recalculates after pre-translate fills a blank translation", async () => {
    const adapter = new MockEntriesAdapter();
    const beforeAll = await queryAll(adapter, {});
    const before = beforeAll.items.find((item) => item.id === "prod-develop-entry-0004");
    expect(before?.issueItems?.some((item) => item.ruleId === "missing_translation")).toBe(true);
    await adapter.preTranslate({
      productIds: ["prod-develop"],
      entryIds: ["prod-develop-entry-0004"],
      languages: ["english"],
      config: {
        source: "machine",
        languages: ["english"],
        machineEngine: "deepl",
        strategy: { conflictPolicy: "source", blankPolicy: "fill_non_blank" },
        status: "pending_review",
      },
      strategy: { conflictPolicy: "source", blankPolicy: "fill_non_blank" },
      status: "pending_review",
    });
    const afterAll = await queryAll(adapter, {});
    const after = afterAll.items.find((item) => item.id === "prod-develop-entry-0004");
    const missing = after?.issueItems?.find((item) => item.ruleId === "missing_translation");
    expect(missing?.languages).not.toContain("english");
    expect(entriesIssueItemsStore.get().overrides["prod-develop"]).toBeDefined();
  });
});
