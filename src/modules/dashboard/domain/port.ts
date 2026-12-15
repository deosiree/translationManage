import type { ProductTreeNode } from "@/modules/entries";
import type { DashboardQualityQuery, DashboardQualitySnapshot } from "./types";

export interface DashboardPort {
  getProductTree(): Promise<ProductTreeNode[]>;
  getQualitySnapshot(query: DashboardQualityQuery): Promise<DashboardQualitySnapshot>;
}
