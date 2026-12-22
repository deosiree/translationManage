import { X } from "lucide-react";
import { useMemo, useState } from "react";
import type { EntriesConfigView } from "../domain/configConsume";
import {
  AGGREGATE_FIELD_OPTIONS,
  MACHINE_ENGINES,
  PRETRANSLATE_FILE_TABS,
  PRETRANSLATE_SOURCES,
  REVIEW_STATUS_OPTIONS,
} from "../domain/constants";
import { type ConflictResolution, conflictKeyOf } from "../domain/pretranslate";
import type {
  ActionScope,
  EntryLanguageCode,
  EntryRecord,
  PreTranslateConfig,
  PreTranslateFileTabId,
  PreTranslateSourceId,
  ReviewStatus,
} from "../domain/types";
import { WebAiBatchTab } from "./WebAiBatchTab";

export interface PreTranslateConflictItem {
  productId: string;
  entryId: string;
  language: EntryLanguageCode;
  entryText: string;
  tag: string;
  comment: string;
  sourceTranslation: string;
  selfTranslation: string;
}

interface PreTranslateModalProps {
  open: boolean;
  scope: ActionScope;
  /** 当前作用域内的真实词条，供「基于 AI（网页协作）」工作台作为数据源。 */
  scopeEntries?: readonly EntryRecord[];
  submitting: boolean;
  canReview: boolean;
  configView: EntriesConfigView;
  /** 规则 1「缺译」block → 空白策略灰禁（AT-42）。 */
  blankPolicyDisabled: boolean;
  stage: "form" | "preview";
  onPreview: (config: PreTranslateConfig) => Promise<unknown>;
  onApply: (
    config: PreTranslateConfig,
    resolutions: readonly ConflictResolution[]
  ) => Promise<unknown>;
  conflicts: readonly PreTranslateConflictItem[];
  keptBlankCount: number;
  onClose: () => void;
}

function formatScopeLabel(scope: ActionScope): string {
  if (scope.kind === "single") {
    return `单条词条：${scope.entryText}`;
  }
  if (scope.kind === "selection") {
    return `已勾选 ${scope.count} 条词条`;
  }
  return `当前筛选全部 ${scope.count} 条词条`;
}

