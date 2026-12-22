import { describe, expect, it } from "vitest";
import { parseEntryIssueReportRows } from "@/modules/entries/domain/issueReport";

describe("entries issue report parsing", () => {
  it("parses object rows keyed by 唯一性id and merges multiple rule lines with numbered reasons", () => {
    const parsed = parseEntryIssueReportRows([
      {
        唯一性id: "prod-develop-entry-0002",
        词条: "保存设置",
        不合格语言: "英文、西文",
        规则: "1. 连续空格\n2. 显示异常字符",
        问题原因: "1. 包含多个连续空格。\n2. 包含异常字符 '·'（U+00B7）。",
      },
      {
        唯一性id: "prod-develop-entry-0002",
        词条: "保存设置",
        不合格语言: "英文",
        规则: "连续空格",
        问题原因: "包含多个连续空格。",
      },
    ]);
    const items = parsed.get("prod-develop-entry-0002") ?? [];
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      ruleId: "display_anomalies",
      ruleLabel: "显示异常字符",
      languages: ["english", "spanish"],
      reason: "包含异常字符 '·'（U+00B7）。",
    });
    expect(items[1]).toMatchObject({
      ruleId: "consecutive_spaces",
      ruleLabel: "连续空格",
      languages: ["english", "spanish"],
      reason: "包含多个连续空格。",
    });
  });

  it("supports array rows with header row and explicit headers", () => {
    const parsed = parseEntryIssueReportRows([
      ["唯一性id", "词条", "不合格语言", "规则", "问题原因"],
      ["entry-1", "保存", "法文", "1. 翻译纯度", "1. 混写了其他语言。"],
    ]);
    expect(parsed.get("entry-1")?.[0]).toMatchObject({
      ruleId: "language_purity",
      languages: ["french"],
      reason: "混写了其他语言。",
    });

    const withoutHeader = parseEntryIssueReportRows(
      [["entry-2", "保存", "俄文", "占位符一致性", "缺少占位符 %n"]],
      { headers: ["唯一性id", "词条", "不合格语言", "规则", "问题原因"] }
    );
    expect(withoutHeader.get("entry-2")?.[0]).toMatchObject({
      ruleId: "placeholder_consistency",
      languages: ["russian"],
      reason: "缺少占位符 %n",
    });
  });

  it("falls back to 词条 when 唯一性id is numeric and infers rules from missing/entity columns", () => {
    const parsed = parseEntryIssueReportRows([
      { 唯一性id: "1", 词条: "保存设置", 缺项语言: "法文", 问题原因: "必需语言译文缺失。" },
      { 唯一性id: "2", 词条: "删除项", 待消歧语言: "英文" },
      { 唯一性id: "3", 词条: "确认", 不合格语言: "中文", 类型: "部分缺译" },
      { 唯一性id: "entry-4", 词条: "无规则", 不合格语言: "英文", 规则: "未知规则" },
    ]);
    expect(parsed.get("保存设置")?.[0]).toMatchObject({
      ruleId: "missing_translation",
      languages: ["french"],
      reason: "必需语言译文缺失。",
    });
    expect(parsed.get("删除项")?.[0]).toMatchObject({
      ruleId: "entity_disambiguation",
      languages: ["english"],
    });
    expect(parsed.get("确认")?.[0]).toMatchObject({
      ruleId: "missing_translation",
      languages: ["chinese"],
    });
    expect(parsed.has("entry-4")).toBe(false);
  });

  it("ignores rows without key or languages and supports english aliases", () => {
    const parsed = parseEntryIssueReportRows([
      { 唯一性id: "", 词条: "", 不合格语言: "英文", 规则: "连续空格" },
      { 唯一性id: "entry-5", 词条: "无语言", 不合格语言: "" },
      { 唯一性id: "entry-6", 词条: "别名", 不合格语言: "fr_fr", 规则: "连续普通空格" },
    ]);
    expect(parsed.has("entry-5")).toBe(false);
    expect(parsed.get("entry-6")?.[0]).toMatchObject({
      ruleId: "consecutive_spaces",
      languages: ["french"],
    });
  });
});
