import { ArrowRight, CheckCircle2, FileCheck2, Layers, ShieldAlert, Sparkles } from "lucide-react";
import type { GlossaryOverviewStats, GlossaryViewMode } from "../domain/types";

interface GlossaryOverviewProps {
  stats?: GlossaryOverviewStats;
  loading: boolean;
  canSwitchScope: boolean;
  canDelete: boolean;
  userDepartment: string;
  onSelectView: (view: GlossaryViewMode) => void;
}

export function GlossaryOverview({
  stats,
  loading,
  canSwitchScope,
  canDelete,
  userDepartment,
  onSelectView,
}: GlossaryOverviewProps) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
          <span>
            <strong>Loop 4 旁路治理红线：</strong>
            术语冲突绝不阻塞 Git 推仓与版本发包；产品侧与术语库改一致后自动消警。
          </span>
        </div>
        {stats && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            本周已自动消警 {stats.weeklyAutoResolvedCount} 条
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* ① 词条 · 术语沉淀 */}
        <button
          type="button"
          onClick={() => onSelectView("entry-sediment")}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-400 hover:shadow-sm transition-all cursor-pointer space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <FileCheck2 className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">词条 · 术语沉淀</h2>
                <p className="text-[11px] text-slate-500">完整词条 · 维护标准术语库</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                {loading ? "..." : `${stats?.entryTermCount ?? 0} 条`}
              </span>
              {(stats?.pendingReviewEntryCount ?? 0) > 0 && (
                <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                  待审 {stats?.pendingReviewEntryCount}
                </span>
              )}
            </div>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            审核「词条管理」流转来的待审新词条，一步通过并自动沉淀为标准词条术语；支持编辑译文、跨页删除与
            6 列产品引用溯源。
          </p>
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-mono text-slate-700">
            例：断路器分闸闭锁 → Breaker Opening Interlock
          </div>
          <div className="flex items-center justify-end gap-1 text-xs font-semibold text-blue-600">
            <span>进入词条术语沉淀</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </button>

        {/* ② 词条 · 术语质检 */}
        <button
          type="button"
          onClick={() => onSelectView("entry-qa")}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-400 hover:shadow-sm transition-all cursor-pointer space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <ShieldAlert className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">词条 · 术语质检</h2>
                <p className="text-[11px] text-slate-500">完整词条 · 扫描产品异译冲突</p>
              </div>
            </div>
            <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
              待消警 {loading ? "..." : (stats?.entryConflictPendingCount ?? 0)}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            选定产品树按「词条 +
            comment」字典序聚合比对整句译文冲突；支持跨页全选后一键对齐库（回流词条管理）、更新术语库、不通过或豁免。
          </p>
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-mono text-slate-700">
            冲突：Breaker [Open] vs [Opening] Interlock
          </div>
          <div className="flex items-center justify-end gap-1 text-xs font-semibold text-blue-600">
            <span>进入词条冲突质检</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </button>

        {/* ③ 词元 · 术语沉淀 */}
        <button
          type="button"
          onClick={() => onSelectView("token-sediment")}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-400 hover:shadow-sm transition-all cursor-pointer space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Layers className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">词元 · 术语沉淀</h2>
                <p className="text-[11px] text-slate-500">原子词元 · 手动维护与聚类发现</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                {loading ? "..." : `${stats?.tokenTermCount ?? 0} 条`}
              </span>
              {(stats?.clusterPendingCount ?? 0) > 0 && (
                <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                  待评估 {stats?.clusterPendingCount}
                </span>
              )}
            </div>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            手动新增、编辑与删除行业原子词元及禁译词；支持按需点击「运行聚类发现」挖掘高频候选词元并做实体重复与多语种消歧。
          </p>
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-mono text-slate-700">
            例：分闸 → Opening ｜ 禁译：Open / Trip
          </div>
          <div className="flex items-center justify-end gap-1 text-xs font-semibold text-blue-600">
            <span>进入词元术语沉淀</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </button>

        {/* ④ 词元 · 术语质检 */}
        <button
          type="button"
          onClick={() => onSelectView("token-qa")}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-400 hover:shadow-sm transition-all cursor-pointer space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">词元 · 术语质检</h2>
                <p className="text-[11px] text-slate-500">原子词元 · 按词元聚类校准</p>
              </div>
            </div>
            <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
              待消警 {loading ? "..." : (stats?.tokenConflictPendingCount ?? 0)}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            选定产品树按命中词元聚类筛选，高亮预览「误译 →
            标准词」替换效果，一键批量按词元校准并回流至词条管理待提交队列。
          </p>
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-mono text-slate-700">
            聚类：按「分闸」筛选命中 82 条 → 批量校准
          </div>
          <div className="flex items-center justify-end gap-1 text-xs font-semibold text-blue-600">
            <span>进入词元合规质检</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-1">
          <div className="font-semibold text-slate-900">对齐库 / 按词元校准</div>
          <p className="text-slate-600">
            自动回写词条管理待提交补丁并自动消警（已累计回流 {stats?.syncedToEntriesTotal ?? 0}{" "}
            条）。
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-1">
          <div className="font-semibold text-slate-900">通过审定 / 更新术语库</div>
          <p className="text-slate-600">
            沉淀为标准术语资产并立即消警，与已有术语一致的译文自动免审直通。
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-1">
          <div className="font-semibold text-slate-900">审核不通过 / 已豁免</div>
          <p className="text-slate-600">
            不通过保留在待消警并置状态为「审核不通过」；豁免项仅记录不报错，不卡发包。
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-1">
          <div className="font-semibold text-slate-900">当前 RBAC 术语权限</div>
          <p className="text-slate-600">
            可见范围：{canSwitchScope ? "可跨部门切换" : `已锁定「${userDepartment}」`} · 删除术语：
            {canDelete ? "已授权" : "未授权"}
          </p>
        </div>
      </div>
    </div>
  );
}
