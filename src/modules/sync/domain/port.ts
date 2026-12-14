import type { SyncBindingItem } from "./types";

export interface SyncPort {
  listBindings(): Promise<SyncBindingItem[]>;
}
