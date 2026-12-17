import { describe, expect, it } from "vitest";
import { DEFAULT_QUALITY_RULES } from "@/modules/entries/domain/configConsume";
import {
  buildFailedRowsTable,
  buildImportTargetIndex,
  dedupeRowsByKey,
  parseImportCsv,
  previewImportRows,
} from "@/modules/entries/domain/csvExchange";
import {
  aggregateMachineResult,
  applyConflictResolutions,
  entryIdentityKey,
  planPreTranslate,
  resolveBlankOutcome,
} from "@/modules/entries/domain/pretranslate";
import { evaluateQualityRules, firstBlockingMessage } from "@/modules/entries/domain/qualityRules";
import {
  afterContentEdit,
  deriveLegacyStatus,
  emptyReviewMap,
} from "@/modules/entries/domain/reviewStatus";
import { editSimilarity, querySimilarity } from "@/modules/entries/domain/similarity";
import { computeSnapshotHash, sha256Hex } from "@/modules/entries/domain/snapshot";
import type { EntryLanguageCode, EntryRecord, ReviewStatus } from "@/modules/entries/domain/types";
import { flattenGroups, groupRows, isAggregateConfigValid } from "@/shared/aggregate/core";

function sampleEntry(overrides: Partial<EntryRecord> = {}): EntryRecord {
  const translations: Record<EntryLanguageCode, string> = {
    chinese: "画面",
    english: "screen",
    russian: "экран",
    spanish: "pantalla",
    french: "écran",
  };
  return {
    id: "prod-a-entry-0001",
    productId: "prod-a",
    key: "ui.screen.0001",
    entry: "画面",
    entryStatus: "active",
    translateStatus: "pending_review",
    reviewByLanguage: emptyReviewMap(),
    tag: "ui",
    entrySource: "common.ts",
    diFileName: "common_dict",
    comment: "界面",
    maxByte: 64,
    updater: "张工",
    updatedAt: "2026-12-01 10:00",
    translations,
    ...overrides,
  };
}

describe("PT-01/PT-02 review state machine", () => {
  it("exhaustive 3x2 table: edit content moves approved/rejected to pending only", () => {
    const statuses: ReviewStatus[] = ["pending_review", "approved", "rejected"];
    for (const initial of statuses) {
      for (const edited of [false, true]) {
        const result = edited ? afterContentEdit(initial) : initial;
        const expected =
          edited && (initial === "approved" || initial === "rejected") ? "pending_review" : initial;
        expect(result).toBe(expected);
      }
    }
  });

  it("derives legacy status from english review and blank translation", () => {
    const review = emptyReviewMap();
    const blank = { translations: { ...sampleEntry().translations, english: "" } };
    expect(deriveLegacyStatus(blank, review)).toBe("untranslated");
    review.english = "approved";
    expect(deriveLegacyStatus(blank, review)).toBe("approved");
    review.english = "rejected";
    expect(deriveLegacyStatus(sampleEntry(), review)).toBe("rejected");
    review.english = "pending_review";
    expect(deriveLegacyStatus(sampleEntry(), review)).toBe("pending_review");
  });
});

