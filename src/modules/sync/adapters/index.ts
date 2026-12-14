import type { ProviderType } from "@/shared/config/env";
import { getRuntimeModuleProvider } from "@/shared/config/runtimeConfig";
import type { SyncPort } from "../domain/port";
import { MockSyncAdapter } from "./mockSyncAdapter";

const mockSyncAdapter = new MockSyncAdapter();

export function getSyncPort(provider: ProviderType = getRuntimeModuleProvider("sync")): SyncPort {
  void provider;
  return mockSyncAdapter;
}
