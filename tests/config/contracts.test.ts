import { describe, expect, it } from "vitest";
import { makeSeedConfigCenterData } from "@/modules/config/domain/configLogic";
import {
  AutomationTaskSchema,
  ConfigCenterDataSchema,
  ConfigDepartmentSchema,
  ProductRuleSchema,
  RuleTemplateSchema,
  VECTOR_SCENE_KEYS,
  VectorBaseSchema,
  VectorSceneSchema,
  VectorWeightsSchema,
} from "@/shared/contracts/configCenter";

describe("shared/contracts/configCenter", () => {
  it("validates seed data against the Zod contract", () => {
    const parsed = ConfigCenterDataSchema.safeParse(makeSeedConfigCenterData());
    expect(parsed.success).toBe(true);
  });

  it("rejects invalid permission grants and rules", () => {
    expect(
      ConfigDepartmentSchema.safeParse({
        id: "d",
        name: "n",
        companyName: "c",
        grants: { menuIds: ["not-a-menu"], functionItemIds: [], productScopes: [] },
      }).success
    ).toBe(false);
    expect(
      ProductRuleSchema.safeParse({
        id: "r",
        productId: "p",
        branch: "b",
        number: 8,
        name: "n",
        description: "",
        enabled: true,
        mode: "whitelist",
        spaces: [],
        contentLevels: [],
        languages: [],
      }).success
    ).toBe(false);
    expect(
      RuleTemplateSchema.safeParse({
        id: "t",
        name: "t",
        description: "",
        ruleNumbers: [9],
        rules: [],
      }).success
    ).toBe(false);
  });

  it("enforces weight sum, topK range and fixed scene keys", () => {
    expect(VectorWeightsSchema.safeParse({ semanticWeight: 0.6, keywordWeight: 0.4 }).success).toBe(
      true
    );
    expect(VectorWeightsSchema.safeParse({ semanticWeight: 0.6, keywordWeight: 0.6 }).success).toBe(
      false
    );
    expect(
      VectorBaseSchema.safeParse({
        id: "vector-base",
        name: "b",
        model: "m",
        semanticWeight: 0.5,
        keywordWeight: 0.5,
        topK: 101,
        timeoutMs: 3000,
        indexState: "READY",
      }).success
    ).toBe(false);
    expect(
      VectorBaseSchema.safeParse({
        id: "vector-base",
        name: "b",
        model: "m",
        semanticWeight: 0.6,
        keywordWeight: 0.6,
        topK: 10,
        timeoutMs: 3000,
        indexState: "READY",
      }).success
    ).toBe(false);
    expect(VECTOR_SCENE_KEYS).toEqual([
      "entry.search_recommend",
      "glossary.search_recommend",
      "glossary.cluster_qc",
      "dashboard.ci_guard_disambiguation",
    ]);
    const seed = makeSeedConfigCenterData();
    const scene = seed.vectorScenes[0];
    expect(VectorSceneSchema.safeParse(scene).success).toBe(true);
    expect(VectorSceneSchema.safeParse({ ...scene, threshold: 1.5 }).success).toBe(false);
    const clusterScene = seed.vectorScenes.find((item) => item.key === "glossary.cluster_qc");
    if (!clusterScene || clusterScene.key !== "glossary.cluster_qc")
      throw new Error("cluster scene missing");
    expect(clusterScene.clusterOptions).toEqual({
      useComment: true,
      useLanguage: true,
      languages: [],
      orphanRatioThreshold: 0.5,
    });
    expect(
      VectorSceneSchema.safeParse({
        ...clusterScene,
        clusterOptions: { ...clusterScene.clusterOptions, languages: ["klingon"] },
      }).success
    ).toBe(false);
    const nonClusterScene = seed.vectorScenes.find(
      (item) => item.key === "glossary.search_recommend"
    );
    expect(nonClusterScene).toBeDefined();
    expect(
      VectorSceneSchema.safeParse({
        ...nonClusterScene,
        clusterOptions: {
          useComment: true,
          useLanguage: true,
          languages: [],
          orphanRatioThreshold: 0.5,
        },
      }).success
    ).toBe(false);
  });

  it("validates automation cadence, time and params", () => {
    const seed = makeSeedConfigCenterData();
    expect(AutomationTaskSchema.safeParse(seed.tasks[0]).success).toBe(true);
    expect(AutomationTaskSchema.safeParse({ ...seed.tasks[0], time: "24:00" }).success).toBe(false);
    expect(AutomationTaskSchema.safeParse({ ...seed.tasks[0], cadence: "hourly" }).success).toBe(
      false
    );
  });
});
