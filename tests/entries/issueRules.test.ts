import { describe, expect, it } from "vitest";
import {
  DEFAULT_VISIBLE_COLUMN_KEYS,
  DEFAULT_VISIBLE_FILTER_KEYS,
  ISSUE_RULE_FILTER_OPTIONS,
  TABLE_COLUMN_DEFS,
} from "@/modules/entries/domain/constants";
import {
  formatIssueItemSummary,
  formatIssueItemsText,
  formatIssueItemsTooltip,
  formatIssueItemTooltip,
  matchesIssueRuleFilter,
  mergeIssueItems,
} from "@/modules/entries/domain/issueItems";
import {
  collectDisplayEvidence,
  collectSpaceEvidence,
  findPurityViolations,
  hasVisibleContent,
  ISSUE_CHECK_LANGUAGES,
  issueLanguageLabel,
  recalculateProductIssueItems,
} from "@/modules/entries/domain/issueRules";
import type { EntryIssueItem, EntryRecord } from "@/modules/entries/domain/types";

function makeEntry(overrides: Partial<EntryRecord> & { id: string }): EntryRecord {
  return {
    productId: "prod-test",
    key: overrides.id,
    entry: "确认保存",
    entryStatus: "active",
    translateStatus: "translated",
    reviewByLanguage: {
      english: "approved",
      russian: "approved",
      spanish: "approved",
      french: "approved",
      chinese: "approved",
    },
    tag: "ui",
    entrySource: "common.ts",
    diFileName: "common_dict",
    comment: "通用按钮",
    maxByte: 120,
    updater: "张工",
    updatedAt: "2026-12-01 10:00",
    translations: {
      english: "Confirm",
      russian: "Подтвердить",
      spanish: "Confirmar",
      french: "Confirmer",
      chinese: "确认",
    },
    ...overrides,
  };
}

describe("entries issueItems helpers", () => {
  it("merges same rule and reason, sorts languages in ENTRY_LANGUAGES order and rules in CI order", () => {
    const merged = mergeIssueItems([
      {
        ruleId: "consecutive_spaces",
        ruleLabel: "连续空格",
        languages: ["spanish", "english"],
        reason: "包含多个连续空格。",
      },
      {
        ruleId: "missing_translation",
        ruleLabel: "缺少翻译",
        languages: ["french"],
        reason: "必需语言译文缺失或聚合文本为空。",
      },
      {
        ruleId: "consecutive_spaces",
        ruleLabel: "连续空格",
        languages: ["french", "english"],
        reason: "包含多个连续空格。",
      },
      {
        ruleId: "missing_translation",
        ruleLabel: "缺少翻译",
        languages: ["russian"],
        reason: "必需语言译文缺失或聚合文本为空。",
      },
    ]);
    expect(merged.map((item) => item.ruleId)).toEqual([
      "missing_translation",
      "consecutive_spaces",
    ]);
    expect(merged[0]?.languages).toEqual(["russian", "french"]);
    expect(merged[1]?.languages).toEqual(["english", "spanish", "french"]);
  });

  it("formats summary, tooltip and multi-line cell text", () => {
    const items: EntryIssueItem[] = [
      {
        ruleId: "missing_translation",
        ruleLabel: "缺少翻译",
        languages: ["russian", "spanish"],
        reason: "必需语言译文缺失或聚合文本为空。",
      },
      {
        ruleId: "consecutive_spaces",
        ruleLabel: "连续空格",
        languages: ["english"],
        reason: "包含多个连续空格。",
      },
    ];
    const first = items[0];
    if (!first) throw new Error("Expected first issue item");
    expect(formatIssueItemSummary(first)).toBe("俄文、西文：缺少翻译");
    expect(formatIssueItemTooltip(first)).toBe(
      "俄文、西文：缺少翻译（必需语言译文缺失或聚合文本为空。）"
    );
    expect(formatIssueItemsText(items)).toBe("俄文、西文：缺少翻译\n英文：连续空格");
    expect(formatIssueItemsTooltip(items)).toBe(
      "俄文、西文：缺少翻译（必需语言译文缺失或聚合文本为空。）\n英文：连续空格（包含多个连续空格。）"
    );
    expect(formatIssueItemsText([])).toBe("");
    expect(formatIssueItemsText(undefined)).toBe("");
  });

  it("filters by OR semantics, any, and language intersection", () => {
    const items: EntryIssueItem[] = [
      {
        ruleId: "missing_translation",
        ruleLabel: "缺少翻译",
        languages: ["russian", "spanish"],
        reason: "缺失",
      },
      {
        ruleId: "consecutive_spaces",
        ruleLabel: "连续空格",
        languages: ["english"],
        reason: "空格",
      },
    ];
    expect(matchesIssueRuleFilter(items, [])).toBe(true);
    expect(matchesIssueRuleFilter([], ["any"])).toBe(false);
    expect(matchesIssueRuleFilter(items, ["any"])).toBe(true);
    expect(matchesIssueRuleFilter(items, ["missing_translation"])).toBe(true);
    expect(matchesIssueRuleFilter(items, ["display_anomalies"])).toBe(false);
    expect(matchesIssueRuleFilter(items, ["display_anomalies", "consecutive_spaces"])).toBe(true);
    expect(matchesIssueRuleFilter(items, ["any"], ["english"])).toBe(true);
    expect(matchesIssueRuleFilter(items, ["missing_translation"], ["french"])).toBe(false);
    expect(matchesIssueRuleFilter(items, ["missing_translation"], ["spanish"])).toBe(true);
    expect(matchesIssueRuleFilter(items, ["consecutive_spaces"], ["french"])).toBe(false);
  });

  it("exposes 8 issue filter options, default visible, and removes completeness", () => {
    expect(ISSUE_RULE_FILTER_OPTIONS.map((item) => item.label)).toEqual([
      "有任意问题项",
      "缺少翻译",
      "连续空格",
      "占位符一致性",
      "显示异常字符",
      "翻译纯度",
      "词条唯一性",
      "实体消歧",
    ]);
    expect(DEFAULT_VISIBLE_FILTER_KEYS).toContain("issueRules");
    expect(DEFAULT_VISIBLE_FILTER_KEYS as readonly string[]).not.toContain("completeness");
    expect(DEFAULT_VISIBLE_COLUMN_KEYS).toContain("issueItems");
    const labels = TABLE_COLUMN_DEFS.map((def) => def.label);
    expect(labels).not.toContain("完整度");
    expect(labels.filter((label) => label.endsWith("差异状态"))).toHaveLength(0);
    expect(labels.filter((label) => label.endsWith("变更状态"))).toHaveLength(5);
    const issueIndex = TABLE_COLUMN_DEFS.findIndex((def) => def.key === "issueItems");
    const chineseIndex = TABLE_COLUMN_DEFS.findIndex((def) => def.key === "chinese");
    const reviewIndex = TABLE_COLUMN_DEFS.findIndex((def) => def.key === "review:english");
    expect(issueIndex).toBeGreaterThan(chineseIndex);
    expect(issueIndex).toBeLessThan(reviewIndex);
  });
});

