export type BindingSyncState =
  "synced" | "upload" | "download" | "pending" | "conflict" | "running" | "stopping";

export type BindingStableState = "synced" | "upload" | "download" | "pending" | "conflict";

export type SyncOperation = "pull" | "push";

export type SyncTaskStatus =
  | "waiting"
  | "running"
  | "conflict"
  | "preview_pending"
  | "stopping"
  | "succeeded"
  | "failed"
  | "aborted";

export interface SyncCommitSummary {
  hash: string;
  message: string;
  author: string;
  committedAt: string;
  summary: string;
}

export interface SyncOperationRecord {
  id: string;
  operation: SyncOperation;
  status: "succeeded" | "failed" | "aborted";
  actor: string;
  startedAt: string;
  finishedAt: string;
  summary: string;
}

export interface SyncBindingItem {
  id: string;
  productId: string;
  productName: string;
  productPath: string;
  departmentName?: string;
  remoteUrl: string;
  branch: string;
  branchUrl?: string;
  state: BindingSyncState;
  stableState?: BindingStableState;
  operation?: SyncOperation;
  taskId?: string;
  aheadCount: number;
  behindCount: number;
  syncBaseCommit?: string;
  localHeadCommit?: string;
  remoteHeadCommit?: string;
  workingTreeDirtyCount?: number;
  lastCommitHash: string;
  lastCommitMessage: string;
  lastSyncedAt: string;
  lastCheckedAt?: string;
  errorMessage?: string;
  locked?: boolean;
  createdBy?: string;
  commitHistory?: readonly SyncCommitSummary[];
  recentOperations?: readonly SyncOperationRecord[];
}

export interface SyncTaskItem {
  id: string;
  bindingId: string;
  productId: string;
  productName: string;
  remoteUrl: string;
  branch: string;
  operation: SyncOperation;
  status: SyncTaskStatus;
  stage: string;
  progress: number;
  hasConflicts: boolean;
  isFirstPull?: boolean;
  commitMessage?: string;
  errorMessage?: string;
  createdAt: string;
  createdBy: string;
}

export interface SyncEffectivePermissions {
  canRead: boolean;
  canCreate: boolean;
  canSync: boolean;
  canConflict: boolean;
  canTerminate: boolean;
  reasons: {
    read?: string;
    create?: string;
    sync?: string;
    conflict?: string;
    terminate?: string;
  };
  roleSummary: string;
  departmentScope: string;
}

export interface CreateBindingInput {
  remoteUrl: string;
  branch: string;
  branchUrl: string;
  parentProductId: string;
  parentPath: string;
  parentName: string;
  createNewCategory: boolean;
  newCategoryName?: string;
}

export type PullSyncMode = "incremental" | "full";

export interface PullPreviewEntryItem {
  id: string;
  key: string;
  moduleName: string;
  sourceText: string;
  category: "remote_only" | "shared_diff" | "local_only";
  remoteTranslation?: string;
  localTranslation?: string;
  selectedSide?: "remote" | "local";
}

export interface PullPreviewData {
  taskId: string;
  bindingId: string;
  targetPath: string;
  availableModules: readonly string[];
  entries: readonly PullPreviewEntryItem[];
}

export type ConflictBlockDecision =
  | "unresolved"
  | "incoming"
  | "current"
  | "both"
  | "ignored_incoming"
  | "ignored_current"
  | "ignored_both_base";

export type ConflictLineTone = "context" | "incoming" | "current" | "base" | "resolved";

export interface ConflictBlock {
  id: string;
  indexLabel: string;
  baseText: string;
  incomingText: string;
  currentText: string;
  resultText: string;
  decision: ConflictBlockDecision;
  onlyOneSideChanged?: "incoming" | "current";
}

export type EntryMatchMode = "fuzzy" | "exact";
export type EntryDiffKind = "remote_only" | "local_only" | "both";
export type EntryLangCode = "en-US" | "ru-RU" | "es-ES" | "fr-FR" | "zh-CN";

export interface ConflictEntryDiffRow {
  id: string;
  entryId: string;
  sourceText: string;
  language: EntryLangCode;
  diffKind: EntryDiffKind;
  translateStatus: "translated" | "untranslated" | "pending_review" | "approved";
  baseTranslation: string;
  remoteTranslation: string;
  localTranslation: string;
  resultTranslation: string;
  decision: "unresolved" | "incoming" | "current";
}

export interface MappingErrorItem {
  id: string;
  filePath: string;
  line: number;
  message: string;
  codeSnippet: string;
}

export interface ConflictFileItem {
  id: string;
  path: string;
  moduleName: string;
  /** Physical locale files grouped into this logical merge module. */
  physicalPaths?: readonly string[];
  noConflictAutoMerged?: boolean;
  completed: boolean;
  mappingErrors: readonly MappingErrorItem[];
  blocks: readonly ConflictBlock[];
  entries: readonly ConflictEntryDiffRow[];
}

export interface ConflictSession {
  taskId: string;
  bindingId: string;
  operation: SyncOperation;
  commitMessage: string;
  activeFileId: string;
  files: readonly ConflictFileItem[];
  historyPast: readonly (readonly ConflictFileItem[])[];
  historyFuture: readonly (readonly ConflictFileItem[])[];
  terminalLogs: readonly { id: string; text: string; tone: "info" | "command" | "error" }[];
}

export type ConflictRepairStrategy = "discard" | "all_current" | "all_incoming" | "retry_merge";

export interface HistoryDiffFileItem {
  path: string;
  changeType: "added" | "modified" | "deleted";
  changedEntryCount: number;
}

export interface HistoryDiffEntryItem {
  id: string;
  entryId: string;
  key: string;
  moduleName: string;
  sourceText: string;
  language: string;
  changeType: "added" | "modified" | "deleted";
  baseTranslation: string;
  headTranslation: string;
  syncState: "synced" | "pending_sync";
}

export interface HistoryDiffResult {
  bindingId: string;
  productId: string;
  branch: string;
  selectedBaseCommit: string;
  remoteHeadCommit: string;
  officialSyncBaseCommit: string;
  commits: readonly SyncCommitSummary[];
  files: readonly HistoryDiffFileItem[];
  entries: readonly HistoryDiffEntryItem[];
}

export interface SyncWorkspaceSnapshot {
  bindings: SyncBindingItem[];
  tasks: SyncTaskItem[];
  lastCheckedAt: string;
}
