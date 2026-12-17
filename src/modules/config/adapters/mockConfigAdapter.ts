import {
  DEFAULT_ENTRIES_CONFIG,
  getEntriesConfigView,
} from "@/modules/entries/domain/configConsume";
import { createConfigSeed } from "@/shared/mock/seed";
import { createMockStore } from "@/shared/mock/storage";
import type { ConfigPort } from "../domain/port";
import type { ConfigSummary } from "../domain/types";

export const configMockStore = createMockStore<ConfigSummary>({
  key: "tm_config_v1",
  version: 2,
  label: "配置摘要数据",
  module: "config",
  createSeed: createConfigSeed,
});

export class MockConfigAdapter implements ConfigPort {
  async getSummary(): Promise<ConfigSummary> {
    const base = configMockStore.get();
    const view = getEntriesConfigView();
    // INV-20 增量只读：store 已有字段优先，仅在缺失时用词条消费默认兜底。
    return {
      ...base,
      targetLanguages: base.targetLanguages ?? view.targetLanguages,
      qualityRules: base.qualityRules ?? view.qualityRules,
      searchRecommend: base.searchRecommend ?? view.searchRecommend,
      comboSchemes: base.comboSchemes ?? view.comboSchemes ?? DEFAULT_ENTRIES_CONFIG.comboSchemes,
    };
  }
}
