import { AlertTriangle, Copy, Download, FileStack, Plus, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { RuleTemplate } from "@/shared/contracts/configCenter";
import { QUALITY_RULE_DEFINITIONS, qualityRuleDefinition } from "@/shared/contracts/configCenter";
import {
  Badge,
  Button,
  cardClass,
  Field,
  inputClass,
  PageHeader,
  SectionHeader,
  SubpageHeader,
  textareaClass,
} from "../../components/ConfigUi";
import { type RuleEditable, RuleEditPanel, RuleListTable } from "../../components/RuleEditor";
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
  if (subId === "tpl:new" || subId?.startsWith("tpl:new:rule:")) {
    const nestedRuleId = subId.startsWith("tpl:new:rule:")
      ? subId.slice("tpl:new:rule:".length)
      : undefined;
    return (
      <TemplateEditPage key="tpl:new" ctx={ctx} template={undefined} nestedRuleId={nestedRuleId} />
    );
  }
  if (subId?.startsWith("tpl:")) {
    const rest = subId.slice(4);
    const marker = rest.indexOf(":rule:");
    const templateId = marker >= 0 ? rest.slice(0, marker) : rest;
    const nestedRuleId = marker >= 0 ? rest.slice(marker + 6) : undefined;
    const tpl = templates.find((t) => t.id === templateId);
    if (tpl) {
      return <TemplateEditPage key={tpl.id} ctx={ctx} template={tpl} nestedRuleId={nestedRuleId} />;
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
                <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                  名称
                </th>
                <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                  规则数量
                </th>
                <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                  产品数量
                </th>
                <th className="px-4 py-2.5 text-right text-[10px] font-semibold uppercase tracking-[0.08em]">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {templates.map((tpl) => {
                const usedCount = tpl.selectedByProductIds?.length ?? 0;
                return (
                  <tr
                    key={tpl.id}
                    className="border-b border-slate-100/80 align-middle transition-colors last:border-b-0 hover:bg-slate-50/70"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          aria-label={`选择 ${tpl.name}`}
                          checked={selectedIds.includes(tpl.id)}
                          onChange={(event) => toggleSelected(tpl.id, event.target.checked)}
                          className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900 cursor-pointer"
                        />
                        <FileStack className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="font-medium text-slate-900">{tpl.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{tpl.rules.length}</td>
                    <td className="px-4 py-3 text-slate-700">{usedCount}</td>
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
                  <td colSpan={4} className="px-4 py-12 text-center text-xs text-slate-400">
                    暂无规则模板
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

function TemplateEditPage({
  ctx,
  template,
  nestedRuleId,
}: {
  ctx: TabCtx;
  template: RuleTemplate | undefined;
  nestedRuleId?: string;
}) {
  const isNew = !template;
  const routeMode = ctx.subpage?.mode ?? "view";
  const parentModeRef = useRef<"view" | "edit">(isNew ? "edit" : routeMode);
  const isNested = Boolean(nestedRuleId);
  if (!isNested) {
    parentModeRef.current = isNew ? "edit" : routeMode;
  }
  const parentMode = isNested ? parentModeRef.current : isNew ? "edit" : routeMode;
  const readOnly = parentMode === "view";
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
  const initialRef = useRef<RuleTemplate>(structuredClone(draft));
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
    draftRef.current = normalized;
    initialRef.current = structuredClone(normalized);
    setDraft(normalized);
    setLocalError(null);
    return true;
  };

  handlersRef.current = {
    isDirty: () => JSON.stringify(draftRef.current) !== JSON.stringify(initialRef.current),
    save: () => (readOnly ? false : persistDraft()),
    discard: () => {
      const next = structuredClone(initialRef.current);
      draftRef.current = next;
      setDraft(next);
      setAttemptedSave(false);
      setLocalError(null);
    },
  };

  const nestedRule = nestedRuleId
    ? draft.rules.find((rule) => rule.id === nestedRuleId)
    : undefined;
  const showingNested = Boolean(nestedRule);

  useEffect(() => {
    if (readOnly || showingNested) return;
    ctxRef.current.registerEditor({
      isDirty: () => handlersRef.current.isDirty(),
      save: () => handlersRef.current.save(),
      discard: () => handlersRef.current.discard(),
    });
    return () => {
      ctxRef.current.registerEditor(null);
    };
  }, [readOnly, showingNested]);

  const validation = validateTemplateDraft(draft);
  const errors = localError
    ? [localError, ...validation.errors.filter((e) => e !== localError)]
    : validation.errors;
  const removeRule = (ruleId: string) => {
    setLocalError(null);
    setDraft((current) => {
      const nextRules = current.rules.filter((rule) => rule.id !== ruleId);
      return {
        ...current,
        rules: nextRules,
        ruleNumbers: buildTemplateRuleNumbers(nextRules),
      };
    });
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
  const saveNestedRule = (ruleId: string, nextRule: RuleEditable): boolean => {
    const current = draftRef.current;
    const nextRules = current.rules.map((rule) =>
      rule.id === ruleId ? { ...rule, ...nextRule, id: rule.id } : rule
    );
    const nextDraft: RuleTemplate = {
      ...current,
      rules: nextRules,
      ruleNumbers: buildTemplateRuleNumbers(nextRules),
    };
    draftRef.current = nextDraft;
    setDraft(nextDraft);
    if (template) {
      const baseTemplate = ctxRef.current.data.templates.find((item) => item.id === template.id);
      if (baseTemplate) {
        const storedRules = baseTemplate.rules.map((rule) =>
          rule.id === ruleId ? { ...rule, ...nextRule, id: rule.id } : rule
        );
        ctxRef.current.setData({
          ...ctxRef.current.data,
          templates: ctxRef.current.data.templates.map((item) =>
            item.id === template.id
              ? {
                  ...item,
                  rules: storedRules,
                  ruleNumbers: buildTemplateRuleNumbers(storedRules),
                }
              : item
          ),
        });
      }
      const baselineRules = initialRef.current.rules.map((rule) =>
        rule.id === ruleId ? { ...rule, ...nextRule, id: rule.id } : rule
      );
      initialRef.current = {
        ...initialRef.current,
        rules: baselineRules,
        ruleNumbers: buildTemplateRuleNumbers(baselineRules),
      };
      ctxRef.current.notify("已保存规则");
    } else {
      setLocalError(null);
    }
    return true;
  };
  const handleSave = () => {
    if (parentMode !== "edit") return;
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
  const baseSubpageId = template ? `tpl:${template.id}` : "tpl:new";

  if (nestedRule && nestedRuleId) {
    const nestedMode: "view" | "edit" = routeMode;
    const nestedLocked = readOnly;
    return (
      <RuleEditPanel
        key={`${nestedRule.id}:${nestedMode}`}
        title={`规则 · ${nestedRule.name}`}
        mode={nestedMode}
        rule={nestedRule}
        locked={nestedLocked}
        lockMessage={nestedLocked ? "模板为只读状态，不可修改或保存。" : undefined}
        backLabel="返回模板"
        onBack={() => ctx.openSubpage(baseSubpageId, parentMode)}
        onEdit={
          nestedMode === "view" && !nestedLocked
            ? () => ctx.openSubpage(`${baseSubpageId}:rule:${nestedRule.id}`, "edit")
            : undefined
        }
        onSave={(next) => saveNestedRule(nestedRule.id, next)}
        onAfterSave={() => ctx.openSubpage(baseSubpageId, parentMode)}
        registerEditor={ctx.registerEditor}
      />
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pr-1">
      <SubpageHeader
        title={isNew ? "模板 · 新建模板" : `模板 · ${template.name}`}
        mode={parentMode}
        onBack={ctx.closeSubpage}
        onEdit={
          parentMode === "view" && template
            ? () => ctx.openSubpage(`tpl:${template.id}`, "edit")
            : undefined
        }
        onSave={parentMode === "edit" ? handleSave : undefined}
        saveLabel={isNew ? "创建模板" : "保存"}
      />

      <div className="space-y-4">
        <section className={`${cardClass} p-4`}>
          <SectionHeader title="模板信息" />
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
          {parentMode === "view" && (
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
            title="规则"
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
          <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
            <RuleListTable
              rules={draft.rules}
              onView={(row) => ctx.openSubpage(`${baseSubpageId}:rule:${row.id}`, "view")}
              onEdit={
                readOnly
                  ? undefined
                  : (row) => ctx.openSubpage(`${baseSubpageId}:rule:${row.id}`, "edit")
              }
              onRemove={readOnly ? undefined : (row) => removeRule(row.id)}
              emptyText="暂无规则"
            />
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