export function PreTranslateModal({
  open,
  scope,
  scopeEntries,
  submitting,
  canReview,
  configView,
  blankPolicyDisabled,
  stage,
  onPreview,
  onApply,
  conflicts,
  keptBlankCount,
  onClose,
}: PreTranslateModalProps) {
  const [source, setSource] = useState<PreTranslateSourceId>("glossary");
  const [fileTab, setFileTab] = useState<PreTranslateFileTabId>("plain");
  const [languages, setLanguages] = useState<EntryLanguageCode[]>(["english", "russian"]);
  const [conflictPolicy, setConflictPolicy] = useState<"source" | "self">("source");
  const [blankPolicy, setBlankPolicy] = useState<"keep_blank" | "fill_non_blank">("fill_non_blank");
  const [productSourceIds, setProductSourceIds] = useState<string[]>([]);
  const [machineEngine, setMachineEngine] = useState("deepl");
  const [comboScheme, setComboScheme] = useState("自定义");
  const [comboConditions, setComboConditions] = useState<
    { id: string; sourceId: PreTranslateSourceId }[]
  >([
    { id: "combo-1", sourceId: "glossary" },
    { id: "combo-2", sourceId: "product" },
  ]);
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>("pending_review");
  const [resolutions, setResolutions] = useState<Record<string, "source" | "self">>({});

  const targetLanguages = configView.targetLanguages;
  const languagesConfigured = targetLanguages.length > 0;

  const groupedConflicts = useMemo(() => {
    // 冲突区聚合（默认 词条 + Tag + Comment）：按三字段分组展示聚合数
    const map = new Map<string, PreTranslateConflictItem[]>();
    for (const conflict of conflicts) {
      const key = JSON.stringify([conflict.entryText, conflict.tag, conflict.comment]);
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

  function buildConfig(): PreTranslateConfig {
    return {
      source,
      fileTab: source === "file" ? fileTab : undefined,
      languages,
      productSourceIds: source === "product" ? productSourceIds : undefined,
      machineEngine: source === "machine" ? (machineEngine as never) : undefined,
      comboScheme: source === "combo" ? comboScheme : undefined,
      comboConditions:
        source === "combo"
          ? (comboConditions.map((c, index) => ({
              id: c.id,
              source: c.sourceId,
              config: {},
              order: index,
            })) as never)
          : undefined,
      strategy: { conflictPolicy, blankPolicy },
      status: canReview ? reviewStatus : "pending_review",
    };
  }

  const resolvedList: ConflictResolution[] = conflicts.map((conflict) => {
    const key = conflictKeyOf(conflict);
    return { ...conflict, choice: resolutions[key] ?? "source" };
  });

  const isWebAiStage = stage === "form" && source === "ai_rag";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="预翻译"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div
        className={`w-full ${
          isWebAiStage ? "max-w-5xl" : "max-w-3xl"
        } max-h-[85vh] rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden flex flex-col`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5">
            <h3 className="text-sm font-semibold text-slate-900">预翻译</h3>
            <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] text-blue-700 max-w-xs truncate">
              {formatScopeLabel(scope)}
            </span>
          </div>
          <button
            type="button"
            aria-label="关闭预翻译弹窗"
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
            配置管理未配置目标语种，预翻译已禁用。
          </div>
        )}

        {stage === "form" ? (
          <>
            <div
              className="px-5 pt-3 border-b border-slate-200 flex flex-wrap gap-2 shrink-0"
              role="tablist"
            >
              {PRETRANSLATE_SOURCES.map((item) => {
                const active = source === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSource(item.id)}
                    className={`border-b-2 px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                      active
                        ? "border-blue-600 text-blue-600"
                        : "border-transparent text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {source === "ai_rag" ? (
              <>
                <div className="p-5 overflow-y-auto flex-1 min-h-0">
                  <WebAiBatchTab
                    sourceEntries={scopeEntries}
                    sourceLabel={formatScopeLabel(scope)}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 bg-slate-50 shrink-0">
                  <p className="text-[11px] text-slate-500">
                    边界说明：本工作台仅在本地浏览器完成去重打包、JSONL 粘贴防呆校验与扇出 CSV
                    导出，不接外部大模型 API、不改后端状态。
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                  >
                    关闭
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="p-5 space-y-4 text-xs overflow-y-auto">
                  <p className="text-slate-500">
                    {PRETRANSLATE_SOURCES.find((item) => item.id === source)?.hint}
                  </p>

                  <div className="space-y-1.5">
                    <div className="font-medium text-slate-700">目标语种</div>
                    <div className="flex flex-wrap gap-3">
                      {targetLanguages.map((code) => (
                        <label
                          key={code}
                          className="inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={languages.includes(code)}
                            onChange={() => toggleLang(code)}
                          />
                          <span>{code}</span>
                        </label>
                      ))}
                    </div>
                    {languages.length === 0 && (
                      <span role="alert" className="text-[11px] text-red-600">
                        请至少选择一个目标语种
                      </span>
                    )}
                  </div>

                  {source === "file" && (
                    <div className="flex gap-2" role="tablist" aria-label="文件来源">
                      {PRETRANSLATE_FILE_TABS.map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={fileTab === tab.id}
                          onClick={() => setFileTab(tab.id)}
                          className={`rounded-lg border px-3 py-1.5 cursor-pointer ${
                            fileTab === tab.id
                              ? "border-blue-500 bg-blue-50 text-blue-700"
                              : "border-slate-300 bg-white text-slate-700"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {source === "product" && (
                    <label className="flex flex-col gap-1">
                      <span className="font-medium text-slate-700">源产品（多选）</span>
                      <select
                        aria-label="源产品多选"
                        multiple
                        value={productSourceIds}
                        onChange={(e) =>
                          setProductSourceIds(
                            [...e.target.selectedOptions].map((option) => option.value)
                          )
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs min-h-24"
                      >
                        {["prod-develop", "prod-mon-cn-1120", "prod-mon-620"].map((pid) => (
                          <option key={pid} value={pid}>
                            {pid}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {source === "machine" && (
                    <div className="space-y-1.5">
                      <div className="font-medium text-slate-700">机翻方式（单选）</div>
                      <div className="flex flex-wrap gap-3">
                        {MACHINE_ENGINES.map((engine) => (
                          <label
                            key={engine.id}
                            className="inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <input
                              type="radio"
                              name="machineEngine"
                              checked={machineEngine === engine.id}
                              onChange={() => setMachineEngine(engine.id)}
                            />
                            <span>{engine.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {source === "combo" && (
                    <div className="space-y-3">
                      <label className="flex flex-col gap-1">
                        <span className="font-medium text-slate-700">组合方案</span>
                        <select
                          aria-label="组合方案"
                          value={comboScheme}
                          onChange={(e) => setComboScheme(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          {["自定义", ...configView.comboSchemes].map((scheme) => (
                            <option key={scheme} value={scheme}>
                              {scheme}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="space-y-1.5">
                        <div className="font-medium text-slate-700">筛选条件（优先级自上而下）</div>
                        {comboConditions.map((condition, index) => (
                          <div
                            key={condition.id}
                            className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5"
                          >
                            <span>基于</span>
                            <select
                              aria-label={`条件 ${index + 1} 来源`}
                              value={condition.sourceId}
                              onChange={(e) =>
                                setComboConditions((prev) =>
                                  prev.map((item) =>
                                    item.id === condition.id
                                      ? {
                                          ...item,
                                          sourceId: e.target.value as PreTranslateSourceId,
                                        }
                                      : item
                                  )
                                )
                              }
                              className="rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
                            >
                              {PRETRANSLATE_SOURCES.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                setComboConditions((prev) =>
                                  prev.filter((item) => item.id !== condition.id)
                                )
                              }
                              className="ml-auto text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              删除
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setComboConditions((prev) => [
                              ...prev,
                              { id: `combo-${Date.now()}`, sourceId: "glossary" },
                            ])
                          }
                          className="rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          + 新增筛选条件
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <div className="font-medium text-slate-700">
                        冲突方案（来源与自身都有翻译时）
                      </div>
                      <div className="flex gap-3">
                        {(["source", "self"] as const).map((policy) => (
                          <label
                            key={policy}
                            className="inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <input
                              type="radio"
                              name="conflictPolicy"
                              checked={conflictPolicy === policy}
                              onChange={() => setConflictPolicy(policy)}
                            />
                            <span>{policy === "source" ? "来源" : "自身"}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="font-medium text-slate-700">空白</div>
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
                              name="blankPolicy"
                              disabled={blankPolicyDisabled && policy === "keep_blank"}
                              checked={blankPolicy === policy}
                              onChange={() => setBlankPolicy(policy)}
                            />
                            <span>{policy === "keep_blank" ? "保留空白" : "用非空白填充"}</span>
                          </label>
                        ))}
                      </div>
                      {blankPolicyDisabled && (
                        <div className="text-[11px] text-slate-500">
                          只有规则缺译不是阻断项时，才可以修改翻译为空白
                        </div>
                      )}
                    </div>
                  </div>

                  {canReview ? (
                    <label className="flex flex-col gap-1">
                      <span className="font-medium text-slate-700">翻译后审核状态</span>
                      <select
                        aria-label="翻译后审核状态"
                        value={reviewStatus}
                        onChange={(e) => setReviewStatus(e.target.value as ReviewStatus)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs max-w-xs"
                      >
                        {REVIEW_STATUS_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <div className="text-slate-500">无审核权限，新翻译默认「待审核」。</div>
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
                    disabled={submitting || !languagesConfigured || languages.length === 0}
                    onClick={() => void onPreview(buildConfig())}
                    className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? "预览中..." : "预览"}
                  </button>
                </div>
              </>
            )}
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
                    <span className="font-medium text-slate-700">冲突列表（聚合显示）</span>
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
                      全部以首个为准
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
                              聚合数 {group.items.length}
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
                应用 {conflicts.length} 条
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export { AGGREGATE_FIELD_OPTIONS };
