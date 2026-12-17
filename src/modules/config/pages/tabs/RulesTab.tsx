import { AlertTriangle, Download, FileText, Pencil, SearchCheck, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ProductRule, RuleTemplate } from "@/shared/contracts/configCenter";
import { qualityRuleDefinition } from "@/shared/contracts/configCenter";
import { listDepartments, listProductNodes } from "@/shared/product-tree";
import {
  Badge,
  Button,
  cardClass,
  Field,
  inputClass,
  PageHeader,
  SectionHeader,
  SubpageHeader,
  Toggle,
  textareaClass,
} from "../../components/ConfigUi";
import {
  ModeControl,
  RuleParamsEditor,
  RuleScopeEditor,
  RuleScopeTags,
  SeverityControl,
} from "../../components/RuleFields";
import { SelectMenu } from "../../components/SelectMenu";
import {
  applyRuleImportPlan,
  applyTemplateToProductRules,
  buildRuleImportPlan,
  canSaveRule,
  type ImportMode,
  type ImportPlan,
  precheckRuleIntersection,
  RULE_PRECHECK_DEBOUNCE_MS,
  saveRuleWithProductMode,
} from "../../domain/configLogic";
import type { EditorGuard, TabCtx } from "./context";

function severityBadge(severity: ProductRule["severity"]) {
  return severity === "block" ? <Badge tone="red">阻断</Badge> : <Badge tone="amber">提示</Badge>;
}

function paramSummary(rule: Pick<ProductRule, "number" | "parameters">): string | null {
  if (rule.number === 5 && rule.parameters.purityThreshold !== undefined) {
    return `中文占比 > ${Math.round(rule.parameters.purityThreshold * 100)}%`;
  }
  if (rule.number === 7 && rule.parameters.maxBytes !== undefined) {
    return `最长 ${rule.parameters.maxBytes} 字节`;
  }
  return null;
}

function ruleDraftError(rule: ProductRule): string | null {
  if (!rule.name.trim()) return "请填写规则名称";
  if (rule.number === 5) {
    const threshold = rule.parameters.purityThreshold;
    if (threshold === undefined || Number.isNaN(threshold) || threshold < 0 || threshold > 1) {
      return "中文占比阈值必须在 0–1 之间";
    }
  }
  if (rule.number === 7) {
    const maxBytes = rule.parameters.maxBytes;
    if (maxBytes === undefined || !Number.isInteger(maxBytes) || maxBytes < 1) {
      return "最大字节数必须为正整数";
    }
  }
  return null;
}

