import type { EntriesOverview } from "./types";

export interface EntriesPort {
  getOverview(): Promise<EntriesOverview>;
}
