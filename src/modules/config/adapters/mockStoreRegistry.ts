let registrationTask: Promise<void> | null = null;

/** Load each module that owns a mock store so the config page can list and reset all stores. */
export function ensureMockStoresRegistered(): Promise<void> {
  registrationTask ??= import("@/modules/entries/adapters")
    .then(() => import("@/modules/sync/adapters/mockSyncAdapter"))
    .then(() => undefined);

  return registrationTask;
}
