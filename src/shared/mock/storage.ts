export interface MockStoreOptions<T> {
  key: string;
  version: number;
  label?: string;
  module?: string;
  createSeed: () => T;
}

export interface MockStoreMeta {
  key: string;
  label: string;
  module: string;
  version: number;
  itemCount: number;
}

export interface MockStore<T> {
  readonly key: string;
  readonly version: number;
  get(): T;
  set(next: T): T;
  update(updater: (current: T) => T): T;
  reset(): T;
}

interface StoredEnvelope<T> {
  version: number;
  data: T;
}

interface RegisteredStoreEntry {
  key: string;
  label: string;
  module: string;
  version: number;
  getCount: () => number;
  reset: () => void;
}

const storeRegistry = new Map<string, RegisteredStoreEntry>();

function cloneData<T>(value: T): T {
  return structuredClone(value);
}

function computeItemCount(data: unknown): number {
  if (Array.isArray(data)) {
    return data.length;
  }
  if (typeof data === "object" && data !== null && "tabs" in data) {
    const tabs = (data as { tabs?: unknown }).tabs;
    if (Array.isArray(tabs)) {
      return tabs.length;
    }
  }
  return 1;
}

/** Create a versioned localStorage-backed mock store with automatic seed recovery. */
export function createMockStore<T>(options: MockStoreOptions<T>): MockStore<T> {
  const { key, version, createSeed } = options;
  const label = options.label ?? key;
  const moduleName = options.module ?? "shared";

  function writeEnvelope(data: T): T {
    const snapshot = cloneData(data);
    if (typeof window !== "undefined") {
      const payload: StoredEnvelope<T> = { version, data: snapshot };
      window.localStorage.setItem(key, JSON.stringify(payload));
    }
    return cloneData(snapshot);
  }

  function readEnvelope(): T {
    if (typeof window === "undefined") {
      return cloneData(createSeed());
    }
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return writeEnvelope(createSeed());
    }
    try {
      const parsed = JSON.parse(raw) as Partial<StoredEnvelope<T>>;
      if (parsed && parsed.version === version && "data" in parsed && parsed.data !== undefined) {
        return cloneData(parsed.data);
      }
    } catch {
      // Corrupt JSON falls back cleanly to initial seed
    }
    return writeEnvelope(createSeed());
  }

  const store: MockStore<T> = {
    key,
    version,
    get() {
      return readEnvelope();
    },
    set(next) {
      return writeEnvelope(next);
    },
    update(updater) {
      const next = updater(readEnvelope());
      return writeEnvelope(next);
    },
    reset() {
      return writeEnvelope(createSeed());
    },
  };

  storeRegistry.set(key, {
    key,
    label,
    module: moduleName,
    version,
    getCount: () => computeItemCount(readEnvelope()),
    reset: () => {
      store.reset();
    },
  });

  return store;
}

/** List metadata and current item counts for all registered mock stores. */
export function listMockStores(): MockStoreMeta[] {
  return Array.from(storeRegistry.values()).map((entry) => ({
    key: entry.key,
    label: entry.label,
    module: entry.module,
    version: entry.version,
    itemCount: entry.getCount(),
  }));
}

/** Reset a single registered mock store by its storage key. */
export function resetMockStoreByKey(key: string): boolean {
  const entry = storeRegistry.get(key);
  if (!entry) {
    return false;
  }
  entry.reset();
  return true;
}

/** Reset all registered mock stores back to their initial seed state. */
export function resetAllMockStores(): void {
  for (const entry of storeRegistry.values()) {
    entry.reset();
  }
}
