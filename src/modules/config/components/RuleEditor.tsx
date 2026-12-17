import { AlertTriangle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { RuleSeverity, TemplateRule } from "@/shared/contracts/configCenter";
import { qualityRuleDefinition } from "@/shared/contracts/configCenter";
import type { EditorGuard } from "../pages/tabs/context";
import {
  Badge,
  Button,
  cardClass,
  Field,
  inputClass,
  SectionHeader,
  SubpageHeader,
  Toggle,
  textareaClass,
} from "./ConfigUi";
import { ModeControl, RuleParamsEditor, RuleScopeEditor, SeverityControl } from "./RuleFields";

export type RuleEditable = TemplateRule;

export function ruleDraftError(rule: RuleEditable): string | null {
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

function cloneRule(rule: RuleEditable): RuleEditable {
  return {
    ...rule,
    spaces: [...rule.spaces],
    contentLevels: [...rule.contentLevels],
    languages: [...rule.languages],
    parameters: { ...rule.parameters },
  };
}

function normalizeRuleDraft(rule: RuleEditable): RuleEditable {
  return {
    ...cloneRule(rule),
    name: rule.name.trim(),
    description: rule.description.trim(),
  };
}

export function RuleForm({
  draft,
  onChange,
  readOnly,
}: {
  draft: RuleEditable;
  onChange: (next: RuleEditable) => void;
  readOnly?: boolean;
}) {
  const definition = qualityRuleDefinition(draft.number);
  return (
    <div className="space-y-4">
      <section className={`${cardClass} p-4`}>
        <SectionHeader title="基础信息" />
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="规则名称" required>
            <input
              aria-label="规则名称"
              disabled={readOnly}
              value={draft.name}
              onChange={(event) => onChange({ ...draft, name: event.target.value })}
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
              onChange={(event) => onChange({ ...draft, description: event.target.value })}
              className={textareaClass}
            />
          </Field>
        </div>
      </section>

      <section className={`${cardClass} p-4`}>
        <SectionHeader title="执行策略" />
        <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-4">
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-slate-600">启用状态</div>
            <div className="flex h-8 items-center gap-2">
              <Toggle
                label="启用"
                checked={draft.enabled}
                disabled={readOnly}
                onChange={(next) => onChange({ ...draft, enabled: next })}
              />
              <span className="text-xs text-slate-600">{draft.enabled ? "已启用" : "已停用"}</span>
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-slate-600">严重级别</div>
            <SeverityControl
              value={draft.severity}
              disabled={readOnly}
              onChange={(severity) => onChange({ ...draft, severity })}
            />
          </div>
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-slate-600">名单类型</div>
            <ModeControl
              value={draft.mode}
              disabled={readOnly}
              onChange={(mode) => onChange({ ...draft, mode })}
            />
          </div>
        </div>
        {(draft.number === 5 || draft.number === 7) && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <RuleParamsEditor
              number={draft.number}
              parameters={draft.parameters}
              disabled={readOnly}
              onChange={(parameters) => onChange({ ...draft, parameters })}
            />
          </div>
        )}
      </section>

      <section className={`${cardClass} p-4`}>
        <SectionHeader title="生效范围" />
        <div className="mt-3">
          <RuleScopeEditor
            spaces={draft.spaces}
            contentLevels={draft.contentLevels}
            languages={draft.languages}
            disabled={readOnly}
            onChange={(patch) => onChange({ ...draft, ...patch })}
          />
        </div>
      </section>
    </div>
  );
}

function severityBadge(severity: RuleSeverity) {
  return severity === "block" ? <Badge tone="red">阻断</Badge> : <Badge tone="amber">提示</Badge>;
}

export interface RuleListRow {
  id: string;
  name: string;
  enabled: boolean;
  severity: RuleSeverity;
}

export function RuleListTable({
  rules,
  onView,
  onEdit,
  onRemove,
  emptyText = "暂无规则",
}: {
  rules: readonly RuleListRow[];
  onView: (rule: RuleListRow) => void;
  onEdit?: (rule: RuleListRow) => void;
  onRemove?: (rule: RuleListRow) => void;
  emptyText?: string;
}) {
  return (
    <table className="w-full text-left text-xs">
      <thead className="sticky top-0 z-10 bg-slate-50/95 text-slate-500 backdrop-blur">
        <tr>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">名称</th>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">启用</th>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">等级</th>
          <th className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-[0.08em]">
            操作
          </th>
        </tr>
      </thead>
      <tbody>
        {rules.map((rule) => (
          <tr
            key={rule.id}
            className="border-b border-slate-100/80 align-top transition-colors last:border-b-0 hover:bg-slate-50/70"
          >
            <td className="px-4 py-3 font-medium text-slate-900">{rule.name}</td>
            <td className="px-4 py-3">
              {rule.enabled ? <Badge tone="green">启用</Badge> : <Badge tone="slate">停用</Badge>}
            </td>
            <td className="px-4 py-3">{severityBadge(rule.severity)}</td>
            <td className="px-4 py-3 text-right">
              <div className="inline-flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={() => onView(rule)}>
                  浏览
                </Button>
                {onEdit && (
                  <Button variant="ghost" size="sm" onClick={() => onEdit(rule)}>
                    编辑
                  </Button>
                )}
                {onRemove && (
                  <Button variant="ghost" size="sm" onClick={() => onRemove(rule)}>
                    删除
                  </Button>
                )}
              </div>
            </td>
          </tr>
        ))}
        {rules.length === 0 && (
          <tr>
            <td colSpan={4} className="px-4 py-12 text-center text-xs text-slate-400">
              {emptyText}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

export function RuleEditPanel({
  title,
  description,
  mode,
  rule,
  locked = false,
  lockMessage,
  backLabel,
  onBack,
  onEdit,
  onSave,
  onAfterSave,
  registerEditor,
}: {
  title: string;
  description?: string;
  mode: "view" | "edit";
  rule: RuleEditable;
  locked?: boolean;
  lockMessage?: string;
  backLabel?: string;
  onBack: () => void;
  onEdit?: () => void;
  onSave: (rule: RuleEditable) => boolean;
  onAfterSave?: () => void;
  registerEditor: (editor: EditorGuard | null) => void;
}) {
  const [draft, setDraft] = useState<RuleEditable>(() => cloneRule(rule));
  const readOnly = mode === "view" || locked;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const baselineRef = useRef<RuleEditable>(cloneRule(rule));
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const onAfterSaveRef = useRef(onAfterSave);
  onAfterSaveRef.current = onAfterSave;
  const registerEditorRef = useRef(registerEditor);
  registerEditorRef.current = registerEditor;
  const handlersRef = useRef<EditorGuard>({
    isDirty: () => false,
    save: () => false,
    discard: () => undefined,
  });

  handlersRef.current = {
    isDirty: () => JSON.stringify(draftRef.current) !== JSON.stringify(baselineRef.current),
    save: () => {
      if (locked) return false;
      const current = normalizeRuleDraft(draftRef.current);
      if (ruleDraftError(current)) return false;
      const saved = onSaveRef.current(current);
      if (!saved) return false;
      baselineRef.current = current;
      draftRef.current = current;
      setDraft(current);
      return true;
    },
    discard: () => {
      const next = cloneRule(baselineRef.current);
      draftRef.current = next;
      setDraft(next);
    },
  };

  useEffect(() => {
    registerEditorRef.current({
      isDirty: () => handlersRef.current.isDirty(),
      save: () => handlersRef.current.save(),
      discard: () => handlersRef.current.discard(),
    });
    return () => {
      registerEditorRef.current(null);
    };
  }, []);

  const draftError = ruleDraftError(draft);
  const save = () => {
    if (mode !== "edit" || locked) return;
    if (!handlersRef.current.save()) return;
    if (onAfterSaveRef.current) {
      onAfterSaveRef.current();
    } else {
      onBackRef.current();
    }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pr-1">
      <SubpageHeader
        title={title}
        description={description}
        mode={readOnly ? "view" : mode}
        backLabel={backLabel}
        onBack={onBack}
        onEdit={mode === "view" && !locked ? onEdit : undefined}
        onSave={mode === "edit" && !locked ? save : undefined}
        saveDisabled={Boolean(draftError)}
      />
      {locked && lockMessage && (
        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
          {lockMessage}
        </div>
      )}
      {draftError && mode === "edit" && !locked && (
        <div className="mb-3 flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertTriangle className="h-3.5 w-3.5" />
          {draftError}
        </div>
      )}
      <RuleForm draft={draft} readOnly={readOnly} onChange={setDraft} />
    </div>
  );
}
