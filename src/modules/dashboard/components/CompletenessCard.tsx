import type { DashboardCompletenessBreakdown, DashboardCompletenessScope } from "../domain/types";

interface CompletenessCardProps {
  activeScope: DashboardCompletenessScope;
  completeness: Record<DashboardCompletenessScope, DashboardCompletenessBreakdown>;
  selectedModuleName: string | null;
  onChangeScope: (scope: DashboardCompletenessScope) => void;
  onSelectModule: (moduleName: string) => void;
}

const SCOPE_TABS: readonly { id: DashboardCompletenessScope; title: string }[] = [
  { id: "internal_zh", title: "中文词条（内部实现 · 过滤中文）" },
  { id: "third_party", title: "其他词条（第三方库 · Qt英文译中文）" },
];

export function CompletenessCard({
  activeScope,
  completeness,
  selectedModuleName,
  onChangeScope,
  onSelectModule,
}: CompletenessCardProps) {
  const current = completeness[activeScope];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">1. 翻译完整度</h3>
        <span className="text-[11px] text-slate-500">{current.subtitle}</span>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="翻译完整度范围切换">
        {SCOPE_TABS.map((tab) => {
          const isActive = activeScope === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChangeScope(tab.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                isActive
                  ? "border-blue-600 bg-blue-50 text-blue-700"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.title}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 space-y-2.5">
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="text-2xl font-bold text-slate-900">{current.overallRate}%</span>
            <span className="text-xs text-slate-600">
              总词条 {current.totalEntries} 条 · 缺译{" "}
              <strong className="text-amber-700">{current.missingEntries}</strong> 条 · 模块覆盖{" "}
              {current.coveredModules} / {current.totalModules}
            </span>
          </div>

          <div className="space-y-2">
            {current.languages.map((lang) => (
              <div key={lang.language} className="grid grid-cols-12 items-center gap-2 text-xs">
                <span className="col-span-4 truncate font-mono text-slate-700">{lang.label}</span>
                <div className="col-span-5 h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      lang.completionRate >= 98
                        ? "bg-emerald-500"
                        : lang.completionRate >= 90
                          ? "bg-blue-500"
                          : "bg-amber-500"
                    }`}
                    style={{ width: `${lang.completionRate}%` }}
                  />
                </div>
                <span className="col-span-3 text-right font-semibold text-slate-800">
                  {lang.completionRate}%
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
          <div className="font-medium text-slate-800">模块覆盖详情（点击未翻模块下钻）</div>
          <div className="text-slate-600 leading-relaxed">
            <span className="font-medium text-emerald-700">已翻：</span>
            {current.translatedModules.length > 0 ? current.translatedModules.join("、") : "暂无"}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-red-700">未翻：</span>
            {current.untranslatedModules.length > 0 ? (
              current.untranslatedModules.map((mod) => {
                const isSelected = selectedModuleName === mod;
                return (
                  <button
                    key={mod}
                    type="button"
                    onClick={() => onSelectModule(mod)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-red-600 text-white"
                        : "bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                    }`}
                  >
                    {mod}
                  </button>
                );
              })
            ) : (
              <span className="text-slate-500">无</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
