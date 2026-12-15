import { Link } from "@tanstack/react-router";
import type {
  DashboardDataSource,
  DashboardIssueRuleId,
  DashboardQualitySnapshot,
  DashboardReviewStatusId,
} from "../domain/types";

interface CredibilityAndReviewCardsProps {
  source: DashboardDataSource;
  credibility: DashboardQualitySnapshot["credibility"];
  reviewSummary?: DashboardQualitySnapshot["reviewSummary"];
  activeRuleId: DashboardIssueRuleId | null;
  activeReviewStatusId: DashboardReviewStatusId | null;
  onSelectRule: (ruleId: DashboardIssueRuleId) => void;
  onSelectReviewStatus: (statusId: DashboardReviewStatusId) => void;
}

export function CredibilityAndReviewCards({
  source,
  credibility,
  reviewSummary,
  activeRuleId,
  activeReviewStatusId,
  onSelectRule,
  onSelectReviewStatus,
}: CredibilityAndReviewCardsProps) {
  const blockingBuckets = credibility.buckets.filter((b) => b.severity === "blocking");
  const reportOnlyBuckets = credibility.buckets.filter((b) => b.severity === "report_only");
  const showReviewCard = source === "db" && Boolean(reviewSummary);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">2. 翻译可信度（Eval #1 体检）</h3>
          <span className="text-[11px] text-slate-500">点击规则项可过滤下方词条明细</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-red-800">阻断项（占位符/字符/空格）</span>
              <span className="text-base font-bold text-red-700">
                {credibility.blockingTotal} 条
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {blockingBuckets.map((bucket) => {
                const isSelected = activeRuleId === bucket.ruleId;
                return (
                  <button
                    key={bucket.ruleId}
                    type="button"
                    title={bucket.description}
                    onClick={() => onSelectRule(bucket.ruleId)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-red-700 text-white"
                        : "bg-white text-red-800 border border-red-200 hover:bg-red-100"
                    }`}
                  >
                    {bucket.label} ({bucket.count})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-900">
                仅报告项（纯度/消歧/缺译）
              </span>
              <span className="text-base font-bold text-amber-800">
                {credibility.reportOnlyTotal} 条
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {reportOnlyBuckets.map((bucket) => {
                const isSelected = activeRuleId === bucket.ruleId;
                return (
                  <button
                    key={bucket.ruleId}
                    type="button"
                    title={bucket.description}
                    onClick={() => onSelectRule(bucket.ruleId)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-amber-700 text-white"
                        : "bg-white text-amber-900 border border-amber-200 hover:bg-amber-100"
                    }`}
                  >
                    {bucket.label} ({bucket.count})
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {showReviewCard && reviewSummary && (
        <section
          aria-label="DB 审核状态检查"
          className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-indigo-950">3. DB 审核状态检查</h3>
              <span className="rounded bg-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-800">
                共 {reviewSummary.total} 条待治理
              </span>
            </div>
            <Link
              to="/glossary"
              search={{ view: "entry-qa" }}
              className="text-xs font-medium text-indigo-700 hover:underline"
            >
              前往术语库消警 →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {reviewSummary.buckets.map((bucket) => {
              const isSelected = activeReviewStatusId === bucket.statusId;
              return (
                <button
                  key={bucket.statusId}
                  type="button"
                  title={bucket.description}
                  onClick={() => onSelectReviewStatus(bucket.statusId)}
                  className={`rounded-lg border p-2.5 text-left cursor-pointer transition-colors ${
                    isSelected
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-indigo-200 bg-white text-slate-800 hover:bg-indigo-50"
                  }`}
                >
                  <div
                    className={`text-[11px] ${isSelected ? "text-indigo-100" : "text-slate-500"}`}
                  >
                    {bucket.label}
                  </div>
                  <div className="text-base font-bold mt-0.5">{bucket.count}</div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
