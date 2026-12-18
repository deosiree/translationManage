import { describe, expect, it } from "vitest";
import {
  applyRuleImportPlan,
  applyTemplateImport,
  applyVectorModelChange,
  applyVectorTimeout,
  buildRuleImportPlan,
  canDeleteVectorScene,
  deriveTemplateUsage,
  effectiveGrant,
  getVisibleConfigTabs,
  intersectGrants,
  isFixedSceneKey,
  makeSeedConfigCenterData,
  makeSeedRules,
  makeSeedTemplates,
  makeSeedVectorBase,
  makeSeedVectorScenes,
  nextCopyName,
  normalizeLegacyConfigTab,
  pruneUserGrantsOnDeptShrink,
  resolveVisibleTab,
  saveRuleWithProductMode,
  validateAutomationTask,
  validateVectorWeights,
  vectorGroupScenes,
} from "@/modules/config/domain/configLogic";
import type { ProductRule } from "@/shared/contracts/configCenter";
import { VECTOR_SCENE_KEYS } from "@/shared/contracts/configCenter";
import { createMockStore, resetAllMockStores } from "@/shared/mock/storage";

describe("config center mock store v3", () => {
  it("persists, resets, and recovers from version mismatch", () => {
    const store = createMockStore({
      key: "tm_config_v1_test_v3",
      version: 3,
      createSeed: makeSeedConfigCenterData,
    });
    const seed = store.get();
    expect(seed.version).toBe(2);
    expect(seed.departments.length).toBe(8);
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
    window.localStorage.setItem("tm_config_v1_test_v3", JSON.stringify({ version: 2, data: {} }));
    expect(store.get().departments.length).toBe(8);
    resetAllMockStores();
    expect(store.get().vectorScenes.length).toBe(4);
  });
});

describe("INV-01..08 permissions", () => {
  const dept = {
    menuIds: ["dashboard", "entries", "sync"] as ("dashboard" | "entries" | "sync")[],
    functionItemIds: ["dashboard:read", "entries:read"],
    productScopes: [{ departmentId: "dept-translation", productIds: ["prod-develop"] }],
  };
  const user = {
    menuIds: ["dashboard", "entries", "config"] as ("dashboard" | "entries" | "config")[],
    functionItemIds: ["dashboard:read", "entries:read", "entries:write"],
    productScopes: [
      { departmentId: "dept-translation", productIds: ["prod-develop", "prod-cloud"] },
    ],
  };

  it("intersects menu, function item, and product scope", () => {
    const result = intersectGrants(user, dept);
    expect(result.grant.menuIds).toEqual(["dashboard", "entries"]);
    expect(result.grant.functionItemIds).toEqual(["dashboard:read", "entries:read"]);
    expect(result.grant.productScopes[0].productIds).toEqual(["prod-develop"]);
    expect(result.removedMenuIds).toEqual(["config"]);
    expect(result.removedFunctionItemIds).toEqual(["entries:write"]);
    expect(result.removedProductIds).toEqual(["prod-cloud"]);
  });

  it("prunes user grants when a department shrinks and reports the pruned list", () => {
    const seed = makeSeedConfigCenterData();
    const target = seed.departments.find((d) => d.id === "dept-translation");
    if (!target) throw new Error("seed dept missing");
    const shrunk = {
      ...target,
      grants: { ...target.grants, menuIds: ["dashboard"] as typeof target.grants.menuIds },
    };
    const result = pruneUserGrantsOnDeptShrink(shrunk, seed.users);
    expect(result.pruned.length).toBe(1);
    expect(result.pruned[0].userId).toBe("u-lin");
    expect(result.users.find((u) => u.userId === "u-lin")?.grants.menuIds).toEqual(["dashboard"]);
  });

  it("derives testing department read-only from configured grants and keeps super admin read-only", () => {
    const seed = makeSeedConfigCenterData();
    const testing = seed.departments.find((d) => d.id === "dept-testing");
    expect(testing).toBeDefined();
    expect(testing && "readOnly" in testing).toBe(false);
    expect(testing?.grants.menuIds).toEqual(["dashboard", "sync", "entries", "glossary", "config"]);
    expect(testing?.grants.functionItemIds).toEqual([
      "dashboard:read",
      "sync:read",
      "entries:read",
      "glossary:read",
      "config:read",
    ]);
    expect(testing?.grants.functionItemIds.every((id) => id.endsWith(":read"))).toBe(true);
    expect(testing?.grants.productScopes[0]?.productIds.length).toBeGreaterThan(0);
    const auditor = seed.users.find((u) => u.userId === "u-audit");
    expect(auditor && testing ? effectiveGrant(auditor, testing).functionItemIds : []).toEqual(
      testing?.grants.functionItemIds
    );
    const superAdmin = seed.users.find((u) => u.isSuperAdmin);
    expect(superAdmin?.userId).toBe("u-admin");
    expect(
      superAdmin && effectiveGrant(superAdmin, seed.departments[0]).menuIds.length
    ).toBeGreaterThan(0);
  });
});

