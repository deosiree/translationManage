import { afterEach, describe, expect, it } from "vitest";
import { MockEntriesAdapter } from "@/modules/entries/adapters/mockEntriesAdapter";
import { resetAllMockStores } from "@/shared/mock/storage";

describe("DP-06 pure Git-to-Git version diff (INV-06)", () => {
  afterEach(() => {
    resetAllMockStores();
  });

  it("compares two distinct Git commits and returns zero items when base === target", async () => {
    const adapter = new MockEntriesAdapter();
    const diff = await adapter.getGitVersionDiff("prod-develop");
    expect(diff.isGitBound).toBe(true);
    expect(diff.commits.length).toBeGreaterThanOrEqual(2);
    expect(diff.baseCommit).not.toBeNull();
    expect(diff.targetCommit).not.toBeNull();
    expect(diff.baseCommit?.hash).not.toBe(diff.targetCommit?.hash);
    expect(diff.items.length).toBeGreaterThan(0);

    // 同一 Git 版本自比对：差异必须为空
    const sameCommit = diff.commits[0];
    if (!sameCommit) throw new Error("Expected first commit");
    const selfDiff = await adapter.getGitVersionDiff(
      "prod-develop",
      sameCommit.hash,
      sameCommit.hash
    );
    expect(selfDiff.items).toEqual([]);
  });

  it("is completely isolated from local DB uncommitted edits (never mixes DB dirty state)", async () => {
    const adapter = new MockEntriesAdapter();
    const initial = await adapter.getGitVersionDiff("prod-develop");
    const firstItem = initial.items[0];
    if (!firstItem) throw new Error("Expected first diff item");

    // 修改本地 DB 未提交译文
    await adapter.updateEntryPatch("prod-develop", firstItem.entryId, {
      translations: {
        english: "LOCAL_DB_DIRTY_SHOULD_NOT_APPEAR_IN_GIT_DIFF",
        russian: "LOCAL_DB_DIRTY_RU",
      },
    });

    const afterDirtyEdit = await adapter.getGitVersionDiff(
      "prod-develop",
      initial.baseCommit?.hash,
      initial.targetCommit?.hash
    );
    expect(afterDirtyEdit.items).toEqual(initial.items);
    expect(
      afterDirtyEdit.items.some(
        (item) =>
          item.baseVersionTranslation.includes("LOCAL_DB_DIRTY") ||
          item.targetVersionTranslation.includes("LOCAL_DB_DIRTY")
      )
    ).toBe(false);
  });

  it("supports module scoping and returns empty for unbound products", async () => {
    const adapter = new MockEntriesAdapter();
    const unbound = await adapter.getGitVersionDiff("prod-cloud");
    expect(unbound.isGitBound).toBe(false);
    expect(unbound.items).toEqual([]);

    const scoped = await adapter.getGitVersionDiff(
      "prod-develop",
      undefined,
      undefined,
      "alarm_panel.ts"
    );
    expect(scoped.items.length).toBeGreaterThan(0);
    expect(scoped.items.every((item) => item.entrySource === "alarm_panel.ts")).toBe(true);
  });
});
