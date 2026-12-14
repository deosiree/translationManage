import { createConfigSeed } from "@/shared/mock/seed";
import { createMockStore } from "@/shared/mock/storage";
import type { ConfigPort } from "../domain/port";
import type { ConfigSummary } from "../domain/types";

export const configMockStore = createMockStore<ConfigSummary>({
  key: "tm_config_v1",
  version: 1,
  createSeed: createConfigSeed,
});

export class MockConfigAdapter implements ConfigPort {
  async getSummary(): Promise<ConfigSummary> {
    return configMockStore.get();
  }
}
