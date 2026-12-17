import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import {
  RULE_CONTENT_LEVEL_OPTIONS,
  RULE_LANGUAGE_OPTIONS,
  RULE_SPACE_OPTIONS,
  type RuleMode,
  type RuleParameters,
  type RuleSeverity,
} from "@/shared/contracts/configCenter";
import { defaultRuleParameters, ruleLanguageLabel } from "../domain/configLogic";
import { Button, Field, selectClass } from "./ConfigUi";

type ScopeDimension = "spaces" | "contentLevels" | "languages";

interface ScopeRow {
  id: string;
  dimension: ScopeDimension;
  value: string;
}

const DIMENSIONS: readonly { value: ScopeDimension; label: string }[] = [
  { value: "spaces", label: "空间" },
  { value: "contentLevels", label: "内容层级" },
  { value: "languages", label: "语种" },
];

function dimensionValueOptions(dimension: ScopeDimension): { value: string; label: string }[] {
  if (dimension === "spaces") {
    return RULE_SPACE_OPTIONS.map((space) => ({ value: space, label: space }));
  }
  if (dimension === "contentLevels") {
    return RULE_CONTENT_LEVEL_OPTIONS.map((level) => ({ value: level, label: level }));
  }
  return RULE_LANGUAGE_OPTIONS.map((language) => ({
    value: language,
    label: ruleLanguageLabel(language),
  }));
}

function scopeFromRows(rows: readonly ScopeRow[]) {
  const next: Record<ScopeDimension, string[]> = {
    spaces: [],
    contentLevels: [],
    languages: [],
  };
  const seen: Record<ScopeDimension, Set<string>> = {
    spaces: new Set(),
    contentLevels: new Set(),
    languages: new Set(),
  };
  for (const row of rows) {
    if (!row.value || seen[row.dimension].has(row.value)) continue;
    seen[row.dimension].add(row.value);
    next[row.dimension].push(row.value);
  }
  return next;
}

