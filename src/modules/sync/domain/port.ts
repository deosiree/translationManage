import type {
  ConflictBlockDecision,
  ConflictRepairStrategy,
  ConflictSession,
  CreateBindingInput,
  HistoryDiffResult,
  PullPreviewData,
  PullSyncMode,
  SyncBindingItem,
  SyncOperation,
  SyncWorkspaceSnapshot,
} from "./types";

export interface SyncPort {
  listBindings(): Promise<SyncBindingItem[]>;
  getWorkspaceSnapshot(): Promise<SyncWorkspaceSnapshot>;
  refreshBindings(trigger: "manual" | "scheduled"): Promise<SyncWorkspaceSnapshot>;
  createBinding(input: CreateBindingInput, actorName: string): Promise<SyncWorkspaceSnapshot>;
  startSync(
    bindingId: string,
    operation: SyncOperation,
    actorName: string
  ): Promise<{ snapshot: SyncWorkspaceSnapshot; openedTaskId?: string }>;
  submitPendingAndPush(
    bindingId: string,
    commitMessage: string,
    actorName: string
  ): Promise<SyncWorkspaceSnapshot>;
  requestAbortTask(taskId: string): Promise<SyncWorkspaceSnapshot>;
  cancelWaitingTask(taskId: string): Promise<SyncWorkspaceSnapshot>;
  completeStoppingCheckpoint(taskId: string): Promise<SyncWorkspaceSnapshot>;
  retryTask(taskId: string, actorName: string): Promise<SyncWorkspaceSnapshot>;

  getConflictSession(taskId: string): Promise<ConflictSession | null>;
  decideConflictBlock(
    taskId: string,
    fileId: string,
    blockId: string,
    decision: ConflictBlockDecision
  ): Promise<ConflictSession>;
  decideConflictEntry(
    taskId: string,
    fileId: string,
    rowId: string,
    side: "incoming" | "current"
  ): Promise<ConflictSession>;
  batchDecideConflictEntries(
    taskId: string,
    fileId: string,
    rowIds: readonly string[],
    side: "incoming" | "current"
  ): Promise<ConflictSession>;
  applyAllConflictFile(
    taskId: string,
    fileId: string,
    side: "incoming" | "current"
  ): Promise<ConflictSession>;
  resetConflictFile(taskId: string, fileId: string): Promise<ConflictSession>;
  undoConflict(taskId: string): Promise<ConflictSession>;
  redoConflict(taskId: string): Promise<ConflictSession>;
  completeConflictFile(taskId: string, fileId: string): Promise<ConflictSession>;
  setActiveConflictFile(taskId: string, fileId: string): Promise<ConflictSession>;
  updateConflictCommitMessage(taskId: string, commitMessage: string): Promise<ConflictSession>;
  applyConflictRepairStrategy(
    taskId: string,
    strategy: ConflictRepairStrategy
  ): Promise<{ session: ConflictSession | null; snapshot: SyncWorkspaceSnapshot }>;
  appendTerminalOutput(
    taskId: string,
    logs: readonly { text: string; tone: "info" | "command" | "error" }[]
  ): Promise<ConflictSession>;
  abortConflictMerge(taskId: string): Promise<SyncWorkspaceSnapshot>;
  executeConflictSync(
    taskId: string
  ): Promise<{ snapshot: SyncWorkspaceSnapshot; previewTaskId?: string }>;

  getPullPreview(taskId: string): Promise<PullPreviewData | null>;
  confirmPullWriteback(
    taskId: string,
    options: {
      mode: PullSyncMode;
      selectedModules: readonly string[];
      sharedSelections: Readonly<Record<string, "remote" | "local">>;
      confirmDeleteRedundant: boolean;
    }
  ): Promise<SyncWorkspaceSnapshot>;

  getHistoryDiff(bindingId: string, baseCommitId?: string): Promise<HistoryDiffResult>;
}
