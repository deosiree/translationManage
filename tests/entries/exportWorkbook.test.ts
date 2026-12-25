import { describe, expect, it } from "vitest";
import {
  buildDualSheetExportWorkbook,
  serializeDualSheetWorkbookXml,
} from "@/modules/entries/domain/exportWorkbook";
import {
  buildAutoImportPreview,
  detectAndParseImportContent,
} from "@/modules/entries/domain/importAutoDetect";
import type { EntryRecord } from "@/modules/entries/domain/types";

function makeEntry(
  id: string,
  overrides: Partial<EntryRecord> & { english?: string; russian?: string } = {}
): EntryRecord {
  const { english, russian, ...rest } = overrides;
  return {
    id,
    productId: "prod-develop",
    key: `k.${id}`,
    entry: "重启设备",
    entryStatus: "active",
    translateStatus: "translated",
    reviewByLanguage: {
      english: "approved",
      russian: "approved",
      spanish: "approved",
      french: "approved",
      chinese: "approved",
    },
    tag: "device",
    entrySource: "device.ts",
    diFileName: "device.dic",
    comment: "操作按钮",
    maxByte: 120,
    updater: "张工",
    updatedAt: "2026-12-24 10:00",
    translations: {
      english: english ?? "Reboot Device",
      russian: russian ?? "Перезагрузить",
      spanish: "Reiniciar",
      french: "Redémarrer",
      chinese: "重启设备",
    },
    ...rest,
  };
}

describe("DP-07 unified dual-sheet export workbook & import roundtrip (INV-03)", () => {
  it("builds Sheet 1 (完整词条) and Sheet 2 (聚合代表项) with strict count conservation", () => {
    const entries = [
      makeEntry("e1", { entry: "重启设备", comment: "操作按钮", english: "Reboot Device" }),
      makeEntry("e2", { entry: "重启设备", comment: "操作按钮", english: "Reboot Device" }),
      makeEntry("e3", { entry: "重启设备", comment: "弹窗标题", english: "Reboot Device" }),
      makeEntry("e4", { entry: "关闭", comment: "按钮", english: "Close" }),
    ];

    const aggWorkbook = buildDualSheetExportWorkbook({
      productName: "develop",
      entries,
      columns: ["comment", "entry", "english", "russian"],
      isAggregated: true,
    });
    expect(aggWorkbook.fileName).toBe("develop_聚合.xls");
    expect(aggWorkbook.fullSheet.name).toBe("完整词条");
    expect(aggWorkbook.aggregateSheet.name).toBe("聚合代表项");
    expect(aggWorkbook.fullSheet.rows).toHaveLength(4);
    expect(aggWorkbook.aggregateSheet.rows).toHaveLength(3);

    // INV-03: Sheet 2 聚合数量之和 === Sheet 1 总行数
    const countColIdx = aggWorkbook.aggregateSheet.headers.indexOf("聚合数量");
    expect(countColIdx).toBeGreaterThanOrEqual(0);
    const totalFromGroups = aggWorkbook.aggregateSheet.rows.reduce(
      (sum, row) => sum + Number(row[countColIdx] ?? 0),
      0
    );
    expect(totalFromGroups).toBe(entries.length);

    const plainWorkbook = buildDualSheetExportWorkbook({
      productName: "develop",
      entries,
      columns: ["comment", "entry", "english", "russian"],
      isAggregated: false,
    });
    expect(plainWorkbook.fileName).toBe("develop_普通.xls");
    // 无论聚合态与否，导出文件都统一含双 Sheet
    expect(plainWorkbook.fullSheet.rows).toHaveLength(4);
    expect(plainWorkbook.aggregateSheet.rows).toHaveLength(3);
  });

  it("serializes valid dual-sheet XML that roundtrips through importAutoDetect", () => {
    const entries = [
      makeEntry("e1", { entry: "重启设备", comment: "操作按钮", english: "Reboot Device" }),
      makeEntry("e2", { entry: "重启设备", comment: "操作按钮", english: "Reboot Device" }),
    ];
    const wb = buildDualSheetExportWorkbook({
      productName: "develop",
      entries,
      columns: ["comment", "entry", "english", "russian"],
      isAggregated: true,
    });
    const xml = serializeDualSheetWorkbookXml(wb).replaceAll("Перезагрузить", "Новое значение RU");

    const parsed = detectAndParseImportContent(xml, wb.fileName);
    expect(parsed.detectedKind).toBe("aggregate");
    const preview = buildAutoImportPreview(parsed, {
      entries,
      allowedLanguages: ["english", "russian", "spanish", "french", "chinese"],
    });
    // 聚合代表项修改一次，扇出命中 e1、e2 两条
    const ruUpdates = preview.rows.filter((r) => r.kind === "update" && r.language === "russian");
    expect(ruUpdates.map((r) => r.entryId).sort()).toEqual(["e1", "e2"]);
    expect(ruUpdates.every((r) => r.translation === "Новое значение RU")).toBe(true);
  });
});
