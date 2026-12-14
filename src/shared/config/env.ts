import { z } from "zod";

export const ProviderSchema = z.enum(["mock", "go"]);
export type ProviderType = z.infer<typeof ProviderSchema>;

export const BusinessModuleNameSchema = z.enum([
  "dashboard",
  "sync",
  "entries",
  "glossary",
  "config",
]);
export type BusinessModuleName = z.infer<typeof BusinessModuleNameSchema>;

const StrictBooleanEnvSchema = z
  .union([z.boolean(), z.enum(["true", "false", ""])])
  .optional()
  .transform((val) => val === true || val === "true");

const OptionalProviderSchema = z
  .union([ProviderSchema, z.literal("")])
  .optional()
  .transform((val) => (val === "mock" || val === "go" ? val : undefined));

const RawEnvSchema = z.object({
  VITE_AUTH_PROVIDER: OptionalProviderSchema,
  VITE_ENABLE_MOCK_AUTH: StrictBooleanEnvSchema,
  VITE_DATA_PROVIDER: OptionalProviderSchema,
  VITE_DASHBOARD_PROVIDER: OptionalProviderSchema,
  VITE_SYNC_PROVIDER: OptionalProviderSchema,
  VITE_ENTRIES_PROVIDER: OptionalProviderSchema,
  VITE_GLOSSARY_PROVIDER: OptionalProviderSchema,
  VITE_CONFIG_PROVIDER: OptionalProviderSchema,
  VITE_GO_API_TARGET: z.string().optional(),
});

export interface AppEnv {
  authProvider: ProviderType;
  enableMockAuth: boolean;
  dataProvider: ProviderType;
  moduleOverrides: Partial<Record<BusinessModuleName, ProviderType>>;
  moduleProviders: Record<BusinessModuleName, ProviderType>;
  goApiTarget: string;
}

/** Resolve active provider for a business module, falling back to global dataProvider. */
export function resolveModuleProvider(
  moduleName: BusinessModuleName,
  targetEnv: Pick<AppEnv, "dataProvider" | "moduleOverrides">
): ProviderType {
  return targetEnv.moduleOverrides[moduleName] ?? targetEnv.dataProvider;
}

/** Parse and validate frontend environment variables with strict boolean handling. */
export function parseEnv(raw: Record<string, unknown>): AppEnv {
  const parsed = RawEnvSchema.parse(raw);
  const dataProvider: ProviderType = parsed.VITE_DATA_PROVIDER ?? "mock";
  const moduleOverrides: Partial<Record<BusinessModuleName, ProviderType>> = {
    dashboard: parsed.VITE_DASHBOARD_PROVIDER,
    sync: parsed.VITE_SYNC_PROVIDER,
    entries: parsed.VITE_ENTRIES_PROVIDER,
    glossary: parsed.VITE_GLOSSARY_PROVIDER,
    config: parsed.VITE_CONFIG_PROVIDER,
  };

  const base = {
    authProvider: parsed.VITE_AUTH_PROVIDER ?? "mock",
    enableMockAuth: parsed.VITE_ENABLE_MOCK_AUTH,
    dataProvider,
    moduleOverrides,
    goApiTarget: parsed.VITE_GO_API_TARGET?.trim() || "/api",
  };

  return {
    ...base,
    moduleProviders: {
      dashboard: resolveModuleProvider("dashboard", base),
      sync: resolveModuleProvider("sync", base),
      entries: resolveModuleProvider("entries", base),
      glossary: resolveModuleProvider("glossary", base),
      config: resolveModuleProvider("config", base),
    },
  };
}

export const env: AppEnv = parseEnv(import.meta.env as Record<string, unknown>);
