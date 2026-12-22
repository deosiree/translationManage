import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Wrench,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { EntryRecord } from "../domain/types";
import type {
  JiFanDatasetFile,
  JiFanRawRow,
  WebAiBatchMode,
  WebAiBatchSlice,
  WebAiRowValidation,
  WebAiSavedBatchResult,
} from "../domain/webAiBatch";
import {
  buildBatchPrompt,
  buildWebAiBatches,
  deduplicateJiFanRows,
  fanOutExportCsv,
  matchGlossaryTerms,
  parseAndValidateWebAiResponse,
} from "../domain/webAiBatch";
import type { WebAiDemoPresetId } from "../domain/webAiDemoFixtures";
import { buildDemoResponseForSlice } from "../domain/webAiDemoFixtures";
import { buildWebAiDatasetFromEntries } from "../domain/webAiEntrySource";
import { WebAiDesktopPaidStep, WebAiOverviewStep, WebAiTradeoffStep } from "./WebAiSelectionSteps";
import type { DemoStepId, ManualBatchSize } from "./webAiStageData";
import {
  BASELINE_TOTAL_ROWS,
  calculateManualEstimate,
  DEMO_STEPS,
  FAILURE_ROOT_CAUSES,
  MANUAL_RISK_LIST,
  PLATFORM_BADGES,
} from "./webAiStageData";

export interface WebAiBatchTabProps {
  initialDataset?: JiFanDatasetFile;
  /** 真实产品词条作用域（单条 / 勾选 / 筛选全部）；传入后替代演示 Mock 数据源。 */
  sourceEntries?: readonly EntryRecord[];
  /** 当前作用域说明，用于步骤 5 数据源提示。 */
  sourceLabel?: string;
}

type LoadState = "idle" | "loading" | "ready" | "error";

const PROGRESS_STORAGE_KEY = "tm_web_ai_batch_progress_v1";
const MOCK_DATASET_URL = "/mock/ji-fan-entries.json";
const EXPORT_CSV_FILENAME = "web-ai-fanout-translations.csv";
const COLLAPSED_PASS_ROW_LIMIT = 8;

function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidSavedBatch(value: unknown): value is WebAiSavedBatchResult {
  if (!isRecord(value)) return false;
  return (
    typeof value.batchId === "string" &&
    (value.kind === "trilingual" || value.kind === "bilingual") &&
    typeof value.savedAt === "string" &&
    typeof value.passedCount === "number" &&
    typeof value.totalCount === "number" &&
    typeof value.autoFixedNewlineCount === "number" &&
    isRecord(value.translationsByTaskKey)
  );
}

function isJiFanDatasetFile(value: unknown): value is JiFanDatasetFile {
  return (
    isRecord(value) &&
    typeof value.sourceFile === "string" &&
    typeof value.exportedTitle === "string" &&
    typeof value.totalRows === "number" &&
    Array.isArray(value.rows)
  );
}

function fingerprintRows(rows: readonly JiFanRawRow[]): string {
  let hash = 5381;
  for (const row of rows) {
    const text = `${row.id}\u0000${row.entry}\u0000${row.comment}\u0000${row.en}`;
    for (let i = 0; i < text.length; i += 1) {
      hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
    }
  }
  return `${rows.length}-${hash.toString(36)}`;
}

