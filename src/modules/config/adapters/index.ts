import type { ProviderType } from "@/shared/config/env";
import { getRuntimeModuleProvider } from "@/shared/config/runtimeConfig";
import type { ConfigPort } from "../domain/port";
import { MockConfigAdapter } from "./mockConfigAdapter";

export { ensureMockStoresRegistered } from "./mockStoreRegistry";

const mockConfigAdapter = new MockConfigAdapter();

export function getConfigPort(
  provider: ProviderType = getRuntimeModuleProvider("config")
): ConfigPort {
  void provider;
  return mockConfigAdapter;
}
