import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { EntriesConfigView } from "../domain/configConsume";
import { ENTRY_LANGUAGES, MACHINE_ENGINES } from "../domain/constants";
import {
  buildLocalTranslateConfig,
  DEFAULT_LOCAL_TRANSLATE_STEPS,
  LOCAL_TRANSLATE_SOURCE_META,
  type LocalTranslateSourceId,
  type LocalTranslateSourceStep,
  moveLocalTranslateStep,
} from "../domain/localTranslate";
import { type ConflictResolution, conflictKeyOf } from "../domain/pretranslate";
import type {
  ActionScope,
  EntryLanguageCode,
  MachineTranslateEngine,
  PreTranslateConfig,
} from "../domain/types";

export interface LocalTranslateConflictItem {
  productId: string;
  entryId: string;
  language: EntryLanguageCode;
  entryText: string;
  tag: string;
  comment: string;
  sourceTranslation: string;
  selfTranslation: string;
}

export interface LocalTranslateModalProps {
  open: boolean;
  scope: ActionScope;
  availableProducts?: readonly { id: string; name: string }[];
  submitting: boolean;
  configView: EntriesConfigView;
  blankPolicyDisabled: boolean;
  stage: "form" | "preview";
  onPreview: (config: PreTranslateConfig) => Promise<unknown>;
  onApply: (
    config: PreTranslateConfig,
    resolutions: readonly ConflictResolution[]
  ) => Promise<unknown>;
  conflicts: readonly LocalTranslateConflictItem[];
  keptBlankCount: number;
  onClose: () => void;
}

const DEFAULT_PRODUCTS = [
  { id: "prod-develop", name: "develop" },
  { id: "prod-mon-cn-1120", name: "mon-cn-1.12.0" },
  { id: "prod-mon-620", name: "6.2.0" },
] as const;

const LANG_LABEL = new Map(ENTRY_LANGUAGES.map((l) => [l.code, l.label]));

function formatScopeLabel(scope: ActionScope): string {
  if (scope.kind === "single") {
    return `单条词条：${scope.entryText}`;
  }
  if (scope.kind === "selection") {
    return `已勾选 ${scope.count} 条词条`;
  }
  return `当前筛选全部 ${scope.count} 条词条`;
}