function loadSavedBatches(storageKey: string): Record<string, WebAiSavedBatchResult> {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};
    const valid: Record<string, WebAiSavedBatchResult> = {};
    for (const [key, item] of Object.entries(parsed)) {
      if (isValidSavedBatch(item)) {
        valid[key] = item;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

function persistSavedBatches(
  storageKey: string,
  next: Record<string, WebAiSavedBatchResult>
): void {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    // 忽略配额或隐私模式异常，内存状态仍可供本次会话导出
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 权限受限或非 HTTPS 上下文时回退到 execCommand
    }
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "true");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function sortValidationRows(rows: readonly WebAiRowValidation[]): WebAiRowValidation[] {
  const rank = (row: WebAiRowValidation): number => {
    if (row.status === "failed") return 0;
    if (row.status === "missing") return 1;
    if (row.parsed?.autoFixedNewline) return 2;
    return 3;
  };
  return [...rows].sort((a, b) => rank(a) - rank(b) || a.index - b.index);
}

function formatSliceOptionLabel(slice: WebAiBatchSlice, isSaved: boolean): string {
  const kindLabel = slice.kind === "trilingual" ? "三语" : "双语";
  const savedSuffix = isSaved ? " ✓ 已保存" : "";
  return `第 ${slice.batchNumber} 批（${kindLabel} · ${slice.tasks.length} 任务 / 覆盖 ${slice.sourceRowCoverage} 行 · 高危 ${slice.highRiskCount}）${savedSuffix}`;
}

export function WebAiBatchTab({ initialDataset, sourceEntries, sourceLabel }: WebAiBatchTabProps) {
  const [activeStage, setActiveStage] = useState<DemoStepId>("step1");

  // 阶段 1 状态
  const [showAiFailureSim, setShowAiFailureSim] = useState(false);
  const [showFailureReasons, setShowFailureReasons] = useState(false);

  // 阶段 2 状态
  const [manualBatchSize, setManualBatchSize] = useState<ManualBatchSize>(100);

  // 阶段 3 数据加载状态
  const [fetchedDataset, setFetchedDataset] = useState<JiFanDatasetFile | null>(null);
  const [loadState, setLoadState] = useState<LoadState>(initialDataset ? "ready" : "idle");
  const [loadError, setLoadError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  // 真实产品词条数据源（传入 sourceEntries 时替代演示 Mock）
  const realDataset = useMemo(
    () =>
      sourceEntries
        ? buildWebAiDatasetFromEntries(sourceEntries, { scopeLabel: sourceLabel })
        : null,
    [sourceEntries, sourceLabel]
  );
  const progressStorageKey = useMemo(
    () =>
      realDataset
        ? `${PROGRESS_STORAGE_KEY}:real:${fingerprintRows(realDataset.rows)}`
        : PROGRESS_STORAGE_KEY,
    [realDataset]
  );

  // 阶段 3 工作台交互状态
  const [mode, setMode] = useState<WebAiBatchMode>("edge_cases_first");
  const [batchSize, setBatchSize] = useState<30 | 50>(30);
  const [selectedBatchId, setSelectedBatchId] = useState<string>("");
  const [responseText, setResponseText] = useState("");
  const [savedBatches, setSavedBatches] = useState<Record<string, WebAiSavedBatchResult>>(() =>
    loadSavedBatches(progressStorageKey)
  );
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [showAllPassedRows, setShowAllPassedRows] = useState(false);
  const lastProgressKeyRef = useRef(progressStorageKey);

  const dataset = realDataset ?? initialDataset ?? fetchedDataset;
  const effectiveLoadState: LoadState = dataset ? "ready" : loadState;

  useEffect(() => {
    if (lastProgressKeyRef.current === progressStorageKey) return;
    lastProgressKeyRef.current = progressStorageKey;
    setSavedBatches(loadSavedBatches(progressStorageKey));
    setSelectedBatchId("");
    setResponseText("");
    setActionFeedback(null);
    setShowAllPassedRows(false);
  }, [progressStorageKey]);

  const loadDatasetFromMock = useCallback(() => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const seq = requestSeqRef.current + 1;
    requestSeqRef.current = seq;
    setLoadState("loading");
    setLoadError(null);

    fetch(MOCK_DATASET_URL, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.json() as Promise<unknown>;
      })
      .then((data) => {
        if (requestSeqRef.current !== seq) return;
        if (!isJiFanDatasetFile(data)) {
          throw new Error("词条数据格式不符合预期");
        }
        setFetchedDataset(data);
        setLoadState("ready");
      })
      .catch((err: unknown) => {
        if (requestSeqRef.current !== seq) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(err instanceof Error ? err.message : "加载词条数据失败");
        setLoadState("error");
      });
  }, []);

  // 按需懒加载：仅在进入「步骤 5：6,542 条工作台」且未传真实词条/initialDataset 时拉取演示词条
  useEffect(() => {
    if (initialDataset || realDataset) {
      return;
    }
    if (activeStage !== "step5" || loadState !== "idle") {
      return;
    }

    loadDatasetFromMock();
  }, [activeStage, initialDataset, loadDatasetFromMock, loadState, realDataset]);

  useEffect(() => {
    return () => {
      requestSeqRef.current += 1;
      abortControllerRef.current?.abort();
    };
  }, []);

  // 确定性去重统计
  const dedupResult = useMemo(() => {
    if (!dataset) return null;
    return deduplicateJiFanRows(dataset.rows);
  }, [dataset]);

  // 批次切片
  const batches = useMemo(() => {
    if (!dedupResult) return [];
    return buildWebAiBatches(dedupResult.tasks, mode, batchSize);
  }, [dedupResult, mode, batchSize]);

  const currentSlice = useMemo(() => {
    if (batches.length === 0) return null;
    return batches.find((item) => item.batchId === selectedBatchId) ?? batches[0];
  }, [batches, selectedBatchId]);

  const matchedGlossary = useMemo(() => {
    if (!currentSlice) return [];
    return matchGlossaryTerms(currentSlice.tasks);
  }, [currentSlice]);

  const batchPrompt = useMemo(() => {
    if (!currentSlice) return "";
    return buildBatchPrompt(currentSlice);
  }, [currentSlice]);

  const validation = useMemo(() => {
    if (!currentSlice || responseText.trim() === "") return null;
    return parseAndValidateWebAiResponse(responseText, currentSlice);
  }, [currentSlice, responseText]);

  const sortedRows = useMemo(() => {
    if (!validation) return [];
    return sortValidationRows(validation.rows);
  }, [validation]);

  const savedBatchCount = Object.keys(savedBatches).length;
  const savedTaskCount = useMemo(
    () =>
      Object.values(savedBatches).reduce(
        (sum, batch) => sum + Object.keys(batch.translationsByTaskKey).length,
        0
      ),
    [savedBatches]
  );

  // 步骤 2 人工拆表成本估算（固定按真实 6,542 行基线测算）
  const manualEstimate = useMemo(() => calculateManualEstimate(manualBatchSize), [manualBatchSize]);

  const hasAnomaliesOrFixes =
    validation !== null &&
    (validation.failedCount > 0 ||
      validation.missingCount > 0 ||
      validation.autoFixedNewlineCount > 0);
  const visibleRows =
    hasAnomaliesOrFixes || showAllPassedRows
      ? sortedRows
      : sortedRows.slice(0, COLLAPSED_PASS_ROW_LIMIT);
  const hiddenPassedCount = sortedRows.length - visibleRows.length;

  function resetBatchWorkspaceState(nextBatchId?: string) {
    if (nextBatchId !== undefined) {
      setSelectedBatchId(nextBatchId);
    }
    setResponseText("");
    setActionFeedback(null);
    setShowAllPassedRows(false);
  }

  function handleModeChange(nextMode: WebAiBatchMode) {
    setMode(nextMode);
    resetBatchWorkspaceState("");
  }

  function handleBatchSizeChange(nextSize: 30 | 50) {
    setBatchSize(nextSize);
    resetBatchWorkspaceState("");
  }

  function handleBatchSelect(nextBatchId: string) {
    resetBatchWorkspaceState(nextBatchId);
  }

  function handleApplyPreset(preset: WebAiDemoPresetId) {
    if (!currentSlice) return;
    setResponseText(buildDemoResponseForSlice(currentSlice, preset));
    setShowAllPassedRows(false);
    const labelMap: Record<WebAiDemoPresetId, string> = {
      doubao_clean: "已填入豆包实测样本（全绿校验通过）",
      yuanbao_double_escape: "已填入元宝实测样本（自动触发 \\\\n 还原修复）",
      broken_truncated: "已填入故障样本（触发截断、丢 %1 与汉字残留拦截）",
    };
    setActionFeedback(labelMap[preset]);
  }

  async function handleCopyPrompt() {
    if (!batchPrompt) return;
    const ok = await copyTextToClipboard(batchPrompt);
    setActionFeedback(ok ? "已复制本批 Prompt" : "复制失败，请手动全选复制");
  }

  async function handleCopyRetryPrompt() {
    if (!validation?.retryPrompt) return;
    const ok = await copyTextToClipboard(validation.retryPrompt);
    setActionFeedback(
      ok
        ? `已复制补漏包 Prompt（${validation.retryTaskCount} 条待重翻）`
        : "复制失败，请手动复制补漏包"
    );
  }

  function handleSaveProgress() {
    if (!currentSlice || !validation || validation.passedCount === 0) return;
    const translationsByTaskKey: Record<string, { en: string; ru: string; es: string }> = {};
    for (const row of validation.rows) {
      if (row.status !== "passed" || !row.parsed) continue;
      translationsByTaskKey[row.task.taskKey] = {
        en: row.parsed.en || row.task.existingEn,
        ru: row.parsed.ru,
        es: row.parsed.es,
      };
    }
    const record: WebAiSavedBatchResult = {
      batchId: currentSlice.batchId,
      kind: currentSlice.kind,
      savedAt: new Date().toISOString(),
      passedCount: validation.passedCount,
      totalCount: validation.expectedCount,
      autoFixedNewlineCount: validation.autoFixedNewlineCount,
      translationsByTaskKey,
    };
    const next = { ...savedBatches, [currentSlice.batchId]: record };
    setSavedBatches(next);
    persistSavedBatches(progressStorageKey, next);
    setActionFeedback(
      `已保存 ${currentSlice.batchId} 进度（${record.passedCount}/${record.totalCount} 条通过）`
    );
  }

  function handleExportCsv() {
    if (!dataset || savedBatchCount === 0) return;
    const { csv, filledRowCount, totalRows } = fanOutExportCsv(dataset.rows, savedBatches);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = EXPORT_CSV_FILENAME;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setActionFeedback(
      `已导出 ${EXPORT_CSV_FILENAME}（扇出回填 ${formatNumber(filledRowCount)} / ${formatNumber(totalRows)} 行）`
    );
  }

  return (
    <div className="space-y-4 text-xs text-slate-800">
      {/* 顶部五步递进切换栏 */}
      <div
        role="tablist"
        aria-label="网页 AI 批量协作五步选型与验证演示"
        className="grid grid-cols-2 sm:grid-cols-5 gap-2"
      >
        {DEMO_STEPS.map((tab, index) => {
          const active = activeStage === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveStage(tab.id)}
              className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                active
                  ? "border-blue-600 bg-blue-50 text-blue-900 shadow-xs"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold shrink-0 ${
                      active ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {tab.stepNum}
                  </span>
                  <span className="font-semibold truncate">{tab.shortTitle}</span>
                </div>
                <div className="mt-0.5 text-[10px] opacity-80 truncate">{tab.subtitle}</div>
              </div>
              {index < DEMO_STEPS.length - 1 && (
                <ArrowRight className="h-3 w-3 shrink-0 opacity-40 hidden lg:block" />
              )}
            </button>
          );
        })}
      </div>

      {/* 步骤 1：选型总览 */}
      {activeStage === "step1" && <WebAiOverviewStep onJumpStep={setActiveStage} />}

      {/* 步骤 2：网页 AI 极限（整表直投翻车 + 纯人工拆表） */}
      {activeStage === "step2" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">原始全量规模</div>
              <div className="mt-1 text-lg font-bold text-slate-900">6,542 行</div>
              <div className="mt-0.5 text-[11px] text-slate-600">
                有效源文 6,538 行（4 行空词条跳过）
              </div>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50 p-3">
              <div className="text-[11px] text-red-700">三语全量输出体量</div>
              <div className="mt-1 text-lg font-bold text-red-800">约 47 万字符</div>
              <div className="mt-0.5 text-[11px] text-red-700">
                含 626 占位符 · 52 换行 · 3 管道符 · 3 双引号
              </div>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="text-[11px] text-amber-800">免费网页 AI 单轮天花板</div>
              <div className="mt-1 text-lg font-bold text-amber-900">约 8K Tokens</div>
              <div className="mt-0.5 text-[11px] text-amber-800">可靠输出上限仅约 100~150 行</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => {
                setShowAiFailureSim((prev) => !prev);
                if (showAiFailureSim) setShowFailureReasons(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                showAiFailureSim
                  ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  : "bg-red-600 text-white hover:bg-red-700"
              }`}
            >
              {showAiFailureSim ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  重置模拟现场
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3.5 w-3.5" />
                  模拟直接甩整表给网页 AI
                </>
              )}
            </button>
            {showAiFailureSim && (
              <button
                type="button"
                onClick={() => setShowFailureReasons((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 cursor-pointer"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                {showFailureReasons ? "收起原因拆解" : "查看原因拆解"}
              </button>
            )}
            <span className="ml-auto text-[11px] text-slate-500">
              演示把整张 6,542 行 Excel 直接丢进网页对话后的典型崩溃模式
            </span>
          </div>

          {showAiFailureSim ? (
            <div className="space-y-3 rounded-lg border border-red-200 bg-slate-900 p-4 text-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-2">
                <div className="font-semibold text-red-300 flex items-center gap-1.5">
                  <XCircle className="h-4 w-4" />
                  网页 AI 模拟回复（Markdown 表格 · 翻车现场）
                </div>
                <span className="rounded bg-red-500/20 border border-red-400/40 px-2 py-0.5 text-[10px] text-red-200">
                  4 类高频故障并发
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[11px] font-mono">
                  <thead>
                    <tr className="border-b border-slate-700 text-slate-400 text-left">
                      <th className="py-1.5 pr-3 whitespace-nowrap">行号</th>
                      <th className="py-1.5 pr-3">中文原文</th>
                      <th className="py-1.5 pr-3">EN</th>
                      <th className="py-1.5 pr-3">RU</th>
                      <th className="py-1.5">ES / 故障诊断</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    <tr className="bg-red-950/50 text-red-200">
                      <td className="py-2 pr-3 whitespace-nowrap font-semibold">第 14 行</td>
                      <td className="py-2 pr-3">告警项：%1</td>
                      <td className="py-2 pr-3">Alarm item: (空)</td>
                      <td className="py-2 pr-3">Элемент тревоги</td>
                      <td className="py-2 text-red-300 font-semibold">
                        告警：%1 占位符丢失（被吃掉或改成中文“参数一”）
                      </td>
                    </tr>
                    <tr className="bg-amber-950/50 text-amber-100">
                      <td className="py-2 pr-3 whitespace-nowrap font-semibold">第 47 行</td>
                      <td className="py-2 pr-3">
                        {"| 2、查看当前系统时间: date -u || date 或 timedatectl |"}
                      </td>
                      <td className="py-2 pr-3">date -u</td>
                      <td className="py-2 pr-3">date 或 timedatectl</td>
                      <td className="py-2 text-amber-300 font-semibold">
                        {"管道符 || 炸裂 Markdown 表格列数（4 列裂成 6 列）"}
                      </td>
                    </tr>
                    <tr className="bg-red-950/60 text-red-200">
                      <td className="py-2 pr-3 whitespace-nowrap font-semibold">第 92 行</td>
                      <td className="py-2 pr-3">运行库中显示顺序</td>
                      <td className="py-2 pr-3">Load parameters ok</td>
                      <td className="py-2 pr-3">Сохранить шаблон</td>
                      <td className="py-2 text-red-300 font-semibold">
                        行错位标红：自第 92 行起译文与原文静默串行
                      </td>
                    </tr>
                    <tr className="bg-slate-800/80 text-slate-300">
                      <td className="py-2 pr-3 whitespace-nowrap font-semibold">第 138 行</td>
                      <td className="py-2 pr-3" colSpan={4}>
                        <span className="text-red-300 font-semibold">
                          ...（篇幅受限，以下省略 6,404 行）
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {showFailureReasons && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-700">
                  {FAILURE_ROOT_CAUSES.map((item) => (
                    <div
                      key={item.title}
                      className="rounded-md border border-slate-700 bg-slate-800/70 p-2.5"
                    >
                      <div className="font-semibold text-blue-300">{item.title}</div>
                      <p className="mt-1 text-[11px] text-slate-300 leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-slate-600">
              点击上方「模拟直接甩整表给网页 AI」，查看 6,542 行直接投喂时的典型翻车现场。
            </div>
          )}
          {/* 2B：纯人工拆表喂网页 AI 成本账 */}
          <div className="border-t border-slate-200 pt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div>
                <div className="font-semibold text-slate-900">选择单批人工拆分行数</div>
                <div className="text-[11px] text-slate-500">
                  按真实业务基线 {formatNumber(BASELINE_TOTAL_ROWS)} 行测算纯手工拆表与搬运成本
                </div>
              </div>
              <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden">
                {([50, 100, 150] as const).map((size) => {
                  const selected = manualBatchSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setManualBatchSize(size)}
                      className={`px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                        selected ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {size} 行/份
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="text-[11px] text-slate-500">需拆分 Excel 份数</div>
                <div className="mt-1 text-lg font-bold text-slate-900">
                  {manualEstimate.chunkCount} 份
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600">
                  {formatNumber(BASELINE_TOTAL_ROWS)} ÷ {manualBatchSize} 向上取整
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="text-[11px] text-slate-500">来回复制粘贴次数</div>
                <div className="mt-1 text-lg font-bold text-slate-900">
                  {manualEstimate.copyPasteOps} 次
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600">
                  每份至少发送 1 次 + 回贴 1 次
                </div>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                <div className="text-[11px] text-amber-800">纯机械搬运工时估算</div>
                <div className="mt-1 text-lg font-bold text-amber-900">
                  {manualEstimate.minHours}～{manualEstimate.maxHours} 小时
                </div>
                <div className="mt-0.5 text-[11px] text-amber-800">
                  不含返工、术语复核与占位符排雷时间
                </div>
              </div>
            </div>

            <div
              className={`rounded-lg border px-3 py-2 text-[11px] font-medium ${manualEstimate.riskTone}`}
            >
              当前分批策略评估（{manualBatchSize} 行/份）：{manualEstimate.riskLabel}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2">
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                无自动校验时的隐蔽风险清单
              </div>
              <ul className="space-y-1.5 text-[11px] text-slate-700 leading-relaxed list-disc pl-4">
                {MANUAL_RISK_LIST.map((risk) => (
                  <li key={risk}>{risk}</li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span className="text-[11px] text-slate-600">
                既然免费网页 AI 的「整表直投」与「手工拆表」都走不通，接下来看付费桌面端 AI
                与两条活路对比。
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveStage("step3")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  去步骤 3：付费桌面端 AI
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStage("step4")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                >
                  去步骤 4：两条活路天平
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 步骤 3：付费桌面端 AI */}
      {activeStage === "step3" && <WebAiDesktopPaidStep onJumpStep={setActiveStage} />}

      {/* 步骤 4：两条活路天平 */}
      {activeStage === "step4" && <WebAiTradeoffStep onJumpStep={setActiveStage} />}

      {/* 步骤 5：6,542 条真实工作台 */}
      {activeStage === "step5" && (
        <div className="space-y-3">
          {effectiveLoadState === "loading" && !dataset && (
            <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 py-12 text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              正在加载全量 6,542 条真实词条数据...
            </div>
          )}

          {effectiveLoadState === "error" && !dataset && (
            <div className="flex flex-col items-center justify-center gap-2.5 rounded-lg border border-red-200 bg-red-50 py-10 text-red-700">
              <div className="font-medium">词条数据加载失败：{loadError ?? "未知错误"}</div>
              <button
                type="button"
                onClick={loadDatasetFromMock}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重试加载
              </button>
            </div>
          )}

          {dataset && dedupResult && !currentSlice && (
            <div
              role="status"
              className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-slate-600"
            >
              {dedupResult.stats.validSourceCount === 0
                ? `当前词条范围内没有可预翻译的有效词条（共 ${formatNumber(dataset.rows.length)} 条，空词条 ${formatNumber(dedupResult.stats.skippedEmptyCount)} 条）。`
                : "当前模式下没有可预翻译的批次，请切换模式或批大小。"}
            </div>
          )}

          {dataset && dedupResult && currentSlice && (
            <>
              <div
                className={`rounded-lg border px-3 py-2 text-[11px] ${
                  realDataset
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                <strong>数据源：</strong>
                {realDataset
                  ? `当前真实词条范围${sourceLabel ? `（${sourceLabel}）` : ""}`
                  : `演示数据集 ${dataset.sourceFile}`}
                {" · "}
                {formatNumber(dataset.rows.length)} 条原始词条
              </div>

              <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-[11px] text-blue-950">
                <strong>架构预留：</strong>
                当前由免费网页 AI 承接推理，未来高频可无缝切换为 API 适配器，底层去重/校验代码 0
                返工。
              </div>

              {/* 去重漏斗 + 3 家无登录实测平台徽章 */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
                <div className="xl:col-span-7 rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">确定性去重漏斗</span>
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                      省 {formatNumber(dedupResult.stats.deduplicatedSavedCount)} 条 /{" "}
                      {dedupResult.stats.dedupSavedRate.toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="rounded border border-slate-200 bg-white px-2 py-1 font-medium">
                      {formatNumber(dedupResult.stats.totalRows)} 原始行
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <span className="rounded border border-slate-200 bg-white px-2 py-1 font-medium">
                      {formatNumber(dedupResult.stats.validSourceCount)} 有效
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <span className="rounded border border-blue-200 bg-blue-50 px-2 py-1 font-semibold text-blue-800">
                      {formatNumber(dedupResult.stats.uniqueTaskCount)} 唯一任务
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-600">
                    <span className="rounded bg-white border border-slate-200 px-2 py-0.5">
                      三语补齐：
                      <strong className="text-slate-900">
                        {formatNumber(dedupResult.stats.trilingualCount)}
                      </strong>{" "}
                      任务（覆盖 {formatNumber(dedupResult.stats.trilingualRowCoverage)} 行）
                    </span>
                    <span className="rounded bg-white border border-slate-200 px-2 py-0.5">
                      俄西双语：
                      <strong className="text-slate-900">
                        {formatNumber(dedupResult.stats.bilingualCount)}
                      </strong>{" "}
                      任务（覆盖 {formatNumber(dedupResult.stats.bilingualRowCoverage)} 行）
                    </span>
                  </div>
                </div>

                <div className="xl:col-span-5 rounded-lg border border-slate-200 bg-white p-3 space-y-1.5">
                  <div className="font-semibold text-slate-900">无登录网页 AI 实测跑分</div>
                  <div className="space-y-1">
                    {PLATFORM_BADGES.map((platform) => (
                      <div
                        key={platform.name}
                        className={`rounded border px-2.5 py-1.5 text-[11px] ${platform.tone}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                          <span className="font-semibold">{platform.name}</span>
                          <span className="shrink-0 font-semibold">{platform.status}</span>
                        </div>
                        <div className="mt-0.5 leading-relaxed opacity-90 break-words">
                          {platform.detail}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 控制条：模式、批大小、批次选择 */}
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden">
                  {(
                    [
                      { id: "edge_cases_first", label: "高危边界优先" },
                      {
                        id: "all_trilingual",
                        label: `仅三语补齐 (${formatNumber(dedupResult.stats.trilingualCount)})`,
                      },
                      {
                        id: "ru_es_only",
                        label: `仅俄西双语 (${formatNumber(dedupResult.stats.bilingualCount)})`,
                      },
                    ] as const
                  ).map((item) => {
                    const active = mode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleModeChange(item.id)}
                        className={`px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                          active ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white p-0.5">
                  <span className="px-1.5 text-[11px] text-slate-500">批大小</span>
                  {([30, 50] as const).map((size) => (
                    <button
                      key={size}
                      type="button"
                      aria-pressed={batchSize === size}
                      onClick={() => handleBatchSizeChange(size)}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                        batchSize === size
                          ? "bg-slate-800 text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="选择批次"
                  value={currentSlice.batchId}
                  onChange={(e) => handleBatchSelect(e.target.value)}
                  className="flex-1 min-w-[220px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] text-slate-800"
                >
                  {batches.map((slice) => (
                    <option key={slice.batchId} value={slice.batchId}>
                      {formatSliceOptionLabel(slice, Boolean(savedBatches[slice.batchId]))}
                    </option>
                  ))}
                </select>
              </div>

              {/* 左右双栏工作区 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {/* 左栏：本批 Prompt 打包 */}
                <div className="rounded-lg border border-slate-200 bg-white p-3 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900">
                      左栏：打包 Prompt（{currentSlice.batchId}）
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span
                        className={`rounded-full border px-2 py-0.5 font-medium ${
                          currentSlice.kind === "trilingual"
                            ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                            : "border-sky-200 bg-sky-50 text-sky-700"
                        }`}
                      >
                        {currentSlice.kind === "trilingual" ? "三语模式" : "俄西双语"}
                      </span>
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600">
                        覆盖 {currentSlice.sourceRowCoverage} 行
                      </span>
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-700">
                        高危 {currentSlice.highRiskCount}
                      </span>
                    </div>
                  </div>

                  {matchedGlossary.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[11px] text-slate-500">命中术语：</span>
                      {matchedGlossary.map((term) => (
                        <span
                          key={term.zh}
                          className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-800"
                        >
                          {term.zh} → {term.en}
                        </span>
                      ))}
                    </div>
                  )}

                  <textarea
                    readOnly
                    aria-label="本批 Prompt 预览"
                    value={batchPrompt}
                    className="h-52 w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] text-slate-700 leading-relaxed resize-y"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      紧凑数组 JSONL · 免疫管道符/引号/换行
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyPrompt()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                    >
                      <ClipboardCopy className="h-3.5 w-3.5" />
                      一键复制本批 Prompt
                    </button>
                  </div>
                </div>

                {/* 右栏：AI 返回粘贴 + 防断网一键预设 */}
                <div className="rounded-lg border border-slate-200 bg-white p-3 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900">右栏：粘贴网页 AI 返回结果</div>
                    {responseText && (
                      <button
                        type="button"
                        onClick={() => {
                          setResponseText("");
                          setActionFeedback(null);
                        }}
                        className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        清空
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleApplyPreset("doubao_clean")}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      填入豆包实测样本（全绿）
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyPreset("yuanbao_double_escape")}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-300 bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-800 hover:bg-blue-100 cursor-pointer"
                    >
                      <Wrench className="h-3 w-3" />
                      {"填入元宝实测样本（触发 \\\\n 自动修复）"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyPreset("broken_truncated")}
                      className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-800 hover:bg-red-100 cursor-pointer"
                    >
                      <AlertTriangle className="h-3 w-3" />
                      填入故障样本（截断+丢 %1+汉字残留）
                    </button>
                  </div>

                  <textarea
                    aria-label="AI 返回内容"
                    value={responseText}
                    onChange={(e) => {
                      setResponseText(e.target.value);
                      setActionFeedback(null);
                    }}
                    placeholder={
                      "在此粘贴网页 AI 返回的 ```jsonl ... ``` 代码块，或点击上方预设按钮即时演示..."
                    }
                    className="h-52 w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-[11px] text-slate-800 leading-relaxed resize-y focus:border-blue-500 focus:outline-none"
                  />

                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>实时触发 5 项硬校验 + 术语软提示 + 补漏包生成</span>
                    {actionFeedback && (
                      <span className="inline-flex items-center gap-1 font-medium text-blue-700">
                        <Check className="h-3 w-3" />
                        {actionFeedback}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 底部实时确定性校验结果区 */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-semibold text-slate-900 mr-1">实时校验门禁</span>
                    {validation ? (
                      <>
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                          通过 {validation.passedCount}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-semibold ${
                            validation.failedCount > 0
                              ? "border-red-200 bg-red-50 text-red-700"
                              : "border-slate-200 bg-white text-slate-500"
                          }`}
                        >
                          失败 {validation.failedCount}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-semibold ${
                            validation.missingCount > 0
                              ? "border-amber-200 bg-amber-50 text-amber-800"
                              : "border-slate-200 bg-white text-slate-500"
                          }`}
                        >
                          缺失 {validation.missingCount}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-semibold ${
                            validation.autoFixedNewlineCount > 0
                              ? "border-blue-200 bg-blue-50 text-blue-800"
                              : "border-slate-200 bg-white text-slate-500"
                          }`}
                        >
                          {"元宝 \\\\n 自动修复 "}
                          {validation.autoFixedNewlineCount} 处
                        </span>
                        {validation.parseErrorLines.length > 0 && (
                          <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 font-semibold text-red-700">
                            语法错误 {validation.parseErrorLines.length} 行
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-500">等待粘贴 AI 返回结果或点击上方预设样本</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!validation?.retryPrompt}
                      onClick={() => void handleCopyRetryPrompt()}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ClipboardCopy className="h-3 w-3" />
                      复制补漏包 Prompt
                    </button>
                    <button
                      type="button"
                      disabled={!validation || validation.passedCount === 0}
                      onClick={handleSaveProgress}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Save className="h-3 w-3" />
                      保存本批进度
                    </button>
                    <button
                      type="button"
                      disabled={savedBatchCount === 0}
                      onClick={handleExportCsv}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      导出已通过扇出 CSV
                      {savedBatchCount > 0 && ` (${savedTaskCount})`}
                    </button>
                  </div>
                </div>

                {validation && validation.autoFixedNewlineCount > 0 && (
                  <div className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] text-blue-900">
                    已自动修复元宝 {"\\\\n"} 双转义 {validation.autoFixedNewlineCount} 处（序号：
                    {validation.autoFixedIndices.join("、")}），还原后已参与全部硬校验。
                  </div>
                )}

                {validation?.isAllPassed && (
                  <div className="flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    本批 {validation.passedCount}/{validation.expectedCount} 条全部通过 5
                    项硬校验，可立即「保存本批进度」。
                  </div>
                )}

                {validation && validation.parseErrorLines.length > 0 && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-800">
                    语法解析拦截：
                    {validation.parseErrorLines
                      .map((e) => `第 ${e.lineNumber} 行（${e.error}）`)
                      .join("；")}
                  </div>
                )}

                {validation && sortedRows.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                      <table className="w-full border-collapse text-[11px]">
                        <thead className="sticky top-0 bg-slate-100 text-slate-600 text-left border-b border-slate-200">
                          <tr>
                            <th className="py-1.5 px-2 whitespace-nowrap">序号</th>
                            <th className="py-1.5 px-2 whitespace-nowrap">状态</th>
                            <th className="py-1.5 px-2">原文 / 译文摘要</th>
                            <th className="py-1.5 px-2">校验明细与软提示</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {visibleRows.map((row) => {
                            const statusStyle =
                              row.status === "passed"
                                ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                                : row.status === "missing"
                                  ? "text-amber-800 bg-amber-50 border-amber-200"
                                  : "text-red-700 bg-red-50 border-red-200";
                            const statusLabel =
                              row.status === "passed"
                                ? "通过"
                                : row.status === "missing"
                                  ? "缺失"
                                  : "失败";
                            return (
                              <tr
                                key={`${row.index}-${row.task.taskKey}`}
                                className={
                                  row.status === "failed"
                                    ? "bg-red-50/40"
                                    : row.status === "missing"
                                      ? "bg-amber-50/40"
                                      : row.parsed?.autoFixedNewline
                                        ? "bg-blue-50/30"
                                        : ""
                                }
                              >
                                <td className="py-1.5 px-2 font-mono text-slate-700 align-top">
                                  #{row.index}
                                </td>
                                <td className="py-1.5 px-2 align-top whitespace-nowrap">
                                  <span
                                    className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${statusStyle}`}
                                  >
                                    {statusLabel}
                                  </span>
                                  {row.parsed?.autoFixedNewline && (
                                    <span className="ml-1 inline-block rounded border border-blue-200 bg-blue-50 px-1 py-0.5 text-[10px] font-medium text-blue-700">
                                      {"已修 \\\\n"}
                                    </span>
                                  )}
                                </td>
                                <td className="py-1.5 px-2 align-top max-w-xs">
                                  <div className="font-medium text-slate-900 whitespace-pre-wrap break-words">
                                    {row.task.entry}
                                  </div>
                                  {row.parsed && (
                                    <div className="mt-0.5 text-[10px] text-slate-500 whitespace-pre-wrap break-words">
                                      EN: {row.parsed.en || row.task.existingEn || "—"} | RU:{" "}
                                      {row.parsed.ru || "—"} | ES: {row.parsed.es || "—"}
                                    </div>
                                  )}
                                </td>
                                <td className="py-1.5 px-2 align-top space-y-0.5">
                                  {row.issues.map((issue) => (
                                    <div
                                      key={`${issue.code}:${issue.message}`}
                                      className="text-red-700 font-medium"
                                    >
                                      {issue.message}
                                    </div>
                                  ))}
                                  {row.glossaryWarnings.map((warning) => (
                                    <div key={warning} className="text-amber-700">
                                      术语提示：{warning}
                                    </div>
                                  ))}
                                  {row.issues.length === 0 && row.glossaryWarnings.length === 0 && (
                                    <span className="text-slate-400">硬校验全通过</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {!hasAnomaliesOrFixes && hiddenPassedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAllPassedRows(true)}
                        className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                      >
                        展开全部 {sortedRows.length} 行（其余 {hiddenPassedCount} 行均已通过）
                      </button>
                    )}
                    {!hasAnomaliesOrFixes &&
                      showAllPassedRows &&
                      sortedRows.length > COLLAPSED_PASS_ROW_LIMIT && (
                        <button
                          type="button"
                          onClick={() => setShowAllPassedRows(false)}
                          className="text-[11px] font-medium text-slate-600 hover:underline cursor-pointer"
                        >
                          收起至前 {COLLAPSED_PASS_ROW_LIMIT} 行
                        </button>
                      )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
