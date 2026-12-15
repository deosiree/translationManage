import { type ConfigCenterData, ConfigCenterDataSchema } from "@/shared/contracts/configCenter";
import { createMockStore } from "@/shared/mock/storage";
import type { ConfigPort, ConfigSaveResult } from "../domain/port";
import { createConfigCenterSeed } from "./configSeed";

export const configMockStore = createMockStore<ConfigCenterData>({
  key: "tm_config_v1",
  version: 3,
  label: "配置中心数据",
  module: "config",
  createSeed: createConfigCenterSeed,
});

export class MockConfigAdapter implements ConfigPort {
  async getSettings(): Promise<ConfigCenterData> {
    return ConfigCenterDataSchema.parse(configMockStore.get());
  }

  getDefaultSettings(): ConfigCenterData {
    return ConfigCenterDataSchema.parse(createConfigCenterSeed());
  }

  validateSettings(next: ConfigCenterData) {
    return ConfigCenterDataSchema.safeParse(next);
  }

  async saveSettings(next: ConfigCenterData): Promise<ConfigSaveResult> {
    const validated = ConfigCenterDataSchema.parse(next);
    configMockStore.set(validated);
    if (validated.simulateMirrorFailure) {
      return {
        status: "GIT_SYNC_FAILED",
        message: "本地 Mock 已保存，Git 镜像模拟失败；可单独重试。",
      };
    }
    return { status: "SYNCED", message: "配置已写入本地 Mock，镜像状态正常。" };
  }

  async retryMirror(): Promise<ConfigSaveResult> {
    const current = ConfigCenterDataSchema.parse(configMockStore.get());
    if (!current.simulateMirrorFailure) {
      return { status: "SYNCED", message: "没有待重试的镜像记录。" };
    }
    configMockStore.set({ ...current, simulateMirrorFailure: false });
    return { status: "SYNCED", message: "Git 镜像模拟重试成功；未执行真实远端写入。" };
  }
}
