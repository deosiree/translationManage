import { env, type ProviderType } from "@/shared/config/env";
import type { DashboardPort } from "../domain/port";
import { MockDashboardAdapter } from "./mockDashboardAdapter";

const mockDashboardAdapter = new MockDashboardAdapter();

export function getDashboardPort(
  provider: ProviderType = env.moduleProviders.dashboard
): DashboardPort {
  void provider;
  return mockDashboardAdapter;
}