export function LocalTranslateModal({
  open,
  scope,
  availableProducts = DEFAULT_PRODUCTS,
  submitting,
  configView,
  blankPolicyDisabled,
  stage,
  onPreview,
  onApply,
  conflicts,
  keptBlankCount,
  onClose,
}: LocalTranslateModalProps) {
  const [steps, setSteps] = useState<LocalTranslateSourceStep[]>(() =>
    DEFAULT_LOCAL_TRANSLATE_STEPS.map((s) => ({
      ...s,
      productSourceIds: s.productSourceIds ? [...s.productSourceIds] : undefined,
    }))
  );
  const [languages, setLanguages] = useState<EntryLanguageCode[]>(["english", "russian"]);
  const [conflictPolicy, setConflictPolicy] = useState<"source" | "self">("source");
  const [blankPolicy, setBlankPolicy] = useState<"keep_blank" | "fill_non_blank">("fill_non_blank");
  const [resolutions, setResolutions] = useState<Record<string, "source" | "self">>({});

  const targetLanguages = configView.targetLanguages;
  const languagesConfigured = targetLanguages.length > 0;
  const enabledSteps = steps.filter((s) => s.enabled);

  const groupedConflicts = useMemo(() => {
    const map = new Map<string, LocalTranslateConflictItem[]>();
    for (const conflict of conflicts) {
      const key = JSON.stringify([conflict.entryText, conflict.comment]);
      map.set(key, [...(map.get(key) ?? []), conflict]);
    }
    return [...map.entries()].map(([key, items]) => ({ key, items }));
  }, [conflicts]);

  if (!open) return null;

  function toggleLang(code: EntryLanguageCode) {
    setLanguages((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]
    );
  }

  function updateStep(
    id: LocalTranslateSourceId,
    updater: (step: LocalTranslateSourceStep) => LocalTranslateSourceStep
  ) {
    setSteps((prev) => prev.map((step) => (step.id === id ? updater(step) : step)));
  }

  function buildConfig(): PreTranslateConfig {
    return buildLocalTranslateConfig({
      steps,
      languages,
      strategy: { conflictPolicy, blankPolicy },
    });
  }

  const resolvedList: ConflictResolution[] = conflicts.map((conflict) => ({
    ...conflict,
    choice: resolutions[conflictKeyOf(conflict)] ?? "source",
  }));

  const canSubmit =
    !submitting && languagesConfigured && languages.length > 0 && enabledSteps.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="本地翻译"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="w-full max-w-2xl max-h-[85vh] rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5">
            <h3 className="text-sm font-semibold text-slate-900">本地翻译</h3>
            <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] text-blue-700 max-w-xs truncate">
              {formatScopeLabel(scope)}
            </span>
          </div>
          <button
            type="button"
            aria-label="关闭本地翻译弹窗"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!languagesConfigured && (
          <div
            role="alert"
            className="mx-5 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            配置管理未配置目标语种，本地翻译已禁用。
          </div>
        )}

        {stage === "form" ? (
          <>
            <div className="p-5 space-y-4 text-xs overflow-y-auto">
              <div className="space-y-1.5">
                <div className="font-medium text-slate-700">目标语种</div>
                <div className="flex flex-wrap gap-3">
                  {targetLanguages.map((code) => (
                    <label key={code} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={languages.includes(code)}
                        onChange={() => toggleLang(code)}
                      />
                      <span>{LANG_LABEL.get(code) ?? code}</span>
                    </label>
                  ))}
                </div>
                {languages.length === 0 && (
                  <span role="alert" className="text-[11px] text-red-600">
                    请至少选择一个目标语种
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-700">
                    翻译来源与优先级（自上而下依次命中，默认公共词条库优先）
                  </span>
                </div>

                <div className="space-y-2" data-testid="local-translate-priority-list">
                  {steps.map((step, index) => {
                    const meta = LOCAL_TRANSLATE_SOURCE_META[step.id];
                    return (
                      <div
                        key={step.id}
                        data-source-id={step.id}
                        className={`rounded-lg border p-3 space-y-2 ${
                          step.enabled
                            ? "border-blue-200 bg-blue-50/40"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              aria-label={`启用${meta.label}`}
                              checked={step.enabled}
                              onChange={(e) =>
                                updateStep(step.id, (prev) => ({
                                  ...prev,
                                  enabled: e.target.checked,
                                }))
                              }
                            />
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700">
                              {index + 1}
                            </span>
                            <span className="font-medium text-slate-800">{meta.label}</span>
                            <span className="text-[11px] text-slate-500">{meta.hint}</span>
                          </label>

                          <div className="inline-flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`上移${meta.label}`}
                              disabled={index === 0}
                              onClick={() =>
                                setSteps((prev) => moveLocalTranslateStep(prev, step.id, "up"))
                              }
                              className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:border-blue-400 hover:text-blue-600 disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`下移${meta.label}`}
                              disabled={index === steps.length - 1}
                              onClick={() =>
                                setSteps((prev) => moveLocalTranslateStep(prev, step.id, "down"))
                              }
                              className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:border-blue-400 hover:text-blue-600 disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {step.enabled && step.id === "product" && (
                          <div className="pl-7 space-y-1">
                            <span className="text-[11px] font-medium text-slate-600">
                              选择参考产品（多选）
                            </span>
                            <select
                              aria-label="参考产品多选"
                              multiple
                              value={[...(step.productSourceIds ?? [])]}
                              onChange={(e) => {
                                const selected = [...e.target.selectedOptions].map((o) => o.value);
                                updateStep("product", (prev) => ({
                                  ...prev,
                                  productSourceIds: selected,
                                }));
                              }}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs min-h-20"
                            >
                              {availableProducts.map((prod) => (
                                <option key={prod.id} value={prod.id}>
                                  {prod.name} ({prod.id})
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {step.enabled && step.id === "machine" && (
                          <div className="pl-7 flex flex-wrap gap-3">
                            {MACHINE_ENGINES.map((engine) => (
                              <label
                                key={engine.id}
                                className="inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <input
                                  type="radio"
                                  name="localMachineEngine"
                                  checked={(step.machineEngine ?? "deepl") === engine.id}
                                  onChange={() =>
                                    updateStep("machine", (prev) => ({
                                      ...prev,
                                      machineEngine: engine.id as MachineTranslateEngine,
                                    }))
                                  }
                                />
                                <span>{engine.label}</span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {enabledSteps.length === 0 && (
                  <span role="alert" className="text-[11px] text-red-600">
                    请至少勾选一个翻译来源
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <div className="font-medium text-slate-700">冲突方案（来源与自身都有翻译时）</div>
                  <div className="flex gap-3">
                    {(["source", "self"] as const).map((policy) => (
                      <label
                        key={policy}
                        className="inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <input
                          type="radio"
                          name="localConflictPolicy"
                          checked={conflictPolicy === policy}
                          onChange={() => setConflictPolicy(policy)}
                        />
                        <span>{policy === "source" ? "采用来源" : "保留自身"}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="font-medium text-slate-700">空白策略</div>
                  <div className="flex gap-3">
                    {(["keep_blank", "fill_non_blank"] as const).map((policy) => (
                      <label
                        key={policy}
                        className="inline-flex items-center gap-1.5 cursor-pointer"
                        title={
                          blankPolicyDisabled && policy === "keep_blank"
                            ? "只有规则缺译不是阻断项时，才可以修改翻译为空白"
                            : undefined
                        }
                      >
                        <input
                          type="radio"
                          name="localBlankPolicy"
                          disabled={blankPolicyDisabled && policy === "keep_blank"}
                          checked={blankPolicy === policy}
                          onChange={() => setBlankPolicy(policy)}
                        />
                        <span>{policy === "keep_blank" ? "保留空白" : "用非空白填充"}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 bg-slate-50 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => void onPreview(buildConfig())}
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "预览中..." : "预览"}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="p-5 space-y-4 text-xs overflow-y-auto">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700">
                冲突 <strong>{conflicts.length}</strong> 条；将保持空白{" "}
                <strong>{keptBlankCount}</strong> 条
              </div>

              {conflicts.length === 0 ? (
                <div className="text-slate-500">无冲突项，可直接应用一致结果。</div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">冲突列表</span>
                    <button
                      type="button"
                      onClick={() =>
                        setResolutions(
                          Object.fromEntries(
                            conflicts.map((c) => [conflictKeyOf(c), "source" as const])
                          )
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      全部采用来源
                    </button>
                  </div>
                  {groupedConflicts.map((group) => {
                    const head = group.items[0];
                    if (!head) return null;
                    const choice = resolutions[conflictKeyOf(head)] ?? "source";
                    return (
                      <div
                        key={group.key}
                        className="rounded-lg border border-slate-200 px-3 py-2 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-medium text-slate-900">
                            {head.entryText}
                            <span className="ml-2 rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] text-indigo-700">
                              {group.items.length} 项
                            </span>
                          </div>
                          <div className="inline-flex overflow-hidden rounded border border-slate-300">
                            {(["source", "self"] as const).map((side) => (
                              <button
                                key={side}
                                type="button"
                                onClick={() =>
                                  setResolutions((prev) => {
                                    const next = { ...prev };
                                    for (const item of group.items) {
                                      next[conflictKeyOf(item)] = side;
                                    }
                                    return next;
                                  })
                                }
                                className={`px-2 py-0.5 text-[11px] cursor-pointer ${
                                  choice === side
                                    ? "bg-blue-600 text-white"
                                    : "bg-white text-slate-700"
                                }`}
                              >
                                {side === "source" ? "来源" : "自身"}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="text-slate-600">
                          来源：{head.sourceTranslation} ／ 自身：{head.selfTranslation}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 bg-slate-50 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void onApply(buildConfig(), resolvedList)}
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                确认应用
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
