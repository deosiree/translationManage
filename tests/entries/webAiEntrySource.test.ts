import { describe, expect, it } from "vitest";
import type { EntryRecord } from "@/modules/entries/domain/types";
import {
  buildWebAiBatches,
  deduplicateJiFanRows,
  fanOutExportCsv,
  parseAndValidateWebAiResponse,
  type WebAiSavedBatchResult,
} from "@/modules/entries/domain/webAiBatch";
import { buildDemoResponseForSlice } from "@/modules/entries/domain/webAiDemoFixtures";
import {
  buildWebAiDatasetFromEntries,
  entryRecordToWebAiRow,
} from "@/modules/entries/domain/webAiEntrySource";

function makeEntry(overrides: Partial<EntryRecord> & { id: string; entry: string }): EntryRecord {
  const { id, entry, translations: translationOverrides, ...rest } = overrides;
  return {
    id,
    productId: "prod-develop",
    key: `key.${id}`,
    entry,
    entryStatus: "active",
    translateStatus: "untranslated",
    reviewByLanguage: {
      chinese: "pending_review",
      english: "pending_review",
      russian: "pending_review",
      spanish: "pending_review",
      french: "pending_review",
    },
    tag: "MainWindow",
    entrySource: "main_window.ts",
    diFileName: "main_dict",
    comment: "",
    maxByte: 120,
    updater: "tester",
    updatedAt: "2026-12-22 10:00",
    translations: {
      chinese: entry,
      english: "",
      russian: "",
      spanish: "",
      french: "",
      ...translationOverrides,
    },
    ...rest,
  };
}

