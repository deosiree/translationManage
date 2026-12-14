import { env, type ProviderType } from "@/shared/config/env";
import type { ConfigPort } from "../domain/port";
import { MockConfigAdapter } from "./mockConfigAdapter";

const mockConfigAdapter = new MockConfigAdapter();

export function getConfigPort(provider: ProviderType = env.moduleProviders.config): ConfigPort {
  void provider;
  return mockConfigAdapter;
}
