/**
 * Mock 感知延迟设置：聚合/取消聚合切换时的骨架屏时长。
 * 从 localStorage 读取，便于在页面上手动调大以验证 loading 场景。
 */
export const MOCK_AGGREGATE_DELAY_KEY = "tm_entries_mock_agg_delay_ms";
/** 默认 800ms：开箱即可观察到聚合切换的骨架屏与 Impact Frame。 */
export const DEFAULT_AGGREGATE_DELAY_MS = 800;

export const AGGREGATE_DELAY_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 0, label: "0ms（关闭加载效果）" },
  { value: 300, label: "300ms（快）" },
  { value: 800, label: "800ms（默认）" },
  { value: 1500, label: "1500ms（慢，易观察）" },
  { value: 3000, label: "3000ms（很慢）" },
];

export function readAggregateDelayMs(): number {
  if (typeof window === "undefined") return DEFAULT_AGGREGATE_DELAY_MS;
  const raw = window.localStorage.getItem(MOCK_AGGREGATE_DELAY_KEY);
  const parsed = raw === null ? Number.NaN : Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_AGGREGATE_DELAY_MS;
  return Math.min(10000, Math.round(parsed));
}

export function writeAggregateDelayMs(ms: number): void {
  if (typeof window === "undefined") return;
  if (!Number.isFinite(ms) || ms < 0) return;
  window.localStorage.setItem(MOCK_AGGREGATE_DELAY_KEY, String(Math.min(10000, Math.round(ms))));
}
