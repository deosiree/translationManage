import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Cpu,
  Layers,
  Scale,
  Wrench,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  API_SUPPLY_OPTIONS,
  type ApiKeySupply,
  calculateTradeoffModel,
  DESKTOP_AI_ADOPTION_BARRIERS,
  DESKTOP_AI_TOKEN_ACCOUNT,
  type DemoStepId,
  FREQUENCY_OPTIONS,
  HORIZON_OPTIONS,
  QUARTER_AGENT_TICKETS,
  ROUTE_COMPARISON_MATRIX,
  SHARED_BASE_DEV_HOURS,
  TECH_FORK_POINTS,
  type TradeoffFrequency,
  type TradeoffHorizon,
} from "./webAiStageData";

interface StepJumpProps {
  onJumpStep: (step: DemoStepId) => void;
}

function toPercent(value: number, max: number): number {
  if (max <= 0 || value <= 0) return 0;
  return Math.min(100, Number(((value / max) * 100).toFixed(1)));
}

export function WebAiOverviewStep({ onJumpStep }: StepJumpProps) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-[11px] text-blue-950 leading-relaxed">
        <strong>演示脉络：</strong>把 6,542 条真实词条（有效 6,538 行、含 1,787
        条重复与高危特殊字符）拆成 <strong>4 个核心技术分叉口</strong>，先证伪 3
        条看似省事的死胡同，再客观对比 2 条同底座活路，最后进入真实 6,542 条跑批工作台。
      </div>

      {/* 4 个核心技术分叉口 */}
      <section className="space-y-2">
        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
          <Scale className="h-4 w-4 text-blue-600" />4 个核心技术分叉口
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {TECH_FORK_POINTS.map((fork) => (
            <div
              key={fork.id}
              className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5"
            >
              <div>
                <div className="font-semibold text-slate-900">{fork.title}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">{fork.question}</div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div
                  className={`rounded-md border p-2.5 leading-relaxed ${
                    fork.optionA.tone === "risk"
                      ? "border-red-200 bg-red-50/80 text-red-900"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  <div className="font-semibold">{fork.optionA.label}</div>
                  <p className="mt-1 opacity-90">{fork.optionA.detail}</p>
                </div>
                <div className="rounded-md border border-emerald-200 bg-emerald-50/80 p-2.5 text-emerald-950 leading-relaxed">
                  <div className="font-semibold">{fork.optionB.label}</div>
                  <p className="mt-1 opacity-90">{fork.optionB.detail}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5 条路线四维对比矩阵 */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <div className="font-semibold text-slate-900">5 条路线四维对比矩阵</div>
          <div className="flex items-center gap-2 text-[10px] font-medium">
            <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-red-700">
              死胡同 · 已证伪（3 条）
            </span>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700">
              活路 · 同底座（2 条）
            </span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                <th className="px-3 py-2 font-semibold whitespace-nowrap">路线</th>
                <th className="px-3 py-2 font-semibold whitespace-nowrap">结论定性</th>
                <th className="px-3 py-2 font-semibold">用户成本</th>
                <th className="px-3 py-2 font-semibold">开发与运维成本</th>
                <th className="px-3 py-2 font-semibold">硬阻断 / 关键权衡</th>
                <th className="px-3 py-2 font-semibold text-right whitespace-nowrap">跳转</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {ROUTE_COMPARISON_MATRIX.map((row) => {
                const isViable = row.status === "viable";
                return (
                  <tr
                    key={row.id}
                    className={isViable ? "bg-emerald-50/25" : "bg-white hover:bg-slate-50"}
                  >
                    <td className="px-3 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                      {row.name}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          isViable
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-red-200 bg-red-50 text-red-700"
                        }`}
                      >
                        {row.statusLabel}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700 leading-relaxed">{row.userCost}</td>
                    <td className="px-3 py-2.5 text-slate-700 leading-relaxed">{row.devOpsCost}</td>
                    <td className="px-3 py-2.5 text-slate-700 leading-relaxed">
                      {row.hardBlocker}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onJumpStep(row.targetStep)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                          isViable
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {row.targetStepLabel}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function WebAiDesktopPaidStep({ onJumpStep }: StepJumpProps) {
  const token = DESKTOP_AI_TOKEN_ACCOUNT;
  const pureInputPct = toPercent(token.pureInputMaxW, token.barScaleMaxW);
  const pureOutputPct = toPercent(token.pureOutputMaxW, token.barScaleMaxW);
  const agentMinPct = toPercent(token.agentTotalMinW, token.barScaleMaxW);
  const agentMaxPct = toPercent(token.agentTotalMaxW, token.barScaleMaxW);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-3 text-[11px] text-amber-950 leading-relaxed flex items-start gap-2">
        <Cpu className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
        <div>
          <strong>先坦诚说结论：本地 CLI / IDE Agent 确实能高质量跑完这 6,542 条词条。</strong>
          但工程师个人“跑通一次”，和把它作为团队工具推广给全体翻译员，中间隔着 Token 放大倍率和 3
          道推广硬门槛。
        </div>
      </div>

      {/* Token 账可视化对比 */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-slate-900">
              单次全量跑批 Token 实账对比（按 6,542 条规模估算）
            </div>
            <div className="text-[11px] text-slate-500">
              进度条统一以 {token.barScaleMaxW} 万 Tokens 为满格刻度
            </div>
          </div>
          <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
            桌面 Agent 放大 {token.agentMultiplierRange}
          </span>
        </div>

        <div className="space-y-3.5">
          {/* 纯内容 API 估算 */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11px]">
              <span className="font-semibold text-emerald-900">
                纯内容单趟（无 Agent 多轮框架开销）
              </span>
              <span className="font-mono font-semibold text-emerald-700">
                {token.pureTotalMinW}～{token.pureTotalMaxW} 万 Tokens · API{" "}
                {token.apiSingleCostRange}
              </span>
            </div>
            <div className="h-5 w-full rounded-md bg-slate-100 border border-slate-200 overflow-hidden flex">
              <div
                style={{ width: `${pureInputPct}%` }}
                className="h-full bg-sky-500 flex items-center justify-center text-[10px] text-white font-medium"
                title={`输入 ${token.pureInputMinW}～${token.pureInputMaxW} 万 Tokens`}
              />
              <div
                style={{ width: `${pureOutputPct}%` }}
                className="h-full bg-emerald-500 flex items-center justify-center text-[10px] text-white font-medium"
                title={`输出 ${token.pureOutputMinW}～${token.pureOutputMaxW} 万 Tokens`}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-sky-500" />
                输入 {token.pureInputMinW}～{token.pureInputMaxW} 万 Tokens
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                输出 {token.pureOutputMinW}～{token.pureOutputMaxW} 万 Tokens
              </span>
            </div>
          </div>

          {/* 桌面端 / CLI Agent */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11px]">
              <span className="font-semibold text-red-900">
                桌面端 / CLI Agent（系统提示词 + 工具定义 + 读写循环重试）
              </span>
              <span className="font-mono font-semibold text-red-700">
                {token.agentTotalMinW}～{token.agentTotalMaxW} 万 Tokens / 次
              </span>
            </div>
            <div className="relative h-5 w-full rounded-md bg-slate-100 border border-slate-200 overflow-hidden">
              <div
                style={{ width: `${agentMaxPct}%` }}
                className="h-full bg-red-300/70"
                aria-hidden="true"
              />
              <div
                style={{ width: `${agentMinPct}%` }}
                className="absolute inset-y-0 left-0 bg-red-600"
                aria-hidden="true"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-red-600" />
                  下限 {token.agentTotalMinW} 万 Tokens
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-red-300" />
                  上限 {token.agentTotalMaxW} 万 Tokens
                </span>
              </span>
              <span className="font-medium text-red-700">
                极易打穿 {token.subscriptionQuotaNote}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3 大推广硬门槛 */}
      <section className="space-y-2">
        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          全员推广的 3 大硬门槛
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {DESKTOP_AI_ADOPTION_BARRIERS.map((barrier) => (
            <div
              key={barrier.title}
              className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{barrier.title}</span>
                <span className="shrink-0 rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                  {barrier.tag}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">{barrier.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <span className="text-[11px] text-slate-600">
          既然整表直投、手工拆表、个人付费桌面端都卡死在工程或推广红线，真正可落地的只有 2 条活路。
        </span>
        <button
          type="button"
          onClick={() => onJumpStep("step4")}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
        >
          对比两条活路天平
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function WebAiTradeoffStep({ onJumpStep }: StepJumpProps) {
  const [frequency, setFrequency] = useState<TradeoffFrequency>("low");
  const [horizon, setHorizon] = useState<TradeoffHorizon>("quarter");
  const [apiKeySupply, setApiKeySupply] = useState<ApiKeySupply>("company_key");
  const [showTickets, setShowTickets] = useState(false);

  const model = useMemo(
    () => calculateTradeoffModel(frequency, horizon, apiKeySupply),
    [frequency, horizon, apiKeySupply]
  );

  const quarterTicketTotalHours = useMemo(
    () => QUARTER_AGENT_TICKETS.reduce((sum, ticket) => sum + ticket.effortHours, 0),
    []
  );

  return (
    <div className="space-y-4">
      {/* 切换控件 */}
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-700">跑批频次</div>
            <div className="flex flex-col gap-1">
              {FREQUENCY_OPTIONS.map((opt) => {
                const active = frequency === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFrequency(opt.id)}
                    className={`rounded-md border px-2.5 py-1.5 text-left text-[11px] font-medium cursor-pointer transition-colors ${
                      active
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-700">核算周期</div>
            <div className="flex flex-wrap gap-1.5">
              {HORIZON_OPTIONS.map((opt) => {
                const active = horizon === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setHorizon(opt.id)}
                    className={`rounded-md border px-3 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                      active
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div className="text-[11px] text-slate-500 pt-1">
              当前窗口累计跑批：<strong className="text-slate-900">{model.runs} 次</strong>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-700">API Key 供给方式</div>
            <div className="flex flex-col gap-1">
              {API_SUPPLY_OPTIONS.map((opt) => {
                const active = apiKeySupply === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setApiKeySupply(opt.id)}
                    className={`rounded-md border px-2.5 py-1.5 text-left text-[11px] cursor-pointer transition-colors ${
                      active
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <div className="font-medium">{opt.label}</div>
                    <div className={`text-[10px] ${active ? "text-blue-100" : "text-slate-500"}`}>
                      {opt.shortNote}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] text-blue-950">
          {model.apiSupplyNote}
        </div>
      </div>

      {/* 工时天平条 */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold text-slate-900">
            总工时天平：用户时间 vs 开发首期 + 持续运维工时
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
              用户操作时间
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" />
              开发首期投入
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
              持续运维工时
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {model.schemes.map((scheme) => {
            const isRecommended = scheme.id === model.recommended;
            const userPct = toPercent(scheme.userHours, model.maxTotalHours);
            const devInitPct = toPercent(scheme.devInitialHours, model.maxTotalHours);
            const devOpsPct = toPercent(scheme.devOpsHours, model.maxTotalHours);

            return (
              <div
                key={scheme.id}
                className={`rounded-lg border p-3 space-y-2 ${
                  isRecommended
                    ? "border-emerald-300 bg-emerald-50/40"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{scheme.name}</span>
                    <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                      {scheme.tag}
                    </span>
                    {isRecommended && (
                      <span className="rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        当前条件推荐
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[11px] font-bold text-slate-900">
                    合计 {scheme.totalHours.toFixed(1)}h
                  </div>
                </div>

                <div className="h-4 w-full rounded bg-slate-100 border border-slate-200 overflow-hidden flex">
                  <div
                    style={{ width: `${userPct}%` }}
                    className="h-full bg-amber-500"
                    title={`用户时间 ${scheme.userHours}h`}
                  />
                  <div
                    style={{ width: `${devInitPct}%` }}
                    className="h-full bg-blue-600"
                    title={`开发首期 ${scheme.devInitialHours}h`}
                  />
                  <div
                    style={{ width: `${devOpsPct}%` }}
                    className="h-full bg-rose-500"
                    title={`持续运维 ${scheme.devOpsHours}h`}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-slate-600">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono">
                    <span>用户 {scheme.userHours.toFixed(1)}h</span>
                    <span>首期 {scheme.devInitialHours.toFixed(1)}h</span>
                    <span>运维 {scheme.devOpsHours.toFixed(1)}h</span>
                  </div>
                  <span className="text-slate-700">{scheme.apiCostText}</span>
                </div>
                <div className="text-[11px] text-slate-500">{scheme.riskSummary}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 诚实中立建议结论卡 */}
      <div
        className={`rounded-lg border p-3.5 space-y-1.5 ${
          model.recommended === "hybrid"
            ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
            : "border-blue-200 bg-blue-50/70 text-blue-950"
        }`}
      >
        <div className="font-semibold text-xs">{model.recommendationTitle}</div>
        <p className="text-[11px] leading-relaxed">{model.recommendationDetail}</p>
        <p className="text-[11px] leading-relaxed border-t border-current/15 pt-1.5">
          中立表态：<strong>只要愿意按含持续运维立项，开发也愿意做内置 Agent；</strong>
          若想低运维先跑通，就选半自动折中。
        </p>
      </div>

      {/* 模拟 1 季度内置 Agent 运维工单 */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50">
          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
            <Wrench className="h-4 w-4 text-rose-600" />
            内置 Agent 隐性运维债预演
          </div>
          <button
            type="button"
            aria-expanded={showTickets}
            onClick={() => setShowTickets((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-3 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            模拟 1 季度内置 Agent 运维工单
            {showTickets ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {showTickets && (
          <div className="border-t border-slate-200 divide-y divide-slate-200">
            {QUARTER_AGENT_TICKETS.map((ticket) => (
              <div
                key={ticket.id}
                className="flex flex-wrap items-start justify-between gap-2 px-3.5 py-2.5 text-[11px]"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-semibold text-slate-900">{ticket.id}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                      {ticket.month}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                        ticket.severity === "P1"
                          ? "border-red-200 bg-red-50 text-red-700"
                          : "border-amber-200 bg-amber-50 text-amber-700"
                      }`}
                    >
                      {ticket.severity}
                    </span>
                    <span className="font-semibold text-slate-900">{ticket.title}</span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">{ticket.impact}</p>
                </div>
                <span className="shrink-0 font-mono font-semibold text-rose-700">
                  {ticket.effortHours}h
                </span>
              </div>
            ))}
            <div className="bg-rose-50/60 px-3.5 py-2 text-[11px] text-rose-900 flex flex-wrap items-center justify-between gap-2">
              <span>以上为 1 个典型季度的故障工单样本（按季度持续发生）</span>
              <span className="font-mono font-semibold">
                小计 {quarterTicketTotalHours.toFixed(1)}h / 季
              </span>
            </div>
          </div>
        )}
      </section>

      {/* 0 返工同底座架构 */}
      <section className="rounded-lg border border-blue-200 bg-slate-900 p-4 text-slate-100 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-white">
            <Layers className="h-4 w-4 text-emerald-400" />0 返工同底座架构
          </div>
          <span className="rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
            一期先交付 · 高频随时换适配器
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
          <div className="rounded-md border border-emerald-400/40 bg-emerald-950/50 p-2.5">
            <div className="font-semibold text-emerald-200">一期：免费网页 AI 适配器（低运维）</div>
            <div className="mt-0.5 text-slate-300">
              免登录豆包 / 元宝承接推理，0 API 费用，写完即可落地验证。
            </div>
          </div>
          <div className="rounded-md border border-blue-400/40 bg-blue-950/50 p-2.5">
            <div className="font-semibold text-blue-200">高频期：API 适配器（可选升级）</div>
            <div className="mt-0.5 text-slate-300">
              若频次升至每周多产品跑批，只需替换调用层，无需重写清洗与校验逻辑。
            </div>
          </div>
        </div>
        <div className="rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-[11px] text-slate-200 text-center">
          100% 共用确定性底座（首期 {SHARED_BASE_DEV_HOURS}h）：清洗 → 去重 → JSONL 打包 → 5
          项硬校验（含元宝 {"\\\\n"} 纠偏）→ 扇出导出 CSV
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <span className="text-[11px] text-slate-600">
          底座已用真实 6,542 条词条跑通验证，进入下一步体验去重漏斗、样本校验与 CSV 扇出导出。
        </span>
        <button
          type="button"
          onClick={() => onJumpStep("step5")}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
        >
          进入 6,542 条真实工作台
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
