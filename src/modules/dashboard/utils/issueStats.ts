import type { DashboardIssueRow } from "../domain/types";

/**
 * 词条级去重键：有 entryId 用 entryId；Git 待同步行没有 entryId，
 * 退回 `${productId}::${fileName}::${sourceText}`，保证「词条 / 问题」两种粒度都能数。
 */
export function getIssueEntryKey(row: DashboardIssueRow): string {
  return row.entryId ?? `${row.productId}::${row.fileName}::${row.sourceText}`;
}

export function countEntryAndIssue(rows: readonly DashboardIssueRow[]) {
  return { entryCount: new Set(rows.map(getIssueEntryKey)).size, issueCount: rows.length };
}

/** 统计指定维度命中的去重词条数，用于可信度 / 完整度卡片的「正向」口径。 */
export function countFlaggedEntries(
  rows: readonly DashboardIssueRow[],
  dimension: DashboardIssueRow["dimension"]
): number {
  return new Set(rows.filter((row) => row.dimension === dimension).map(getIssueEntryKey)).size;
}
