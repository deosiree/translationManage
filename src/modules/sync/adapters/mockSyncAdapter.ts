import { createSyncSeed } from "@/shared/mock/seed";
import { createMockStore } from "@/shared/mock/storage";
import type { SyncPort } from "../domain/port";
import type { SyncBindingItem } from "../domain/types";

export const syncBindingsMockStore = createMockStore<SyncBindingItem[]>({
  key: "tm_sync_bindings_v1",
  version: 1,
  label: "同步绑定数据",
  module: "sync",
  createSeed: createSyncSeed,
});

export class MockSyncAdapter implements SyncPort {
  async listBindings(): Promise<SyncBindingItem[]> {
    return syncBindingsMockStore.get();
  }
}
