import type {
  DashboardQualitySnapshot,
  DashboardReviewBucket,
  DashboardReviewStatusId,
} from "../domain/types";

interface Props {
  credibility: DashboardQualitySnapshot["credibility"];
  reviewSummary?: DashboardQualitySnapshot["reviewSummary"];
  totalEntries?: number;
}

const REVIEW_TONE: Readonly<
  Record<DashboardReviewStatusId, { bar: string; dot: string; text: string; soft: string }>
> = {
  pending_review: {
    bar: "bg-amber-400",
    dot: "bg-amber-400",
    text: "text-amber-600",
    soft: "bg-amber-50/60",
  },
  approved: {
    bar: "bg-emerald-500",
    dot: "bg-emerald-500",
    text: "text-emerald-600",
    soft: "bg-emerald-50/60",
  },
  rejected: {
    bar: "bg-rose-500",
    dot: "bg-rose-500",
    text: "text-rose-600",
    soft: "bg-rose-50/60",
  },
};

function rateText(rate: number): string {
  return `${rate.toFixed(1)}%`;
}

/** 审核态展示顺序：待审核 → 审核不通过 → 审核通过。 */
const REVIEW_ORDER: readonly DashboardReviewStatusId[] = ["pending_review", "rejected", "approved"];

function sortReviewBuckets(buckets: readonly DashboardReviewBucket[]): DashboardReviewBucket[] {
  const rank = (id: DashboardReviewStatusId) => {
    const index = REVIEW_ORDER.indexOf(id);
    return index === -1 ? REVIEW_ORDER.length : index;
  };
  return [...buckets].sort((left, right) => rank(left.statusId) - rank(right.statusId));
}

/** Stripe 风占比行：标签 + 数量 + 正向百分比。 */
function ShareRow({
  label,
  count,
  total,
  dotClass,
  detail,
}: {
  label: string;
  count: number;
  total: number;
  dotClass?: string;
  detail: string;
}) {
  const rate = total ? (count * 100) / total : 0;
  return (
    <div
      title={detail}
      className="grid grid-cols-[1fr_auto_3.2rem] items-baseline gap-2.5 py-0.5 text-[11.5px]"
    >
      <span className="flex items-center gap-1.5 text-slate-500">
        {dotClass && <i className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} />}
        {label}
      </span>
      <span className="font-semibold tabular-nums text-slate-900">{count}</span>
      <span className="text-right font-medium tabular-nums text-slate-400">{rateText(rate)}</span>
    </div>
  );
}

