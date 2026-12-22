import { describe, expect, it } from "vitest";
import {
  PUBLIC_ENTRY_CSV_HEADERS,
  PUBLIC_ENTRY_LANGUAGES,
} from "@/modules/public-entries/domain/constants";
import {
  decodeUtf8BomBytes,
  encodeUtf8BomCsv,
  neutralizeFormulaCell,
  parseRfc4180Csv,
  UTF8_BOM,
} from "@/modules/public-entries/domain/csvCodec";
import { publicEntryIdentityKey } from "@/modules/public-entries/domain/identity";
import {
  applyPublicEntryImportPlan,
  buildPublicEntryTemplateCsvBytes,
  exportPublicEntriesToCsvBytes,
  planPublicEntryImportFromBytes,
} from "@/modules/public-entries/domain/importPlanner";
import type { PublicEntryRecord } from "@/modules/public-entries/domain/types";

function makeRecord(overrides: Partial<PublicEntryRecord> = {}): PublicEntryRecord {
  return {
    id: "pe-1",
    entry: "断路器分闸闭锁",
    comment: "主接线画面",
    translations: {
      english: "Breaker Opening Interlock",
      russian: "Блокировка отключения выключателя",
      spanish: "Enclavamiento de apertura del interruptor",
      french: "Verrouillage d'ouverture du disjoncteur",
      chinese: "断路器分闸闭锁",
    },
    entryStatus: "active",
    tag: "alarm",
    entrySource: "breaker_panel.ts",
    diFileName: "breaker_dict",
    maxByte: 128,
    updater: "张工",
    updatedAt: "2026-12-20 10:00",
    ...overrides,
  };
}

function makeBomBytes(csvText: string): Uint8Array {
  const body = new TextEncoder().encode(csvText);
  const bytes = new Uint8Array(UTF8_BOM.length + body.length);
  bytes.set(UTF8_BOM, 0);
  bytes.set(body, UTF8_BOM.length);
  return bytes;
}

