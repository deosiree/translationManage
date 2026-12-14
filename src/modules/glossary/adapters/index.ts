import { env, type ProviderType } from "@/shared/config/env";
import type { GlossaryPort } from "../domain/port";
import { MockGlossaryAdapter } from "./mockGlossaryAdapter";

const mockGlossaryAdapter = new MockGlossaryAdapter();

export function getGlossaryPort(
  provider: ProviderType = env.moduleProviders.glossary
): GlossaryPort {
  void provider;
  return mockGlossaryAdapter;
}
