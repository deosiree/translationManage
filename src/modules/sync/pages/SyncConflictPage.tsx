import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, ChevronDown, ChevronRight, Redo2, Undo2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuthStore } from "@/modules/auth";
import { useBreadcrumbStore } from "@/shared/layout/breadcrumbStore";
import { getSyncPort } from "../adapters";
import { ConflictTerminalPanel } from "../components/ConflictTerminalPanel";
import { PullPreviewDialog } from "../components/PullPreviewDialog";
import { SplitResizer } from "../components/SplitResizer";
import type { EntryFilterCriteria } from "../domain/conflictEngine";
import {
  canCompleteConflictFile,
  canSyncConflictSession,
  filterConflictEntries,
  hasMappingErrorsInSession,
  isBlockResolved,
} from "../domain/conflictEngine";
import { evaluateSyncPermissions } from "../domain/permissions";
import type {
  ConflictBlockDecision,
  ConflictEntryDiffRow,
  ConflictRepairStrategy,
  EntryDiffKind,
  EntryLangCode,
  EntryMatchMode,
  PullSyncMode,
} from "../domain/types";

const ALL_LANGS: readonly EntryLangCode[] = ["en-US", "ru-RU", "es-ES", "fr-FR", "zh-CN"];
const LANGUAGE_LABELS: Record<EntryLangCode, string> = {
  "en-US": "英文",
  "ru-RU": "俄文",
  "es-ES": "西文",
  "fr-FR": "法文",
  "zh-CN": "中文",
};

type ConflictFileTarget = {
  path: string;
  moduleName: string;
  physicalPaths?: readonly string[];
};

function isGroupedLanguageModule(file: ConflictFileTarget): boolean {
  return (file.physicalPaths?.length ?? 0) > 1;
}

function getConflictTargetTitle(file: ConflictFileTarget): string {
  const physicalPaths = file.physicalPaths ?? [];
  return physicalPaths.length > 1
    ? `逻辑模块 ${file.moduleName.replace(/\.ts$/, "")}\n包含物理文件：\n${physicalPaths.join("\n")}`
    : file.path;
}

function ConflictFileTargetLabel({ file }: { file: ConflictFileTarget }) {
  const isGrouped = isGroupedLanguageModule(file);
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1.5">
      <span className="min-w-0 truncate font-mono text-[11px]" title={getConflictTargetTitle(file)}>
        {isGrouped ? file.moduleName.replace(/\.ts$/, "") : file.path}
      </span>
      {isGrouped && (
        <span className="shrink-0 rounded bg-indigo-50 px-1 py-0.5 text-[9px] text-indigo-700">
          {file.physicalPaths?.length} 个语种
        </span>
      )}
    </span>
  );
}

const REPAIR_STRATEGY_COPY: Record<ConflictRepairStrategy, { title: string; description: string }> =
  {
    discard: {
      title: "放弃本地修改",
      description: "中止当前冲突合并并丢弃工作区未提交修改，恢复到分支最新态。",
    },
    all_current: {
      title: "全部接受当前（本地）",
      description: "将所有无映射错误的冲突文件整体替换为本地版本并标记完成。",
    },
    all_incoming: {
      title: "全部接受传入（远端）",
      description: "将所有无映射错误的冲突文件整体替换为远端版本并标记完成。",
    },
    retry_merge: {
      title: "重新执行冲突合并",
      description: "清除当前冲突决定并重新生成全部冲突块与词条差异。",
    },
  };