describe("PT-07 pretranslate strategy truth table", () => {
  it("blank policy x source/self x blank/full = 8 cells", () => {
    expect(
      resolveBlankOutcome({
        self: "",
        source: "src",
        blankPolicy: "keep_blank",
        conflictPolicy: "self",
      })
    ).toEqual({ value: "", keptBlank: true });
    expect(
      resolveBlankOutcome({
        self: "",
        source: "src",
        blankPolicy: "keep_blank",
        conflictPolicy: "source",
      })
    ).toEqual({ value: "src", keptBlank: false });
    expect(
      resolveBlankOutcome({
        self: "",
        source: "src",
        blankPolicy: "fill_non_blank",
        conflictPolicy: "self",
      })
    ).toEqual({ value: "src", keptBlank: false });
    expect(
      resolveBlankOutcome({
        self: "",
        source: "src",
        blankPolicy: "fill_non_blank",
        conflictPolicy: "source",
      })
    ).toEqual({ value: "src", keptBlank: false });
    expect(
      resolveBlankOutcome({
        self: "own",
        source: "src",
        blankPolicy: "keep_blank",
        conflictPolicy: "self",
      })
    ).toEqual({ value: "own", keptBlank: false });
    expect(
      resolveBlankOutcome({
        self: "own",
        source: "src",
        blankPolicy: "keep_blank",
        conflictPolicy: "source",
      })
    ).toEqual({ value: "src", keptBlank: false });
    expect(
      resolveBlankOutcome({
        self: "own",
        source: "",
        blankPolicy: "keep_blank",
        conflictPolicy: "source",
      })
    ).toEqual({ value: "own", keptBlank: false });
    expect(
      resolveBlankOutcome({
        self: "same",
        source: "same",
        blankPolicy: "fill_non_blank",
        conflictPolicy: "source",
      })
    ).toEqual({ value: "same", keptBlank: false });
  });

  it("planPreTranslate: consistent auto-writes, inconsistent conflicts not written, trim to empty string", () => {
    const base = {
      productId: "prod-a",
      entryId: "e1",
      entryText: "画面",
      tag: "ui",
      comment: "界面",
      languages: ["english"] as EntryLanguageCode[],
      strategy: { conflictPolicy: "source" as const, blankPolicy: "fill_non_blank" as const },
    };
    const plan = planPreTranslate([
      {
        ...base,
        selfTranslations: { ...sampleEntry().translations, english: "" },
        sourceTranslations: { english: "  screen  " },
      },
      {
        ...base,
        entryId: "e2",
        selfTranslations: { ...sampleEntry().translations, english: "self-only" },
        sourceTranslations: { english: "source-only" },
      },
    ]);
    expect(plan.writes).toEqual([
      { productId: "prod-a", entryId: "e1", language: "english", value: "screen" },
    ]);
    expect(plan.conflicts).toHaveLength(1);
    expect(plan.conflicts[0]?.entryId).toBe("e2");
  });

  it("applyConflictResolutions writes only chosen side and skips blanks", () => {
    const conflicts = [
      {
        productId: "prod-a",
        entryId: "e2",
        language: "english" as EntryLanguageCode,
        sourceTranslation: "src",
        selfTranslation: "own",
      },
    ];
    expect(applyConflictResolutions(conflicts, [], "source")).toEqual([
      { productId: "prod-a", entryId: "e2", language: "english", value: "src" },
    ]);
    expect(
      applyConflictResolutions(
        conflicts,
        [{ productId: "prod-a", entryId: "e2", language: "english", choice: "self" }],
        "source"
      )
    ).toEqual([{ productId: "prod-a", entryId: "e2", language: "english", value: "own" }]);
  });

  it("aggregate machine priority picks most frequent, ties by first seen", () => {
    expect(
      aggregateMachineResult([
        [
          { engine: "deepl", translation: "A" },
          { engine: "youdao", translation: "B" },
        ],
        [
          { engine: "baidu", translation: "B" },
          { engine: "google", translation: "A" },
        ],
      ])
    ).toBe("A");
    expect(
      aggregateMachineResult([
        [
          { engine: "deepl", translation: "X" },
          { engine: "youdao", translation: "Y" },
        ],
      ])
    ).toBe("X");
    expect(
      aggregateMachineResult([
        [
          { engine: "deepl", translation: "B" },
          { engine: "baidu", translation: "B" },
          { engine: "youdao", translation: "A" },
        ],
      ])
    ).toBe("B");
  });

  it("identity key uses entry+tag+comment+module+fileType", () => {
    expect(
      entryIdentityKey({
        entry: "画面",
        tag: "ui",
        comment: "界面",
        moduleName: "common",
        fileType: "ts",
      })
    ).toBe(
      entryIdentityKey({
        entry: "画面",
        tag: "ui",
        comment: "界面",
        moduleName: "common",
        fileType: "ts",
      })
    );
    expect(
      entryIdentityKey({
        entry: "画面",
        tag: "ui",
        comment: "界面",
        moduleName: "common",
        fileType: "ts",
      })
    ).not.toBe(
      entryIdentityKey({
        entry: "画面",
        tag: "ui",
        comment: "界面",
        moduleName: "common",
        fileType: "dic",
      })
    );
  });
});

