import { describe, expect, it } from "vitest";
import {
  applyRuleImportPlan,
  buildRuleImportPlan,
  getVisibleConfigSections,
  makeSeedConfigCenterData,
  makeSeedRules,
  normalizeLegacyConfigTab,
  resolveVisibleSection,
  saveRuleWithProductMode,
} from "@/modules/config/domain/configLogic";
import { resolveLegacyRedirectSection } from "@/modules/config/domain/configTabs";
import type { ProductRule } from "@/shared/contracts/configCenter";
import { createMockStore, resetAllMockStores } from "@/shared/mock/storage";

describe("config center mock store v7", () => {
  it("persists, resets, and recovers from version mismatch", () => {
    const store = createMockStore({
      key: "tm_config_v1_test_v7",
      version: 7,
      createSeed: makeSeedConfigCenterData,
    });
    const seed = store.get();
    expect(seed.version).toBe(3);
    expect(seed.menus.length).toBeGreaterThanOrEqual(9);
    expect(seed.users.length).toBe(4);
    expect(seed.vectorScenes.length).toBe(4);
    expect(
      seed.vectorScenes.find((scene) => scene.key === "glossary.cluster_qc")?.clusterOptions
    ).toEqual({
      useComment: true,
      useLanguage: true,
      languages: [],
      orphanRatioThreshold: 0.5,
    });
    expect(seed.archivedProductIds.length).toBeGreaterThan(0);

    // Older version payload triggers clean reseed
    window.localStorage.setItem("tm_config_v1_test_v7", JSON.stringify({ version: 6, data: {} }));
    expect(store.get().version).toBe(3);
    expect(store.get().users.length).toBe(4);
    resetAllMockStores();
    expect(store.get().vectorScenes.length).toBe(4);
  });
});

describe("rules domain invariants (INV-19)", () => {
  it("keeps product-level whitelist/blacklist mode exclusive on save", () => {
    const base: ProductRule[] = [
      {
        id: "r1",
        productId: "prod-develop",
        branch: "develop",
        number: 0,
        name: "规则 0",
        description: "",
        enabled: true,
        severity: "report",
        mode: "whitelist",
        spaces: ["界面"],
        contentLevels: ["按钮"],
        languages: ["zh-CN"],
        parameters: {},
      },
      {
        id: "r2",
        productId: "prod-develop",
        branch: "develop",
        number: 1,
        name: "规则 1",
        description: "",
        enabled: true,
        severity: "block",
        mode: "whitelist",
        spaces: ["告警"],
        contentLevels: ["标题"],
        languages: ["en-US"],
        parameters: {},
      },
    ];
    const saved = saveRuleWithProductMode(base, { ...base[0], mode: "blacklist" });
    expect(saved.every((r) => r.mode === "blacklist")).toBe(true);
  });

  it("builds import diff and rejects duplicate ids on apply", () => {
    const rules = makeSeedRules();
    const incoming = rules.map((r) => ({ ...r }));
    const plan = buildRuleImportPlan(rules, incoming, "overwrite");
    expect(plan.needsConfirm).toBe(true);
    expect(plan.rows.length).toBe(0);
    const duplicated = [...incoming, incoming[0]];
    const bad = applyRuleImportPlan(rules, duplicated, "overwrite");
    expect(bad.ok).toBe(false);
  });
});

describe("section routing and super-admin visibility (INV-17, INV-18)", () => {
  it("normalizes legacy tabs into the 4 sections", () => {
    expect(normalizeLegacyConfigTab("roles")).toBe("users");
    expect(normalizeLegacyConfigTab("permissions")).toBe("users");
    expect(normalizeLegacyConfigTab("templates")).toBe("users");
    expect(normalizeLegacyConfigTab("automation")).toBe("users");
    expect(normalizeLegacyConfigTab("vectors")).toBe("users");
    expect(normalizeLegacyConfigTab("tasks")).toBe("users");
    expect(normalizeLegacyConfigTab("dictionaries")).toBe("users");
    expect(normalizeLegacyConfigTab("menus")).toBe("menus");
    expect(normalizeLegacyConfigTab("rules")).toBe("rules");
    expect(normalizeLegacyConfigTab("environment")).toBe("environment");
    expect(normalizeLegacyConfigTab("nope")).toBeUndefined();
  });

  it("shows environment only for super admin and falls back to users", () => {
    expect(getVisibleConfigSections(true)).toEqual(["users", "menus", "rules", "environment"]);
    expect(getVisibleConfigSections(false)).toEqual(["users", "menus", "rules"]);
    expect(resolveVisibleSection("environment", false)).toBe("users");
    expect(resolveVisibleSection("environment", true)).toBe("environment");
    expect(resolveVisibleSection(undefined, true)).toBe("users");
    expect(resolveVisibleSection("menus", false)).toBe("menus");
  });

  it("resolves legacy /config redirects preserving intent", () => {
    expect(resolveLegacyRedirectSection({ tab: "environment" }, true)).toBe("environment");
    expect(resolveLegacyRedirectSection({ tab: "environment" }, false)).toBe("users");
    expect(resolveLegacyRedirectSection({ tab: "menus" }, false)).toBe("menus");
    expect(resolveLegacyRedirectSection({ product: "prod-develop" }, true)).toBe("rules");
    expect(resolveLegacyRedirectSection({ product: "prod-develop", from: "sync" }, true)).toBe(
      "users"
    );
    expect(
      resolveLegacyRedirectSection({ product: "prod-develop", tab: "roles", from: "sync" }, true)
    ).toBe("users");
  });
});