export function SyncConflictPage() {
  const { taskId } = useParams({ strict: false }) as { taskId: string };
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const setSubLabel = useBreadcrumbStore((s) => s.setSubLabel);

  const [viewMode, setViewMode] = useState<"entry" | "code">("entry");
  // These controls form a draft. The table changes only after the user applies the filters.
  const [keyword, setKeyword] = useState("");
  const [translationKeyword, setTranslationKeyword] = useState("");
  const [matchMode, setMatchMode] = useState<EntryMatchMode>("fuzzy");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [diffKind, setDiffKind] = useState<"all" | EntryDiffKind>("all");
  const [selectedLangs, setSelectedLangs] = useState<EntryLangCode[]>([]);
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);
  const [translateStatus, setTranslateStatus] = useState<
    "all" | ConflictEntryDiffRow["translateStatus"]
  >("all");
  const [filterApplied, setFilterApplied] = useState<EntryFilterCriteria>({
    keyword: "",
    translationKeyword: "",
    matchMode: "fuzzy",
    caseSensitive: false,
    useRegex: false,
    diffKind: "all",
    languages: [],
    translateStatus: "all",
  });
  const [filterControlsVisible, setFilterControlsVisible] = useState(true);
  const [visibleFilterConditions, setVisibleFilterConditions] = useState({
    language: true,
    status: true,
    translation: true,
  });
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [activeBlockCursor, setActiveBlockCursor] = useState(0);
  const [repairExpanded, setRepairExpanded] = useState(false);
  const [pendingStrategy, setPendingStrategy] = useState<ConflictRepairStrategy | null>(null);
  const [pendingFileAction, setPendingFileAction] = useState<
    | { kind: "accept_all"; side: "incoming" | "current"; fileId: string }
    | { kind: "reset"; fileId: string }
    | null
  >(null);
  const [abortConfirmOpen, setAbortConfirmOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(300);
  const [sidebarMergeHeight, setSidebarMergeHeight] = useState(300);
  const [sidebarCommitHeight, setSidebarCommitHeight] = useState(145);
  const [sidebarMappingHeight, setSidebarMappingHeight] = useState(120);
  const [sidebarAutoHeight, setSidebarAutoHeight] = useState(190);
  const [sidebarKeyword, setSidebarKeyword] = useState("");
  const [collapsedSidebarSections, setCollapsedSidebarSections] = useState({
    mapping: false,
    merge: false,
    automatic: false,
  });
  const [codeSplitPct, setCodeSplitPct] = useState(50);
  const [codeKeyword, setCodeKeyword] = useState("");
  const [codeSearchIndex, setCodeSearchIndex] = useState(0);
  const [terminalHeightPx, setTerminalHeightPx] = useState(236);
  const [terminalCollapsed, setTerminalCollapsed] = useState(false);
  const languageFilterRef = useRef<HTMLDivElement>(null);
  const codeBlockRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const workspaceQuery = useQuery({
    queryKey: ["sync", "workspace"],
    queryFn: () => getSyncPort().getWorkspaceSnapshot(),
  });

  const sessionQuery = useQuery({
    queryKey: ["sync", "conflict", taskId],
    enabled: Boolean(taskId),
    queryFn: () => getSyncPort().getConflictSession(taskId),
  });

  const previewQuery = useQuery({
    queryKey: ["sync", "pull-preview", taskId],
    enabled: previewOpen && Boolean(taskId),
    queryFn: () => getSyncPort().getPullPreview(taskId),
  });

  const session = sessionQuery.data ?? null;
  const bindings = workspaceQuery.data?.bindings ?? [];
  const binding = bindings.find((b) => b.id === session?.bindingId) ?? null;
  const conflictTask = workspaceQuery.data?.tasks.find((task) => task.id === taskId) ?? null;
  const isActiveConflict = conflictTask?.status === "conflict";
  const isPendingPullPreview =
    conflictTask?.status === "preview_pending" && conflictTask.operation === "pull";
  const permissions = evaluateSyncPermissions(user, binding);

  useEffect(() => {
    if (isPendingPullPreview) {
      setPreviewOpen(true);
    }
  }, [isPendingPullPreview]);

  useEffect(() => {
    if (binding) {
      setSubLabel(`合并冲突（${binding.productName} · ${binding.branch}）`);
    } else {
      setSubLabel("合并冲突");
    }
    return () => {
      setSubLabel(null);
    };
  }, [binding, setSubLabel]);

  useEffect(() => {
    if (!languageMenuOpen) return;

    function closeOnOutsidePointer(event: PointerEvent) {
      if (!languageFilterRef.current?.contains(event.target as Node)) {
        setLanguageMenuOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setLanguageMenuOpen(false);
        languageFilterRef.current
          ?.querySelector<HTMLButtonElement>("[aria-expanded='true']")
          ?.focus();
      }
    }

    function closeOnOutsideFocus(event: FocusEvent) {
      if (!languageFilterRef.current?.contains(event.target as Node)) {
        setLanguageMenuOpen(false);
      }
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("focusin", closeOnOutsideFocus);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("focusin", closeOnOutsideFocus);
    };
  }, [languageMenuOpen]);

  const activeFile = useMemo(
    () => session?.files.find((f) => f.id === session.activeFileId) ?? session?.files[0] ?? null,
    [session]
  );

  const filteredResult = useMemo(() => {
    if (!activeFile) return { rows: [] as ConflictEntryDiffRow[] };
    return filterConflictEntries(activeFile.entries, filterApplied);
  }, [activeFile, filterApplied]);

  const draftFilterResult = useMemo(() => {
    if (!activeFile) return { rows: [] as ConflictEntryDiffRow[] };
    return filterConflictEntries(activeFile.entries, {
      keyword,
      translationKeyword,
      matchMode,
      caseSensitive,
      useRegex,
      diffKind,
      languages: selectedLangs,
      translateStatus,
    });
  }, [
    activeFile,
    keyword,
    translationKeyword,
    matchMode,
    caseSensitive,
    useRegex,
    diffKind,
    selectedLangs,
    translateStatus,
  ]);

  const visibleCodeBlocks = useMemo(() => {
    if (!activeFile) return [];
    const query = codeKeyword.trim().toLowerCase();
    if (!query) return activeFile.blocks;
    return activeFile.blocks.filter((block) =>
      [block.indexLabel, block.baseText, block.incomingText, block.currentText, block.resultText]
        .join("\n")
        .toLowerCase()
        .includes(query)
    );
  }, [activeFile, codeKeyword]);

  async function refreshAll() {
    await queryClient.invalidateQueries({ queryKey: ["sync"] });
  }

  if (sessionQuery.isLoading || workspaceQuery.isLoading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
        正在加载冲突工作台...
      </div>
    );
  }

  if (!session || !activeFile) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 text-xs">
        <div className="font-semibold text-slate-800">未找到对应冲突会话或该冲突已处理完成</div>
        <Link
          to="/sync"
          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-white hover:bg-blue-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>返回同步管理</span>
        </Link>
      </div>
    );
  }

  if (!isActiveConflict && !isPendingPullPreview) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 text-xs">
        <div className="font-semibold text-slate-800">
          该冲突任务已结束，不能继续修改或撤销合并结果。
        </div>
        <Link
          to="/sync"
          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-white hover:bg-blue-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>返回同步管理</span>
        </Link>
      </div>
    );
  }

  const mappingErrorFiles = session.files.filter((f) => f.mappingErrors.length > 0);
  const mergeChangeFiles = session.files.filter(
    (f) => f.mappingErrors.length === 0 && !f.noConflictAutoMerged
  );
  const autoChangedFiles = session.files.filter((f) => Boolean(f.noConflictAutoMerged));

  const filterSidebarFiles = (files: typeof session.files) => {
    const query = sidebarKeyword.trim().toLowerCase();
    if (!query) return files;
    return files.filter((file) =>
      [file.path, file.moduleName, ...(file.physicalPaths ?? [])]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  };
  const visibleMappingErrorFiles = filterSidebarFiles(mappingErrorFiles);
  const visibleMergeChangeFiles = filterSidebarFiles(mergeChangeFiles);
  const visibleAutoChangedFiles = filterSidebarFiles(autoChangedFiles);

  const sessionBlockedByMapping = hasMappingErrorsInSession(session);
  const fileBlockedByMapping = activeFile.mappingErrors.length > 0;
  const fileCanComplete =
    permissions.canConflict &&
    isActiveConflict &&
    !sessionBlockedByMapping &&
    !activeFile.completed &&
    !activeFile.noConflictAutoMerged &&
    canCompleteConflictFile(activeFile);
  const sessionCanSync =
    permissions.canConflict && isActiveConflict && canSyncConflictSession(session);

  const unresolvedBlocks = activeFile.blocks.filter((b) => !isBlockResolved(b.decision));
  const highlightedBlockId =
    unresolvedBlocks.length > 0
      ? unresolvedBlocks[activeBlockCursor % unresolvedBlocks.length]?.id
      : undefined;

  const visibleRowIds = filteredResult.rows.map((r) => r.id);
  const selectedVisibleIds = selectedRowIds.filter((id) => visibleRowIds.includes(id));

  function toggleLang(lang: EntryLangCode) {
    setSelectedLangs((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
    );
  }

  function applyEntryFilters() {
    if (draftFilterResult.regexError) return;
    setFilterApplied({
      keyword,
      translationKeyword,
      matchMode,
      caseSensitive,
      useRegex,
      diffKind,
      languages: [...selectedLangs],
      translateStatus,
    });
    setSelectedRowIds([]);
  }

  function resetEntryFilters() {
    setKeyword("");
    setTranslationKeyword("");
    setMatchMode("fuzzy");
    setCaseSensitive(false);
    setUseRegex(false);
    setDiffKind("all");
    setSelectedLangs([]);
    setTranslateStatus("all");
    setFilterApplied({
      keyword: "",
      translationKeyword: "",
      matchMode: "fuzzy",
      caseSensitive: false,
      useRegex: false,
      diffKind: "all",
      languages: [],
      translateStatus: "all",
    });
    setSelectedRowIds([]);
  }

  function toggleVisibleFilterCondition(
    condition: keyof typeof visibleFilterConditions,
    visible: boolean
  ) {
    setVisibleFilterConditions((current) => ({ ...current, [condition]: visible }));
    if (visible) return;
    if (condition === "language") setSelectedLangs([]);
    if (condition === "status") setTranslateStatus("all");
    if (condition === "translation") setTranslationKeyword("");
  }

  function toggleSidebarSection(section: "mapping" | "merge" | "automatic") {
    setCollapsedSidebarSections((current) => ({ ...current, [section]: !current[section] }));
  }

  function scrollToNextCodeMatch() {
    if (visibleCodeBlocks.length === 0) return;
    const nextIndex = codeSearchIndex % visibleCodeBlocks.length;
    codeBlockRefs.current[visibleCodeBlocks[nextIndex].id]?.scrollIntoView({
      block: "center",
      behavior: "smooth",
    });
    setCodeSearchIndex((index) => index + 1);
  }

  function scrollToNextUnresolvedBlock() {
    if (unresolvedBlocks.length === 0) return;
    const nextIndex = (activeBlockCursor + 1) % unresolvedBlocks.length;
    codeBlockRefs.current[unresolvedBlocks[nextIndex].id]?.scrollIntoView({
      block: "center",
      behavior: "smooth",
    });
    setActiveBlockCursor((cursor) => cursor + 1);
  }

  async function confirmAbortMerge() {
    setAbortConfirmOpen(false);
    await getSyncPort().abortConflictMerge(taskId);
    await refreshAll();
    await navigate({ to: "/sync" });
  }

  async function confirmFileAction() {
    if (!pendingFileAction) return;
    const action = pendingFileAction;
    setPendingFileAction(null);
    if (action.kind === "accept_all") {
      await getSyncPort().applyAllConflictFile(taskId, action.fileId, action.side);
    } else {
      await getSyncPort().resetConflictFile(taskId, action.fileId);
    }
    await refreshAll();
  }

  async function handleExecuteSync() {
    const res = await getSyncPort().executeConflictSync(taskId);
    await refreshAll();
    if (res.previewTaskId) {
      setPreviewOpen(true);
    } else {
      await navigate({ to: "/sync" });
    }
  }

  async function handleConfirmWriteback(options: {
    mode: PullSyncMode;
    selectedModules: readonly string[];
    sharedSelections: Readonly<Record<string, "remote" | "local">>;
    confirmDeleteRedundant: boolean;
  }) {
    await getSyncPort().confirmPullWriteback(taskId, options);
    setPreviewOpen(false);
    await refreshAll();
    await navigate({ to: "/sync" });
  }

  async function handleRequestPreviewAbort(previewTaskId: string) {
    try {
      await getSyncPort().requestAbortTask(previewTaskId);
      setPreviewOpen(false);
      await refreshAll();
      await navigate({ to: "/sync" });
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "请求安全终止失败");
    }
  }

  return (
    <section
      aria-label="合并冲突工作台"
      className="h-[calc(100vh-5.5rem)] flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 bg-slate-50 shrink-0">
        <div className="flex items-center gap-3">
          <Link
            to="/sync"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回同步管理</span>
          </Link>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              合并冲突 · {binding?.productName ?? session.bindingId}
            </h2>
            <p className="text-[11px] text-slate-500">
              分支：<span className="font-mono">{binding?.branch ?? "main"}</span> ·{" "}
              {session.operation === "pull" ? "拉取合并" : "推送合并"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("entry")}
              className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                viewMode === "entry"
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              词条视图
            </button>
            <button
              type="button"
              onClick={() => setViewMode("code")}
              className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                viewMode === "code" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              代码块视图
            </button>
          </div>
          <button
            type="button"
            aria-label="撤销"
            disabled={session.historyPast.length === 0 || !permissions.canConflict}
            onClick={() => void getSyncPort().undoConflict(taskId).then(refreshAll)}
            className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="重做"
            disabled={session.historyFuture.length === 0 || !permissions.canConflict}
            onClick={() => void getSyncPort().redoConflict(taskId).then(refreshAll)}
            className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 flex flex-col min-h-0 gap-2 overflow-hidden p-4">
          <div className="flex-1 min-h-0 overflow-y-auto space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <div>
                当前{isGroupedLanguageModule(activeFile) ? "模块" : "文件"}：
                <strong className="font-mono text-slate-900">
                  {isGroupedLanguageModule(activeFile)
                    ? activeFile.moduleName.replace(/\.ts$/, "")
                    : activeFile.path}
                </strong>
                {isGroupedLanguageModule(activeFile) && (
                  <span
                    className="ml-2 rounded bg-indigo-50 px-2 py-0.5 text-[11px] text-indigo-700"
                    title={getConflictTargetTitle(activeFile)}
                  >
                    合并 {activeFile.physicalPaths?.length} 个语种文件
                  </span>
                )}
                {activeFile.noConflictAutoMerged && (
                  <span className="ml-2 rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                    无冲突已自动采用
                  </span>
                )}
                {activeFile.completed && !activeFile.noConflictAutoMerged && (
                  <span className="ml-2 rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                    已完成并锁定
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={
                    !permissions.canConflict ||
                    sessionBlockedByMapping ||
                    fileBlockedByMapping ||
                    activeFile.completed ||
                    Boolean(activeFile.noConflictAutoMerged)
                  }
                  onClick={() =>
                    setPendingFileAction({
                      kind: "accept_all",
                      side: "incoming",
                      fileId: activeFile.id,
                    })
                  }
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  全部接受传入
                </button>
                <button
                  type="button"
                  disabled={
                    !permissions.canConflict ||
                    sessionBlockedByMapping ||
                    fileBlockedByMapping ||
                    activeFile.completed ||
                    Boolean(activeFile.noConflictAutoMerged)
                  }
                  onClick={() =>
                    setPendingFileAction({
                      kind: "accept_all",
                      side: "current",
                      fileId: activeFile.id,
                    })
                  }
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  全部接受当前
                </button>
                <button
                  type="button"
                  disabled={
                    !permissions.canConflict ||
                    sessionBlockedByMapping ||
                    fileBlockedByMapping ||
                    Boolean(activeFile.noConflictAutoMerged)
                  }
                  onClick={() => setPendingFileAction({ kind: "reset", fileId: activeFile.id })}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  重置本文件
                </button>
              </div>
            </div>

            {fileBlockedByMapping ? (
              <div className="rounded-lg border border-rose-300 bg-rose-50 p-4 space-y-2 text-xs text-rose-900">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                  <span>映射错误（只读阻断）：请先在 GitLab 修正源文件后重新打开冲突</span>
                </div>
                {activeFile.mappingErrors.map((err) => (
                  <div
                    key={err.id}
                    className="rounded border border-rose-200 bg-white p-2.5 space-y-1"
                  >
                    <div className="font-mono text-[11px] text-rose-700">
                      {err.filePath}:{err.line}
                    </div>
                    <div>{err.message}</div>
                    <pre className="rounded bg-slate-900 p-2 font-mono text-[11px] text-rose-200 overflow-x-auto">
                      {err.codeSnippet}
                    </pre>
                  </div>
                ))}
              </div>
            ) : activeFile.noConflictAutoMerged ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                该文件仅包含远端新增或无冲突变更，系统已自动采用候选结果，无需人工逐项解决。
              </div>
            ) : viewMode === "entry" ? (
              <div className="space-y-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-slate-700">词条筛选</strong>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-expanded={filterControlsVisible}
                        onClick={() => setFilterControlsVisible((visible) => !visible)}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        {filterControlsVisible ? "隐藏筛选条件" : "显示筛选条件"}
                      </button>
                      <details className="relative">
                        <summary className="list-none rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer">
                          展示条件
                        </summary>
                        <div className="absolute right-0 top-full z-20 mt-1 min-w-36 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
                          <div className="mb-1 flex items-center justify-between text-[10px] text-slate-600">
                            <strong>显示筛选项</strong>
                            <button
                              type="button"
                              onClick={() =>
                                setVisibleFilterConditions({
                                  language: true,
                                  status: true,
                                  translation: true,
                                })
                              }
                              className="text-blue-700 hover:underline cursor-pointer"
                            >
                              重置
                            </button>
                          </div>
                          <div className="space-y-1 text-[11px]">
                            <label className="flex items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={visibleFilterConditions.language}
                                onChange={(event) =>
                                  toggleVisibleFilterCondition("language", event.target.checked)
                                }
                              />
                              语种
                            </label>
                            <label className="flex items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={visibleFilterConditions.status}
                                onChange={(event) =>
                                  toggleVisibleFilterCondition("status", event.target.checked)
                                }
                              />
                              翻译状态
                            </label>
                            <label className="flex items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={visibleFilterConditions.translation}
                                onChange={(event) =>
                                  toggleVisibleFilterCondition("translation", event.target.checked)
                                }
                              />
                              翻译结果
                            </label>
                          </div>
                        </div>
                      </details>
                      <button
                        type="button"
                        disabled={Boolean(draftFilterResult.regexError)}
                        onClick={applyEntryFilters}
                        className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
                      >
                        应用筛选
                      </button>
                      <button
                        type="button"
                        onClick={resetEntryFilters}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        重置
                      </button>
                    </div>
                  </div>

                  {filterControlsVisible && (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="search"
                          value={keyword}
                          onChange={(e) => setKeyword(e.target.value)}
                          placeholder="搜索原文或译文..."
                          aria-label="筛选冲突词条"
                          className="w-48 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                        {visibleFilterConditions.translation && (
                          <input
                            type="search"
                            value={translationKeyword}
                            onChange={(event) => setTranslationKeyword(event.target.value)}
                            placeholder="筛选译文..."
                            aria-label="筛选翻译结果"
                            className="w-36 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                          />
                        )}
                        <select
                          aria-label="匹配模式"
                          value={matchMode}
                          onChange={(e) => setMatchMode(e.target.value as EntryMatchMode)}
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        >
                          <option value="fuzzy">模糊匹配</option>
                          <option value="exact">精确匹配</option>
                        </select>
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={caseSensitive}
                            onChange={(e) => setCaseSensitive(e.target.checked)}
                          />
                          <span>区分大小写</span>
                        </label>
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={useRegex}
                            onChange={(e) => setUseRegex(e.target.checked)}
                          />
                          <span>正则</span>
                        </label>
                        <select
                          aria-label="差异筛选"
                          value={diffKind}
                          onChange={(e) => setDiffKind(e.target.value as "all" | EntryDiffKind)}
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        >
                          <option value="all">全部差异</option>
                          <option value="remote_only">仅远端更新</option>
                          <option value="local_only">仅本地更新</option>
                          <option value="both">双方均更新</option>
                        </select>
                        {visibleFilterConditions.status && (
                          <select
                            aria-label="翻译状态筛选"
                            value={translateStatus}
                            onChange={(e) =>
                              setTranslateStatus(
                                e.target.value as "all" | ConflictEntryDiffRow["translateStatus"]
                              )
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="all">全部翻译状态</option>
                            <option value="translated">已翻译</option>
                            <option value="pending_review">待审核</option>
                            <option value="approved">已审核</option>
                            <option value="untranslated">未翻译</option>
                          </select>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {visibleFilterConditions.language && (
                          <div ref={languageFilterRef} className="relative flex items-center gap-2">
                            <span className="text-slate-500">语种</span>
                            <button
                              type="button"
                              aria-label="选择语种"
                              aria-expanded={languageMenuOpen}
                              aria-controls="conflict-language-options"
                              onClick={() => setLanguageMenuOpen((open) => !open)}
                              className="inline-flex min-w-28 items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <span>
                                {selectedLangs.length === 0 ||
                                selectedLangs.length === ALL_LANGS.length
                                  ? "全部语种"
                                  : `已选 ${selectedLangs.length} 种`}
                              </span>
                              <ChevronDown className="h-3 w-3" />
                            </button>
                            {languageMenuOpen && (
                              <div
                                id="conflict-language-options"
                                className="absolute left-10 top-full z-30 mt-1 min-w-40 rounded-lg border border-slate-200 bg-white p-2 shadow-lg"
                              >
                                <div className="mb-1.5 flex items-center justify-between border-b border-slate-100 pb-1.5">
                                  <span className="text-[10px] text-slate-500">
                                    多选语种，结果按并集筛选
                                  </span>
                                  <div className="flex gap-2 text-[10px]">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedLangs([...ALL_LANGS])}
                                      className="text-blue-700 hover:underline cursor-pointer"
                                    >
                                      全选
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setSelectedLangs([])}
                                      className="text-slate-500 hover:underline cursor-pointer"
                                    >
                                      清空
                                    </button>
                                  </div>
                                </div>
                                <fieldset className="m-0 space-y-1 border-0 p-0">
                                  <legend className="sr-only">可筛选语种</legend>
                                  {ALL_LANGS.map((lang) => (
                                    <label
                                      key={lang}
                                      className="flex items-center gap-2 rounded px-1 py-1 text-[11px] hover:bg-slate-50 cursor-pointer"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={selectedLangs.includes(lang)}
                                        onChange={() => toggleLang(lang)}
                                      />
                                      <span>{LANGUAGE_LABELS[lang]}</span>
                                    </label>
                                  ))}
                                </fieldset>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-slate-500">
                            已选 {selectedVisibleIds.length} / {filteredResult.rows.length} 条
                          </span>
                          <button
                            type="button"
                            disabled={
                              selectedVisibleIds.length === 0 ||
                              !permissions.canConflict ||
                              sessionBlockedByMapping ||
                              activeFile.completed
                            }
                            onClick={() =>
                              void getSyncPort()
                                .batchDecideConflictEntries(
                                  taskId,
                                  activeFile.id,
                                  selectedVisibleIds,
                                  "incoming"
                                )
                                .then(refreshAll)
                            }
                            className="rounded border border-sky-300 bg-sky-50 px-2 py-1 text-[11px] text-sky-800 disabled:opacity-40 cursor-pointer"
                          >
                            批量接受远端
                          </button>
                          <button
                            type="button"
                            disabled={
                              selectedVisibleIds.length === 0 ||
                              !permissions.canConflict ||
                              sessionBlockedByMapping ||
                              activeFile.completed
                            }
                            onClick={() =>
                              void getSyncPort()
                                .batchDecideConflictEntries(
                                  taskId,
                                  activeFile.id,
                                  selectedVisibleIds,
                                  "current"
                                )
                                .then(refreshAll)
                            }
                            className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] text-amber-800 disabled:opacity-40 cursor-pointer"
                          >
                            批量接受本地
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                  {draftFilterResult.regexError && (
                    <div role="alert" className="text-rose-600 text-[11px]">
                      {draftFilterResult.regexError}
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="p-2 w-8">
                          <input
                            type="checkbox"
                            aria-label="全选可见冲突词条"
                            checked={
                              visibleRowIds.length > 0 &&
                              selectedVisibleIds.length === visibleRowIds.length
                            }
                            onChange={(e) =>
                              setSelectedRowIds(e.target.checked ? visibleRowIds : [])
                            }
                          />
                        </th>
                        <th className="p-2">词条</th>
                        <th className="p-2">语种</th>
                        <th className="p-2">Git翻译</th>
                        <th className="p-2">DB翻译</th>
                        <th className="p-2">合并结果</th>
                        <th className="p-2">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredResult.rows.map((row) => (
                        <tr key={row.id} className="border-b border-slate-100">
                          <td className="p-2">
                            <input
                              type="checkbox"
                              aria-label={`选择词条 ${row.sourceText}`}
                              checked={selectedRowIds.includes(row.id)}
                              onChange={(e) =>
                                setSelectedRowIds((prev) =>
                                  e.target.checked
                                    ? [...prev, row.id]
                                    : prev.filter((id) => id !== row.id)
                                )
                              }
                            />
                          </td>
                          <td className="p-2 font-medium text-slate-800">{row.sourceText}</td>
                          <td className="p-2">{LANGUAGE_LABELS[row.language]}</td>
                          <td className="p-2 text-sky-800">{row.remoteTranslation}</td>
                          <td className="p-2 text-amber-800">{row.localTranslation}</td>
                          <td className="p-2 font-medium text-emerald-800">
                            {row.decision === "unresolved" ? (
                              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                                待决定
                              </span>
                            ) : (
                              row.resultTranslation
                            )}
                          </td>
                          <td className="p-2 whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              disabled={
                                !permissions.canConflict ||
                                sessionBlockedByMapping ||
                                activeFile.completed
                              }
                              onClick={() =>
                                void getSyncPort()
                                  .decideConflictEntry(taskId, activeFile.id, row.id, "incoming")
                                  .then(refreshAll)
                              }
                              className="rounded border border-sky-300 px-2 py-0.5 text-[11px] text-sky-700 hover:bg-sky-50 disabled:opacity-40 cursor-pointer"
                            >
                              用远端
                            </button>
                            <button
                              type="button"
                              disabled={
                                !permissions.canConflict ||
                                sessionBlockedByMapping ||
                                activeFile.completed
                              }
                              onClick={() =>
                                void getSyncPort()
                                  .decideConflictEntry(taskId, activeFile.id, row.id, "current")
                                  .then(refreshAll)
                              }
                              className="rounded border border-amber-300 px-2 py-0.5 text-[11px] text-amber-700 hover:bg-amber-50 disabled:opacity-40 cursor-pointer"
                            >
                              用本地
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600">
                    剩余未解决代码块：<strong>{unresolvedBlocks.length}</strong> /{" "}
                    {activeFile.blocks.length} · 当前显示 {visibleCodeBlocks.length} 块
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="search"
                      value={codeKeyword}
                      onChange={(event) => {
                        setCodeKeyword(event.target.value);
                        setCodeSearchIndex(0);
                      }}
                      placeholder="搜索代码块..."
                      aria-label="搜索代码块"
                      className="w-36 rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                    />
                    <button
                      type="button"
                      disabled={visibleCodeBlocks.length === 0}
                      onClick={scrollToNextCodeMatch}
                      className="rounded border border-slate-300 px-2 py-1 text-[11px] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      下一个匹配
                    </button>
                    <button
                      type="button"
                      disabled={unresolvedBlocks.length === 0}
                      onClick={scrollToNextUnresolvedBlock}
                      className="rounded border border-slate-300 px-2.5 py-1 text-[11px] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      下一个冲突块
                    </button>
                  </div>
                </div>

                {visibleCodeBlocks.map((block) => {
                  const resolved = isBlockResolved(block.decision);
                  const isHighlighted = block.id === highlightedBlockId;
                  return (
                    <div
                      key={block.id}
                      ref={(node) => {
                        codeBlockRefs.current[block.id] = node;
                      }}
                      className={`rounded-lg border p-3 space-y-2 text-xs ${
                        isHighlighted
                          ? "border-blue-400 bg-blue-50/30"
                          : resolved
                            ? "border-emerald-200 bg-emerald-50/20"
                            : "border-slate-200"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">{block.indexLabel}</span>
                        <div className="flex flex-wrap items-center gap-1">
                          {(
                            [
                              ["incoming", "接受传入", "border-sky-300 bg-sky-50 text-sky-800"],
                              [
                                "current",
                                "接受当前",
                                "border-amber-300 bg-amber-50 text-amber-800",
                              ],
                              [
                                "both",
                                "组合双方",
                                "border-indigo-300 bg-indigo-50 text-indigo-800",
                              ],
                              ["ignored_incoming", "仅忽略传入", "border-slate-300 text-slate-600"],
                              ["ignored_current", "仅忽略当前", "border-slate-300 text-slate-600"],
                              [
                                "ignored_both_base",
                                "双方忽略回基线",
                                "border-slate-300 text-slate-700",
                              ],
                            ] as [ConflictBlockDecision, string, string][]
                          ).map(([decision, label, cls]) => (
                            <button
                              key={decision}
                              type="button"
                              disabled={
                                !permissions.canConflict ||
                                sessionBlockedByMapping ||
                                activeFile.completed
                              }
                              onClick={() =>
                                void getSyncPort()
                                  .decideConflictBlock(taskId, activeFile.id, block.id, decision)
                                  .then(refreshAll)
                              }
                              className={`rounded border px-2 py-0.5 text-[11px] disabled:opacity-40 cursor-pointer ${cls}`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-stretch font-mono text-[11px]">
                        <div
                          style={{ width: `${codeSplitPct}%` }}
                          className="rounded-l bg-sky-50 border border-sky-200 p-2 min-w-[140px]"
                        >
                          <div className="text-[10px] text-sky-700 mb-1">传入 Incoming（远端）</div>
                          <div className="break-all">{block.incomingText}</div>
                        </div>
                        <SplitResizer
                          orientation="vertical"
                          ariaLabel="调整传入与当前代码块宽度"
                          onDelta={(d) =>
                            setCodeSplitPct((pct) => Math.min(75, Math.max(25, pct + d * 0.15)))
                          }
                        />
                        <div className="flex-1 rounded-r bg-amber-50 border border-amber-200 p-2 min-w-[140px]">
                          <div className="text-[10px] text-amber-700 mb-1">
                            当前 Current（本地）
                          </div>
                          <div className="break-all">{block.currentText}</div>
                        </div>
                      </div>

                      <div className="rounded bg-slate-900 text-emerald-200 p-2 font-mono text-[11px]">
                        <span className="text-slate-400 mr-2">
                          结果（{resolved ? "已解决" : "未解决"}）：
                        </span>
                        {block.resultText}
                      </div>
                    </div>
                  );
                })}
                {visibleCodeBlocks.length === 0 && (
                  <div className="rounded-lg border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
                    没有匹配的代码块
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!fileCanComplete}
                onClick={() =>
                  void getSyncPort().completeConflictFile(taskId, activeFile.id).then(refreshAll)
                }
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {activeFile.completed ? "本文件已完成" : "完成本文件合并"}
              </button>
            </div>
          </div>

          <div
            className="shrink-0 min-h-0 flex flex-col overflow-hidden"
            style={terminalCollapsed ? undefined : { height: `${terminalHeightPx + 6}px` }}
          >
            {!terminalCollapsed && (
              <SplitResizer
                orientation="horizontal"
                ariaLabel="调整表格编辑区与终端高度"
                onDelta={(d) => setTerminalHeightPx((h) => Math.min(420, Math.max(160, h - d)))}
              />
            )}
            <div className="flex-1 min-h-0 overflow-hidden">
              <ConflictTerminalPanel
                session={session}
                branch={binding?.branch ?? "main"}
                remoteUrl={binding?.remoteUrl ?? "git@10.17.196.23:platform/lang.git"}
                permissions={permissions}
                onCollapsedChange={setTerminalCollapsed}
                onAppendLogs={async (logs) => {
                  await getSyncPort().appendTerminalOutput(taskId, logs);
                  await refreshAll();
                }}
                onRequestAbortMerge={() => setAbortConfirmOpen(true)}
              />
            </div>
          </div>
        </div>

        <SplitResizer
          orientation="vertical"
          ariaLabel="调整冲突编辑区与右侧栏宽度"
          onDelta={(d) => setSidebarWidth((w) => Math.min(480, Math.max(240, w - d)))}
        />

        <aside
          style={{ width: `${sidebarWidth}px` }}
          className="shrink-0 min-h-0 bg-slate-50 p-4 flex flex-col gap-2 overflow-hidden text-xs"
        >
          <label htmlFor="conflict-sidebar-search" className="shrink-0 space-y-1">
            <span className="block font-semibold text-slate-700">筛选模块或物理文件</span>
            <input
              id="conflict-sidebar-search"
              type="search"
              value={sidebarKeyword}
              onChange={(event) => setSidebarKeyword(event.target.value)}
              placeholder="输入模块名或路径"
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
            />
          </label>

          <div
            className="min-h-16 shrink-0 space-y-2 overflow-y-auto"
            style={{ flex: `0 1 ${sidebarCommitHeight}px` }}
          >
            <label
              htmlFor="conflict-page-commit-msg"
              className="block font-semibold text-slate-800"
            >
              合并提交信息
            </label>
            <textarea
              id="conflict-page-commit-msg"
              rows={2}
              value={session.commitMessage}
              onChange={(e) =>
                void getSyncPort()
                  .updateConflictCommitMessage(taskId, e.target.value)
                  .then(refreshAll)
              }
              className="w-full rounded border border-slate-300 bg-white p-2 text-xs"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!permissions.canConflict}
                onClick={() => setAbortConfirmOpen(true)}
                className="flex-1 rounded-lg border border-rose-300 bg-white py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
              >
                中止冲突合并
              </button>
              <button
                type="button"
                disabled={!sessionCanSync || sessionBlockedByMapping}
                onClick={() => void handleExecuteSync()}
                className="flex-1 rounded-lg bg-emerald-600 py-1.5 text-[11px] font-medium text-white hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                同步
              </button>
            </div>
          </div>

          <SplitResizer
            orientation="horizontal"
            ariaLabel={
              mappingErrorFiles.length > 0
                ? "调整提交信息与映射错误区域高度"
                : "调整提交信息与合并更改区域高度"
            }
            onDelta={(d) => setSidebarCommitHeight((height) => Math.max(80, height + d))}
          />

          {mappingErrorFiles.length > 0 && (
            <div
              className="min-h-16 flex flex-col space-y-1.5 overflow-hidden"
              style={{ flex: `0 1 ${sidebarMappingHeight}px` }}
            >
              <button
                type="button"
                aria-expanded={!collapsedSidebarSections.mapping}
                onClick={() => toggleSidebarSection("mapping")}
                className="shrink-0 flex items-center justify-between font-semibold text-rose-700 cursor-pointer"
              >
                <span>
                  映射错误 ({mappingErrorFiles.length})
                  {sidebarKeyword && ` · 显示 ${visibleMappingErrorFiles.length}`}
                </span>
                {collapsedSidebarSections.mapping ? (
                  <ChevronRight className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              {!collapsedSidebarSections.mapping && (
                <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
                  {visibleMappingErrorFiles.map((file) => (
                    <li key={file.id}>
                      <button
                        type="button"
                        onClick={() =>
                          void getSyncPort().setActiveConflictFile(taskId, file.id).then(refreshAll)
                        }
                        className={`w-full text-left rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer ${
                          file.id === activeFile.id
                            ? "border-rose-400 bg-rose-50 text-rose-900"
                            : "border-rose-200 bg-white text-rose-800 hover:bg-rose-50"
                        }`}
                      >
                        <ConflictFileTargetLabel file={file} />
                        <span className="shrink-0 rounded bg-rose-100 px-1.5 py-0.5 text-[10px]">
                          阻断
                        </span>
                      </button>
                    </li>
                  ))}
                  {visibleMappingErrorFiles.length === 0 && (
                    <li className="text-[11px] text-slate-400">没有匹配的映射错误文件</li>
                  )}
                </ul>
              )}
            </div>
          )}

          {mappingErrorFiles.length > 0 && (
            <SplitResizer
              orientation="horizontal"
              ariaLabel="调整映射错误与合并更改区域高度"
              onDelta={(d) => setSidebarMappingHeight((height) => Math.max(80, height + d))}
            />
          )}

          <div
            className="min-h-16 flex flex-col space-y-1.5 overflow-hidden"
            style={{ flex: `0 1 ${sidebarMergeHeight}px` }}
          >
            <button
              type="button"
              aria-expanded={!collapsedSidebarSections.merge}
              onClick={() => toggleSidebarSection("merge")}
              className="shrink-0 flex items-center justify-between font-semibold text-slate-800 cursor-pointer"
            >
              <span>
                合并更改 ({mergeChangeFiles.length})
                {sidebarKeyword && ` · 显示 ${visibleMergeChangeFiles.length}`}
              </span>
              {collapsedSidebarSections.merge ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            {!collapsedSidebarSections.merge && (
              <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
                {visibleMergeChangeFiles.map((file) => (
                  <li key={file.id}>
                    <button
                      type="button"
                      onClick={() =>
                        void getSyncPort().setActiveConflictFile(taskId, file.id).then(refreshAll)
                      }
                      className={`w-full text-left rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer ${
                        file.id === activeFile.id
                          ? "border-blue-400 bg-blue-50 text-blue-900"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <ConflictFileTargetLabel file={file} />
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${
                          file.completed
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {file.completed ? "已完成" : "待解决"}
                      </span>
                    </button>
                  </li>
                ))}
                {visibleMergeChangeFiles.length === 0 && (
                  <li className="text-[11px] text-slate-400">没有匹配的合并模块</li>
                )}
              </ul>
            )}
          </div>

          {autoChangedFiles.length > 0 && (
            <SplitResizer
              orientation="horizontal"
              ariaLabel="调整合并更改与自动采用列表高度"
              onDelta={(d) => setSidebarMergeHeight((height) => Math.max(80, height + d))}
            />
          )}

          {autoChangedFiles.length > 0 && (
            <div
              className="min-h-16 flex flex-col space-y-1.5 overflow-hidden"
              style={{ flex: `0 1 ${sidebarAutoHeight}px` }}
            >
              <button
                type="button"
                aria-expanded={!collapsedSidebarSections.automatic}
                onClick={() => toggleSidebarSection("automatic")}
                className="shrink-0 flex items-center justify-between font-semibold text-slate-700 cursor-pointer"
              >
                <span>
                  更改（自动采用 {autoChangedFiles.length}）
                  {sidebarKeyword && ` · 显示 ${visibleAutoChangedFiles.length}`}
                </span>
                {collapsedSidebarSections.automatic ? (
                  <ChevronRight className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              {!collapsedSidebarSections.automatic && (
                <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
                  {visibleAutoChangedFiles.map((file) => (
                    <li key={file.id}>
                      <button
                        type="button"
                        onClick={() =>
                          void getSyncPort().setActiveConflictFile(taskId, file.id).then(refreshAll)
                        }
                        className={`w-full text-left rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer ${
                          file.id === activeFile.id
                            ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        <ConflictFileTargetLabel file={file} />
                        <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-700">
                          自动采用
                        </span>
                      </button>
                    </li>
                  ))}
                  {visibleAutoChangedFiles.length === 0 && (
                    <li className="text-[11px] text-slate-400">没有匹配的自动采用模块</li>
                  )}
                </ul>
              )}
            </div>
          )}

          {autoChangedFiles.length > 0 && (
            <SplitResizer
              orientation="horizontal"
              ariaLabel="调整自动采用列表与修复策略区域高度"
              onDelta={(d) => setSidebarAutoHeight((height) => Math.max(80, height + d))}
            />
          )}

          <div className="shrink-0 border-t border-slate-200 pt-2">
            <button
              type="button"
              onClick={() => setRepairExpanded((v) => !v)}
              className="w-full flex items-center justify-between font-semibold text-slate-700 cursor-pointer"
            >
              <span>修复策略（二次确认）</span>
              {repairExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
            {repairExpanded && (
              <div className="mt-2 grid grid-cols-1 gap-1.5">
                {(Object.keys(REPAIR_STRATEGY_COPY) as ConflictRepairStrategy[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    disabled={!permissions.canConflict || sessionBlockedByMapping}
                    title={
                      sessionBlockedByMapping
                        ? "存在映射错误；请先修复 GitLab 源文件，或使用终端中止冲突合并"
                        : undefined
                    }
                    onClick={() => setPendingStrategy(key)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-left text-[11px] hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  >
                    {REPAIR_STRATEGY_COPY[key].title}
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      <PullPreviewDialog
        preview={previewOpen ? (previewQuery.data ?? null) : null}
        submitting={false}
        canRequestAbort={permissions.canTerminate}
        abortReason={permissions.reasons.terminate}
        onClose={() => setPreviewOpen(false)}
        onRequestAbort={(previewTaskId) => void handleRequestPreviewAbort(previewTaskId)}
        onConfirm={handleConfirmWriteback}
      />

      {pendingFileAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="确认当前模块操作"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-amber-200 bg-white p-5 space-y-3 shadow-xl text-xs">
            <h3 className="text-sm font-semibold text-slate-900">
              {pendingFileAction.kind === "reset"
                ? "确认重置当前模块"
                : `确认全部使用${pendingFileAction.side === "incoming" ? "Git" : "DB"}版本`}
            </h3>
            <p className="text-slate-700">
              {pendingFileAction.kind === "reset"
                ? "重置会清除当前模块已有的词条和代码块决定；之后可以重新选择，或使用撤销恢复。"
                : "此操作会覆盖当前模块里所有人工决定的合并结果；之后可以使用撤销恢复。"}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingFileAction(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-slate-700 cursor-pointer"
              >
                返回
              </button>
              <button
                type="button"
                onClick={() => void confirmFileAction()}
                className="rounded-lg bg-amber-600 px-3 py-1.5 font-medium text-white hover:bg-amber-700 cursor-pointer"
              >
                确认操作
              </button>
            </div>
          </div>
        </div>
      )}

      {abortConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="确认中止冲突合并"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-rose-200 bg-white p-5 space-y-3 shadow-xl text-xs">
            <h3 className="text-sm font-semibold text-rose-900">确认中止冲突合并</h3>
            <p className="text-slate-700">
              中止会丢弃当前合并结果、恢复冲突前工作区并返回同步管理。此操作不能撤销。
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAbortConfirmOpen(false)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-slate-700 cursor-pointer"
              >
                返回继续处理
              </button>
              <button
                type="button"
                onClick={() => void confirmAbortMerge()}
                className="rounded-lg bg-rose-600 px-3 py-1.5 font-medium text-white hover:bg-rose-700 cursor-pointer"
              >
                确认中止
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingStrategy && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="确认修复操作"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 space-y-3 shadow-xl text-xs">
            <h3 className="text-sm font-semibold text-slate-900">
              确认执行：{REPAIR_STRATEGY_COPY[pendingStrategy].title}
            </h3>
            <p className="text-slate-600">{REPAIR_STRATEGY_COPY[pendingStrategy].description}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingStrategy(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-slate-700 cursor-pointer"
              >
                返回
              </button>
              <button
                type="button"
                onClick={async () => {
                  const chosen = pendingStrategy;
                  setPendingStrategy(null);
                  const res = await getSyncPort().applyConflictRepairStrategy(taskId, chosen);
                  await refreshAll();
                  if (!res.session) {
                    await navigate({ to: "/sync" });
                  }
                }}
                className="rounded-lg bg-rose-600 px-3 py-1.5 font-medium text-white hover:bg-rose-700 cursor-pointer"
              >
                确认执行
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
