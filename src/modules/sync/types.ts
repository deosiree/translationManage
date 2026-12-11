export type BindingSyncState =
  | "synced"
  | "upload"
  | "download"
  | "pending"
  | "conflict"
  | "running"
  | "stopping";

export type SyncOperation = "pull" | "push";

export interface SyncBindingItem {
  id: string;
  productName: string;
  productPath: string;
  remoteUrl: string;
  branch: string;
  branchUrl?: string;
  state: BindingSyncState;
  operation?: SyncOperation;
  taskId?: string;
  lastCommitMessage?: string;
  lastCommitHash?: string;
  lastCommitDate?: string;
  lastSyncedAt?: string;
  errorMessage?: string;
  locked?: boolean;
}
