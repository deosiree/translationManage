import { afterEach, describe, expect, it } from "vitest";
import { MockEntriesAdapter } from "@/modules/entries/adapters/mockEntriesAdapter";
import { resetAllMockStores } from "@/shared/mock/storage";

describe("DP-05 pending commit validation & diff-only submission (INV-05)", () => {
  afterEach(() => {
    resetAllMockStores();
  });

  it("reports no changes cleanly for a synced product with zero local edits", async () => {
    const adapter = new MockEntriesAdapter();
    const result = await adapter.getPendingCommitChanges("prod-mon-620");
    expect(result.isGitBound).toBe(true);
    expect(result.hasChanges).toBe(false);
    expect(result.changes).toEqual([]);
    expect(result.summaryMessage).toContain("无");
  });

  it("returns ONLY changed entry cells (with before/after values) and clears them after commit", async () => {
    const adapter = new MockEntriesAdapter();
    const page = await adapter.queryEntries({
      productId: "prod-mon-620",
      filter: {},
      page: 1,
      pageSize: 5,
    });
    const first = page.items[0];
    if (!first) throw new Error("Expected first entry");
    const originalEnglish = first.translations.english;

    await adapter.updateEntryPatch("prod-mon-620", first.id, {
      translations: { english: "Committed New English" },
    });

    const beforeCommit = await adapter.getPendingCommitChanges("prod-mon-620");
    expect(beforeCommit.hasChanges).toBe(true);
    expect(beforeCommit.changes).toHaveLength(1);
    expect(beforeCommit.changes[0]).toMatchObject({
      entryId: first.id,
      language: "english",
      beforeValue: originalEnglish,
      afterValue: "Committed New English",
    });

    await adapter.commitToGit("prod-mon-620", "feat(i18n): update entry 1", "张工");

    const afterCommit = await adapter.getPendingCommitChanges("prod-mon-620");
    expect(afterCommit.hasChanges).toBe(false);
    expect(afterCommit.changes).toEqual([]);

    const gitState = await adapter.getGitSyncState("prod-mon-620");
    expect(gitState.aheadCount).toBeGreaterThanOrEqual(1);
  });

  it("reports unbound status for products not bound to Git", async () => {
    const adapter = new MockEntriesAdapter();
    const result = await adapter.getPendingCommitChanges("prod-cloud");
    expect(result.isGitBound).toBe(false);
    expect(result.hasChanges).toBe(false);
  });
});