export function CredibilityAndReviewCards({ credibility, reviewSummary, totalEntries }: Props) {
  const blocking = credibility.buckets.filter((item) => item.severity === "blocking");
  const report = credibility.buckets.filter((item) => item.severity === "report_only");
  // 审核桶覆盖全部词条：合计恒等于总词条数，与「翻译完整度」口径一致。
  const bucketTotal = (reviewSummary?.buckets ?? []).reduce((sum, item) => sum + item.count, 0);
  const denominator = reviewSummary?.total ?? bucketTotal;
  const approvedCount =
    reviewSummary?.buckets.find((item) => item.statusId === "approved")?.count ?? 0;
  const consistentTotal =
    totalEntries !== undefined && totalEntries > 0 ? totalEntries : denominator;
  const passRate = consistentTotal ? (approvedCount * 100) / consistentTotal : 0;
  // 可信度正向口径：总词条 - 命中可信度问题的去重词条数（flaggedTotal，跨规则去重）
  const flaggedTotal =
    credibility.flaggedTotal ?? credibility.blockingTotal + credibility.reportOnlyTotal;
  const trustedCount = Math.max(0, consistentTotal - flaggedTotal);
  const trustedRate = consistentTotal ? (trustedCount * 100) / consistentTotal : 0;
  // 分组头用去重词条口径，与卡片顶部「可信 X / Y」同源；桶明细仍按规则计数（同一词条可命中多规则）。
  const groupTotal: Record<"blocking" | "report_only", number> = {
    blocking: credibility.blockingTotal,
    report_only: credibility.reportOnlyTotal,
  };
  const reviewBuckets = reviewSummary ? sortReviewBuckets(reviewSummary.buckets) : [];
  return (
    <>
      <section className="h-full flex flex-col gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,41,0.04),0_12px_28px_-22px_rgba(15,23,41,0.28)]">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[13px] font-semibold text-slate-900">翻译可信度</h3>
          <div className="text-right leading-none">
            <strong className="block text-[26px] font-semibold tracking-tight tabular-nums text-slate-900">
              {rateText(trustedRate)}
            </strong>
            <em className="mt-1.5 block text-[11px] font-medium not-italic tabular-nums text-slate-500">
              可信 {trustedCount} / {consistentTotal}
            </em>
          </div>
        </div>
        <div className="flex flex-col gap-2.5">
          {[
            { label: "阻断项", rows: blocking, dot: "bg-rose-500", total: groupTotal.blocking },
            { label: "仅报告项", rows: report, dot: "bg-amber-400", total: groupTotal.report_only },
          ].map((group) => (
            <div key={group.label} className="flex flex-col gap-0.5">
              <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                  <i className={`h-1.5 w-1.5 rounded-full ${group.dot}`} />
                  {group.label}
                </span>
                <span className="text-[11px] font-medium tabular-nums text-slate-500">
                  {group.total} ·{" "}
                  {rateText(consistentTotal ? (group.total * 100) / consistentTotal : 0)}
                </span>
              </div>
              {group.rows.map((row) => (
                <ShareRow
                  key={row.ruleId}
                  label={row.label}
                  count={row.count}
                  total={consistentTotal}
                  detail={`${row.description}：${row.count} / ${consistentTotal} 词条`}
                />
              ))}
            </div>
          ))}
        </div>
      </section>
      {reviewSummary && (
        <section className="h-full flex flex-col gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,41,0.04),0_12px_28px_-22px_rgba(15,23,41,0.28)]">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-[13px] font-semibold text-slate-900">审核状态</h3>
            <div className="text-right leading-none">
              <strong className="block text-[26px] font-semibold tracking-tight tabular-nums text-slate-900">
                {rateText(passRate)}
              </strong>
              <em className="mt-1.5 block text-[11px] font-medium not-italic tabular-nums text-slate-500">
                通过 {approvedCount} / {consistentTotal}
              </em>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {reviewBuckets.map((row) => {
              const tone = REVIEW_TONE[row.statusId];
              const rate = consistentTotal ? (row.count * 100) / consistentTotal : 0;
              return (
                <div
                  key={row.statusId}
                  title={`${row.description}：${row.count} / ${consistentTotal} 词条`}
                  className={`flex flex-col gap-1 rounded-[11px] border border-slate-200 p-2.5 ${tone.soft}`}
                >
                  <span className="text-[11px] text-slate-500">{row.label}</span>
                  <strong
                    className={`text-[21px] font-semibold leading-none tracking-tight tabular-nums ${tone.text}`}
                  >
                    {row.count}
                  </strong>
                  <span className="text-[11px] font-medium tabular-nums text-slate-400">
                    {rateText(rate)}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
              {reviewBuckets.map((row) => (
                <div
                  key={row.statusId}
                  title={`${row.label} ${row.count}`}
                  className={`h-full rounded-full ${REVIEW_TONE[row.statusId].bar}`}
                  style={{
                    width: `${consistentTotal ? (row.count * 100) / consistentTotal : 0}%`,
                  }}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[10.5px] font-medium tabular-nums text-slate-400">
              {reviewBuckets.map((row) => (
                <span key={row.statusId}>
                  {row.label} {rateText(consistentTotal ? (row.count * 100) / consistentTotal : 0)}
                </span>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
