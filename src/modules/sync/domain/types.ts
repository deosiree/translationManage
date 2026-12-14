export type BindingSyncState =
  "synced" | "upload" | "download" | "pending" | "conflict" | "running" | "stopping";

export type SyncOperation = "pull" | "push";

export interface SyncBindingItem {
  id: string;
  productId: string;
  productName: string;
  productPath: string;
  remoteUrl: string;
  branch: string;
  state: BindingSyncState;
  operation?: SyncOperation;
  taskId?: string;
  aheadCount: number;
  behindCount: number;
  lastCommitHash: string;
  lastCommitMessage: string;
  lastSyncedAt: string;
  errorMessage?: string;
  locked?: boolean;
}
