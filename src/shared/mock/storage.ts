export interface MockStoreOptions<T> {
  key: string;
  version: number;
  createSeed: () => T;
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

const resetRegistry = new Set<() => void>();

function cloneData<T>(value: T): T {
  return structuredClone(value);
}

/** Create a versioned localStorage-backed mock store with automatic seed recovery. */
export function createMockStore<T>(options: MockStoreOptions<T>): MockStore<T> {
  const { key, version, createSeed } = options;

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

  resetRegistry.add(() => {
    store.reset();
  });

  return store;
}

/** Reset all registered mock stores back to their initial seed state. */
export function resetAllMockStores(): void {
  for (const resetFn of resetRegistry) {
    resetFn();
  }
}
