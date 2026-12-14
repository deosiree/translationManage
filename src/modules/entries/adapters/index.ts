import { env, type ProviderType } from "@/shared/config/env";
import type { EntriesPort } from "../domain/port";
import { MockEntriesAdapter } from "./mockEntriesAdapter";

const mockEntriesAdapter = new MockEntriesAdapter();

export function getEntriesPort(provider: ProviderType = env.moduleProviders.entries): EntriesPort {
  void provider;
  return mockEntriesAdapter;
}
