import { afterEach, describe, expect, it } from "vitest";
import { MockEntriesAdapter } from "@/modules/entries/adapters/mockEntriesAdapter";
import {
  aggregateEntriesByFixedRule,
  attachAggregateMetadata,
  buildEntryAggregateKey,
  buildPersistedAggregateGroups,
  FIXED_AGGREGATE_FIELDS,
  FIXED_AGGREGATE_RULE_TIP,
} from "@/modules/entries/domain/aggregation";
import type { EntryRecord } from "@/modules/entries/domain/types";
import { flattenGroups } from "@/shared/aggregate";
import { resetAllMockStores } from "@/shared/mock/storage";

function makeEntry(
  id: string,
  overrides: Partial<EntryRecord> & { english?: string } = {}
): EntryRecord {
  const { english, ...rest } = overrides;
  return {
    id,
    productId: "prod-test",
    key: `k.${id}`,
    entry: "保存配置",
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
    entrySource: "settings.ts",
    diFileName: "settings.dic",
    comment: "按钮",
    maxByte: 120,
    updater: "测试",
    updatedAt: "2026-12-24 10:00",
    translations: {
      english: english ?? "Save Config",
      russian: "Сохранить",
      spanish: "Guardar",
      french: "Enregistrer",
      chinese: "保存配置",
    },
    ...rest,
  };
}

describe("DP-04 fixed-key aggregation & mock persistence (INV-02)", () => {
  afterEach(() => {
    resetAllMockStores();
  });

  it("hardcodes aggregation rule to 词条 + Comment + 英文 and exposes tooltip text", () => {
    expect(FIXED_AGGREGATE_FIELDS).toEqual(["entry", "comment", "english"]);
    expect(FIXED_AGGREGATE_RULE_TIP).toContain("词条");
    expect(FIXED_AGGREGATE_RULE_TIP).toContain("Comment");
    expect(FIXED_AGGREGATE_RULE_TIP).toContain("英文");
  });

  it("groups entries strictly by trimmed (entry + comment + translations.english) and preserves bijective flattening", () => {
    const rows = [
      makeEntry("e1", { entry: "保存配置", comment: "按钮", english: "Save Config", tag: "tagA" }),
      makeEntry("e2", {
        entry: " 保存配置 ",
        comment: "按钮 ",
        english: "Save Config ",
        tag: "tagB",
      }),
      makeEntry("e3", { entry: "保存配置", comment: "按钮", english: "Save Settings" }),
      makeEntry("e4", { entry: "保存配置", comment: "标题", english: "Save Config" }),
    ];

    const [r0, r1, r2, r3] = rows;
    if (!r0 || !r1 || !r2 || !r3) throw new Error("Expected 4 rows");
    expect(buildEntryAggregateKey(r0)).toBe(buildEntryAggregateKey(r1));
    expect(buildEntryAggregateKey(r0)).not.toBe(buildEntryAggregateKey(r2));
    expect(buildEntryAggregateKey(r0)).not.toBe(buildEntryAggregateKey(r3));

    const groups = aggregateEntriesByFixedRule(rows);
    expect(groups).toHaveLength(3);
    expect(groups[0]?.count).toBe(2);
    expect(groups[0]?.rows.map((r) => r.id)).toEqual(["e1", "e2"]);
    expect(groups[1]?.count).toBe(1);
    expect(groups[2]?.count).toBe(1);

    // INV-02: 展平守恒
    const flattened = flattenGroups(groups);
    expect(flattened).toHaveLength(rows.length);
    expect(flattened.map((r) => r.id)).toEqual(rows.map((r) => r.id));
  });

  it("projects aggregateList (memberIds) and aggregateCount onto entries consistently", () => {
    const rows = [
      makeEntry("e1", { entry: "确认", comment: "弹窗", english: "Confirm" }),
      makeEntry("e2", { entry: "确认", comment: "弹窗", english: "Confirm" }),
      makeEntry("e3", { entry: "取消", comment: "弹窗", english: "Cancel" }),
    ];
    const persisted = buildPersistedAggregateGroups(rows);
    expect(persisted).toHaveLength(2);
    expect(persisted[0]).toMatchObject({
      representativeId: "e1",
      memberIds: ["e1", "e2"],
      aggregateCount: 2,
    });
    const sumCounts = persisted.reduce((sum, g) => sum + g.aggregateCount, 0);
    expect(sumCounts).toBe(rows.length);

    const enriched = attachAggregateMetadata(rows, persisted);
    expect(enriched[0]?.aggregateCount).toBe(2);
    expect(enriched[0]?.aggregateList).toEqual(["e1", "e2"]);
    expect(enriched[2]?.aggregateCount).toBe(1);
    expect(enriched[2]?.aggregateList).toEqual(["e3"]);
  });

  it("persists aggregation state per product in mock adapter and clears on cancel", async () => {
    const adapter = new MockEntriesAdapter();
    expect(await adapter.getProductAggregation("prod-develop")).toBeNull();

    const active = await adapter.setProductAggregation("prod-develop", true);
    expect(active.isAggregated).toBe(true);
    expect(active.groups.length).toBeGreaterThan(0);
    const totalMembers = active.groups.reduce((sum, g) => sum + g.aggregateCount, 0);
    expect(totalMembers).toBe(1001);

    // 另一适配器实例读回（模拟刷新/切换产品恢复）
    const reopenedAdapter = new MockEntriesAdapter();
    const persisted = await reopenedAdapter.getProductAggregation("prod-develop");
    expect(persisted?.isAggregated).toBe(true);
    expect(persisted?.groups.length).toBe(active.groups.length);

    // 另一产品未聚合，互不污染
    expect(await reopenedAdapter.getProductAggregation("prod-mon-620")).toBeNull();

    // 取消聚合
    const cancelled = await reopenedAdapter.setProductAggregation("prod-develop", false);
    expect(cancelled.isAggregated).toBe(false);
    expect(cancelled.groups).toEqual([]);
    expect((await reopenedAdapter.getProductAggregation("prod-develop"))?.isAggregated).toBe(false);
  });
});
