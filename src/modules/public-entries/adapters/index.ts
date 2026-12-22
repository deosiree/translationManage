import type { PublicEntriesPort } from "../domain/port";
import { MockPublicEntriesAdapter } from "./mockPublicEntriesAdapter";

let defaultAdapter: MockPublicEntriesAdapter | null = null;

export function getPublicEntriesPort(): PublicEntriesPort {
  if (!defaultAdapter) {
    defaultAdapter = new MockPublicEntriesAdapter();
  }
  return defaultAdapter;
}

export { MockPublicEntriesAdapter, PUBLIC_ENTRIES_STORAGE_KEY } from "./mockPublicEntriesAdapter";
