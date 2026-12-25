import type { AggregateGroup } from "@/shared/aggregate";
import type { EntryRecord } from "./types";

/** 固定聚合字段：写死为「词条 + Comment + 英文」，不再弹窗自选。 */
export const FIXED_AGGREGATE_FIELDS = ["entry", "comment", "english"] as const;

/** 悬浮到「聚合」按钮的规则提示文案。 */
export const FIXED_AGGREGATE_RULE_TIP = "聚合规则：词条 + Comment + 英文";

/** 轻量 Mock 持久化聚合组结构（对应「聚合列表」与「聚合数量」属性）。 */
export interface PersistedAggregateGroup {
  groupKey: string;
  representativeId: string;
  memberIds: string[];
  aggregateCount: number;
  entry: string;
  comment: string;
  english: string;
}

/** 产品级 Mock 持久化聚合态。 */
export interface ProductAggregationState {
  isAggregated: boolean;
  groups: PersistedAggregateGroup[];
  updatedAt: string;
}

/**
 * 固定聚合唯一键：`词条 + Comment + 英文`（首尾空白归一化）。
 * 唯一事实源：聚合视图、双 Sheet 导出代表项、导入聚合文件扇出回填均共用此键。
 */
export function buildEntryAggregateKey(
  entry: Pick<EntryRecord, "entry" | "comment" | "translations">
): string {
  return JSON.stringify([
    (entry.entry ?? "").trim(),
    (entry.comment ?? "").trim(),
    (entry.translations?.english ?? "").trim(),
  ]);
}

/** 从纯文本三元组构建相同聚合键（供导入聚合代表表解析使用）。 */
export function buildAggregateKeyFromParts(
  entryText: string,
  comment: string,
  english: string
): string {
  return JSON.stringify([entryText.trim(), comment.trim(), english.trim()]);
}

/** 按固定规则「词条 + Comment + 英文」分组，保持原出现顺序且展平双射守恒（INV-02）。 */
export function aggregateEntriesByFixedRule(
  rows: readonly EntryRecord[]
): AggregateGroup<EntryRecord>[] {
  const groups = new Map<string, AggregateGroup<EntryRecord>>();
  for (const row of rows) {
    const groupKey = buildEntryAggregateKey(row);
    const existing = groups.get(groupKey);
    if (existing) {
      const nextRows = [...existing.rows, row];
      const nextDist = new Map(existing.productDistribution);
      nextDist.set(row.productId, (nextDist.get(row.productId) ?? 0) + 1);
      groups.set(groupKey, {
        groupKey,
        fields: FIXED_AGGREGATE_FIELDS,
        rows: nextRows,
        count: nextRows.length,
        productDistribution: nextDist,
      });
    } else {
      groups.set(groupKey, {
        groupKey,
        fields: FIXED_AGGREGATE_FIELDS,
        rows: [row],
        count: 1,
        productDistribution: new Map([[row.productId, 1]]),
      });
    }
  }
  return [...groups.values()];
}

/** 计算轻量 Mock 持久化聚合组列表（含 memberIds 聚合列表与 aggregateCount 聚合数量）。 */
export function buildPersistedAggregateGroups(
  rows: readonly EntryRecord[]
): PersistedAggregateGroup[] {
  return aggregateEntriesByFixedRule(rows).flatMap((group) => {
    const head = group.rows[0];
    if (!head) return [];
    return [
      {
        groupKey: group.groupKey,
        representativeId: head.id,
        memberIds: group.rows.map((r) => r.id),
        aggregateCount: group.count,
        entry: head.entry.trim(),
        comment: head.comment.trim(),
        english: (head.translations.english ?? "").trim(),
      },
    ];
  });
}

/** 将持久化的「聚合列表」「聚合数量」投影到词条记录上。 */
export function attachAggregateMetadata(
  rows: readonly EntryRecord[],
  groups: readonly PersistedAggregateGroup[]
): EntryRecord[] {
  if (groups.length === 0) return [...rows];
  const byGroupKey = new Map(groups.map((g) => [g.groupKey, g] as const));
  return rows.map((row) => {
    const matched = byGroupKey.get(buildEntryAggregateKey(row));
    if (!matched) return row;
    return {
      ...row,
      aggregateList: matched.memberIds,
      aggregateCount: matched.aggregateCount,
    };
  });
}
