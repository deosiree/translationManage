import { createEntriesSeed, SEED_PRODUCT_TREE } from "@/shared/mock/seed";
import { createMockStore } from "@/shared/mock/storage";
import type { EntriesPort } from "../domain/port";
import type { EntriesOverview, EntryItem } from "../domain/types";

export const entriesMockStore = createMockStore<EntryItem[]>({
  key: "tm_entries_v1",
  version: 1,
  label: "词条列表数据",
  module: "entries",
  createSeed: createEntriesSeed,
});

export class MockEntriesAdapter implements EntriesPort {
  async getOverview(): Promise<EntriesOverview> {
    return {
      tree: SEED_PRODUCT_TREE,
      items: entriesMockStore.get(),
    };
  }
}