describe("PT-08 snapshot", () => {
  it("hash ignores review status and ordering, changes with content", () => {
    const first = sampleEntry();
    const second = sampleEntry({
      id: "prod-a-entry-0002",
      entry: "告警",
      translations: {
        chinese: "告警",
        english: "alarm",
        russian: "тревога",
        spanish: "alarma",
        french: "alarme",
      },
    });
    const a = computeSnapshotHash([first, second]);
    const b = computeSnapshotHash([
      { ...second, reviewByLanguage: { ...emptyReviewMap(), english: "approved" } },
      first,
    ]);
    expect(a).toBe(b);
    const c = computeSnapshotHash([
      first,
      { ...second, translations: { ...second.translations, english: "alarm!" } },
    ]);
    expect(c).not.toBe(a);
  });

  it("sha256 matches standard vector", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });
});

describe("PT-10 import row validation", () => {
  it("applies only update rows and keeps failed row detail", () => {
    const index = buildImportTargetIndex([
      { productId: "prod-a", id: "e1", entry: "画面", comment: "界面" },
      { productId: "prod-a", id: "e2", entry: "画面", comment: "界面" },
      { productId: "prod-a", id: "e3", entry: "唯一", comment: "" },
    ]);
    const rows = parseImportCsv(
      [
        "product,entryId,entry,comment,language,translation",
        "prod-a,e1,画面,界面,english,Screen",
        "prod-a,e1,画面,界面,english,Dup",
        "prod-a,,画面,界面,english,Ambiguous",
        "prod-a,e3,,,klingon,Bad",
        "prod-a,missing,,,english,No target",
      ].join("\n")
    );
    const previews = previewImportRows(rows, {
      index,
      allowedLanguages: ["english", "russian"],
      validationError: (row) => (row.translation === "Screen" ? null : null),
    });
    expect(previews.map((row) => row.kind)).toEqual([
      "update",
      "duplicate",
      "duplicate",
      "invalid",
      "unmatched",
    ]);
    expect(buildFailedRowsTable(previews)).toContain("行号");
  });

  it("dedupe keeps unique key rows", () => {
    const rows = [
      { entry: "a", comment: "c1", tag: "t" },
      { entry: "a", comment: "c1", tag: "t" },
      { entry: "a", comment: "c2", tag: "t" },
    ];
    expect(
      dedupeRowsByKey(rows, ["entry", "comment"], (row, key) =>
        String((row as Record<string, unknown>)[key] ?? "")
      )
    ).toHaveLength(2);
  });
});

describe("PT-09 similarity", () => {
  it("empty input issues no request and unindexed yields no fake hits", () => {
    const corpus = [{ term: "画面", translation: "screen" }];
    const empty = querySimilarity(corpus, {
      query: "   ",
      threshold: 0.1,
      topK: 3,
      indexState: "READY",
      timeoutMs: 3000,
    });
    expect(empty.requested).toBe(false);
    const unindexed = querySimilarity(corpus, {
      query: "画面",
      threshold: 0.1,
      topK: 3,
      indexState: "UNINDEXED",
      timeoutMs: 3000,
    });
    expect(unindexed.requested).toBe(true);
    expect(unindexed.result.candidates).toEqual([]);
  });

  it("sorts descending and truncates topK; degrades on timeout", () => {
    const corpus = [
      { term: "画面", translation: "screen" },
      { term: "画", translation: "picture" },
      { term: "显示画面", translation: "display" },
    ];
    const normal = querySimilarity(corpus, {
      query: "画面",
      threshold: 0,
      topK: 2,
      indexState: "READY",
      timeoutMs: 3000,
    });
    expect(normal.result.candidates).toHaveLength(2);
    expect(normal.result.candidates[0]?.similarity).toBeGreaterThanOrEqual(
      normal.result.candidates[1]?.similarity ?? 0
    );
    const degraded = querySimilarity(corpus, {
      query: "画面",
      threshold: 0,
      topK: 2,
      indexState: "READY",
      timeoutMs: 3000,
      simulatedElapsedMs: 3001,
    });
    expect(degraded.result.state).toBe("DEGRADED");
    expect(degraded.result.degraded).toBe(true);
  });

  it("editSimilarity is bounded [0,1]", () => {
    expect(editSimilarity("abc", "abc")).toBe(1);
    expect(editSimilarity("abc", "xyz")).toBe(0);
  });
});

