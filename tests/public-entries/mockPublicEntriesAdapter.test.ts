import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  MockPublicEntriesAdapter,
  PUBLIC_ENTRIES_STORAGE_KEY,
} from "@/modules/public-entries/adapters/mockPublicEntriesAdapter";
import { UTF8_BOM } from "@/modules/public-entries/domain/csvCodec";
import { publicEntryIdentityKey } from "@/modules/public-entries/domain/identity";
import { resetAllMockStores } from "@/shared/mock/storage";

function makeBomBytes(csvText: string): Uint8Array {
  const body = new TextEncoder().encode(csvText);
  const bytes = new Uint8Array(UTF8_BOM.length + body.length);
  bytes.set(UTF8_BOM, 0);
  bytes.set(body, UTF8_BOM.length);
  return bytes;
}

describe("MockPublicEntriesAdapter (INV-PE-01, 06, 07)", () => {
  let adapter: MockPublicEntriesAdapter;

  beforeEach(() => {
    window.localStorage.clear();
    adapter = new MockPublicEntriesAdapter();
    adapter.reset();
  });

  afterEach(() => {
    resetAllMockStores();
  });

  it("INV-PE-07: persists strictly under independent key tm_public_entries_v1 and resets cleanly", async () => {
    window.localStorage.setItem("tm_entries_v1", '{"sentinel":"keep"}');

    const initial = await adapter.queryEntries({ filter: {}, page: 1, pageSize: 50 });
    expect(initial.total).toBeGreaterThanOrEqual(12);
    expect(window.localStorage.getItem(PUBLIC_ENTRIES_STORAGE_KEY)).toBeTruthy();

    await adapter.createEntry({
      entry: "独立存储校验词条",
      comment: "验证隔离",
      translations: { english: "Isolation Check", chinese: "独立存储校验词条" },
      updater: "测试员",
    });

    const afterCreate = await adapter.queryEntries({ filter: {}, page: 1, pageSize: 50 });
    expect(afterCreate.total).toBe(initial.total + 1);
    expect(window.localStorage.getItem("tm_entries_v1")).toBe('{"sentinel":"keep"}');

    resetAllMockStores();
    const afterReset = await adapter.queryEntries({ filter: {}, page: 1, pageSize: 50 });
    expect(afterReset.total).toBe(initial.total);
  });

  it("queries with pagination, PatternSearchInput options, multi-select language completeness, status, and maxByteLimit", async () => {
    const page1 = await adapter.queryEntries({ filter: {}, page: 1, pageSize: 5 });
    expect(page1.items).toHaveLength(5);
    expect(page1.total).toBeGreaterThanOrEqual(12);

    const byRegex = await adapter.queryEntries({
      filter: {
        entry: "^断路器",
        fieldSearchOptions: { entry: { useRegex: true } },
      },
      page: 1,
      pageSize: 50,
    });
    expect(byRegex.items.length).toBeGreaterThanOrEqual(1);
    expect(byRegex.items.every((item) => item.entry.startsWith("断路器"))).toBe(true);

    const byCaseSensitive = await adapter.queryEntries({
      filter: {
        translate: "ALARM",
        fieldSearchOptions: { translate: { caseSensitive: true } },
      },
      page: 1,
      pageSize: 50,
    });
    const byCaseInsensitive = await adapter.queryEntries({
      filter: {
        translate: "alarm",
        fieldSearchOptions: { translate: { caseSensitive: false } },
      },
      page: 1,
      pageSize: 50,
    });
    expect(byCaseInsensitive.total).toBeGreaterThanOrEqual(byCaseSensitive.total);

    const missingRu = await adapter.queryEntries({
      filter: { languages: ["russian"], completenessList: ["missing"] },
      page: 1,
      pageSize: 50,
    });
    expect(missingRu.items.length).toBeGreaterThanOrEqual(1);
    expect(missingRu.items.every((item) => item.translations.russian.trim() === "")).toBe(true);

    const disabledOnly = await adapter.queryEntries({
      filter: { entryStatuses: ["disabled"] },
      page: 1,
      pageSize: 50,
    });
    expect(disabledOnly.items.length).toBeGreaterThanOrEqual(1);
    expect(disabledOnly.items.every((item) => item.entryStatus === "disabled")).toBe(true);

    const maxByteFiltered = await adapter.queryEntries({
      filter: { maxByteLimit: 64 },
      page: 1,
      pageSize: 50,
    });
    expect(maxByteFiltered.items.every((item) => item.maxByte <= 64)).toBe(true);
  });

  it("INV-PE-01: supports create/update/delete and rejects duplicate composite keys without mutating state", async () => {
    const created = await adapter.createEntry({
      entry: "保护压板投退",
      comment: "间隔层",
      translations: { english: "Protection Strap On/Off", chinese: "保护压板投退" },
      tag: "relay",
      entrySource: "relay.ts",
      diFileName: "relay_dict",
      maxByte: 96,
      updater: "张工",
    });

    // 同 entry 不同 comment 允许共存
    const sameEntryDiffComment = await adapter.createEntry({
      entry: "保护压板投退",
      comment: "过程层",
      translations: { english: "GOOSE Strap On/Off" },
      updater: "张工",
    });
    expect(sameEntryDiffComment.id).not.toBe(created.id);

    // 重复复合主键必须被拒绝
    await expect(
      adapter.createEntry({
        entry: " 保护压板投退 ",
        comment: " 间隔层 ",
        translations: { english: "Duplicate" },
      })
    ).rejects.toThrow("已存在");

    // 缺少词条或全空译文必须被拒绝
    await expect(
      adapter.createEntry({
        entry: "   ",
        translations: { english: "Empty Entry" },
      })
    ).rejects.toThrow("词条");
    await expect(
      adapter.createEntry({
        entry: "全空译文",
        translations: {},
      })
    ).rejects.toThrow("翻译");

    // 更新自身（不撞键）成功
    const updated = await adapter.updateEntry(created.id, {
      translations: { english: "Relay Strap Switch" },
      updater: "李工",
    });
    expect(updated.translations.english).toBe("Relay Strap Switch");
    expect(updated.translations.chinese).toBe("保护压板投退");
    expect(updated.updater).toBe("李工");

    // 更新修改 comment 撞到另一条记录必须拒绝
    await expect(
      adapter.updateEntry(created.id, {
        comment: "过程层",
      })
    ).rejects.toThrow("已存在");

    // 批量删除
    const removed = await adapter.deleteEntries([created.id, sameEntryDiffComment.id]);
    expect(removed.deletedCount).toBe(2);

    const remaining = await adapter.queryEntries({ filter: {}, page: 1, pageSize: 100 });
    const keys = remaining.items.map((item) => publicEntryIdentityKey(item.entry, item.comment));
    expect(new Set(keys).size).toBe(remaining.items.length);
  });

  it("exports UTF-8 BOM CSV bytes by selected IDs or filter, and previews/applies imports atomically", async () => {
    const page = await adapter.queryEntries({ filter: {}, page: 1, pageSize: 50 });
    const first = page.items[0];
    expect(first).toBeDefined();
    if (!first) return;

    const selectedBytes = await adapter.exportEntriesCsvBytes({
      selectedIds: [first.id],
      filter: {},
    });
    expect(Array.from(selectedBytes.subarray(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    const reimportPlan = await adapter.previewImportFromBytes(selectedBytes, "selected.csv");
    expect(reimportPlan.fileError).toBeNull();
    expect(reimportPlan.totalRows).toBe(1);
    expect(reimportPlan.updateCount).toBe(1);

    // 缺少 BOM 文件预览失败且应用零副作用
    const noBomPlan = await adapter.previewImportFromBytes(
      new TextEncoder().encode("词条,英文翻译\r\n不存在的词条,ShouldNotInsert"),
      "nobom.csv"
    );
    expect(noBomPlan.fileError).toContain("UTF-8 BOM");
    const noBomResult = await adapter.applyImportPlan(noBomPlan, "导入员");
    expect(noBomResult).toEqual({ addedCount: 0, updatedCount: 0, skippedCount: 0 });
    expect((await adapter.queryEntries({ filter: {}, page: 1, pageSize: 50 })).total).toBe(
      page.total
    );

    // 混合有效 + 更新 + 异常 CSV
    const mixedCsv = [
      "词条,Comment,英文翻译,俄文翻译,西文翻译,法文翻译,中文翻译,tag,词条来源,辞典名称,字节限制,词条状态",
      `${first.entry},${first.comment},Updated English,,,,,,,updated_dict,,正常`,
      "新导入公共词条,公共说明,Newly Imported,,,,新导入公共词条,common,common.ts,pub_dict,64,启用",
      ",无词条,InvalidRow,,,,,,,,,",
    ].join("\r\n");

    const mixedPlan = await adapter.previewImportFromBytes(makeBomBytes(mixedCsv), "mixed.csv");
    expect(mixedPlan.fileError).toBeNull();
    expect(mixedPlan.newCount).toBe(1);
    expect(mixedPlan.updateCount).toBe(1);
    expect(mixedPlan.invalidCount).toBe(1);

    const applied = await adapter.applyImportPlan(mixedPlan, "导入员");
    expect(applied).toEqual({ addedCount: 1, updatedCount: 1, skippedCount: 1 });

    const after = await adapter.queryEntries({ filter: {}, page: 1, pageSize: 50 });
    expect(after.total).toBe(page.total + 1);
    const updatedFirst = after.items.find((item) => item.id === first.id);
    expect(updatedFirst?.translations.english).toBe("Updated English");
    expect(updatedFirst?.diFileName).toBe("updated_dict");
    // 原有非空其他语种未清空
    expect(updatedFirst?.translations.chinese).toBe(first.translations.chinese);
  });
});
