import { Link } from "@tanstack/react-router";
import { GitBranch, GitCompareArrows, Settings } from "lucide-react";
import type { DashboardDataSource, DashboardQualitySnapshot } from "../domain/types";

interface DashboardToolbarProps {
  snapshot: DashboardQualitySnapshot;
  selectedSource: DashboardDataSource;
  onChangeSource: (source: DashboardDataSource) => void;
  onChangeBranch: (branchName: string) => void;
  onChangeRange: (rangeId: string) => void;
}

export function DashboardToolbar({
  snapshot,
  selectedSource,
  onChangeSource,
  onChangeBranch,
  onChangeRange,
}: DashboardToolbarProps) {
  const ranges = snapshot.branch?.ranges ?? [];

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <fieldset
            aria-label="选择数据源"
            className="inline-flex m-0 rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => onChangeSource("git")}
              className={`rounded-md px-3 py-1 font-medium cursor-pointer transition-colors ${
                selectedSource === "git"
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              Git 端（发包基准）
            </button>
            <button
              type="button"
              onClick={() => onChangeSource("db")}
              className={`rounded-md px-3 py-1 font-medium cursor-pointer transition-colors ${
                selectedSource === "db"
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              DB 端（日常治理）
            </button>
          </fieldset>

          {selectedSource === "git" && snapshot.branches.length > 0 && (
            <>
              <select
                aria-label="选择分支"
                value={snapshot.branch?.name ?? ""}
                onChange={(e) => onChangeBranch(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                {snapshot.branches.map((branch) => (
                  <option key={branch.name} value={branch.name}>
                    分支：{branch.name}
                    {branch.isBoundBranch ? "（绑定分支）" : "（非绑定分支）"}
                  </option>
                ))}
              </select>

              {ranges.length > 0 && (
                <select
                  aria-label="选择历史断面"
                  value={snapshot.range?.id ?? ""}
                  onChange={(e) => onChangeRange(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  {ranges.map((range) => (
                    <option key={range.id} value={range.id}>
                      {range.label}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            to="/config"
            search={{ product: snapshot.product.id }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
          >
            <Settings className="h-3.5 w-3.5 text-slate-500" />
            规则配置与模板 →
          </Link>
          <Link
            to="/sync"
            search={{ product: snapshot.product.name }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 font-medium text-blue-700 hover:bg-blue-100"
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            前往同步管理 →
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-slate-700">版本概览</span>
          <span>
            产品路径：<strong className="text-slate-900">{snapshot.product.path}</strong>
          </span>
          <span className="rounded bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
            {snapshot.source === "git" ? "Git 交付态" : "DB 编辑态"}
          </span>
          {snapshot.branch && (
            <span className="inline-flex items-center gap-1 font-mono text-slate-700">
              <GitBranch className="h-3 w-3 text-slate-400" />
              {snapshot.branch.name} · {snapshot.branch.syncState} (+{snapshot.branch.aheadCount} /
              -{snapshot.branch.behindCount}) · {snapshot.branch.lastCommitHash}
            </span>
          )}
        </div>
        <span className="text-slate-500">{snapshot.note}</span>
      </div>
    </div>
  );
}
