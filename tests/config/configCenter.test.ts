import { describe, expect, it } from "vitest";
import { createConfigCenterSeed } from "@/modules/config/adapters/configSeed";
import {
  applyProductRuleImport,
  applyRuleTemplate,
  getProductRuleImportDiff,
  getRuleMatches,
  updateDepartmentPermissionCeiling,
} from "@/modules/config/domain/configLogic";
import { getVisibleConfigTabs, normalizeConfigTab } from "@/modules/config/domain/configTabs";
import {
  BUILT_IN_SCENE_KEYS,
  ConfigCenterDataSchema,
  type ProductRule,
} from "@/shared/contracts/configCenter";

describe("config center shared contract", () => {
  it("accepts the seed and rejects users above the department ceiling", () => {
    const seed = createConfigCenterSeed();
    expect(ConfigCenterDataSchema.safeParse(seed).success).toBe(true);

    const invalid = structuredClone(seed);
    const auditUser = invalid.users.find((user) => user.id === "user-audit");
    expect(auditUser).toBeDefined();
    if (!auditUser) return;
    auditUser.permissions.push("entries:edit");

    expect(ConfigCenterDataSchema.safeParse(invalid).success).toBe(false);
  });

  it("rejects mixed product list modes, archived automation, missing built-in scenes, and invalid scene JSON", () => {
    const seed = createConfigCenterSeed();
    const invalid = structuredClone(seed);
    const secondRule = invalid.rules.find((rule) => rule.id === "atlas-rule-1");
    expect(secondRule).toBeDefined();
    if (!secondRule) return;
    secondRule.mode = "blacklist";
    const archivedAutomation = invalid.automation.find((item) => item.productId === "legacy");
    expect(archivedAutomation).toBeDefined();
    if (!archivedAutomation) return;
    archivedAutomation.enabled = true;
    invalid.scenes = invalid.scenes.filter((scene) => scene.key !== BUILT_IN_SCENE_KEYS[0]);
    const invalidScene = invalid.scenes[0];
    expect(invalidScene).toBeDefined();
    if (!invalidScene) return;
    invalidScene.schemaJson = "{";

    const result = ConfigCenterDataSchema.safeParse(invalid);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.length).toBeGreaterThanOrEqual(4);
    }
  });

  it("rejects enabled rules whose three-dimension intersection is empty", () => {
    const invalid = createConfigCenterSeed();
    const rule = invalid.rules.find((item) => item.id === "atlas-rule-0");
    expect(rule).toBeDefined();
    if (!rule) return;
    rule.spaces = [];
    const result = ConfigCenterDataSchema.safeParse(invalid);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.message.includes("AND 交集为空"))).toBe(
        true
      );
    }
  });

  it("keeps the environment tab in development and normalizes stale production tab state", () => {
    expect(getVisibleConfigTabs(true).map((tab) => tab.id)).toContain("environment");
    expect(getVisibleConfigTabs(false).map((tab) => tab.id)).not.toContain("environment");
    expect(normalizeConfigTab("environment", false)).toBe("permissions");
  });
});

describe("config center domain behavior", () => {
  it("clips user permissions when lowering a department ceiling and keeps read-only departments locked", () => {
    const seed = createConfigCenterSeed();
    const clipped = updateDepartmentPermissionCeiling(seed, "translation", "entries:review", false);
    expect(clipped.affectedUsers).toEqual(["周审校"]);
    expect(clipped.data.users.find((user) => user.id === "user-reviewer")?.permissions).toEqual([
      "entries:read",
      "entries:edit",
    ]);

    const readOnly = updateDepartmentPermissionCeiling(seed, "testing", "entries:edit", true);
    expect(readOnly.data).toBe(seed);
    expect(readOnly.affectedUsers).toEqual([]);
  });

  it("applies a rule's space, content, and language dimensions as AND", () => {
    const seed = createConfigCenterSeed();
    const rule = seed.rules.find((item) => item.id === "atlas-rule-0");
    expect(rule).toBeDefined();
    if (!rule) return;
    const matches = getRuleMatches(rule, seed.sampleEntries);
    expect(matches.length).toBeGreaterThan(0);
    expect(
      matches.every(
        (entry) =>
          rule.spaces.includes(entry.space) &&
          rule.contentLevels.includes(entry.contentLevel) &&
          rule.languages.includes(entry.language)
      )
    ).toBe(true);
    expect(getRuleMatches({ ...rule, languages: [] }, seed.sampleEntries)).toEqual([]);
  });

  it("computes stable-id import diffs and replaces changed rows while preserving other products", () => {
    const seed = createConfigCenterSeed();
    const existing = seed.rules.filter((rule) => rule.productId === "atlas");
    const firstRule = existing[0];
    const secondRule = existing[1];
    const thirdRule = existing[2];
    expect(firstRule).toBeDefined();
    expect(secondRule).toBeDefined();
    expect(thirdRule).toBeDefined();
    if (!firstRule || !secondRule || !thirdRule) return;
    const changed = { ...firstRule, name: "修改后的规则" };
    const added: ProductRule = { ...secondRule, id: "atlas-rule-new", number: 7 };
    const incoming = [changed, thirdRule, added];

    expect(getProductRuleImportDiff(seed.rules, incoming, "atlas")).toMatchObject({
      added: [added],
      changed: [changed],
      unchanged: [thirdRule],
    });
    const merged = applyProductRuleImport(seed.rules, incoming, "atlas");
    expect(merged.find((rule) => rule.id === changed.id)?.name).toBe("修改后的规则");
    expect(merged.some((rule) => rule.id === added.id)).toBe(true);
    expect(merged.some((rule) => rule.productId === "orion")).toBe(true);
    expect(
      merged.filter((rule) => rule.productId === "atlas").every((rule) => rule.mode === "whitelist")
    ).toBe(true);
  });

  it("dispatches selected template rules across products with target branches", () => {
    const seed = createConfigCenterSeed();
    const template = {
      ...seed.templates[0],
      ruleNumbers: [0, 2],
      targetProductIds: ["orion", "legacy"],
    };
    expect(template).toBeDefined();
    if (!template) return;

    const result = applyRuleTemplate(seed.rules, template, "atlas", seed.products);

    expect(result.appliedProductIds).toEqual(["orion", "legacy"]);
    expect(result.appliedRuleCount).toBe(4);
    expect(result.missingRuleNumbers).toEqual([]);
    for (const productId of template.targetProductIds) {
      const expectedProduct = seed.products.find((product) => product.id === productId);
      const sourceRule = seed.rules.find((rule) => rule.productId === "atlas" && rule.number === 0);
      const appliedRule = result.rules.find(
        (rule) => rule.productId === productId && rule.number === 0
      );
      expect(expectedProduct).toBeDefined();
      expect(sourceRule).toBeDefined();
      expect(appliedRule).toMatchObject({
        productId,
        branch: expectedProduct?.branch,
        mode: "whitelist",
        spaces: sourceRule?.spaces,
        contentLevels: sourceRule?.contentLevels,
        languages: sourceRule?.languages,
      });
    }
  });
});
