import { AlertTriangle, Copy, Download, FileStack, Plus, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { RuleTemplate, TemplateRule } from "@/shared/contracts/configCenter";
import { QUALITY_RULE_DEFINITIONS, qualityRuleDefinition } from "@/shared/contracts/configCenter";
import {
  Badge,
  Button,
  cardClass,
  Field,
  IconButton,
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
  applyTemplateImport,
  buildTemplateImportPlan,
  buildTemplateRuleNumbers,
  deriveTemplateUsage,
  type ImportMode,
  type ImportPlan,
  makeTemplateRule,
  nextCopyName,
  normalizeTemplateDraft,
  productName,
  validateTemplateDraft,
} from "../../domain/configLogic";
import type { EditorGuard, TabCtx } from "./context";

function buildSampleTemplateImport(tpl: RuleTemplate): RuleTemplate {
  const importRule = makeTemplateRule(5, `${tpl.id}-import-rule`, {
    name: "翻译纯度（导入示例）",
    description: "非中文语种中中文字符占比超过阈值时提示。",
    severity: "report",
    mode: tpl.rules[0]?.mode ?? "whitelist",
    spaces: ["界面", "告警"],
    contentLevels: ["按钮", "提示语"],
    languages: ["en-US", "ru-RU"],
    parameters: { purityThreshold: 0.3 },
  });
  const rules = [...tpl.rules, importRule];
  return {
    ...tpl,
    rules,
    ruleNumbers: buildTemplateRuleNumbers(rules),
  };
}

export function TemplatesTab({ ctx }: { ctx: TabCtx }) {
  const templates = useMemo(
    () => deriveTemplateUsage(ctx.data.templates, ctx.data.rules),
    [ctx.data.templates, ctx.data.rules]
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [importState, setImportState] = useState<{
    tplId: string;
    mode: ImportMode;
    plan: ImportPlan;
    confirm: string;
  } | null>(null);

  const subId = ctx.subpage?.id;
  if (subId === "tpl:new") {
    return <TemplateEditPage key="tpl:new:edit" ctx={ctx} template={undefined} />;
  }
  if (subId?.startsWith("tpl:")) {
    const tpl = templates.find((t) => t.id === subId.slice(4));
    if (tpl) {
      return <TemplateEditPage key={`${tpl.id}:${ctx.subpage?.mode}`} ctx={ctx} template={tpl} />;
    }
  }

  const toggleSelected = (id: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? Array.from(new Set([...prev, id])) : prev.filter((s) => s !== id)
    );
  };
  const createTemplate = () => {
    ctx.openSubpage("tpl:new", "edit");
  };
  const copyTemplate = () => {
    if (selectedIds.length === 0) return;
    const src = ctx.data.templates.find((t) => t.id === selectedIds[0]);
    if (!src) return;
    const name = nextCopyName(
      src.name,
      ctx.data.templates.map((t) => t.name)
    );
    const newId = `tpl-copy-${Date.now()}`;
    const cloned = structuredClone(src);
    ctx.setData({
      ...ctx.data,
      templates: [
        ...ctx.data.templates,
        {
          ...cloned,
          id: newId,
          name,
          rules: cloned.rules.map((rule, index) => ({
            ...rule,
            id: `${newId}-rule-${rule.number}-${index}`,
          })),
          selectedByProductIds: undefined,
        },
      ],
    });
    ctx.notify(`已拷贝模板「${src.name}」为「${name}」`);
  };
  const deleteTemplate = (id: string) => {
    ctx.setData({ ...ctx.data, templates: ctx.data.templates.filter((t) => t.id !== id) });
    setSelectedIds((prev) => prev.filter((s) => s !== id));
    setConfirmDelete(null);
    ctx.notify("已删除模板");
  };
  const openImport = (tpl: RuleTemplate) => {
    const incoming = buildSampleTemplateImport(tpl);
    setImportState({
      tplId: tpl.id,
      mode: "merge",
      plan: buildTemplateImportPlan(tpl, incoming, "merge"),
      confirm: "",
    });
  };
  const applyImport = () => {
    if (!importState) return;
    const tpl = ctx.data.templates.find((t) => t.id === importState.tplId);
    if (!tpl) return;
    const incoming = buildSampleTemplateImport(tpl);
    const result = applyTemplateImport(tpl, incoming, importState.mode, importState.confirm);
    if (!result.ok) {
      ctx.notify(result.error ?? "导入失败");
      return;
    }
    ctx.setData({
      ...ctx.data,
      templates: ctx.data.templates.map((t) =>
        t.id === tpl.id ? (result.template as RuleTemplate) : t
      ),
    });
    ctx.notify("模板导入完成");
    setImportState(null);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        eyebrow="治理 · 规则复用"
        title="规则模板"
        description="将常用规则组合沉淀为模板；模板自持完整规则配置，应用时按产品归一名单类型。"
        actions={
          <>
            <Button
              variant="primary"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={createTemplate}
            >
              新建
            </Button>
            <Button
              variant="secondary"
              icon={<Copy className="h-3.5 w-3.5" />}
              disabled={selectedIds.length === 0}
              onClick={copyTemplate}
            >
              拷贝
            </Button>
            <Button
              variant="danger"
              icon={<Trash2 className="h-3.5 w-3.5" />}
              disabled={selectedIds.length === 0}
              onClick={() => setConfirmDelete(selectedIds[0])}
            >
              删除
            </Button>
          </>
        }
      />
      {confirmDelete && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
          <span>
            确认删除模板「{ctx.data.templates.find((t) => t.id === confirmDelete)?.name}」？
          </span>
          <div className="flex items-center gap-2">
            <Button variant="dangerSolid" size="sm" onClick={() => deleteTemplate(confirmDelete)}>
              确认删除
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(null)}>
              取消
            </Button>
          </div>
        </div>
      )}
      {importState && (
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-medium text-slate-700">模板导入模式</span>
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
                  onClick={() => setImportState({ ...importState, mode })}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    importState.mode === mode
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <ul className="max-h-32 space-y-1 overflow-auto rounded-lg border border-slate-200 bg-white p-2">
            {importState.plan.rows.map((row) => (
              <li key={`${row.kind}-${row.id}`} className="flex items-center gap-2">
                <Badge
                  tone={row.kind === "added" ? "green" : row.kind === "changed" ? "amber" : "red"}
                >
                  {row.kind === "added" ? "新增" : row.kind === "changed" ? "变更" : "删除"}
                </Badge>
                <span className="text-slate-700">{row.label}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="模板导入确认输入"
              placeholder="输入 CONFIRM"
              value={importState.confirm}
              onChange={(event) => setImportState({ ...importState, confirm: event.target.value })}
              className={`${inputClass} max-w-48`}
            />
            <Button variant="primary" size="sm" onClick={applyImport}>
              应用导入
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setImportState(null)}>
              取消
            </Button>
          </div>
        </div>
      )}
      <div className={`${cardClass} flex min-h-0 flex-1 flex-col overflow-hidden`}>
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50/95 text-slate-500 backdrop-blur">
              <tr>
                <th className="w-10 px-4 py-2.5" />
                <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                  模板
                </th>
                <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                  规则构成
                </th>
                <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                  使用产品
                </th>
                <th className="px-4 py-2.5 text-right text-[10px] font-semibold uppercase tracking-[0.08em]">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {templates.map((tpl) => {
                const used = (tpl.selectedByProductIds ?? []).map(productName);
                return (
                  <tr
                    key={tpl.id}
                    className="border-b border-slate-100/80 align-top transition-colors last:border-b-0 hover:bg-slate-50/70"
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={`选择 ${tpl.name}`}
                        checked={selectedIds.includes(tpl.id)}
                        onChange={(event) => toggleSelected(tpl.id, event.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900 cursor-pointer"
                      />
                    </td>
                    <td className="max-w-[260px] px-4 py-3">
                      <div className="flex items-center gap-1.5 font-medium text-slate-900">
                        <FileStack className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        {tpl.name}
                      </div>
                      <div className="mt-1 text-[11px] leading-relaxed text-slate-500">
                        {tpl.description || "暂无描述"}
                      </div>
                    </td>
                    <td className="max-w-[300px] px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {tpl.rules.slice(0, 3).map((rule) => (
                          <Badge key={rule.id} tone={rule.severity === "block" ? "red" : "slate"}>
                            {rule.name}
                          </Badge>
                        ))}
                        {tpl.rules.length > 3 && (
                          <Badge tone="slate">+{tpl.rules.length - 3}</Badge>
                        )}
                      </div>
                      <div className="mt-1 text-[10px] text-slate-400">
                        共 {tpl.rules.length} 条规则
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {used.length === 0 ? (
                        <span className="text-[11px] text-slate-400">暂无产品使用</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {used.slice(0, 3).map((name) => (
                            <Badge key={name} tone="green">
                              {name}
                            </Badge>
                          ))}
                          {used.length > 3 && <Badge tone="slate">+{used.length - 3}</Badge>}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-0.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => ctx.openSubpage(`tpl:${tpl.id}`, "view")}
                        >
                          浏览
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => ctx.openSubpage(`tpl:${tpl.id}`, "edit")}
                        >
                          编辑
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Upload className="h-3 w-3" />}
                          onClick={() => openImport(tpl)}
                        >
                          导入
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Download className="h-3 w-3" />}
                          onClick={() => ctx.notify(`已导出模板「${tpl.name}」（Mock）`)}
                        >
                          导出
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {templates.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-xs text-slate-400">
                    暂无规则模板，点击右上角「新建」创建。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function TemplateEditPage({ ctx, template }: { ctx: TabCtx; template: RuleTemplate | undefined }) {
  const isNew = !template;
  const mode = isNew ? "edit" : (ctx.subpage?.mode ?? "view");
  const readOnly = mode === "view";
  const [draft, setDraft] = useState<RuleTemplate>(() =>
    template
      ? structuredClone(template)
      : {
          id: "",
          name: nextCopyName(
            "新模板",
            ctx.data.templates.map((t) => t.name)
          ),
          description: "",
          ruleNumbers: [],
          rules: [],
        }
  );
  const [attemptedSave, setAttemptedSave] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const initialRef = useRef(draft);
  const handlersRef = useRef<EditorGuard>({
    isDirty: () => false,
    save: () => false,
    discard: () => undefined,
  });

  const persistDraft = (): boolean => {
    const current = draftRef.current;
    const validation = validateTemplateDraft(current);
    if (!validation.ok) {
      setAttemptedSave(true);
      setLocalError(validation.errors[0] ?? "模板校验未通过");
      return false;
    }
    const normalized = normalizeTemplateDraft(current);
    if (!template) {
      const newId = `tpl-${Date.now()}`;
      ctxRef.current.setData({
        ...ctxRef.current.data,
        templates: [
          ...ctxRef.current.data.templates,
          {
            ...normalized,
            id: newId,
            rules: normalized.rules.map((rule, index) => ({
              ...rule,
              id: `${newId}-rule-${rule.number}-${index}`,
            })),
          },
        ],
      });
      ctxRef.current.notify("已创建模板");
    } else {
      ctxRef.current.setData({
        ...ctxRef.current.data,
        templates: ctxRef.current.data.templates.map((item) =>
          item.id === template.id
            ? { ...normalized, id: template.id, selectedByProductIds: undefined }
            : item
        ),
      });
      ctxRef.current.notify("已保存模板");
    }
    setLocalError(null);
    return true;
  };
  handlersRef.current = {
    isDirty: () => JSON.stringify(draftRef.current) !== JSON.stringify(initialRef.current),
    save: () => (readOnly ? false : persistDraft()),
    discard: () => {
      setDraft(initialRef.current);
      setAttemptedSave(false);
      setLocalError(null);
    },
  };

  useEffect(() => {
    if (readOnly) return;
    ctxRef.current.registerEditor({
      isDirty: () => handlersRef.current.isDirty(),
      save: () => handlersRef.current.save(),
      discard: () => handlersRef.current.discard(),
    });
    return () => {
      ctxRef.current.registerEditor(null);
    };
  }, [readOnly]);

  const validation = validateTemplateDraft(draft);
  const errors = localError
    ? [localError, ...validation.errors.filter((e) => e !== localError)]
    : validation.errors;
  const updateRule = (ruleId: string, patch: Partial<TemplateRule>) => {
    setLocalError(null);
    setDraft((current) => ({
      ...current,
      rules: current.rules.map((rule) => (rule.id === ruleId ? { ...rule, ...patch } : rule)),
    }));
  };
  const removeRule = (ruleId: string) => {
    setLocalError(null);
    setDraft((current) => ({
      ...current,
      rules: current.rules.filter((rule) => rule.id !== ruleId),
    }));
  };
  const addRule = (number: number) => {
    const definition = qualityRuleDefinition(number);
    if (!definition || draft.rules.some((rule) => rule.number === number)) return;
    const baseId = template ? template.id : "tpl-new";
    const rule = makeTemplateRule(number, `${baseId}-rule-${number}`, {
      mode: draft.rules[0]?.mode ?? "whitelist",
    });
    setLocalError(null);
    setDraft((current) => ({
      ...current,
      rules: [...current.rules, rule],
      ruleNumbers: buildTemplateRuleNumbers([...current.rules, rule]),
    }));
  };
  const handleSave = () => {
    if (mode !== "edit") return;
    if (!handlersRef.current.save()) return;
    ctx.closeSubpage();
  };
  const availableDefinitions = QUALITY_RULE_DEFINITIONS.filter(
    (definition) => !draft.rules.some((rule) => rule.number === definition.number)
  );
  const addRuleOptions = availableDefinitions.map((definition) => ({
    value: String(definition.number),
    label: definition.name,
    description: definition.description,
  }));

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pr-1">
      <SubpageHeader
        title={isNew ? "模板 · 新建模板" : `模板 · ${template.name}`}
        description="配置每条规则的名称、严重级别、生效范围与阈值参数；应用模板时名单类型会按产品归一。"
        mode={mode}
        onBack={ctx.closeSubpage}
        onEdit={
          mode === "view" && template
            ? () => ctx.openSubpage(`tpl:${template.id}`, "edit")
            : undefined
        }
        onSave={mode === "edit" ? handleSave : undefined}
        saveLabel={isNew ? "创建模板" : "保存"}
      />

      <div className="space-y-4">
        <section className={`${cardClass} p-4`}>
          <SectionHeader title="模板信息" description="用于在规则页与模板列表中识别该规则组合。" />
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="模板名称" required>
              <input
                aria-label="模板名称"
                disabled={readOnly}
                value={draft.name}
                onChange={(event) => {
                  setLocalError(null);
                  setDraft({ ...draft, name: event.target.value });
                }}
                className={inputClass}
              />
            </Field>
            <Field label="模板描述" className="md:col-span-1">
              <textarea
                aria-label="模板描述"
                disabled={readOnly}
                rows={2}
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                placeholder="说明适用场景与侧重点"
                className={textareaClass}
              />
            </Field>
          </div>
          {mode === "view" && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-[11px] text-slate-500">
              <span className="font-medium text-slate-600">使用该模板的产品：</span>
              {(template?.selectedByProductIds ?? []).length === 0 ? (
                <span className="text-slate-400">暂无</span>
              ) : (
                (template?.selectedByProductIds ?? []).map((productId) => (
                  <Badge key={productId} tone="green">
                    {productName(productId)}
                  </Badge>
                ))
              )}
            </div>
          )}
        </section>

        <section className={`${cardClass} p-4`}>
          <SectionHeader
            title="规则明细"
            description={`共 ${draft.rules.length} 条规则；每条规则均可独立配置启用状态、严重级别、维度范围与阈值。`}
            actions={
              !readOnly && (
                <div className="flex items-center gap-2">
                  {availableDefinitions.length > 0 ? (
                    <SelectMenu
                      ariaLabel="添加规则"
                      value=""
                      placeholder="添加规则…"
                      options={addRuleOptions}
                      onChange={(value) => addRule(Number(value))}
                      className="w-48"
                      menuClassName="w-80"
                    />
                  ) : (
                    <span className="text-[11px] text-slate-400">全部 8 类规则已添加</span>
                  )}
                </div>
              )
            }
          />
          <div className="mt-3 space-y-3">
            {draft.rules.length === 0 && (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-10 text-center">
                <FileStack className="h-5 w-5 text-slate-300" />
                <div className="text-xs font-medium text-slate-500">还没有规则</div>
                <div className="text-[11px] text-slate-400">
                  {readOnly
                    ? "该模板暂未配置规则"
                    : "从右上角「添加规则」选择规则类型，即可配置具体维度与阈值。"}
                </div>
              </div>
            )}
            {draft.rules.map((rule, index) => {
              const definition = qualityRuleDefinition(rule.number);
              return (
                <div
                  key={rule.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-semibold text-slate-600">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-900">
                            {readOnly ? rule.name : "规则名称"}
                          </span>
                          {definition && (
                            <Badge tone="blue">
                              {definition.category} · {definition.name}
                            </Badge>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                          {readOnly ? rule.description : definition?.description}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!readOnly ? (
                        <>
                          <span className="text-[10px] text-slate-500">
                            {rule.enabled ? "启用" : "停用"}
                          </span>
                          <Toggle
                            label={`启用规则 ${definition?.name ?? rule.name}`}
                            checked={rule.enabled}
                            onChange={(next) => updateRule(rule.id, { enabled: next })}
                          />
                          <IconButton
                            label={`删除规则 ${definition?.name ?? rule.name}`}
                            tone="danger"
                            onClick={() => removeRule(rule.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </IconButton>
                        </>
                      ) : (
                        <Badge tone={rule.enabled ? "green" : "slate"}>
                          {rule.enabled ? "启用" : "停用"}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {readOnly ? (
                    <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {rule.severity === "block" ? (
                          <Badge tone="red">阻断</Badge>
                        ) : (
                          <Badge tone="amber">提示</Badge>
                        )}
                        <Badge tone="slate">
                          {rule.mode === "blacklist" ? "黑名单" : "白名单"}
                        </Badge>
                        {rule.number === 5 && rule.parameters.purityThreshold !== undefined && (
                          <Badge tone="slate">
                            中文占比 &gt; {Math.round(rule.parameters.purityThreshold * 100)}%
                          </Badge>
                        )}
                        {rule.number === 7 && rule.parameters.maxBytes !== undefined && (
                          <Badge tone="slate">最长 {rule.parameters.maxBytes} 字节</Badge>
                        )}
                      </div>
                      <RuleScopeTags
                        spaces={rule.spaces}
                        contentLevels={rule.contentLevels}
                        languages={rule.languages}
                      />
                    </div>
                  ) : (
                    <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <Field label="规则名称" required>
                          <input
                            aria-label={`规则名称 ${index + 1}`}
                            value={rule.name}
                            onChange={(event) => updateRule(rule.id, { name: event.target.value })}
                            className={inputClass}
                          />
                        </Field>
                        <Field label="规则说明">
                          <input
                            aria-label={`规则说明 ${index + 1}`}
                            value={rule.description}
                            onChange={(event) =>
                              updateRule(rule.id, { description: event.target.value })
                            }
                            className={inputClass}
                          />
                        </Field>
                      </div>
                      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-medium text-slate-600">严重级别</div>
                          <SeverityControl
                            value={rule.severity}
                            onChange={(severity) => updateRule(rule.id, { severity })}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-medium text-slate-600">
                            名单类型（应用时按产品归一）
                          </div>
                          <ModeControl
                            value={rule.mode}
                            onChange={(modeValue) => updateRule(rule.id, { mode: modeValue })}
                          />
                        </div>
                        {(rule.number === 5 || rule.number === 7) && (
                          <RuleParamsEditor
                            number={rule.number}
                            parameters={rule.parameters}
                            onChange={(parameters) => updateRule(rule.id, { parameters })}
                          />
                        )}
                      </div>
                      <RuleScopeEditor
                        spaces={rule.spaces}
                        contentLevels={rule.contentLevels}
                        languages={rule.languages}
                        onChange={(patch) => updateRule(rule.id, patch)}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {attemptedSave && errors.length > 0 && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
              <div className="mb-1 flex items-center gap-1.5 font-medium">
                <AlertTriangle className="h-3.5 w-3.5" />
                保存前请修正以下问题
              </div>
              <ul className="list-inside list-disc space-y-0.5 text-[11px]">
                {errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
