import type { ConfigCenterData, ConfigSectionId } from "@/shared/contracts/configCenter";

export type { ConfigSectionId };

export interface ConfigPort {
  getData(): Promise<ConfigCenterData>;
  saveData(next: ConfigCenterData): Promise<ConfigCenterData>;
  reset(): Promise<ConfigCenterData>;
}
