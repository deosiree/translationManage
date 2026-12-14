import type { ProviderType } from "@/shared/config/env";
import { getRuntimeModuleProvider } from "@/shared/config/runtimeConfig";
import type { GlossaryPort } from "../domain/port";
import { MockGlossaryAdapter } from "./mockGlossaryAdapter";

const mockGlossaryAdapter = new MockGlossaryAdapter();

export function getGlossaryPort(
  provider: ProviderType = getRuntimeModuleProvider("glossary")
): GlossaryPort {
  void provider;
  return mockGlossaryAdapter;
}
