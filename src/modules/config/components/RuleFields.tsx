import { useId } from "react";
import {
  RULE_CONTENT_LEVEL_OPTIONS,
  RULE_LANGUAGE_OPTIONS,
  RULE_SPACE_OPTIONS,
  type RuleMode,
  type RuleParameters,
  type RuleSeverity,
} from "@/shared/contracts/configCenter";
import { defaultRuleParameters, ruleLanguageLabel } from "../domain/configLogic";
import { Field } from "./ConfigUi";
import { SearchableMultiSelect } from "./SearchableMultiSelect";

const SPACE_DESCRIPTIONS: Readonly<Record<string, string>> = {
  界面: "按钮、表单与页面通用文案",
  告警: "告警标题、提示语与错误消息",
  设置: "系统设置与偏好配置",
  菜单: "导航与菜单项文案",
  同步: "同步管理与冲突处理",
  鉴权: "登录、会话与权限相关",
  术语库: "术语与实体消歧相关",
  首页: "仪表盘与概览页面",
};

const LEVEL_DESCRIPTIONS: Readonly<Record<string, string>> = {
  按钮: "操作按钮与快捷入口",
  提示语: "轻提示、确认与说明",
  标题: "页面、弹窗与卡片标题",
  正文: "长文本与说明正文",
  菜单项: "导航菜单项",
  表头: "表格列头与字段名",
  错误消息: "错误、告警与异常提示",
};

const SPACE_OPTIONS = RULE_SPACE_OPTIONS.map((space) => ({
  value: space,
  label: space,
  description: SPACE_DESCRIPTIONS[space],
}));

const LEVEL_OPTIONS = RULE_CONTENT_LEVEL_OPTIONS.map((level) => ({
  value: level,
  label: level,
  description: LEVEL_DESCRIPTIONS[level],
}));

const LANGUAGE_OPTIONS = RULE_LANGUAGE_OPTIONS.map((language) => ({
  value: language,
  label: ruleLanguageLabel(language),
  description: language,
}));

export function RuleScopeEditor({
  spaces,
  contentLevels,
  languages,
  onChange,
  disabled,
}: {
  spaces: string[];
  contentLevels: string[];
  languages: string[];
  onChange: (patch: { spaces?: string[]; contentLevels?: string[]; languages?: string[] }) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
      <Field
        label="空间维度"
        hint={`已选 ${spaces.length}/${RULE_SPACE_OPTIONS.length} 个空间，支持搜索与多选`}
      >
        <SearchableMultiSelect
          ariaLabel="空间维度"
          options={SPACE_OPTIONS}
          value={spaces}
          onChange={(next) => onChange({ spaces: next })}
          disabled={disabled}
          placeholder="搜索或选择空间"
          emptyText="没有匹配的空间维度"
        />
      </Field>
      <Field
        label="内容层级维度"
        hint={`已选 ${contentLevels.length}/${RULE_CONTENT_LEVEL_OPTIONS.length} 个层级`}
      >
        <SearchableMultiSelect
          ariaLabel="内容层级维度"
          options={LEVEL_OPTIONS}
          value={contentLevels}
          onChange={(next) => onChange({ contentLevels: next })}
          disabled={disabled}
          placeholder="搜索或选择内容层级"
          emptyText="没有匹配的内容层级"
        />
      </Field>
      <Field
        label="语种维度"
        hint={`已选 ${languages.length}/${RULE_LANGUAGE_OPTIONS.length} 个目标语种`}
      >
        <SearchableMultiSelect
          ariaLabel="语种维度"
          options={LANGUAGE_OPTIONS}
          value={languages}
          onChange={(next) => onChange({ languages: next })}
          disabled={disabled}
          placeholder="搜索或选择语种"
          emptyText="没有匹配的语种"
        />
      </Field>
    </div>
  );
}

