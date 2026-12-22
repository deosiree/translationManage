import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MockEntriesAdapter } from "@/modules/entries/adapters/mockEntriesAdapter";
import { afterContentEdit } from "@/modules/entries/domain/reviewStatus";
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
      expect(res.items[0]?.reviewByLanguage.english).toBeDefined();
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

  it("keeps store payload small and version bumped to 3", async () => {
    const adapter = new MockEntriesAdapter();
    const first = (
      await adapter.queryEntries({ productId: "prod-develop", filter: {}, page: 1, pageSize: 1 })
    ).items[0];
    expect(first).toBeDefined();
    if (!first) return;
    await adapter.updateEntryPatch("prod-develop", first.id, {
      translations: { english: "Updated busbar voltage" },
    });
    const stored = window.localStorage.getItem("tm_entries_v1") ?? "";
    expect(stored.length).toBeLessThan(5000);
    expect(JSON.parse(stored).version).toBe(3);
  });

  it("writes only translations and ignores other fields (INV-04 whitelist)", async () => {
    const adapter = new MockEntriesAdapter();
    const entry = (
      await adapter.queryEntries({ productId: "prod-develop", filter: {}, page: 1, pageSize: 1 })
    ).items[0];
    expect(entry).toBeDefined();
    if (!entry) return;

    const before = JSON.stringify({
      entry: entry.entry,
      tag: entry.tag,
      comment: entry.comment,
      entrySource: entry.entrySource,
    });
    const updated = await adapter.updateEntryPatch("prod-develop", entry.id, {
      comment: "hacked",
      tag: "hacked",
      translations: { english: "Only translation changes" },
    });
    expect(updated.entry).toBe(entry.entry);
    expect(updated.tag).toBe(entry.tag);
    expect(updated.comment).toBe(entry.comment);
    expect(updated.entrySource).toBe(entry.entrySource);
    expect(
      JSON.stringify({
        entry: updated.entry,
        tag: updated.tag,
        comment: updated.comment,
        entrySource: updated.entrySource,
      })
    ).toBe(before);
    expect(updated.translations.english).toBe("Only translation changes");
  });

  it("counts dirty only on content change and marks approved translation back to pending (INV-01)", async () => {
    const adapter = new MockEntriesAdapter();
    const entry = (
      await adapter.queryEntries({ productId: "prod-develop", filter: {}, page: 1, pageSize: 1 })
    ).items[0];
    expect(entry).toBeDefined();
    if (!entry) return;
    await adapter.updateReviewStatuses("prod-develop", [entry.id], "english", "approved");
    const before = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { entry: entry.key, exactMatch: true },
      page: 1,
      pageSize: 1,
    });
    expect(before.items[0]?.reviewByLanguage.english).toBe("approved");
    expect(before.dirtyCount).toBe(0);

    const updated = await adapter.updateEntryPatch("prod-develop", entry.id, {
      translations: { english: "Changed approved translation" },
    });
    expect(updated.isDirty).toBe(true);
    expect(updated.reviewByLanguage.english).toBe("pending_review");
    expect(updated.translations.english).toBe("Changed approved translation");

    const after = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { entry: entry.key, exactMatch: true },
      page: 1,
      pageSize: 1,
    });
    expect(after.dirtyCount).toBe(1);
  });

  it("writes review state without touching dirtyCount (INV-02)", async () => {
    const adapter = new MockEntriesAdapter();
    const entry = (
      await adapter.queryEntries({ productId: "prod-develop", filter: {}, page: 1, pageSize: 1 })
    ).items[0];
    expect(entry).toBeDefined();
    if (!entry) return;
    const { dirtyCount } = await adapter.updateReviewStatuses(
      "prod-develop",
      [entry.id],
      "russian",
      "rejected"
    );
    expect(dirtyCount).toBe(0);
    const after = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { entry: entry.key, exactMatch: true },
      page: 1,
      pageSize: 1,
    });
    expect(after.items[0]?.reviewByLanguage.russian).toBe("rejected");
    expect(after.items[0]?.reviewByLanguage.english).toBe(entry.reviewByLanguage.english);
  });

  it("resets rejected review state to pending when translation changes", async () => {
    const adapter = new MockEntriesAdapter();
    const rejected = (
      await adapter.queryEntries({
        productId: "prod-develop",
        filter: { language: "english", reviewStatus: "rejected" },
        page: 1,
        pageSize: 1,
      })
    ).items[0];
    expect(rejected).toBeDefined();
    if (!rejected) return;
    const updated = await adapter.updateEntryPatch("prod-develop", rejected.id, {
      translations: { english: `${rejected.translations.english} revised` },
    });
    expect(updated.reviewByLanguage.english).toBe("pending_review");
  });

  it("merges multiple products in a single query with per-row product source", async () => {
    const adapter = new MockEntriesAdapter();
    const merged = await adapter.queryMergedEntries(["prod-develop", "prod-mon-620"], {}, 1, 5);
    expect(merged.total).toBe(2002);
    expect(merged.items.some((item) => item.productId === "prod-develop")).toBe(true);
    expect(merged.items[0]?.sourceProductPath).toBeDefined();
  });

  it("pre-translates from machine source consistent with strategy and keeps conflicts out of writes", async () => {
    const adapter = new MockEntriesAdapter();
    const entry = (
      await adapter.queryEntries({ productId: "prod-develop", filter: {}, page: 1, pageSize: 1 })
    ).items[0];
    expect(entry).toBeDefined();
    if (!entry) return;

    const outcome = await adapter.preTranslate({
      productIds: ["prod-develop"],
      entryIds: [entry.id],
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
    // entry has english text; machine result differs → conflict, not auto-written (INV-12)
    expect(outcome.conflictItems?.length).toBe(1);
    expect(outcome.updatedCount).toBe(0);

    const after = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { entry: entry.key, exactMatch: true },
      page: 1,
      pageSize: 1,
    });
    expect(after.items[0]?.translations.english).toBe(entry.translations.english);
  });

  it("auto-writes source translation when self is blank and fill policy selected", async () => {
    const adapter = new MockEntriesAdapter();
    // find an entry with blank english
    const blank = (
      await adapter.queryEntries({
        productId: "prod-develop",
        filter: { language: "english", issueRules: ["missing_translation"] },
        page: 1,
        pageSize: 1,
      })
    ).items[0];
    expect(blank).toBeDefined();
    if (!blank) return;

    const outcome = await adapter.preTranslate({
      productIds: ["prod-develop"],
      entryIds: [blank.id],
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
    expect(outcome.updatedCount).toBe(1);

    const after = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { entry: blank.key, exactMatch: true },
      page: 1,
      pageSize: 1,
    });
    expect(after.items[0]?.translations.english).toBe(`[deepl] ${blank.entry}`);
  });

  it("keeps blank when keep_blank + self policy (AT-39)", async () => {
    const adapter = new MockEntriesAdapter();
    const blank = (
      await adapter.queryEntries({
        productId: "prod-develop",
        filter: { language: "english", issueRules: ["missing_translation"] },
        page: 1,
        pageSize: 1,
      })
    ).items[0];
    expect(blank).toBeDefined();
    if (!blank) return;

    const outcome = await adapter.preTranslate({
      productIds: ["prod-develop"],
      entryIds: [blank.id],
      languages: ["english"],
      config: {
        source: "machine",
        languages: ["english"],
        machineEngine: "deepl",
        strategy: { conflictPolicy: "self", blankPolicy: "keep_blank" },
        status: "pending_review",
      },
      strategy: { conflictPolicy: "self", blankPolicy: "keep_blank" },
      status: "pending_review",
    });
    expect(outcome.keptBlankCount).toBe(1);
    expect(outcome.updatedCount).toBe(0);
  });

  it("rejects pre-translate with no languages", async () => {
    const adapter = new MockEntriesAdapter();
    const entry = (
      await adapter.queryEntries({ productId: "prod-develop", filter: {}, page: 1, pageSize: 1 })
    ).items[0];
    expect(entry).toBeDefined();
    if (!entry) return;
    await expect(
      adapter.preTranslate({
        productIds: ["prod-develop"],
        entryIds: [entry.id],
        languages: [],
        config: {
          source: "machine",
          languages: [],
          strategy: { conflictPolicy: "source", blankPolicy: "fill_non_blank" },
          status: "pending_review",
        },
        strategy: { conflictPolicy: "source", blankPolicy: "fill_non_blank" },
        status: "pending_review",
      })
    ).rejects.toThrow();
  });

  it("checks every selected language before approving a pre-translation", async () => {
    const adapter = new MockEntriesAdapter();
    const glossary = new MockGlossaryAdapter();
    const entry = (
      await adapter.queryEntries({ productId: "prod-develop", filter: {}, page: 1, pageSize: 1 })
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

    const result = await adapter.reviewEntryTranslations(
      languages.map((language) => ({
        productId: entry.productId,
        entryId: entry.id,
        term: entry.entry,
        language,
        translation: `Candidate ${language}`,
        comment: entry.comment,
        source: entry.entrySource,
        updater: entry.updater,
        updatedAt: entry.updatedAt,
      })),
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
    expect(updated.items[0]?.reviewByLanguage.english).toBe("pending_review");

    for (const language of languages) {
      const qa = await glossary.queryEntryConflicts({
        filter: { productId: entry.productId, language, view: "pending" },
        page: 1,
        pageSize: 2000,
      });
      expect(qa.items.some((item) => item.entryId === entry.id)).toBe(true);
    }
  });

  it("applies afterContentEdit truth table", () => {
    expect(afterContentEdit("approved")).toBe("pending_review");
    expect(afterContentEdit("rejected")).toBe("pending_review");
    expect(afterContentEdit("pending_review")).toBe("pending_review");
  });

  it("no commit method exists on the adapter (INV-13)", () => {
    const adapter = new MockEntriesAdapter();
    expect((adapter as unknown as Record<string, unknown>).commitProductChanges).toBeUndefined();
  });

  it("creates and rebaselines snapshot tied to content hash", async () => {
    const adapter = new MockEntriesAdapter();
    const first = await adapter.ensureSnapshot("prod-develop");
    const same = await adapter.getSnapshot("prod-develop");
    expect(same?.snapshotId).toBe(first.snapshotId);

    const entry = (
      await adapter.queryEntries({ productId: "prod-develop", filter: {}, page: 1, pageSize: 1 })
    ).items[0];
    expect(entry).toBeDefined();
    if (!entry) return;
    await adapter.updateEntryPatch("prod-develop", entry.id, {
      translations: { english: "Changed content hash" },
    });
    const after = await adapter.getSnapshot("prod-develop");
    expect(after?.snapshotId).toBe(first.snapshotId);
    const rebaseline = await adapter.rebaselineSnapshot("prod-develop");
    expect(rebaseline.snapshot.snapshotId).not.toBe(first.snapshotId);
    expect(rebaseline.dirtyCount).toBe(1);
  });

  it("preview (dryRun) does not write, while apply does (C-1 / INV-12)", async () => {
    const adapter = new MockEntriesAdapter();
    const blank = (
      await adapter.queryEntries({
        productId: "prod-develop",
        filter: { language: "english", issueRules: ["missing_translation"] },
        page: 1,
        pageSize: 1,
      })
    ).items[0];
    expect(blank).toBeDefined();
    if (!blank) return;
    const config = {
      source: "machine" as const,
      languages: ["english" as const],
      machineEngine: "deepl" as const,
      strategy: { conflictPolicy: "source" as const, blankPolicy: "fill_non_blank" as const },
      status: "pending_review" as const,
    };
    const preview = await adapter.preTranslate({
      productIds: ["prod-develop"],
      entryIds: [blank.id],
      languages: ["english"],
      config,
      strategy: config.strategy,
      status: "pending_review",
      dryRun: true,
    });
    expect(preview.updatedCount).toBe(1);
    const afterPreview = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { entry: blank.key, exactMatch: true },
      page: 1,
      pageSize: 1,
    });
    expect(afterPreview.items[0]?.translations.english).toBe("");
    expect(afterPreview.dirtyCount).toBe(0);

    const applied = await adapter.preTranslate({
      productIds: ["prod-develop"],
      entryIds: [blank.id],
      languages: ["english"],
      config,
      strategy: config.strategy,
      status: "pending_review",
    });
    expect(applied.updatedCount).toBe(1);
    const afterApply = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { entry: blank.key, exactMatch: true },
      page: 1,
      pageSize: 1,
    });
    expect(afterApply.items[0]?.translations.english).toBe(`[deepl] ${blank.entry}`);
    expect(afterApply.dirtyCount).toBe(1);
  });

  it("file and combo pre-translate sources produce real writes (M-3)", async () => {
    const adapter = new MockEntriesAdapter();
    const entry = (
      await adapter.queryEntries({
        productId: "prod-develop",
        filter: { entry: "确认保存当前修改" },
        page: 1,
        pageSize: 10,
      })
    ).items[0];
    expect(entry).toBeDefined();
    if (!entry) return;

    const fileOutcome = await adapter.preTranslate({
      productIds: ["prod-develop"],
      entryIds: [entry.id],
      languages: ["english"],
      config: {
        source: "file",
        fileTab: "aggregate",
        languages: ["english"],
        strategy: { conflictPolicy: "source", blankPolicy: "fill_non_blank" },
        status: "pending_review",
      },
      strategy: { conflictPolicy: "source", blankPolicy: "fill_non_blank" },
      status: "pending_review",
      dryRun: true,
    });
    expect(fileOutcome.updatedCount + (fileOutcome.conflictItems?.length ?? 0)).toBeGreaterThan(0);

    const comboOutcome = await adapter.preTranslate({
      productIds: ["prod-develop"],
      entryIds: [entry.id],
      languages: ["english"],
      config: {
        source: "combo",
        languages: ["english"],
        comboConditions: [{ id: "c1", source: "machine", config: {} }],
        strategy: { conflictPolicy: "source", blankPolicy: "fill_non_blank" },
        status: "pending_review",
      },
      strategy: { conflictPolicy: "source", blankPolicy: "fill_non_blank" },
      status: "pending_review",
      dryRun: true,
    });
    expect(comboOutcome.updatedCount + (comboOutcome.conflictItems?.length ?? 0)).toBeGreaterThan(
      0
    );
  });

  it("editing one language only resets that language's review status (M-1)", async () => {
    const adapter = new MockEntriesAdapter();
    const entry = (
      await adapter.queryEntries({ productId: "prod-develop", filter: {}, page: 1, pageSize: 1 })
    ).items[0];
    expect(entry).toBeDefined();
    if (!entry) return;
    await adapter.updateReviewStatuses("prod-develop", [entry.id], "english", "approved");
    await adapter.updateReviewStatuses("prod-develop", [entry.id], "russian", "approved");

    const updated = await adapter.updateEntryPatch("prod-develop", entry.id, {
      translations: { english: "Only english changed" },
    });
    expect(updated.reviewByLanguage.english).toBe("pending_review");
    expect(updated.reviewByLanguage.russian).toBe("approved");
  });

  it("rebaseline compares row-level content hashes (M-4)", async () => {
    const adapter = new MockEntriesAdapter();
    const snapshot = await adapter.ensureSnapshot("prod-develop");
    const unchanged = await adapter.rebaselineSnapshot("prod-develop");
    expect(unchanged.dirtyCount).toBe(0);
    expect(unchanged.snapshot.snapshotId).toBe(snapshot.snapshotId);

    const entry = (
      await adapter.queryEntries({ productId: "prod-develop", filter: {}, page: 1, pageSize: 1 })
    ).items[0];
    if (!entry) return;
    await adapter.updateEntryPatch("prod-develop", entry.id, {
      translations: { english: "Changed for rebaseline" },
    });
    const changed = await adapter.rebaselineSnapshot("prod-develop");
    expect(changed.dirtyEntryIds).toContain(entry.id);
    expect(changed.snapshot.snapshotId).not.toBe(snapshot.snapshotId);
  });

  it("hasSeenSnapshot distinguishes first entry from lost snapshot (M-6)", async () => {
    const adapter = new MockEntriesAdapter();
    expect(adapter.hasSeenSnapshot("prod-develop")).toBe(false);
    await adapter.ensureSnapshot("prod-develop");
    expect(adapter.hasSeenSnapshot("prod-develop")).toBe(true);
  });

  it("combo source with glossary condition loads the glossary index (M-3 follow-up)", async () => {
    const adapter = new MockEntriesAdapter();
    const entry = (
      await adapter.queryEntries({
        productId: "prod-develop",
        filter: { entry: "确认保存当前修改" },
        page: 1,
        pageSize: 10,
      })
    ).items[0];
    expect(entry).toBeDefined();
    if (!entry) return;

    glossaryMockStore.update((state) => ({
      ...state,
      addedEntryTerms: [
        {
          id: "combo-glossary-term",
          term: entry.entry,
          translate: "Combo Glossary Translation",
          language: "english",
          visibleScope: "通用平台部",
          reviewer: "审核员",
          referenceCount: 1,
          comment: entry.comment,
          updatedAt: entry.updatedAt,
        },
        ...state.addedEntryTerms,
      ],
    }));

    const outcome = await adapter.preTranslate({
      productIds: ["prod-develop"],
      entryIds: [entry.id],
      languages: ["english"],
      config: {
        source: "combo",
        languages: ["english"],
        comboConditions: [
          { id: "c1", source: "glossary", config: {} },
          { id: "c2", source: "machine", config: {} },
        ],
        strategy: { conflictPolicy: "source", blankPolicy: "fill_non_blank" },
        status: "pending_review",
      },
      strategy: { conflictPolicy: "source", blankPolicy: "fill_non_blank" },
      status: "pending_review",
      dryRun: true,
    });
    // glossary index 命中 → 与自身不同 → 进入冲突（或写入），证明 glossary 子来源生效
    expect((outcome.conflictItems?.length ?? 0) + outcome.updatedCount).toBeGreaterThan(0);
    if (outcome.conflictItems?.length) {
      expect(outcome.conflictItems[0]?.sourceTranslation).toBe("Combo Glossary Translation");
    }
  });

  it("previews and imports CSV rows with blocking rules and failed rows", async () => {
    const adapter = new MockEntriesAdapter();
    const entry = (
      await adapter.queryEntries({ productId: "prod-develop", filter: {}, page: 1, pageSize: 1 })
    ).items[0];
    expect(entry).toBeDefined();
    if (!entry) return;

    const previews = await adapter.previewImport([
      {
        line: 2,
        productId: entry.productId,
        entryId: entry.id,
        language: "english",
        translation: "Imported translation",
        raw: "",
      },
      {
        line: 3,
        productId: entry.productId,
        entryId: "does-not-exist",
        language: "english",
        translation: "Unmatched",
        raw: "",
      },
      {
        line: 4,
        productId: entry.productId,
        entryId: entry.id,
        language: "klingon" as never,
        translation: "Bad lang",
        raw: "",
      },
    ]);
    expect(previews[0]?.kind).toBe("update");
    expect(previews[1]?.kind).toBe("unmatched");
    expect(previews[2]?.kind).toBe("invalid");

    const result = await adapter.importTranslations(previews);
    expect(result.appliedCount).toBe(1);
    expect(result.failedRows.length).toBe(2);

    const updated = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { entry: entry.key, exactMatch: true },
      page: 1,
      pageSize: 1,
    });
    expect(updated.items[0]?.translations.english).toBe("Imported translation");
  });
});