function findNextAvailable(rows: readonly ScopeRow[]): Omit<ScopeRow, "id"> | null {
  const used = new Set(rows.map((row) => `${row.dimension}:${row.value}`));
  for (const dimension of DIMENSIONS) {
    for (const option of dimensionValueOptions(dimension.value)) {
      if (!used.has(`${dimension.value}:${option.value}`)) {
        return { dimension: dimension.value, value: option.value };
      }
    }
  }
  return null;
}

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
  const idRef = useRef(0);
  const makeId = () => `scope-row-${idRef.current++}`;
  const buildRows = (
    nextSpaces: readonly string[],
    nextLevels: readonly string[],
    nextLanguages: readonly string[]
  ): ScopeRow[] => {
    const rows: ScopeRow[] = [];
    const groups: [ScopeDimension, readonly string[]][] = [
      ["spaces", nextSpaces],
      ["contentLevels", nextLevels],
      ["languages", nextLanguages],
    ];
    for (const [dimension, values] of groups) {
      for (const value of values) {
        rows.push({ id: makeId(), dimension, value });
      }
    }
    return rows;
  };
  const [state, setState] = useState<{ rows: ScopeRow[]; selectedId: string | null }>(() => {
    const initialRows = buildRows(spaces, contentLevels, languages);
    return { rows: initialRows, selectedId: initialRows[0]?.id ?? null };
  });
  const signature = JSON.stringify([spaces, contentLevels, languages]);
  const lastSignatureRef = useRef(signature);

  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuild rows only when scope signature changes
  useEffect(() => {
    if (signature === lastSignatureRef.current) return;
    lastSignatureRef.current = signature;
    const currentSignature = JSON.stringify(scopeFromRows(state.rows));
    if (currentSignature === signature) return;
    const nextRows = buildRows(spaces, contentLevels, languages);
    setState({ rows: nextRows, selectedId: nextRows[0]?.id ?? null });
  }, [signature]);

  const { rows, selectedId } = state;
  const selectedIndex = rows.findIndex((row) => row.id === selectedId);
  const nextAvailable = findNextAvailable(rows);

  const commit = (nextRows: ScopeRow[], nextSelectedId: string | null | undefined) => {
    setState((prev) => ({
      rows: nextRows,
      selectedId: nextSelectedId === undefined ? prev.selectedId : nextSelectedId,
    }));
    onChange(scopeFromRows(nextRows));
  };

  const addRow = () => {
    if (!nextAvailable) return;
    const row: ScopeRow = { id: makeId(), ...nextAvailable };
    commit([...rows, row], row.id);
  };

  const deleteRow = () => {
    if (selectedIndex < 0) return;
    const nextRows = rows.filter((_, index) => index !== selectedIndex);
    const nextSelected = nextRows[Math.min(selectedIndex, nextRows.length - 1)]?.id ?? null;
    commit(nextRows, nextSelected);
  };

  const copyRow = () => {
    if (selectedIndex < 0) return;
    const source = rows[selectedIndex];
    const row: ScopeRow = { ...source, id: makeId() };
    const nextRows = [...rows.slice(0, selectedIndex + 1), row, ...rows.slice(selectedIndex + 1)];
    commit(nextRows, row.id);
  };

  const moveRow = (offset: -1 | 1) => {
    const target = selectedIndex + offset;
    if (selectedIndex < 0 || target < 0 || target >= rows.length) return;
    const nextRows = [...rows];
    [nextRows[selectedIndex], nextRows[target]] = [nextRows[target], nextRows[selectedIndex]];
    commit(nextRows, selectedId);
  };

  const changeDimension = (rowId: string, dimension: ScopeDimension) => {
    const options = dimensionValueOptions(dimension);
    const nextRows = rows.map((row) => {
      if (row.id !== rowId) return row;
      const value = options.some((option) => option.value === row.value)
        ? row.value
        : (options[0]?.value ?? "");
      return { ...row, dimension, value };
    });
    commit(nextRows, selectedId);
  };

  const changeValue = (rowId: string, value: string) => {
    const nextRows = rows.map((row) => (row.id === rowId ? { ...row, value } : row));
    commit(nextRows, selectedId);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon={<Plus className="h-3.5 w-3.5" />}
          disabled={disabled || !nextAvailable}
          onClick={addRow}
        >
          添加条件
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon={<Trash2 className="h-3.5 w-3.5" />}
          disabled={disabled || selectedIndex < 0}
          onClick={deleteRow}
        >
          删除条件
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon={<Copy className="h-3.5 w-3.5" />}
          disabled={disabled || selectedIndex < 0}
          onClick={copyRow}
        >
          复制条件
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon={<ArrowUp className="h-3.5 w-3.5" />}
          disabled={disabled || selectedIndex <= 0}
          onClick={() => moveRow(-1)}
        >
          上移
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon={<ArrowDown className="h-3.5 w-3.5" />}
          disabled={disabled || selectedIndex < 0 || selectedIndex >= rows.length - 1}
          onClick={() => moveRow(1)}
        >
          下移
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="grid grid-cols-[minmax(0,132px)_minmax(0,1fr)_56px] items-center gap-2 border-b border-slate-200 bg-slate-50/95 px-2 py-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">
          <span>维度</span>
          <span>取值</span>
          <span className="text-center">次序</span>
        </div>
        {rows.length === 0 ? (
          <div className="px-3 py-6 text-center text-[11px] text-slate-400">暂无条件</div>
        ) : (
          <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
            {rows.map((row, index) => {
              const selected = row.id === selectedId;
              return (
                <div
                  key={row.id}
                  className={`grid grid-cols-[minmax(0,132px)_minmax(0,1fr)_56px] items-center gap-2 px-2 py-1.5 transition-colors ${
                    selected ? "bg-blue-50/70" : "hover:bg-slate-50/70"
                  }`}
                >
                  <select
                    aria-label={`条件维度 ${index + 1}`}
                    value={row.dimension}
                    disabled={disabled}
                    onFocus={() => setState((prev) => ({ ...prev, selectedId: row.id }))}
                    onChange={(event) =>
                      changeDimension(row.id, event.target.value as ScopeDimension)
                    }
                    className={`${selectClass} h-7 w-full`}
                  >
                    {DIMENSIONS.map((dimension) => (
                      <option key={dimension.value} value={dimension.value}>
                        {dimension.label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={`条件取值 ${index + 1}`}
                    value={row.value}
                    disabled={disabled}
                    onFocus={() => setState((prev) => ({ ...prev, selectedId: row.id }))}
                    onChange={(event) => changeValue(row.id, event.target.value)}
                    className={`${selectClass} h-7 w-full`}
                  >
                    {dimensionValueOptions(row.dimension).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <span className="text-center text-[11px] text-slate-400">{index + 1}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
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
      <Field label="中文占比阈值" className="max-w-xs">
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
    <Field label="最大字节数" className="max-w-xs">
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
