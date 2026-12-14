import type { GlossaryItem } from "./types";

export interface GlossaryPort {
  listTerms(): Promise<GlossaryItem[]>;
}
