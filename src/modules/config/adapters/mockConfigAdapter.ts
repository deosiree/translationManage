import type { ConfigCenterData } from "@/shared/contracts/configCenter";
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
    return configCenterMockStore.set(next);
  }

  async reset(): Promise<ConfigCenterData> {
    return configCenterMockStore.reset();
  }
}
