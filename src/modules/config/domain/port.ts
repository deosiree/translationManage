import type { ConfigCenterData, ConfigTabId, VectorScene } from "@/shared/contracts/configCenter";

export type { ConfigTabId, VectorScene };

export interface ConfigPort {
  getData(): Promise<ConfigCenterData>;
  saveData(next: ConfigCenterData): Promise<ConfigCenterData>;
  reset(): Promise<ConfigCenterData>;
}
