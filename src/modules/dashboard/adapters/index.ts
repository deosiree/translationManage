import type { ProviderType } from "@/shared/config/env";
import { getRuntimeModuleProvider } from "@/shared/config/runtimeConfig";
import type { DashboardPort } from "../domain/port";
import { MockDashboardAdapter } from "./mockDashboardAdapter";

const mockDashboardAdapter = new MockDashboardAdapter();

export function getDashboardPort(
  provider: ProviderType = getRuntimeModuleProvider("dashboard")
): DashboardPort {
  void provider;
  return mockDashboardAdapter;
}
