import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { getDashboardPort } from "../adapters";
import type { DashboardDataSource } from "../domain/types";

export function DashboardPage() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as {
    project?: string;
    source?: DashboardDataSource;
    branch?: string;
  };

  const { data: projects = [], isLoading: loadingProjects } = useQuery({
    queryKey: ["dashboard", "projects"],
    queryFn: () => getDashboardPort().listProjectOptions(),
  });

  const selectedProject = projects.find((p) => p.id === search.project) ?? projects[0];
  const selectedSource: DashboardDataSource = search.source === "db" ? "db" : "git";
  const selectedBranch =
    selectedProject?.branches.find((b) => b.name === search.branch) ?? selectedProject?.branches[0];

  const { data: snapshot, isLoading: loadingSnapshot } = useQuery({
    queryKey: [
      "dashboard",
      "preview",
      selectedProject?.id ?? "",
      selectedSource,
      selectedBranch?.name ?? "",
    ],
    enabled: Boolean(selectedProject && selectedBranch),
    queryFn: () =>
      getDashboardPort().getPreviewSnapshot({
        projectId: selectedProject?.id ?? "",
        source: selectedSource,
        branch: selectedBranch?.name ?? "",
      }),
  });

  function updateFilters(next: {
    project?: string;
    source?: DashboardDataSource;
    branch?: string;
  }) {
    void navigate({
      to: "/dashboard",
      search: next,
      replace: true,
    });
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">首页（Wave 1 底座预览）</h2>
          <p className="text-xs text-slate-500">
            面向开发经理，通过选择项目、DB/Git
            与分支定位指定版本翻译状态（页面框架，具体指标待后续重新定义 Spec）。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="选择项目"
            value={selectedProject?.id ?? ""}
            onChange={(e) => {
              const nextProj = projects.find((p) => p.id === e.target.value);
              updateFilters({
                project: e.target.value,
                source: selectedSource,
                branch: nextProj?.branches[0]?.name ?? "",
              });
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            {projects.map((proj) => (
              <option key={proj.id} value={proj.id}>
                项目：{proj.name}
              </option>
            ))}
          </select>

          <fieldset
            aria-label="选择数据源"
            className="inline-flex m-0 rounded-lg border border-slate-300 bg-white p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() =>
                updateFilters({
                  project: selectedProject?.id,
                  source: "git",
                  branch: selectedBranch?.name,
                })
              }
              className={`rounded-md px-2.5 py-1 font-medium cursor-pointer transition-colors ${
                selectedSource === "git"
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              Git 端
            </button>
            <button
              type="button"
              onClick={() =>
                updateFilters({
                  project: selectedProject?.id,
                  source: "db",
                  branch: selectedBranch?.name,
                })
              }
              className={`rounded-md px-2.5 py-1 font-medium cursor-pointer transition-colors ${
                selectedSource === "db"
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              DB 端
            </button>
          </fieldset>

          <select
            aria-label="选择分支"
            value={selectedBranch?.name ?? ""}
            onChange={(e) =>
              updateFilters({
                project: selectedProject?.id,
                source: selectedSource,
                branch: e.target.value,
              })
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            {(selectedProject?.branches ?? []).map((branch) => (
              <option key={branch.name} value={branch.name}>
                分支：{branch.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loadingProjects || loadingSnapshot || !snapshot ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
          正在加载翻译状态仪表盘框架...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">版本概览</h3>
              <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                {snapshot.source === "git" ? "Git 交付态" : "DB 编辑态"}
              </span>
            </div>
            <div className="space-y-1.5 text-xs text-slate-600">
              <div>
                项目路径：
                <span className="text-slate-900 font-medium">{snapshot.project.path}</span>
              </div>
              <div>
                目标分支：<span className="font-mono text-slate-900">{snapshot.branch.name}</span>
              </div>
              <div>
                同步状态：
                <span className="font-medium text-slate-900">{snapshot.branch.syncState}</span>
                （+{snapshot.branch.aheadCount} / -{snapshot.branch.behindCount}）
              </div>
              <div>
                最近提交：<span className="font-mono">{snapshot.branch.lastCommitHash}</span>
              </div>
              <div>
                综合完成率：
                <span className="text-sm font-bold text-slate-900 ml-1">
                  {snapshot.overallRate}%
                </span>
                （共 {snapshot.totalEntries} 条）
              </div>
            </div>
            <div className="pt-2 border-t border-slate-100">
              <Link to="/sync" className="text-xs font-medium text-blue-600 hover:underline">
                前往同步管理 →
              </Link>
            </div>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2.5 px-3">语种</th>
                  <th className="py-2.5 px-3">已翻译 / 总词条</th>
                  <th className="py-2.5 px-3">完成率</th>
                  <th className="py-2.5 px-3">进度预览</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.languages.map((row) => (
                  <tr key={row.language} className="border-b border-slate-100">
                    <td className="py-2.5 px-3 font-mono font-medium text-slate-800">
                      {row.language}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {row.translatedCount} / {row.totalCount}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {row.completionRate}%
                    </td>
                    <td className="py-2.5 px-3 w-44">
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-blue-600"
                          style={{ width: `${row.completionRate}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {snapshot && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs space-y-1">
          <div className="font-semibold text-slate-800">
            框架说明（{snapshot.source === "git" ? "Git 端视图" : "DB 端视图"}）
          </div>
          <div className="text-slate-600">{snapshot.note}</div>
          <div className="text-[11px] text-slate-500">
            {snapshot.source === "git"
              ? "后续 Spec 扩展预留区：远端 HEAD 文件来源（TS / 辞典）、缺文件 `-` 占位与 0 词条漏抽告警。"
              : "后续 Spec 扩展预留区：审核状态分布（通过 / 待审 / 不通过）与译文来源分布（术语库 / 公共库 / 人工 / 机翻）。"}
          </div>
        </div>
      )}
    </section>
  );
}