describe("webAiEntrySource 真实产品词条数据源接入（I-01）", () => {
  it("将真实 EntryRecord 无损映射为批处理行与数据集", () => {
    const entry = makeEntry({
      id: "prod-develop-entry-0001",
      entry: "告警项：%1",
      comment: "告警弹窗主提示",
      tag: "alarm",
      entrySource: "alarm_panel.ts",
      diFileName: "alarm_dict",
      translations: {
        chinese: "告警项：%1",
        english: "Alarm Item: %1",
        russian: "Элемент тревоги: %1",
        spanish: "Elemento de alarma: %1",
        french: "Élément d'alarme : %1",
      },
    });

    expect(entryRecordToWebAiRow(entry)).toEqual({
      id: "prod-develop-entry-0001",
      entry: "告警项：%1",
      comment: "告警弹窗主提示",
      tag: "alarm",
      source: "alarm_panel.ts",
      dict: "alarm_dict",
      en: "Alarm Item: %1",
      ru: "Элемент тревоги: %1",
      es: "Elemento de alarma: %1",
    });

    const dataset = buildWebAiDatasetFromEntries([entry], { scopeLabel: "已勾选 1 条词条" });
    expect(dataset.sourceFile).toBe("产品词条筛选结果");
    expect(dataset.exportedTitle).toBe("已勾选 1 条词条");
    expect(dataset.totalRows).toBe(1);
    expect(dataset.rows).toEqual([entryRecordToWebAiRow(entry)]);

    const defaultLabelDataset = buildWebAiDatasetFromEntries([entry]);
    expect(defaultLabelDataset.exportedTitle).toBe("当前词条范围（1 条）");
  });

  it("真实词条去重闭环：同键合并、注释/已有英文分组、空白源文跳过", () => {
    const entries: EntryRecord[] = [
      makeEntry({ id: "e1", entry: "告警项：%1" }),
      makeEntry({ id: "e2", entry: "告警项：%1" }),
      makeEntry({ id: "e3", entry: "告警项：%1", comment: "不同注释" }),
      makeEntry({
        id: "e4",
        entry: "告警项：%1",
        translations: {
          chinese: "告警项：%1",
          english: "Alarm Item: %1",
          russian: "",
          spanish: "",
          french: "",
        },
      }),
      makeEntry({ id: "e5", entry: "   " }),
      makeEntry({ id: "e6", entry: "运行库中\n显示顺序" }),
    ];

    const dataset = buildWebAiDatasetFromEntries(entries);
    const { stats, tasks } = deduplicateJiFanRows(dataset.rows);

    expect(stats.totalRows).toBe(6);
    expect(stats.validSourceCount).toBe(5);
    expect(stats.skippedEmptyCount).toBe(1);
    expect(stats.uniqueTaskCount).toBe(4);
    expect(stats.deduplicatedSavedCount).toBe(1);
    expect(stats.trilingualCount).toBe(3);
    expect(stats.bilingualCount).toBe(1);
    expect(stats.trilingualRowCoverage).toBe(4);
    expect(stats.bilingualRowCoverage).toBe(1);
    expect(stats.placeholderRowCount).toBe(4);
    expect(stats.newlineRowCount).toBe(1);

    const merged = tasks.find((task) => task.sourceIds.includes("e1"));
    expect(merged?.sourceIds).toEqual(["e1", "e2"]);
    expect(merged?.sourceRowIndices).toEqual([0, 1]);
    expect(tasks.some((task) => task.sourceIds.includes("e3") && task.comment === "不同注释")).toBe(
      true
    );
    expect(tasks.find((task) => task.sourceIds.includes("e4"))?.kind).toBe("bilingual");
  });

  it("真实词条接入占位符多重集校验：顺序无关、频次敏感", () => {
    const entries = [makeEntry({ id: "p1", entry: "节点 %1 与 %2 的连接：%1" })];
    const dataset = buildWebAiDatasetFromEntries(entries);
    const { tasks } = deduplicateJiFanRows(dataset.rows);
    const slice = buildWebAiBatches(tasks, "all_trilingual", 30)[0];
    expect(slice).toBeDefined();
    if (!slice) return;

    const reorderedPass = [
      "```jsonl",
      JSON.stringify([1, "Node %2 and %1 connection: %1", "Узел %2 и %1: %1", "Nodo %2 y %1: %1"]),
      "```",
    ].join("\n");
    const passResult = parseAndValidateWebAiResponse(reorderedPass, slice);
    expect(passResult.isAllPassed).toBe(true);
    expect(passResult.passedCount).toBe(1);

    const missingPlaceholder = [
      "```jsonl",
      JSON.stringify([1, "Node %1 and %2 connection", "Узел %1 и %2", "Nodo %1 y %2"]),
      "```",
    ].join("\n");
    const missingResult = parseAndValidateWebAiResponse(missingPlaceholder, slice);
    expect(missingResult.isAllPassed).toBe(false);
    expect(missingResult.failedCount).toBe(1);
    expect(
      missingResult.rows[0]?.issues.some((issue) => issue.code === "placeholder_mismatch")
    ).toBe(true);
    expect(
      missingResult.rows[0]?.issues.some(
        (issue) => issue.code === "placeholder_mismatch" && issue.message.includes("缺失 %1")
      )
    ).toBe(true);

    const extraPlaceholder = [
      "```jsonl",
      JSON.stringify([1, "Node %1 %2 %1 %1", "Узел %1 %2 %1 %1", "Nodo %1 %2 %1 %1"]),
      "```",
    ].join("\n");
    const extraResult = parseAndValidateWebAiResponse(extraPlaceholder, slice);
    expect(extraResult.failedCount).toBe(1);
    expect(
      extraResult.rows[0]?.issues.some(
        (issue) => issue.code === "placeholder_mismatch" && issue.message.includes("多余 %1")
      )
    ).toBe(true);
  });

  it("真实词条接入元宝 \\\\n 双转义自动修复并参与硬校验", () => {
    const entries = [
      makeEntry({ id: "n1", entry: "图形编辑器加载失败：%1\n保存路径：%2" }),
      makeEntry({ id: "n2", entry: "运行库中\n显示顺序" }),
    ];
    const dataset = buildWebAiDatasetFromEntries(entries);
    const { tasks } = deduplicateJiFanRows(dataset.rows);
    const slice = buildWebAiBatches(tasks, "all_trilingual", 30)[0];
    expect(slice).toBeDefined();
    if (!slice) return;

    const raw = buildDemoResponseForSlice(slice, "yuanbao_double_escape");
    expect(raw).toContain("\\\\n");
    const result = parseAndValidateWebAiResponse(raw, slice);
    expect(result.isAllPassed).toBe(true);
    expect(result.passedCount).toBe(2);
    expect(result.autoFixedNewlineCount).toBeGreaterThan(0);
    const firstRow = result.rows.find((row) => row.task.entry.includes("图形编辑器"));
    expect(firstRow?.parsed?.autoFixedNewline).toBe(true);
    expect(firstRow?.parsed?.en).toContain("\n");
    expect(firstRow?.parsed?.en).not.toContain("\\n");
  });

  it("真实词条接入截断响应时保留合法前缀并生成补漏包", () => {
    const entries = [
      makeEntry({ id: "t1", entry: "告警项：%1" }),
      makeEntry({ id: "t2", entry: "升级包上传失败：%1" }),
      makeEntry({ id: "t3", entry: "定位目录" }),
    ];
    const dataset = buildWebAiDatasetFromEntries(entries);
    const { tasks } = deduplicateJiFanRows(dataset.rows);
    const slice = buildWebAiBatches(tasks, "all_trilingual", 30)[0];
    expect(slice).toBeDefined();
    if (!slice) return;

    const truncated = [
      "```jsonl",
      JSON.stringify([1, "Alarm Item: %1", "Элемент тревоги: %1", "Elemento de alarma: %1"]),
      '[2, "Upgrade package upload failed: %1", "Пакет',
      "```",
    ].join("\n");
    const result = parseAndValidateWebAiResponse(truncated, slice);

    expect(result.isAllPassed).toBe(false);
    expect(result.passedCount).toBe(1);
    expect(result.failedCount).toBe(0);
    expect(result.missingCount).toBe(2);
    expect(result.parseErrorLines).toHaveLength(1);
    expect(result.retryTaskCount).toBe(2);
    expect(result.retryPrompt).toContain("补漏重翻包");
    expect(result.retryPrompt).toContain("升级包上传失败：%1");
    expect(result.retryPrompt).toContain("定位目录");
  });

  it("真实词条扇出回填 CSV：重复源行按 taskKey 覆盖且保留真实 id 与 UTF-8 BOM", () => {
    const entries = [
      makeEntry({ id: "prod-develop-entry-0001", entry: "告警项：%1" }),
      makeEntry({ id: "prod-develop-entry-0002", entry: "告警项：%1" }),
      makeEntry({ id: "prod-develop-entry-0003", entry: '分隔符 "," 与 %1' }),
      makeEntry({
        id: "prod-develop-entry-0004",
        entry: "升级包上传失败：%1",
        translations: {
          chinese: "升级包上传失败：%1",
          english: "Upgrade package upload failed: %1",
          russian: "",
          spanish: "",
          french: "",
        },
      }),
    ];
    const dataset = buildWebAiDatasetFromEntries(entries);
    const { tasks } = deduplicateJiFanRows(dataset.rows);
    const alarmTask = tasks.find((task) => task.entry === "告警项：%1");
    const quoteTask = tasks.find((task) => task.entry.includes("分隔符"));
    expect(alarmTask).toBeDefined();
    expect(quoteTask).toBeDefined();
    if (!alarmTask || !quoteTask) return;

    const saved: Record<string, WebAiSavedBatchResult> = {
      "real-batch-1": {
        batchId: "real-batch-1",
        kind: "trilingual",
        savedAt: "2026-12-22T00:00:00.000Z",
        passedCount: 2,
        totalCount: 2,
        autoFixedNewlineCount: 0,
        translationsByTaskKey: {
          [alarmTask.taskKey]: {
            en: "Alarm Item: %1",
            ru: "Элемент тревоги: %1",
            es: "Elemento de alarma: %1",
          },
          [quoteTask.taskKey]: {
            en: 'Separator "," and %1',
            ru: 'Разделитель "," и %1',
            es: 'Separador "," y %1',
          },
        },
      },
    };

    const exported = fanOutExportCsv(dataset.rows, saved);
    expect(exported.csv.startsWith("\uFEFF")).toBe(true);
    expect(exported.filledRowCount).toBe(3);
    expect(exported.totalRows).toBe(4);
    expect(exported.csv).toContain("prod-develop-entry-0001,告警项：%1");
    expect(exported.csv).toContain("prod-develop-entry-0002,告警项：%1");
    expect(exported.csv.split("Alarm Item: %1").length - 1).toBe(2);
    expect(exported.csv).toContain('"Separator "","" and %1"');
    expect(exported.csv).toContain("prod-develop-entry-0004,升级包上传失败：%1");
    expect(exported.csv).toContain("Upgrade package upload failed: %1");
  });
});
