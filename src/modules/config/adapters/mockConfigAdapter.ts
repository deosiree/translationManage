import { type ConfigCenterData, ConfigCenterDataSchema } from "@/shared/contracts/configCenter";
import { createMockStore } from "@/shared/mock/storage";
import { makeSeedConfigCenterData } from "../domain/configLogic";
import type { ConfigPort } from "../domain/port";

export const configCenterMockStore = createMockStore<ConfigCenterData>({
  key: "tm_config_v1",
  version: 3,
  label: "配置中心数据",
  module: "config",
  createSeed: makeSeedConfigCenterData,
});

export class MockConfigAdapter implements ConfigPort {
  async getData(): Promise<ConfigCenterData> {
    return configCenterMockStore.get();
  }

  async saveData(next: ConfigCenterData): Promise<ConfigCenterData> {
    const parsed = ConfigCenterDataSchema.safeParse(next);
    if (!parsed.success) {
      throw new Error(`配置数据校验失败：${parsed.error.issues[0]?.message ?? "非法数据"}`);
    }
    return configCenterMockStore.set(parsed.data);
  }

  async reset(): Promise<ConfigCenterData> {
    return configCenterMockStore.reset();
  }
}
