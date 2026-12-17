import {
  DEFAULT_ENTRIES_CONFIG,
  getEntriesConfigView,
} from "@/modules/entries/domain/configConsume";
import { type ConfigCenterData, ConfigCenterDataSchema } from "@/shared/contracts/configCenter";
import { createMockStore } from "@/shared/mock/storage";
import { makeSeedConfigCenterData } from "../domain/configLogic";
import type { ConfigPort } from "../domain/port";
import type { ConfigSummary } from "../domain/types";

export const configCenterMockStore = createMockStore<ConfigCenterData>({
  key: "tm_config_v1",
  version: 4,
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

  async getSummary(): Promise<ConfigSummary> {
    const data = configCenterMockStore.get();
    const view = getEntriesConfigView();
    return {
      taskCount: data.tasks.length,
      userCount: data.users.length,
      roleCount: data.departments.length,
      dictionaryCount: data.templates.length,
      tabs: [
        { id: "tasks", label: "任务管理", count: data.tasks.length },
        { id: "users", label: "用户管理", count: data.users.length },
        { id: "roles", label: "角色管理", count: data.departments.length },
        { id: "dictionaries", label: "辞典管理", count: data.templates.length },
        { id: "environment", label: "环境配置" },
      ],
      targetLanguages: view.targetLanguages ?? DEFAULT_ENTRIES_CONFIG.targetLanguages,
      qualityRules: view.qualityRules ?? DEFAULT_ENTRIES_CONFIG.qualityRules,
      searchRecommend: view.searchRecommend ?? DEFAULT_ENTRIES_CONFIG.searchRecommend,
      comboSchemes: view.comboSchemes ?? DEFAULT_ENTRIES_CONFIG.comboSchemes,
    };
  }
}
