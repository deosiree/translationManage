import type { BindingSyncState } from "@/modules/sync";

export type DashboardDataSource = "git" | "db";

export interface DashboardBranchOption {
  name: string;
  syncState: BindingSyncState;
  aheadCount: number;
  behindCount: number;
  lastCommitHash: string;
  lastSyncedAt: string;
}

export interface DashboardProjectOption {
  id: string;
  name: string;
  path: string;
  branches: readonly DashboardBranchOption[];
}

export interface DashboardFilterQuery {
  projectId: string;
  source: DashboardDataSource;
  branch: string;
}

export interface DashboardLanguagePreview {
  language: string;
  translatedCount: number;
  totalCount: number;
  completionRate: number;
}

export interface DashboardPreviewSnapshot {
  project: {
    id: string;
    name: string;
    path: string;
  };
  source: DashboardDataSource;
  branch: DashboardBranchOption;
  totalEntries: number;
  overallRate: number;
  languages: readonly DashboardLanguagePreview[];
  note: string;
}
