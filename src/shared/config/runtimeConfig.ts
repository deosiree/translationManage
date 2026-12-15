import { z } from "zod";
import { create } from "zustand";
import { type BusinessModuleName, env, ProviderSchema, type ProviderType } from "./env";

export const RUNTIME_CONFIG_STORAGE_KEY = "tm_runtime_config_v1";

const RuntimeConfigStorageSchema = z.object({
  mockEnabled: z.boolean(),
  mockAuthEnabled: z.boolean().optional().default(env.enableMockAuth),
  moduleProviders: z.object({
    dashboard: ProviderSchema,
    sync: ProviderSchema,
    entries: ProviderSchema,
    glossary: ProviderSchema,
    config: ProviderSchema,
  }),
  goApiTarget: z.string().min(1),
});

type PersistedRuntimeConfig = z.infer<typeof RuntimeConfigStorageSchema>;

function buildDefaultConfig(): PersistedRuntimeConfig {
  const anyMock = Object.values(env.moduleProviders).some((p) => p === "mock");
  return {
    mockEnabled: env.dataProvider === "mock" || anyMock,
    mockAuthEnabled: env.enableMockAuth,
    moduleProviders: { ...env.moduleProviders },
    goApiTarget: env.goApiTarget,
  };
}

function loadRuntimeConfig(): PersistedRuntimeConfig {
  const fallback = buildDefaultConfig();
  if (typeof window === "undefined") {
    return fallback;
  }
  const raw = window.localStorage.getItem(RUNTIME_CONFIG_STORAGE_KEY);
  if (!raw) {
    return fallback;
  }
  try {
    const parsed = RuntimeConfigStorageSchema.safeParse(JSON.parse(raw));
    if (parsed.success) {
      return parsed.data;
    }
  } catch {
    // Corrupt runtime config falls back cleanly to env defaults
  }
  window.localStorage.removeItem(RUNTIME_CONFIG_STORAGE_KEY);
  return fallback;
}

function persistRuntimeConfig(config: PersistedRuntimeConfig): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(RUNTIME_CONFIG_STORAGE_KEY, JSON.stringify(config));
}

interface RuntimeConfigState extends PersistedRuntimeConfig {
  setMockEnabled: (enabled: boolean) => void;
  setMockAuthEnabled: (enabled: boolean) => void;
  setModuleProvider: (moduleName: BusinessModuleName, provider: ProviderType) => void;
  resetRuntimeConfig: () => void;
}

const initialRuntimeConfig = loadRuntimeConfig();

export const useRuntimeConfigStore = create<RuntimeConfigState>((set, get) => ({
  ...initialRuntimeConfig,

  setMockEnabled(enabled) {
    const nextProvider: ProviderType = enabled ? "mock" : "go";
    const nextState: PersistedRuntimeConfig = {
      mockEnabled: enabled,
      mockAuthEnabled: get().mockAuthEnabled,
      moduleProviders: {
        dashboard: nextProvider,
        sync: nextProvider,
        entries: nextProvider,
        glossary: nextProvider,
        config: nextProvider,
      },
      goApiTarget: get().goApiTarget,
    };
    persistRuntimeConfig(nextState);
    set(nextState);
  },

  setMockAuthEnabled(enabled) {
    if (!import.meta.env.DEV) {
      return;
    }
    const nextState: PersistedRuntimeConfig = {
      mockEnabled: get().mockEnabled,
      mockAuthEnabled: enabled,
      moduleProviders: { ...get().moduleProviders },
      goApiTarget: get().goApiTarget,
    };
    persistRuntimeConfig(nextState);
    set(nextState);
  },

  setModuleProvider(moduleName, provider) {
    const nextProviders: Record<BusinessModuleName, ProviderType> = {
      ...get().moduleProviders,
      [moduleName]: provider,
    };
    const nextMockEnabled = Object.values(nextProviders).some((item) => item === "mock");
    const nextState: PersistedRuntimeConfig = {
      mockEnabled: nextMockEnabled,
      mockAuthEnabled: get().mockAuthEnabled,
      moduleProviders: nextProviders,
      goApiTarget: get().goApiTarget,
    };
    persistRuntimeConfig(nextState);
    set(nextState);
  },

  resetRuntimeConfig() {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(RUNTIME_CONFIG_STORAGE_KEY);
    }
    const defaults = buildDefaultConfig();
    set(defaults);
  },
}));

/** Read the currently active provider for a business module from runtime configuration. */
export function getRuntimeModuleProvider(moduleName: BusinessModuleName): ProviderType {
  return useRuntimeConfigStore.getState().moduleProviders[moduleName];
}
