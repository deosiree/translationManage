import type { DashboardCompletenessBreakdown, DashboardCompletenessScope } from "../domain/types";

interface Props {
  activeScope: DashboardCompletenessScope;
  completeness: Record<DashboardCompletenessScope, DashboardCompletenessBreakdown>;
  onChangeScope: (scope: DashboardCompletenessScope) => void;
}

function rateText(rate: number): string {
  return `${rate.toFixed(1)}%`;
}

/** Stripe 风进度条行：正向百分比 + 悬浮明细（翻译 / 总数）。 */
function CompletionBar({
  label,
  rate,
  translated,
  total,
  emphasis,
}: {
  label: string;
  rate: number;
  translated: number;
  total: number;
  emphasis?: boolean;
}) {
  const detail = `翻译 ${translated} / ${total}`;
  return (
    <div className="grid h-5 grid-cols-[2.6rem_1fr_3.4rem] items-center gap-3" title={detail}>
      <span
        className={
          emphasis ? "text-[11.5px] font-semibold text-slate-900" : "text-[11.5px] text-slate-500"
        }
      >
        {label}
      </span>
      <div
        role="progressbar"
        aria-label={`${label}完整度，${detail}`}
        aria-valuenow={rate}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 overflow-hidden rounded-full bg-slate-200/70"
      >
        <div
          className={
            emphasis
              ? "h-full rounded-full bg-gradient-to-r from-blue-600 to-blue-400"
              : "h-full rounded-full bg-blue-500"
          }
          style={{ width: `${rate}%` }}
        />
      </div>
      <span
        className={
          emphasis
            ? "text-right text-[11.5px] font-semibold tabular-nums text-slate-900"
            : "text-right text-[11.5px] font-medium tabular-nums text-slate-700"
        }
      >
        {rateText(rate)}
      </span>
    </div>
  );
}

export function CompletenessCard({ activeScope, completeness, onChangeScope }: Props) {
  const current = completeness[activeScope];
  const translated = Math.max(0, current.totalEntries - current.missingEntries);
  const overallDetail = `翻译 ${translated} / ${current.totalEntries}`;
  const tabs: readonly { id: DashboardCompletenessScope; label: string }[] = [
    { id: "internal_zh", label: "中文词条" },
    { id: "third_party", label: "其他词条" },
  ];
  return (
    <section className="h-full flex flex-col gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,41,0.04),0_12px_28px_-22px_rgba(15,23,41,0.28)]">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-[13px] font-semibold text-slate-900">翻译完整度</h3>
        <div className="text-right leading-none">
          <strong className="block text-[26px] font-semibold tracking-tight tabular-nums text-slate-900">
            {rateText(current.overallRate)}
          </strong>
          <em className="mt-1.5 block text-[11px] font-medium not-italic tabular-nums text-slate-500">
            {overallDetail}
          </em>
        </div>
      </div>
      <div
        className="inline-flex w-fit gap-0.5 rounded-[9px] bg-slate-100 p-[3px]"
        role="tablist"
        aria-label="翻译完整度范围切换"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeScope === tab.id}
            onClick={() => onChangeScope(tab.id)}
            className={`rounded-[7px] px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
              activeScope === tab.id
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1.5">
        <CompletionBar
          label="总体"
          rate={current.overallRate}
          translated={translated}
          total={current.totalEntries}
          emphasis
        />
        {/* 语种继续扩展时只在列表内滚动：固定列表高度，卡片高度恒定不膨胀 */}
        <div className="h-[4.75rem] min-h-0 space-y-1 overflow-y-auto pr-1 [scrollbar-width:thin]">
          {current.languages.map((language) => (
            <CompletionBar
              key={language.language}
              label={language.label}
              rate={language.completionRate}
              translated={language.translatedCount}
              total={language.totalCount}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