describe("entries issueRules full recalculation", () => {
  it("fixes the 5 checked languages including French and detects missing translations", () => {
    expect(ISSUE_CHECK_LANGUAGES).toEqual(["english", "russian", "spanish", "french", "chinese"]);
    expect(issueLanguageLabel("french")).toBe("法文");
    const allMissing = makeEntry({
      id: "all-missing",
      translations: { english: "", russian: " ", spanish: "\u200b", french: "", chinese: "" },
    });
    const partialMissing = makeEntry({
      id: "partial-missing",
      translations: {
        english: "Confirm",
        russian: "",
        spanish: "Confirmar",
        french: "",
        chinese: "确认",
      },
    });
    const result = recalculateProductIssueItems([allMissing, partialMissing]);
    expect(
      result.get("all-missing")?.find((i) => i.ruleId === "missing_translation")?.languages
    ).toEqual(["english", "russian", "spanish", "french", "chinese"]);
    expect(
      result.get("partial-missing")?.find((i) => i.ruleId === "missing_translation")?.languages
    ).toEqual(["russian", "french"]);
    expect(hasVisibleContent("")).toBe(false);
    expect(hasVisibleContent(" \t\u200b")).toBe(false);
    expect(hasVisibleContent("x")).toBe(true);
  });

  it("detects purity, placeholder, display anomaly and consecutive spaces with source exemptions", () => {
    const purity = makeEntry({
      id: "purity",
      translations: {
        english: "Confirm",
        russian: "Confirm Подтвердить",
        spanish: "Confirmar",
        french: "Confirmer",
        chinese: "确认",
      },
    });
    expect(findPurityViolations("Confirm", ["Latin", "Common"])).toEqual([]);
    expect(findPurityViolations("Confirm", ["Cyrillic", "Common"])).not.toEqual([]);
    expect(
      recalculateProductIssueItems([purity])
        .get("purity")
        ?.some((item) => item.ruleId === "language_purity")
    ).toBe(true);

    const placeholder = makeEntry({
      id: "placeholder",
      entry: "Delete %n item %1 {}",
      translations: {
        english: "Delete item %1 {}",
        russian: "Удалить %n элемент %1 {}",
        spanish: "Eliminar %n elemento %1 {}",
        french: "Supprimer %n élément %1 {}",
        chinese: "删除 %n 项 %1 {}",
      },
    });
    const placeholderIssues = recalculateProductIssueItems([placeholder]).get("placeholder");
    const placeholderItem = placeholderIssues?.find((i) => i.ruleId === "placeholder_consistency");
    expect(placeholderItem?.languages).toEqual(["english"]);
    expect(placeholderItem?.reason).toContain("缺少占位符 %n");

    const display = makeEntry({
      id: "display",
      translations: {
        english: "Confirm · item",
        russian: "Подтвердить",
        spanish: "Confirmar & guardar",
        french: "Confirmer",
        chinese: "确认",
      },
    });
    const displayIssues = recalculateProductIssueItems([display]).get("display");
    const displayItems = displayIssues?.filter((i) => i.ruleId === "display_anomalies") ?? [];
    expect(displayItems.map((item) => item.languages)).toEqual([["english"], ["spanish"]]);
    expect(displayItems[0]?.reason).toContain("U+00B7");
    expect(displayItems[1]?.reason).toContain("U+0026");
    expect(collectDisplayEvidence("A && B")).toEqual([]);
    expect(collectDisplayEvidence("A & B")).toEqual([
      { character: "&", condition: "isolated", count: 1 },
    ]);

    const spaces = makeEntry({
      id: "spaces",
      translations: {
        english: "Confirm  save",
        russian: "Подтвердить",
        spanish: "Confirmar",
        french: "Confirmer",
        chinese: "确认",
      },
    });
    const spaceIssues = recalculateProductIssueItems([spaces]).get("spaces");
    expect(spaceIssues?.find((i) => i.ruleId === "consecutive_spaces")?.languages).toEqual([
      "english",
    ]);
    expect(collectSpaceEvidence("A  B   C")?.count).toBe(2);

    // 原文存在同规则证据时豁免
    const exempt = makeEntry({
      id: "exempt",
      entry: "Confirm  save · item & more",
      translations: {
        english: "Confirm  save · item & more",
        russian: "Подтвердить",
        spanish: "Confirmar",
        french: "Confirmer",
        chinese: "确认",
      },
    });
    const exemptItems = recalculateProductIssueItems([exempt]).get("exempt") ?? [];
    expect(exemptItems.some((i) => i.ruleId === "consecutive_spaces")).toBe(false);
    expect(exemptItems.some((i) => i.ruleId === "display_anomalies")).toBe(false);
  });

  it("detects entry uniqueness and entity disambiguation across entries", () => {
    const first = makeEntry({ id: "dup-1" });
    const second = makeEntry({ id: "dup-2" });
    const result = recalculateProductIssueItems([first, second]);
    const firstUnique = result.get("dup-1")?.find((i) => i.ruleId === "entry_uniqueness");
    expect(firstUnique?.languages).toEqual(["english", "russian", "spanish", "french", "chinese"]);
    expect(firstUnique?.reason).toContain("第 1 次，共 2 次");
    const secondUnique = result.get("dup-2")?.find((i) => i.ruleId === "entry_uniqueness");
    expect(secondUnique?.reason).toContain("第 2 次，共 2 次");

    const entityA = makeEntry({
      id: "entity-a",
      translations: { ...first.translations, english: "A" },
    });
    const entityB = makeEntry({
      id: "entity-b",
      translations: { ...first.translations, english: "B" },
    });
    const entityResult = recalculateProductIssueItems([entityA, entityB]);
    expect(
      entityResult.get("entity-a")?.find((i) => i.ruleId === "entity_disambiguation")?.languages
    ).toEqual(["english"]);
    expect(entityResult.get("entity-b")?.some((i) => i.ruleId === "entity_disambiguation")).toBe(
      false
    );
  });

  it("orders merged findings by CI rule order", () => {
    const entry = makeEntry({
      id: "multi",
      translations: {
        english: "Confirm  save · item",
        russian: "",
        spanish: "Confirmar",
        french: "Confirmer",
        chinese: "确认",
      },
    });
    const items = recalculateProductIssueItems([entry]).get("multi") ?? [];
    expect(items.map((item) => item.ruleId)).toEqual([
      "missing_translation",
      "display_anomalies",
      "consecutive_spaces",
    ]);
  });
});
