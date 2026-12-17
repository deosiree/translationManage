/**
 * 聚合视图（DP-13，shared 层，主表与预翻译冲突区共用）。
 * 纯函数：聚合只改视图，不重排也不修改原数据（INV-09）。
 */
export interface AggregateFieldDef {
  key: string;
  label: string;
}

export interface AggregateGroup<T> {
  groupKey: string;
  fields: readonly string[];
  rows: readonly T[];
  count: number;
  productDistribution: ReadonlyMap<string, number>;
}

export const AGGREGATE_DEFAULT_FIELDS: readonly string[] = ["entry", "tag", "comment"];

function fieldValue<T>(row: T, key: string): string {
  const value = (row as Record<string, unknown>)[key];
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function productIdOf<T>(row: T): string {
  const value = (row as Record<string, unknown>).productId;
  return typeof value === "string" ? value : "";
}

/** 按所选字段全部相等（AND）分组；越界字段名视为空串。 */
export function groupRows<T>(rows: readonly T[], fields: readonly string[]): AggregateGroup<T>[] {
  const groups = new Map<string, AggregateGroup<T>>();
  for (const row of rows) {
    const keyParts = fields.map((f) => fieldValue(row, f));
    const groupKey = fields.length === 0 ? "" : JSON.stringify(keyParts);
    if (fields.length === 0) {
      // 无字段时每条自成一组，但 UI 层禁用确定；此处安全退化。
      const soloKey = `__solo__${groups.size}`;
      groups.set(soloKey, {
        groupKey: soloKey,
        fields,
        rows: [row],
        count: 1,
        productDistribution: new Map([[productIdOf(row), 1]]),
      });
      continue;
    }
    const existing = groups.get(groupKey);
    if (existing) {
      const nextRows = [...existing.rows, row];
      const nextDist = new Map(existing.productDistribution);
      const pid = productIdOf(row);
      nextDist.set(pid, (nextDist.get(pid) ?? 0) + 1);
      groups.set(groupKey, {
        groupKey,
        fields,
        rows: nextRows,
        count: nextRows.length,
        productDistribution: nextDist,
      });
    } else {
      groups.set(groupKey, {
        groupKey,
        fields,
        rows: [row],
        count: 1,
        productDistribution: new Map([[productIdOf(row), 1]]),
      });
    }
  }
  return [...groups.values()];
}

/** 展平校验：任意分组展平后与原集合逐条相等（PT-05 等价性质）。 */
export function flattenGroups<T>(groups: readonly AggregateGroup<T>[]): T[] {
  return groups.flatMap((group) => [...group.rows]);
}

export function isAggregateConfigValid(fields: readonly string[]): boolean {
  return fields.length > 0 && new Set(fields).size === fields.length;
}
