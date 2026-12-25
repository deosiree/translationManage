import type {
  ConfigCenterData,
  ConfigSectionId,
  VectorScene,
} from "@/shared/contracts/configCenter";

export type { ConfigSectionId, VectorScene };

export interface ConfigPort {
  getData(): Promise<ConfigCenterData>;
  saveData(next: ConfigCenterData): Promise<ConfigCenterData>;
  reset(): Promise<ConfigCenterData>;
}
