import { Link } from "@tanstack/react-router";
import type { DashboardDataSource, DashboardQualitySnapshot } from "../domain/types";

interface Props {
  snapshot: DashboardQualitySnapshot;
  selectedSource: DashboardDataSource;
  onChangeProduct: (id: string) => void;
  onChangeSource: (source: DashboardDataSource) => void;
  onChangeVersion: (id: string) => void;
  overviewOpen: boolean;
  onToggleOverview: () => void;
}
const PRODUCTS = [
  ["prod-develop", "develop · 分支 develop"],
  ["prod-mon-cn-1120", "mon-cn-1.12.0 · 分支 mon-cn-1.12.1"],
  ["prod-mon-620", "6.2.0 · 分支 release/6.2.0"],
  ["prod-cloud", "云平台 · 分支 main（暂无词条）"],
] as const;

export function DashboardToolbar({
  snapshot,
  selectedSource,
  onChangeProduct,
  onChangeSource,
  onChangeVersion,
  overviewOpen,
  onToggleOverview,
}: Props) {
  const ranges = snapshot.branch?.ranges ?? [];
  return (
    <div className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="选择产品"
            value={snapshot.product.id}
            onChange={(event) => onChangeProduct(event.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          >
            {PRODUCTS.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <fieldset
            aria-label="选择数据源"
            className="m-0 inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5"
          >
            {(["git", "db"] as const).map((source) => (
              <button
                key={source}
                type="button"
                aria-pressed={selectedSource === source}
                onClick={() => onChangeSource(source)}
                className={`rounded-md px-3 py-1 font-medium ${selectedSource === source ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-200"}`}
              >
                {source === "git" ? "Git 端" : "DB 端"}
              </button>
            ))}
          </fieldset>
          <select
            aria-label="选择历史版本"
            value={snapshot.range?.id ?? ""}
            onChange={(event) => onChangeVersion(event.target.value)}
            className="max-w-[360px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          >
            {ranges.map((range) => (
              <option key={range.id} value={range.id}>
                {range.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={onToggleOverview}
            className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700"
          >
            {overviewOpen ? "收起概览" : "展开概览"}
          </button>
          <Link
            to="/config"
            search={{ product: snapshot.product.id }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700"
          >
            规则配置与模板 →
          </Link>
          <Link
            to="/sync"
            search={{ product: snapshot.product.name }}
            className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 font-medium text-blue-700"
          >
            前往同步管理 →
          </Link>
        </div>
      </div>
      <div className="border-t border-slate-100 pt-1.5 text-[11px] text-slate-500">
        {snapshot.product.path} · {snapshot.branch?.name} · {snapshot.range?.commitRange}
      </div>
    </div>
  );
}
