import { env, type ProviderType } from "@/shared/config/env";
import type { SyncPort } from "../domain/port";
import { MockSyncAdapter } from "./mockSyncAdapter";

const mockSyncAdapter = new MockSyncAdapter();

export function getSyncPort(provider: ProviderType = env.moduleProviders.sync): SyncPort {
  // Future Go backend switch: return goSyncAdapter when provider === "go"
  void provider;
  return mockSyncAdapter;
}