describe("PT-05 aggregate equivalence", () => {
  const rows = [
    sampleEntry({ id: "e1", productId: "p1" }),
    sampleEntry({ id: "e2", productId: "p2" }),
    sampleEntry({ id: "e3", productId: "p2", entry: "告警", comment: "告警弹窗" }),
    sampleEntry({ id: "e4", productId: "p1", tag: "sync" }),
  ];

  it("flatten preserves the exact multiset and group count equals unique key count", () => {
    const fields = ["entry", "tag", "comment"];
    const groups = groupRows(rows, fields);
    const flat = flattenGroups(groups);
    expect(flat).toHaveLength(rows.length);
    expect(new Set(flat.map((row) => row.id))).toEqual(new Set(rows.map((row) => row.id)));
    const keys = new Set(rows.map((row) => JSON.stringify([row.entry, row.tag, row.comment])));
    expect(groups.length).toBe(keys.size);
    const p2Group = groups.find(
      (group) => group.groupKey.includes("画面") && group.groupKey.includes("ui")
    );
    expect(p2Group?.productDistribution.get("p1")).toBe(1);
    expect(p2Group?.productDistribution.get("p2")).toBe(1);
  });

  it("empty field list is invalid and produces one solo group each", () => {
    expect(isAggregateConfigValid([])).toBe(false);
    expect(groupRows(rows, [])).toHaveLength(rows.length);
    expect(groupRows(rows, ["entry", "entry"])).not.toHaveLength(0);
    expect(isAggregateConfigValid(["entry", "entry"])).toBe(false);
  });
});

describe("PT-03/PT-04 quality rules and blocking", () => {
  it("placeholder mismatch and abnormal char block; report rules only report", () => {
    const entry = sampleEntry({
      entry: "值 {0} 单位 %s",
      translations: {
        chinese: "值 {0} 单位 %s",
        english: "Value {0} unit",
        russian: "  двойной  пробел",
        spanish: "valor\u0007",
        french: "valeur",
      },
    });
    const en = evaluateQualityRules(entry, "english", DEFAULT_QUALITY_RULES);
    expect(en.some((hit) => hit.ruleId === 2 && hit.severity === "block")).toBe(true);
    const ru = evaluateQualityRules(entry, "russian", DEFAULT_QUALITY_RULES);
    expect(ru.some((hit) => hit.ruleId === 4 && hit.severity === "report")).toBe(true);
    const es = evaluateQualityRules(entry, "spanish", DEFAULT_QUALITY_RULES);
    expect(es.some((hit) => hit.ruleId === 3 && hit.severity === "block")).toBe(true);
    expect(firstBlockingMessage(en)).toContain("阻断");
  });

  it("missing translation respects configured rule 1 severity", () => {
    const entry = sampleEntry({ translations: { ...sampleEntry().translations, english: "" } });
    const reportRules = DEFAULT_QUALITY_RULES.map((rule) =>
      rule.id === 1 ? { ...rule, severity: "report" as const } : rule
    );
    expect(firstBlockingMessage(evaluateQualityRules(entry, "english", reportRules))).toBeNull();
    const blockRules = DEFAULT_QUALITY_RULES.map((rule) =>
      rule.id === 1 ? { ...rule, severity: "block" as const } : rule
    );
    expect(firstBlockingMessage(evaluateQualityRules(entry, "english", blockRules))).toContain(
      "缺译"
    );
  });
});