describe("public-entries invariants (INV-PE-01..06)", () => {
  it("INV-PE-01: composite identity key normalizes whitespace and separates distinct comments", () => {
    const k1 = publicEntryIdentityKey(" 断路器 ", " 主接线 ");
    const k2 = publicEntryIdentityKey("断路器", "主接线");
    const k3 = publicEntryIdentityKey("断路器", "告警窗");
    const k4 = publicEntryIdentityKey("断路器", "");

    expect(k1).toBe(JSON.stringify(["断路器", "主接线"]));
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
    expect(k1).not.toBe(k4);
    expect(publicEntryIdentityKey("  a  ", "  ")).toBe(publicEntryIdentityKey("a", ""));
  });

  it("INV-PE-02: strictly validates UTF-8 BOM prefix and fatal UTF-8 decoding", () => {
    const valid = makeBomBytes("词条,英文翻译\r\n确定,OK");
    expect(decodeUtf8BomBytes(valid)).toEqual({
      ok: true,
      text: "词条,英文翻译\r\n确定,OK",
    });

    // 无 BOM 的普通 UTF-8 必须被拦截
    const withoutBom = new TextEncoder().encode("词条,英文翻译\r\n确定,OK");
    const noBomResult = decodeUtf8BomBytes(withoutBom);
    expect(noBomResult.ok).toBe(false);
    if (!noBomResult.ok) {
      expect(noBomResult.error).toContain("UTF-8 BOM");
    }

    // 0 字节空文件拦截
    const emptyResult = decodeUtf8BomBytes(new Uint8Array(0));
    expect(emptyResult.ok).toBe(false);
    if (!emptyResult.ok) {
      expect(emptyResult.error).toContain("空");
    }

    // 有 BOM 但正文含非法 UTF-8 字节序列（如 GBK 残留）拦截
    const invalidUtf8 = new Uint8Array([0xef, 0xbb, 0xbf, 0xc4, 0xe3, 0xba, 0xc3]);
    const invalidUtf8Result = decodeUtf8BomBytes(invalidUtf8);
    expect(invalidUtf8Result.ok).toBe(false);
    if (!invalidUtf8Result.ok) {
      expect(invalidUtf8Result.error).toContain("UTF-8 BOM");
    }

    // UTF-16 LE BOM 拦截
    const utf16Le = new Uint8Array([0xff, 0xfe, 0x41, 0x00]);
    const utf16Result = decodeUtf8BomBytes(utf16Le);
    expect(utf16Result.ok).toBe(false);
    if (!utf16Result.ok) {
      expect(utf16Result.error).toContain("UTF-8 BOM");
    }
  });

  it("INV-PE-02/05: RFC 4180 CSV parser handles quotes, commas, embedded newlines, and rejects unclosed quotes", () => {
    const input =
      '词条,Comment,英文翻译\r\n"A, B","第一行\n第二行","He said ""Hello"""\n"末行","无换行","OK"';
    const parsed = parseRfc4180Csv(input);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.rows).toHaveLength(3);
      expect(parsed.rows[1]).toEqual(["A, B", "第一行\n第二行", 'He said "Hello"']);
      expect(parsed.rows[2]).toEqual(["末行", "无换行", "OK"]);
    }

    const unclosed = parseRfc4180Csv('词条,英文翻译\r\n"未闭合,OK');
    expect(unclosed.ok).toBe(false);
    if (!unclosed.ok) {
      expect(unclosed.error).toContain("引号");
    }
  });

  it("INV-PE-03: export -> import round-trip is lossless for special chars, quotes, commas, and multiline cells", () => {
    const trickyRecords: PublicEntryRecord[] = [
      makeRecord({
        id: "pe-rt-1",
        entry: '保存, "确认"\n第二步',
        comment: "多行\r\n备注, 含逗号",
        translations: {
          english: 'Save, "Confirm"\nStep 2',
          russian: 'Сохранить, "Подтвердить"',
          spanish: "Guardar, Confirmar",
          french: 'Enregistrer, "Confirmer"',
          chinese: '保存, "确认"\n第二步',
        },
        tag: "ui,dialog",
        entrySource: "common/dialog.ts",
        diFileName: "common_dict",
        maxByte: 256,
        entryStatus: "active",
      }),
      makeRecord({
        id: "pe-rt-2",
        entry: "停用词条",
        comment: "",
        translations: {
          english: "Disabled Entry",
          russian: "",
          spanish: "",
          french: "",
          chinese: "停用词条",
        },
        tag: "legacy",
        entrySource: "legacy.ts",
        diFileName: "legacy_dict",
        maxByte: 64,
        entryStatus: "disabled",
      }),
    ];

    const bytes = exportPublicEntriesToCsvBytes(trickyRecords);
    expect(bytes[0]).toBe(0xef);
    expect(bytes[1]).toBe(0xbb);
    expect(bytes[2]).toBe(0xbf);

    const plan = planPublicEntryImportFromBytes(bytes, "export.csv", []);
    expect(plan.fileError).toBeNull();
    expect(plan.totalRows).toBe(2);
    expect(plan.validCount).toBe(2);
    expect(plan.invalidCount).toBe(0);
    expect(plan.newCount).toBe(2);
    expect(plan.updateCount).toBe(0);

    const first = plan.items[0];
    expect(first?.action).toBe("new");
    expect(first?.entry).toBe('保存, "确认"\n第二步');
    // RFC 4180 行内换行统一归一或保留文本语义一致
    expect(first?.comment.replace(/\r\n/g, "\n")).toBe("多行\n备注, 含逗号");
    expect(first?.translations.english).toBe('Save, "Confirm"\nStep 2');
    expect(first?.translations.russian).toBe('Сохранить, "Подтвердить"');
    expect(first?.tag).toBe("ui,dialog");
    expect(first?.entrySource).toBe("common/dialog.ts");
    expect(first?.diFileName).toBe("common_dict");
    expect(first?.maxByte).toBe(256);
    expect(first?.entryStatus).toBe("active");

    const second = plan.items[1];
    expect(second?.entryStatus).toBe("disabled");
    expect(second?.maxByte).toBe(64);
    expect(second?.comment).toBe("");
  });

  it("INV-PE-04: neutralizes formula-injection cells on CSV export", () => {
    expect(neutralizeFormulaCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(neutralizeFormulaCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(neutralizeFormulaCell("-1+1")).toBe("'-1+1");
    expect(neutralizeFormulaCell("@SUM(1,2)")).toBe("'@SUM(1,2)");
    expect(neutralizeFormulaCell("  =1+1")).toBe("'  =1+1");
    expect(neutralizeFormulaCell("\t=1")).toBe("'\t=1");
    expect(neutralizeFormulaCell("\r=1")).toBe("'\r=1");
    expect(neutralizeFormulaCell("正常文本")).toBe("正常文本");
    expect(neutralizeFormulaCell("")).toBe("");

    const encoded = encodeUtf8BomCsv([
      [...PUBLIC_ENTRY_CSV_HEADERS],
      ["=SUM(A1)", "  +risk", "@evil", "", "", "", "", "", "", "", "64", "正常"],
    ]);
    const decoded = decodeUtf8BomBytes(encoded);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.text).toContain("'=SUM(A1)");
      expect(decoded.text).toContain("'  +risk");
      expect(decoded.text).toContain("'@evil");
    }
  });

  it("INV-PE-05: rejects invalid file extension, empty file, missing required header, and header-only file", () => {
    const validBytes = buildPublicEntryTemplateCsvBytes();

    const badExt = planPublicEntryImportFromBytes(validBytes, "terms.xlsx", []);
    expect(badExt.fileError).toContain(".csv");
    expect(badExt.totalRows).toBe(0);

    const emptyFile = planPublicEntryImportFromBytes(new Uint8Array(0), "empty.csv", []);
    expect(emptyFile.fileError).toContain("空");
    expect(emptyFile.totalRows).toBe(0);

    const missingHeader = planPublicEntryImportFromBytes(
      makeBomBytes("foo,bar\r\n1,2"),
      "bad.csv",
      []
    );
    expect(missingHeader.fileError).toContain("词条");

    const headerOnly = planPublicEntryImportFromBytes(
      makeBomBytes("词条,Comment,英文翻译\r\n"),
      "header-only.csv",
      []
    );
    expect(headerOnly.fileError).toContain("数据行");
  });

  it("INV-PE-05/06: supports English/short headers, enforces count conservation, detects duplicate keys, and merges non-destructively", () => {
    const existing = [
      makeRecord({
        id: "pe-existing-1",
        entry: "确定",
        comment: "按钮",
        translations: {
          english: "OK",
          russian: "ОК",
          spanish: "Aceptar",
          french: "OK",
          chinese: "确定",
        },
        tag: "button",
        entrySource: "common.ts",
        diFileName: "ui_dict",
        maxByte: 32,
        entryStatus: "active",
      }),
    ];

    const csv = [
      "entry,comment,en,ru,es,fr,zh,tag,entrySource,diFileName,maxByte,entryStatus",
      // 第 2 行：命中已有复合主键，仅更新 english 与 tag，其他空字段不得清空已有值
      "确定,按钮,Confirm,,,,,,,common_v2,,启用",
      // 第 3 行：新增词条，不同 comment 允许与已有词条共存
      "确定,对话框,Yes,,,,是,dialog,modal.ts,ui_dict,64,active",
      // 第 4 行：空词条 -> invalid
      ",按钮,Empty,,,,,,,,,",
      // 第 5 行：全空译文 -> invalid
      "无译文,按钮,,,,,,,,,,",
      // 第 6 行：非法 maxByte -> invalid
      "超长字节,,BadByte,,,,,,,,-5,active",
      // 第 7 行：非法 entryStatus -> invalid
      "非法状态,,BadStatus,,,,,,,,64,pending",
      // 第 8 行：文件内重复复合主键（与第 2 行撞键）-> invalid
      "确定,按钮,DuplicateOverride,,,,,,,,,",
    ].join("\r\n");

    const plan = planPublicEntryImportFromBytes(makeBomBytes(csv), "mixed.csv", existing);
    expect(plan.fileError).toBeNull();
    expect(plan.totalRows).toBe(plan.items.length);
    expect(plan.validCount + plan.invalidCount).toBe(plan.totalRows);
    expect(plan.newCount + plan.updateCount).toBe(plan.validCount);
    expect(plan.totalRows).toBe(7);
    expect(plan.updateCount).toBe(1);
    expect(plan.newCount).toBe(1);
    expect(plan.invalidCount).toBe(5);

    for (const item of plan.items) {
      expect(item.rowNumber).toBeGreaterThanOrEqual(2);
      if (item.action === "invalid") {
        expect(item.errorMessage?.trim().length).toBeGreaterThan(0);
      }
    }
    const dupRow = plan.items.find((item) => item.rowNumber === 8);
    expect(dupRow?.action).toBe("invalid");
    expect(dupRow?.errorMessage).toContain("重复");
    expect(dupRow?.errorMessage).toContain("2");

    // 确认入库只应用有效行，空白字段绝不清空库中原值
    const applied = applyPublicEntryImportPlan(existing, plan, {
      updater: "李工",
      updatedAt: "2026-12-22 10:00",
    });
    expect(applied.addedCount).toBe(1);
    expect(applied.updatedCount).toBe(1);
    expect(applied.skippedCount).toBe(5);
    expect(applied.nextRecords).toHaveLength(2);

    const updated = applied.nextRecords.find((r) => r.id === "pe-existing-1");
    expect(updated?.translations.english).toBe("Confirm");
    // 原有非空译文未被空单元格清空
    expect(updated?.translations.russian).toBe("ОК");
    expect(updated?.translations.spanish).toBe("Aceptar");
    expect(updated?.translations.french).toBe("OK");
    expect(updated?.translations.chinese).toBe("确定");
    expect(updated?.tag).toBe("button");
    expect(updated?.entrySource).toBe("common.ts");
    expect(updated?.diFileName).toBe("common_v2");
    expect(updated?.maxByte).toBe(32);
    expect(updated?.entryStatus).toBe("active");
    expect(updated?.updater).toBe("李工");

    const added = applied.nextRecords.find((r) => r.comment === "对话框");
    expect(added?.entry).toBe("确定");
    expect(added?.translations.english).toBe("Yes");
    expect(added?.translations.chinese).toBe("是");
    for (const lang of PUBLIC_ENTRY_LANGUAGES) {
      expect(typeof added?.translations[lang.code]).toBe("string");
    }

    // 复合主键全局唯一
    const keys = applied.nextRecords.map((r) => publicEntryIdentityKey(r.entry, r.comment));
    expect(new Set(keys).size).toBe(applied.nextRecords.length);
  });

  it("INV-PE-06: template CSV passes BOM check and yields zero format errors after keeping sample rows", () => {
    const templateBytes = buildPublicEntryTemplateCsvBytes();
    const plan = planPublicEntryImportFromBytes(templateBytes, "public-entries-template.csv", []);
    expect(plan.fileError).toBeNull();
    expect(plan.invalidCount).toBe(0);
    expect(plan.newCount).toBeGreaterThanOrEqual(1);
  });
});