export function RulesTab({ ctx }: { ctx: TabCtx }) {
  const products = useMemo(() => listProductNodes(), []);
  const departments = useMemo(() => listDepartments(), []);
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const product = products.find((p) => p.id === productId);
  const archived = ctx.data.archivedProductIds.includes(productId);
  const branch = product?.name ?? "";
  const rules = ctx.data.rules.filter((r) => r.productId === productId && r.branch === branch);
  const enabledCount = rules.filter((rule) => rule.enabled).length;
  const blockCount = rules.filter((rule) => rule.enabled && rule.severity === "block").length;

  const [showImport, setShowImport] = useState(false);
  const [importMode, setImportMode] = useState<ImportMode>("merge");
  const [confirmText, setConfirmText] = useState("");
  const [importPlan, setImportPlan] = useState<ImportPlan | null>(null);

  const subId = ctx.subpage?.id;
  if (subId?.startsWith("rule:")) {
    const rule = ctx.data.rules.find((r) => r.id === subId.slice(5));
    if (rule) {
      return (
        <RuleEditPage
          key={`${rule.id}:${ctx.subpage?.mode}`}
          ctx={ctx}
          rule={rule}
          archived={ctx.data.archivedProductIds.includes(rule.productId)}
        />
      );
    }
  }

  const startImport = () => {
    const incoming = buildSampleImport(rules, productId, branch);
    setImportPlan(buildRuleImportPlan(rules, incoming, importMode));
    setShowImport(true);
  };

  const applyImport = () => {
    if (confirmText.trim().toUpperCase() !== "CONFIRM") return;
    const incoming = buildSampleImport(rules, productId, branch);
    const result = applyRuleImportPlan(rules, incoming, importMode);
    if (!result.ok) {
      ctx.notify(result.error ?? "导入失败");
      return;
    }
    const others = ctx.data.rules.filter(
      (r) => !(r.productId === productId && r.branch === branch)
    );
    ctx.setData({ ...ctx.data, rules: [...others, ...result.rules] });
    ctx.notify("导入完成");
    setShowImport(false);
    setConfirmText("");
  };

  const applyTemplate = (template: RuleTemplate) => {
    ctx.setData({
      ...ctx.data,
      rules: applyTemplateToProductRules(ctx.data.rules, template, productId, branch),
    });
    ctx.notify(`已应用模板「${template.name}」`);
  };

  const templateOptions = ctx.data.templates.map((template) => ({
    value: template.id,
    label: template.name,
    description: `${template.rules.length} 条规则 · ${template.description}`,
  }));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        eyebrow="治理 · 质量门禁"
        title="可信度规则"
        description="按产品维护翻译质量门禁：每条规则可配置严重级别、名单类型、生效范围与阈值参数。"
      />
      <div className="flex min-h-0 flex-1 gap-4 overflow-hidden">
        <aside className={`${cardClass} w-60 shrink-0 overflow-y-auto p-3`}>
          <div className="mb-2 flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            <FileText className="h-3 w-3" />
            产品列表
          </div>
          {departments.map((department) => {
            const departmentProducts = products.filter(
              (p) =>
                p.path.includes(`/ ${department.name} /`) || p.path.endsWith(`/ ${department.name}`)
            );
            if (departmentProducts.length === 0) return null;
            return (
              <div key={department.id} className="mb-3">
                <div className="mb-1 px-1 text-[11px] font-semibold text-slate-500">
                  {department.name}
                </div>
                <div className="space-y-0.5">
                  {departmentProducts.map((item) => {
                    const isArchived = ctx.data.archivedProductIds.includes(item.id);
                    const active = productId === item.id;
                    const count = ctx.data.rules.filter(
                      (rule) => rule.productId === item.id && rule.branch === item.name
                    ).length;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setProductId(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-all duration-150 cursor-pointer ${
                          active
                            ? "bg-slate-900 text-white shadow-sm"
                            : isArchived
                              ? "text-slate-400 hover:bg-slate-100"
                              : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <span className="min-w-0 truncate">
                          {item.name}
                          {isArchived ? "（归档）" : ""}
                        </span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${
                            active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </aside>
        <div className={`${cardClass} flex min-w-0 flex-1 flex-col overflow-hidden`}>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">{product?.name}</h3>
                <Badge tone="slate">分支 {branch}</Badge>
                {archived && <Badge tone="amber">归档只读</Badge>}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                <span>共 {rules.length} 条规则</span>
                <span>启用 {enabledCount}</span>
                <span>阻断 {blockCount}</span>
                <span>名单类型 {rules[0]?.mode === "blacklist" ? "黑名单" : "白名单"}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SelectMenu
                ariaLabel="选用模板"
                value=""
                placeholder="从模板应用…"
                options={templateOptions}
                onChange={(templateId) => {
                  const template = ctx.data.templates.find((t) => t.id === templateId);
                  if (template) applyTemplate(template);
                }}
                disabled={archived}
                className="w-44"
                menuClassName="w-72"
              />
              <Button
                variant="secondary"
                size="sm"
                icon={<Upload className="h-3.5 w-3.5" />}
                disabled={archived}
                onClick={startImport}
              >
                导入
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={<Download className="h-3.5 w-3.5" />}
                onClick={() => ctx.notify(`已导出 ${product?.name} 规则（Mock）`)}
              >
                导出
              </Button>
            </div>
          </div>

          {showImport && importPlan && (
            <div className="mx-4 mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium text-slate-700">导入模式</span>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                  {(
                    [
                      ["merge", "合并"],
                      ["overwrite", "覆盖"],
                    ] as [ImportMode, string][]
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setImportMode(mode)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        importMode === mode
                          ? "bg-slate-900 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-400">
                  覆盖模式会删除未出现在导入文件中的规则
                </span>
              </div>
              <ul className="max-h-32 space-y-1 overflow-auto rounded-lg border border-slate-200 bg-white p-2">
                {importPlan.rows.length === 0 ? (
                  <li className="text-slate-400">与当前规则一致，无差异项</li>
                ) : (
                  importPlan.rows.map((row) => (
                    <li key={`${row.kind}-${row.id}`} className="flex items-center gap-2">
                      <Badge
                        tone={
                          row.kind === "added" ? "green" : row.kind === "changed" ? "amber" : "red"
                        }
                      >
                        {row.kind === "added" ? "新增" : row.kind === "changed" ? "变更" : "删除"}
                      </Badge>
                      <span className="text-slate-700">{row.label}</span>
                    </li>
                  ))
                )}
              </ul>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  aria-label="导入确认输入"
                  value={confirmText}
                  onChange={(event) => setConfirmText(event.target.value)}
                  placeholder="输入 CONFIRM"
                  className={`${inputClass} max-w-48`}
                />
                <Button variant="primary" size="sm" onClick={applyImport}>
                  应用导入
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setShowImport(false)}>
                  取消
                </Button>
              </div>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 text-slate-500 backdrop-blur">
                <tr>
                  <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">
                    规则
                  </th>
                  <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">
                    严重级别
                  </th>
                  <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">
                    生效范围
                  </th>
                  <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">
                    状态
                  </th>
                  <th className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-[0.08em]">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {rules.map((rule) => {
                  const params = paramSummary(rule);
                  return (
                    <tr
                      key={rule.id}
                      className="border-b border-slate-100/80 align-top transition-colors last:border-b-0 hover:bg-slate-50/70"
                    >
                      <td className="max-w-[260px] px-4 py-3">
                        <div className="font-medium text-slate-900">{rule.name}</div>
                        <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                          {rule.description}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {severityBadge(rule.severity)}
                          {params && <Badge tone="slate">{params}</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <RuleScopeTags
                          spaces={rule.spaces}
                          contentLevels={rule.contentLevels}
                          languages={rule.languages}
                        />
                      </td>
                      <td className="px-4 py-3">
                        {rule.enabled ? (
                          <Badge tone="green">启用</Badge>
                        ) : (
                          <Badge tone="slate">停用</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => ctx.openSubpage(`rule:${rule.id}`, "view")}
                          >
                            浏览
                          </Button>
                          {!archived && (
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={<Pencil className="h-3 w-3" />}
                              onClick={() => ctx.openSubpage(`rule:${rule.id}`, "edit")}
                            >
                              编辑
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {rules.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-xs text-slate-400">
                      该产品暂无规则，可从模板应用或导入规则。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function buildSampleImport(
  existing: readonly ProductRule[],
  productId: string,
  branch: string
): ProductRule[] {
  if (existing.length === 0) {
    return [
      {
        id: `rule-${productId}-import-placeholder`,
        productId,
        branch,
        number: 2,
        name: "占位符一致性",
        description: qualityRuleDefinition(2)?.description ?? "",
        enabled: true,
        severity: "block",
        mode: "whitelist",
        spaces: ["界面", "告警"],
        contentLevels: ["按钮", "提示语"],
        languages: ["en-US"],
        parameters: {},
      },
    ];
  }
  return existing.map((rule, index) => {
    if (index === 0) {
      return { ...rule, description: `${rule.description}（已按最新规范同步）` };
    }
    if (rule.number === 7) {
      return {
        ...rule,
        severity: "block",
        parameters: { ...rule.parameters, maxBytes: 80 },
      };
    }
    return {
      ...rule,
      spaces: [...rule.spaces],
      contentLevels: [...rule.contentLevels],
      languages: [...rule.languages],
      parameters: { ...rule.parameters },
    };
  });
}

function RuleEditPage({
  ctx,
  rule,
  archived,
}: {
  ctx: TabCtx;
  rule: ProductRule;
  archived: boolean;
}) {
  const mode = ctx.subpage?.mode ?? "view";
  const [draft, setDraft] = useState(rule);
  const [precheck, setPrecheck] = useState<{
    count: number;
    empty: boolean;
    samples: string[];
  } | null>(null);
  const readOnly = mode === "view" || archived;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const precheckRef = useRef(precheck);
  precheckRef.current = precheck;
  const handlersRef = useRef<EditorGuard>({
    isDirty: () => false,
    save: () => false,
    discard: () => undefined,
  });
  handlersRef.current = {
    isDirty: () => JSON.stringify(draftRef.current) !== JSON.stringify(rule),
    save: () => {
      if (archived) return false;
      const current = draftRef.current;
      if (ruleDraftError(current)) return false;
      const result = precheckRuleIntersection(current, ctxRef.current.data.sampleEntries);
      if (!canSaveRule(result)) return false;
      ctxRef.current.setData({
        ...ctxRef.current.data,
        rules: saveRuleWithProductMode(ctxRef.current.data.rules, {
          ...current,
          name: current.name.trim(),
          description: current.description.trim(),
        }),
      });
      ctxRef.current.notify("已保存规则");
      return true;
    },
    discard: () => setDraft(rule),
  };

  useEffect(() => {
    ctxRef.current.registerEditor({
      isDirty: () => handlersRef.current.isDirty(),
      save: () => handlersRef.current.save(),
      discard: () => handlersRef.current.discard(),
    });
    return () => {
      ctxRef.current.registerEditor(null);
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const result = precheckRuleIntersection(draft, ctx.data.sampleEntries);
      setPrecheck({
        count: result.count,
        empty: result.empty,
        samples: result.samples.slice(0, 8).map((sample) => sample.term),
      });
    }, RULE_PRECHECK_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [draft, ctx.data.sampleEntries]);

  const draftError = ruleDraftError(draft);
  const canSave = precheck !== null && !precheck.empty && !archived && !draftError;
  const save = () => {
    if (mode !== "edit" || !handlersRef.current.save()) return;
    ctx.closeSubpage();
  };
  const definition = qualityRuleDefinition(draft.number);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pr-1">
      <SubpageHeader
        title={`规则 · ${draft.name || rule.name}`}
        description={definition ? `${definition.category}类规则 · ${definition.name}` : undefined}
        mode={readOnly ? "view" : mode}
        onBack={ctx.closeSubpage}
        onEdit={
          mode === "view" && !archived
            ? () => ctx.openSubpage(`rule:${rule.id}`, "edit")
            : undefined
        }
        onSave={mode === "edit" && !archived ? save : undefined}
        saveDisabled={!canSave}
      />
      {archived && (
        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
          归档产品规则只读，不可修改或保存。
        </div>
      )}
      <div className="space-y-4">
        <section className={`${cardClass} p-4`}>
          <SectionHeader
            title="基础信息"
            description="规则名称与说明会展示在规则列表与审核结果中。"
          />
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="规则名称" required>
              <input
                aria-label="规则名称"
                disabled={readOnly}
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="规则类型">
              <input
                disabled
                value={definition ? `${definition.category} · ${definition.name}` : "未知规则"}
                className={inputClass}
              />
            </Field>
            <Field label="规则说明" className="md:col-span-2">
              <textarea
                aria-label="规则说明"
                disabled={readOnly}
                rows={2}
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                className={textareaClass}
              />
            </Field>
          </div>
        </section>

        <section className={`${cardClass} p-4`}>
          <SectionHeader
            title="执行策略"
            description="名单类型为产品级互斥配置，保存后同产品下全部规则会统一为所选类型。"
          />
          <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-4">
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-slate-600">启用状态</div>
              <div className="flex h-8 items-center gap-2">
                <Toggle
                  label="启用"
                  checked={draft.enabled}
                  disabled={readOnly}
                  onChange={(next) => setDraft({ ...draft, enabled: next })}
                />
                <span className="text-xs text-slate-600">
                  {draft.enabled ? "已启用" : "已停用"}
                </span>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-slate-600">严重级别</div>
              <SeverityControl
                value={draft.severity}
                disabled={readOnly}
                onChange={(severity) => setDraft({ ...draft, severity })}
              />
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-slate-600">名单类型（产品级互斥）</div>
              <ModeControl
                value={draft.mode}
                disabled={readOnly}
                onChange={(nextMode) => setDraft({ ...draft, mode: nextMode })}
              />
            </div>
          </div>
          {(draft.number === 5 || draft.number === 7) && (
            <div className="mt-4 border-t border-slate-100 pt-4">
              <RuleParamsEditor
                number={draft.number}
                parameters={draft.parameters}
                disabled={readOnly}
                onChange={(parameters) => setDraft({ ...draft, parameters })}
              />
            </div>
          )}
        </section>

        <section className={`${cardClass} p-4`}>
          <SectionHeader
            title="生效范围"
            description="空间 AND 内容层级 AND 语种三维交集命中样本后才允许保存。"
          />
          <div className="mt-3">
            <RuleScopeEditor
              spaces={draft.spaces}
              contentLevels={draft.contentLevels}
              languages={draft.languages}
              disabled={readOnly}
              onChange={(patch) => setDraft({ ...draft, ...patch })}
            />
          </div>
        </section>

        <section className={`${cardClass} p-4`}>
          <SectionHeader
            title={
              <span className="inline-flex items-center gap-1.5">
                <SearchCheck className="h-3.5 w-3.5 text-slate-400" />
                三维 AND 预检
              </span>
            }
            description="使用当前产品样本词条实时校验范围交集。"
            actions={
              precheck && !precheck.empty ? (
                <Badge tone="green">命中 {precheck.count} 条</Badge>
              ) : precheck?.empty ? (
                <Badge tone="red">交集为空</Badge>
              ) : (
                <Badge tone="slate">校验中…</Badge>
              )
            }
          />
          <div className="mt-3 text-xs text-slate-600">
            三维 AND 预检：
            {precheck === null
              ? "校验中…"
              : precheck.empty
                ? "交集为空，禁止保存"
                : `命中 ${precheck.count} 条`}
          </div>
          {precheck?.empty && (
            <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>空间 AND 内容层级 AND 语种 交集为空，无法保存，请调整条件。</span>
            </div>
          )}
          {precheck && precheck.samples.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {precheck.samples.map((sample) => (
                <span
                  key={sample}
                  className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-500"
                >
                  {sample}
                </span>
              ))}
              {precheck.count > precheck.samples.length && (
                <span className="px-1 py-0.5 text-[10px] text-slate-400">
                  +{precheck.count - precheck.samples.length} 条
                </span>
              )}
            </div>
          )}
          {draftError && (
            <div className="mt-3 flex items-center gap-1.5 text-xs text-red-600">
              <AlertTriangle className="h-3.5 w-3.5" />
              {draftError}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
