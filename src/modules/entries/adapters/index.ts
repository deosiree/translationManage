import type { ProviderType } from "@/shared/config/env";
import { getRuntimeModuleProvider } from "@/shared/config/runtimeConfig";
import type { EntriesPort } from "../domain/port";
import { MockEntriesAdapter } from "./mockEntriesAdapter";

const mockEntriesAdapter = new MockEntriesAdapter();

export function getEntriesPort(
  provider: ProviderType = getRuntimeModuleProvider("entries")
): EntriesPort {
  void provider;
  return mockEntriesAdapter;
}
