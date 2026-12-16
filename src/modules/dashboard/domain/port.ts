import type { DashboardQualityQuery, DashboardQualitySnapshot } from "./types";

export interface DashboardPort {
  getQualitySnapshot(query: DashboardQualityQuery): Promise<DashboardQualitySnapshot>;
}