export function SeverityControl({
  value,
  onChange,
  disabled,
}: {
  value: RuleSeverity;
  onChange: (next: RuleSeverity) => void;
  disabled?: boolean;
}) {
  const groupName = useId();
  return (
    <div
      role="radiogroup"
      aria-label="严重级别"
      className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
    >
      {(
        [
          ["block", "阻断"],
          ["report", "提示"],
        ] as [RuleSeverity, string][]
      ).map(([severity, label]) => {
        const active = value === severity;
        return (
          <label
            key={severity}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-all duration-150 ${
              disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
            } ${
              active
                ? severity === "block"
                  ? "bg-white text-red-600 shadow-sm ring-1 ring-red-100"
                  : "bg-white text-amber-700 shadow-sm ring-1 ring-amber-100"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <input
              type="radio"
              name={groupName}
              value={severity}
              aria-label={label}
              checked={active}
              disabled={disabled}
              onChange={() => onChange(severity)}
              className="sr-only"
            />
            {label}
          </label>
        );
      })}
    </div>
  );
}

export function ModeControl({
  value,
  onChange,
  disabled,
  label = "名单类型",
}: {
  value: RuleMode;
  onChange: (next: RuleMode) => void;
  disabled?: boolean;
  label?: string;
}) {
  const groupName = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
    >
      {(
        [
          ["whitelist", "白名单"],
          ["blacklist", "黑名单"],
        ] as [RuleMode, string][]
      ).map(([mode, text]) => {
        const active = value === mode;
        return (
          <label
            key={mode}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-all duration-150 ${
              disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
            } ${
              active
                ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <input
              type="radio"
              name={groupName}
              value={mode}
              aria-label={text}
              checked={active}
              disabled={disabled}
              onChange={() => onChange(mode)}
              className="sr-only"
            />
            {text}
          </label>
        );
      })}
    </div>
  );
}

export function RuleParamsEditor({
  number,
  parameters,
  onChange,
  disabled,
}: {
  number: number;
  parameters: RuleParameters;
  onChange: (next: RuleParameters) => void;
  disabled?: boolean;
}) {
  if (number !== 5 && number !== 7) return null;
  if (number === 5) {
    const value = parameters.purityThreshold ?? defaultRuleParameters(5).purityThreshold ?? 0.3;
    return (
      <Field
        label="中文占比阈值"
        hint="非中文语种中中文字符占比超过该值时提示；范围 0–1，例如 0.2 表示 20%。"
        className="max-w-xs"
      >
        <input
          aria-label="中文占比阈值"
          type="number"
          min={0}
          max={1}
          step={0.05}
          disabled={disabled}
          value={value}
          onChange={(event) =>
            onChange({ ...parameters, purityThreshold: Number(event.target.value) })
          }
          className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 shadow-[0_1px_1px_rgba(15,23,42,0.02)] transition-colors focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/5 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
        />
      </Field>
    );
  }
  const value = parameters.maxBytes ?? defaultRuleParameters(7).maxBytes ?? 120;
  return (
    <Field
      label="最大字节数"
      hint="按 UTF-8 字节数校验词条长度，超出该上限时提示；必须为正整数。"
      className="max-w-xs"
    >
      <input
        aria-label="最大字节数"
        type="number"
        min={1}
        step={1}
        disabled={disabled}
        value={value}
        onChange={(event) => onChange({ ...parameters, maxBytes: Number(event.target.value) })}
        className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 shadow-[0_1px_1px_rgba(15,23,42,0.02)] transition-colors focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/5 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
      />
    </Field>
  );
}

export function RuleScopeTags({
  spaces,
  contentLevels,
  languages,
}: {
  spaces: readonly string[];
  contentLevels: readonly string[];
  languages: readonly string[];
}) {
  const summaryTags = (items: readonly string[], max = 3) => {
    const visible = items.slice(0, max);
    const rest = items.length - visible.length;
    return { visible, rest };
  };
  const groups: { label: string; items: readonly string[] }[] = [
    { label: "空间", items: spaces },
    { label: "层级", items: contentLevels },
    { label: "语种", items: languages.map((language) => ruleLanguageLabel(language)) },
  ];
  return (
    <div className="flex flex-wrap gap-1.5">
      {groups.map((group) => {
        const { visible, rest } = summaryTags(group.items, 2);
        return (
          <span
            key={group.label}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-500"
          >
            <span className="font-medium text-slate-400">{group.label}</span>
            <span className="text-slate-600">
              {group.items.length === 0 ? "未选择" : visible.join("、")}
              {rest > 0 ? ` +${rest}` : ""}
            </span>
          </span>
        );
      })}
    </div>
  );
}
