import { afterEach, describe, expect, it } from "vitest";
import { MockEntriesAdapter } from "@/modules/entries/adapters/mockEntriesAdapter";
import {
  buildAutoImportPreview,
  detectAndParseImportContent,
} from "@/modules/entries/domain/importAutoDetect";
import type { EntryRecord } from "@/modules/entries/domain/types";
import { resetAllMockStores } from "@/shared/mock/storage";

function makeEntry(
  id: string,
  overrides: Partial<EntryRecord> & { english?: string; russian?: string } = {}
): EntryRecord {
  const { english, russian, ...rest } = overrides;
  return {
    id,
    productId: "prod-develop",
    key: `k.${id}`,
    entry: "告警确认",
    entryStatus: "active",
    translateStatus: "translated",
    reviewByLanguage: {
      english: "approved",
      russian: "approved",
      spanish: "approved",
      french: "approved",
      chinese: "approved",
    },
    tag: "alarm",
    entrySource: "alarm_panel.ts",
    diFileName: "alarm.dic",
    comment: "弹窗按钮",
    maxByte: 120,
    updater: "测试",
    updatedAt: "2026-12-24 10:00",
    translations: {
      english: english ?? "Acknowledge Alarm",
      russian: russian ?? "Старое",
      spanish: "Confirmar",
      french: "Confirmer",
      chinese: "告警确认",
    },
    ...rest,
  };
}

describe("DP-03 auto-detect import engine (plain vs aggregate, INV-01 & INV-04)", () => {
  afterEach(() => {
    resetAllMockStores();
  });

  it("auto-detects plain CSV by entryId column and updates only matched existing entries", () => {
    const entries = [
      makeEntry("e1", { entry: "告警确认", comment: "弹窗按钮", english: "Acknowledge Alarm" }),
      makeEntry("e2", { entry: "取消", comment: "按钮", english: "Cancel" }),
    ];
    const csv = [
      "product,entryId,entry,comment,language,translation",
      "prod-develop,e1,告警确认,弹窗按钮,russian,Подтвердить тревогу",
      "prod-develop,e-nonexistent,不存在词条,,russian,Should Fail",
    ].join("\n");

    const parsed = detectAndParseImportContent(csv, "entries_普通.csv");
    expect(parsed.detectedKind).toBe("plain");

    const preview = buildAutoImportPreview(parsed, {
      entries,
      allowedLanguages: ["english", "russian", "spanish", "french", "chinese"],
    });
    expect(preview.detectedKind).toBe("plain");
    expect(preview.updateCount).toBe(1);
    expect(preview.failedCount).toBe(1);
    expect(preview.rows[0]).toMatchObject({
      kind: "update",
      entryId: "e1",
      language: "russian",
      translation: "Подтвердить тревогу",
    });
    expect(preview.rows[1]?.kind).toBe("unmatched");
  });

  it("auto-detects aggregate CSV and fans out updates to all members matching 词条+Comment+英文", () => {
    const entries = [
      makeEntry("e1", { entry: "告警确认", comment: "弹窗按钮", english: "Acknowledge Alarm" }),
      makeEntry("e2", { entry: "告警确认", comment: "弹窗按钮", english: "Acknowledge Alarm" }),
      makeEntry("e3", { entry: "告警确认", comment: "弹窗按钮", english: "Different English" }),
    ];
    const csv = [
      "聚合数量,词条,Comment,英文翻译,俄文翻译,西文翻译",
      "2,告警确认,弹窗按钮,Acknowledge Alarm,Подтвердить (聚合),Confirmar (聚合)",
      "1,不存在的源词条,注释,Missing EN,无效,",
    ].join("\n");

    const parsed = detectAndParseImportContent(csv, "entries_聚合.csv");
    expect(parsed.detectedKind).toBe("aggregate");

    const preview = buildAutoImportPreview(parsed, {
      entries,
      allowedLanguages: ["english", "russian", "spanish", "french", "chinese"],
    });
    expect(preview.detectedKind).toBe("aggregate");
    // 命中 1 个聚合组（含 e1、e2 两条）× 2 语种（俄文+西文）= 4 条 update；e3 英文不同不被误改；未匹配行记为 1 条 unmatched
    const updatedIds = new Set(
      preview.rows.filter((r) => r.kind === "update").map((r) => r.entryId)
    );
    expect([...updatedIds].sort()).toEqual(["e1", "e2"]);
    expect(updatedIds.has("e3")).toBe(false);
    expect(preview.failedCount).toBe(1);
    expect(preview.matchedGroupCount).toBe(1);
  });

  it("applies auto-detected updates via MockEntriesAdapter without adding new source entries", async () => {
    const adapter = new MockEntriesAdapter();
    const before = await adapter.queryEntries({
      productId: "prod-develop",
      filter: {},
      page: 1,
      pageSize: 5,
    });
    const first = before.items[0];
    if (!first) throw new Error("Expected first entry");
    const csv = [
      "聚合数量,词条,Comment,英文翻译,俄文翻译",
      `1,"${first.entry.replace(/"/g, '""')}","${first.comment.replace(/"/g, '""')}","${first.translations.english.replace(/"/g, '""')}",聚合回填俄文`,
      "1,绝不新增的新词条,注释,Never Add,Nope",
    ].join("\n");

    const preview = await adapter.previewAutoImport(csv, "mock_聚合.csv");
    expect(preview.detectedKind).toBe("aggregate");
    expect(preview.updateCount).toBeGreaterThanOrEqual(1);
    expect(preview.failedCount).toBe(1);

    const outcome = await adapter.importTranslations(preview.rows);
    expect(outcome.appliedCount).toBe(preview.updateCount);
    expect(outcome.failedRows).toHaveLength(1);

    const after = await adapter.queryEntries({
      productId: "prod-develop",
      filter: {},
      page: 1,
      pageSize: 5,
    });
    // INV-01: 总条数不变，绝不新增源词条
    expect(after.total).toBe(1001);
    expect(after.items[0]?.translations.russian).toBe("聚合回填俄文");
  });
});