describe("INV-09..16 rules and templates", () => {
  it("derives template usage from product rules without storing targetProductIds", () => {
    const templates = makeSeedTemplates();
    const tpl = templates[0];
    expect("targetProductIds" in tpl).toBe(false);
    const rules = makeSeedRules();
    const derived = deriveTemplateUsage(templates, rules);
    expect(derived[0].selectedByProductIds?.length).toBeGreaterThanOrEqual(0);
  });

  it("increments copy suffix", () => {
    expect(nextCopyName("新模板", [])).toBe("新模板 (1)");
    expect(nextCopyName("新模板", ["新模板 (1)"])).toBe("新模板 (2)");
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

  it("requires CONFIRM for template import", () => {
    const tpl = makeSeedTemplates()[0];
    const incoming = { ...tpl, rules: [...tpl.rules] };
    const noConfirm = applyTemplateImport(tpl, incoming, "merge", "");
    expect(noConfirm.ok).toBe(false);
    const withConfirm = applyTemplateImport(tpl, incoming, "merge", "confirm");
    expect(withConfirm.ok).toBe(true);
  });
});

describe("INV-17..20 automation", () => {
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

  it("validates task product requirement, duplicate keys and time format", () => {
    const ok = validateAutomationTask({
      scriptId: "script-sync-fallback",
      productIds: ["prod-develop"],
      params: [{ key: "strategy", value: "A" }],
      time: "03:00",
    });
    expect(ok.ok).toBe(true);
    const needsProduct = validateAutomationTask({
      scriptId: "script-sync-fallback",
      productIds: [],
      params: [],
      time: "03:00",
    });
    expect(needsProduct.ok).toBe(false);
    const dupKey = validateAutomationTask({
      scriptId: "script-glossary-check",
      productIds: [],
      params: [
        { key: "a", value: "1" },
        { key: "a", value: "2" },
      ],
      time: "02:00",
    });
    expect(dupKey.ok).toBe(false);
    expect(
      validateAutomationTask({
        scriptId: "script-glossary-check",
        productIds: [],
        params: [],
        time: "25:99",
      }).ok
    ).toBe(false);
    expect(
      validateAutomationTask(
        {
          scriptId: "script-sync-fallback",
          productIds: ["prod-base-entries"],
          params: [],
          time: "03:00",
        },
        ["prod-base-entries"]
      ).ok
    ).toBe(false);
    const seed = makeSeedConfigCenterData();
    expect(seed.tasks.every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t.time))).toBe(true);
  });
});

describe("INV-21..24 vectors", () => {
  it("keeps 4 fixed scene keys deletable=false and groups scenes", () => {
    const scenes = makeSeedVectorScenes();
    expect(scenes.map((s) => s.key)).toEqual([...VECTOR_SCENE_KEYS]);
    expect(scenes.every((s) => isFixedSceneKey(s.key) && !canDeleteVectorScene(s))).toBe(true);
    const grouped = vectorGroupScenes(scenes);
    expect(grouped.entries.length).toBe(1);
    expect(grouped.glossary.length).toBe(2);
    expect(grouped.review.length).toBe(1);
    const custom = { ...scenes[0], key: "custom.entries.1" as const };
    expect(canDeleteVectorScene(custom)).toBe(true);
  });

  it("validates weights sum to 1", () => {
    expect(validateVectorWeights(0.7, 0.3)).toBe(true);
    expect(validateVectorWeights(0.7, 0.2)).toBe(false);
    const scenes = makeSeedVectorScenes();
    expect(
      scenes.every((s) => validateVectorWeights(s.weights.semanticWeight, s.weights.keywordWeight))
    ).toBe(true);
  });

  it("marks enabled scenes STALE on model change and DEGRADED on timeout", () => {
    const base = makeSeedVectorBase();
    const scenes = makeSeedVectorScenes();
    const changed = applyVectorModelChange(base, scenes, "bge-large");
    expect(changed.base.model).toBe("bge-large");
    expect(changed.scenes.filter((s) => s.enabled).every((s) => s.indexState === "STALE")).toBe(
      true
    );
    const degraded = applyVectorTimeout(scenes, "timeout");
    expect(degraded.filter((s) => s.enabled).every((s) => s.indexState === "DEGRADED")).toBe(true);
    const recovered = applyVectorTimeout(degraded, "recover");
    expect(recovered.every((s) => s.indexState === "READY")).toBe(true);
  });
});

describe("INV-26..28 tab routing and super-admin visibility", () => {
  it("normalizes legacy tabs", () => {
    expect(normalizeLegacyConfigTab("roles")).toBe("permissions");
    expect(normalizeLegacyConfigTab("users")).toBe("permissions");
    expect(normalizeLegacyConfigTab("tasks")).toBe("automation");
    expect(normalizeLegacyConfigTab("dictionaries")).toBe("templates");
    expect(normalizeLegacyConfigTab("nope")).toBeUndefined();
  });

  it("shows environment tab only for super admin and falls back to first business tab", () => {
    expect(getVisibleConfigTabs(true)).toEqual([
      "permissions",
      "rules",
      "templates",
      "automation",
      "vectors",
      "environment",
    ]);
    expect(getVisibleConfigTabs(false)).toEqual([
      "permissions",
      "rules",
      "templates",
      "automation",
      "vectors",
    ]);
    expect(resolveVisibleTab("environment", false)).toBe("permissions");
    expect(resolveVisibleTab("environment", true)).toBe("environment");
    expect(resolveVisibleTab(undefined, true)).toBe("permissions");
    expect(resolveVisibleTab("vectors", true)).toBe("vectors");
  });
});
