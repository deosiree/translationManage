import { describe, expect, it } from "vitest";
import { getDashboardPort } from "@/modules/dashboard/adapters";
import { buildIssuesCsv, downloadIssuesCsv } from "@/modules/dashboard/utils/exportIssuesCsv";

describe("dashboard issue CSV export", () => {
  it("writes BOM, independent language columns, and escaped Chinese and English content", async () => {
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "db",
    });
    const source = snapshot.issues[0];
    expect(source).toBeDefined();
    if (!source) return;
    const row = { ...source, sourceText: '中文, "English"\n下一行' };
    const csv = buildIssuesCsv([row], { productName: "develop", source: "db" });
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.split("\r\n")[0]?.slice(1).split(",")).toHaveLength(23);
    expect(csv.split("\r\n")[0]).toContain("英文,俄文,西文,中文");
    expect(csv.split("\r\n")[0]).toContain("检查维度,语种,规则,审核状态");
    expect(csv.split("\r\n")[0]).toContain("词条");
    expect(csv.split("\r\n")[0]).not.toContain("Source");
    expect(csv).toContain('"中文, ""English""\n下一行"');
    expect(csv).toContain("DB 端");
    expect(csv.split("\r\n")[1]).toContain(source.attributes);
  });

  it("returns a safe filename and complete CSV content", async () => {
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "git",
    });
    const result = downloadIssuesCsv(snapshot.issues, {
      productName: "产品 / develop",
      source: "git",
    });
    expect(result.filename).toBe("translation-issues-_develop-git.csv");
    expect(result.content).toBe(
      buildIssuesCsv(snapshot.issues, { productName: "产品 / develop", source: "git" })
    );
    expect(result.content.split("\r\n")[0]).toContain("检查维度,语种,规则,审核状态");
    expect(result.content.split("\r\n")[0]).toContain("词条");
    expect(snapshot.issues.every((row) => row.dimension !== "review")).toBe(true);
    expect(result.content.split("\r\n")[0]).toContain("属性明细");
  });

  it("uses 缺项语种 header and writes multi-value missing languages per row", async () => {
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "db",
    });
    const multi = snapshot.reviewDetails.find((row) => (row.missingLanguages?.length ?? 0) > 1);
    const approved = snapshot.reviewDetails.find((row) => row.reviewStatusId === "approved");
    expect(multi).toBeDefined();
    expect(approved).toBeDefined();
    if (!multi || !approved) return;
    const csv = buildIssuesCsv([multi, approved], { productName: "develop", source: "db" });
    const [header, multiLine, approvedLine] = csv.split("\r\n");
    expect(header).toContain("缺项语种");
    expect(header).not.toContain("缺项语言");
    expect(multiLine).toContain("、");
    // 审核通过行不携带缺项语种，reason 固定为「已完成审核」
    const approvedCells = approvedLine?.split(",") ?? [];
    expect(approvedCells[14]).toBe("");
    expect(approvedCells).toContain("已完成审核");
    expect(approvedLine).not.toContain("需要确认");
  });

  it("neutralizes formula cells while preserving the Git version placeholder", async () => {
    const snapshot = await getDashboardPort().getQualitySnapshot({
      productId: "prod-develop",
      source: "git",
    });
    const source = snapshot.issues[0];
    expect(source).toBeDefined();
    if (!source) return;
    const csv = buildIssuesCsv([{ ...source, sourceText: "=SUM(A1)" }], {
      productName: "develop",
      source: "git",
    });
    const row = csv.split("\r\n")[1]?.split(",");
    expect(row?.[2]).toBe("-");
    expect(row?.[9]).toBe("'=SUM(A1)");
  });
});
