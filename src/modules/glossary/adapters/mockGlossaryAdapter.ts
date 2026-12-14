import { createGlossarySeed } from "@/shared/mock/seed";
import { createMockStore } from "@/shared/mock/storage";
import type { GlossaryPort } from "../domain/port";
import type { GlossaryItem } from "../domain/types";

export const glossaryMockStore = createMockStore<GlossaryItem[]>({
  key: "tm_glossary_v1",
  version: 1,
  label: "术语库数据",
  module: "glossary",
  createSeed: createGlossarySeed,
});

export class MockGlossaryAdapter implements GlossaryPort {
  async listTerms(): Promise<GlossaryItem[]> {
    return glossaryMockStore.get();
  }
}
