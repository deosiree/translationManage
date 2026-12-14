import { describe, expect, it } from "vitest";
import { parseEnv, resolveModuleProvider } from "@/shared/config/env";

describe("shared/config/env", () => {
  it("parses default values when raw env is empty", () => {
    const parsed = parseEnv({});
    expect(parsed.authProvider).toBe("mock");
    expect(parsed.enableMockAuth).toBe(false);
    expect(parsed.dataProvider).toBe("mock");
    expect(parsed.goApiTarget).toBe("/api");
    expect(parsed.moduleProviders).toEqual({
      dashboard: "mock",
      sync: "mock",
      entries: "mock",
      glossary: "mock",
      config: "mock",
    });
  });

  it("parses string boolean 'false' strictly as false", () => {
    const disabled = parseEnv({ VITE_ENABLE_MOCK_AUTH: "false" });
    const enabled = parseEnv({ VITE_ENABLE_MOCK_AUTH: "true" });
    expect(disabled.enableMockAuth).toBe(false);
    expect(enabled.enableMockAuth).toBe(true);
  });

  it("supports module-level provider override with fallback to VITE_DATA_PROVIDER", () => {
    const parsed = parseEnv({
      VITE_DATA_PROVIDER: "mock",
      VITE_DASHBOARD_PROVIDER: "go",
      VITE_SYNC_PROVIDER: "go",
      VITE_ENTRIES_PROVIDER: "",
    });
    expect(resolveModuleProvider("dashboard", parsed)).toBe("go");
    expect(resolveModuleProvider("sync", parsed)).toBe("go");
    expect(resolveModuleProvider("entries", parsed)).toBe("mock");
    expect(parsed.moduleProviders.glossary).toBe("mock");
  });

  it("throws on invalid boolean or provider values", () => {
    expect(() => parseEnv({ VITE_ENABLE_MOCK_AUTH: "yes" })).toThrow();
    expect(() => parseEnv({ VITE_AUTH_PROVIDER: "java" })).toThrow();
  });
});
