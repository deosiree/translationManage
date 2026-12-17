/**
 * Mock 感知延迟（配置管理 → 环境配置维护，业务模块只读消费）。
 * 存 localStorage，便于在环境配置页调大以验证 loading 场景。
 */
export const MOCK_AGGREGATE_SWITCH_DELAY_KEY = "tm_mock_agg_switch_delay_ms";
/** 默认 800ms：开箱即可观察到聚合切换的骨架屏与 Impact Frame。 */
export const DEFAULT_AGGREGATE_SWITCH_DELAY_MS = 800;
export const MAX_AGGREGATE_SWITCH_DELAY_MS = 10000;

export const AGGREGATE_SWITCH_DELAY_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 0, label: "0ms（关闭加载效果）" },
  { value: 300, label: "300ms（快）" },
  { value: 800, label: "800ms（默认）" },
  { value: 1500, label: "1500ms（慢，易观察）" },
  { value: 3000, label: "3000ms（很慢）" },
];

export function readAggregateSwitchDelayMs(): number {
  if (typeof window === "undefined") return DEFAULT_AGGREGATE_SWITCH_DELAY_MS;
  const raw = window.localStorage.getItem(MOCK_AGGREGATE_SWITCH_DELAY_KEY);
  const parsed = raw === null ? Number.NaN : Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_AGGREGATE_SWITCH_DELAY_MS;
  return Math.min(MAX_AGGREGATE_SWITCH_DELAY_MS, Math.round(parsed));
}

export function writeAggregateSwitchDelayMs(ms: number): void {
  if (typeof window === "undefined") return;
  if (!Number.isFinite(ms) || ms < 0) return;
  window.localStorage.setItem(
    MOCK_AGGREGATE_SWITCH_DELAY_KEY,
    String(Math.min(MAX_AGGREGATE_SWITCH_DELAY_MS, Math.round(ms)))
  );
}

export function resetAggregateSwitchDelayMs(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(MOCK_AGGREGATE_SWITCH_DELAY_KEY);
}
