import type {
  DashboardFilterQuery,
  DashboardPreviewSnapshot,
  DashboardProjectOption,
} from "./types";

export interface DashboardPort {
  listProjectOptions(): Promise<DashboardProjectOption[]>;
  getPreviewSnapshot(query: DashboardFilterQuery): Promise<DashboardPreviewSnapshot>;
}
