import type { ConfigCenterData, ConfigCenterDataSchema } from "@/shared/contracts/configCenter";

export interface ConfigSaveResult {
  status: "SYNCED" | "GIT_SYNC_FAILED";
  message: string;
}

export interface ConfigPort {
  getSettings(): Promise<ConfigCenterData>;
  saveSettings(next: ConfigCenterData): Promise<ConfigSaveResult>;
  retryMirror(): Promise<ConfigSaveResult>;
  getDefaultSettings(): ConfigCenterData;
  validateSettings(next: ConfigCenterData): ReturnType<typeof ConfigCenterDataSchema.safeParse>;
}
