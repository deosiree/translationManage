import { describe, expect, it } from "vitest";
import { getDashboardPort } from "@/modules/dashboard/adapters";
import { buildIssuesCsv, downloadIssuesCsv } from "@/modules/dashboard/utils/exportIssuesCsv";

describe("dashboard issue CSV export", () => {
  it("writes BOM, all 20 columns, and escaped Chinese and English content", async () => {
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
    expect(csv.split("\r\n")[0]?.slice(1).split(",")).toHaveLength(20);
    expect(csv).toContain('"中文, ""English""\n下一行"');
    expect(csv).toContain("DB端(日常治理)");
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
  });
});
