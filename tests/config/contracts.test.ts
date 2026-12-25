import { describe, expect, it } from "vitest";
import { makeSeedConfigCenterData } from "@/modules/config/domain/configLogic";
import {
  ConfigCenterDataSchema,
  ConfigMenuNodeSchema,
  ConfigSectionIdSchema,
  ConfigUserSchema,
  ProductRuleSchema,
  VECTOR_SCENE_KEYS,
  VectorBaseSchema,
  VectorSceneSchema,
  VectorWeightsSchema,
} from "@/shared/contracts/configCenter";

describe("shared/contracts/configCenter (v3 simplified)", () => {
  it("validates seed data against the v3 Zod contract with vectorScenes compat slice", () => {
    const seed = makeSeedConfigCenterData();
    const parsed = ConfigCenterDataSchema.safeParse(seed);
    expect(parsed.success).toBe(true);
    expect(seed.version).toBe(3);
    expect(seed.menus.length).toBeGreaterThanOrEqual(9);
    expect(seed.users.length).toBe(4);
    expect(seed.vectorScenes.length).toBe(4);
    expect(seed.vectorScenes.find((s) => s.key === "glossary.cluster_qc")).toBeDefined();
  });

  it("validates ConfigMenuNodeSchema invariants (INV-03)", () => {
    expect(
      ConfigMenuNodeSchema.safeParse({
        id: "dir-1",
        parentId: null,
        name: "系统目录",
        type: "directory",
        routePath: "/sys",
        perm: "",
        icon: "folder",
        sort: 10,
        isVisible: true,
        systemFixed: false,
      }).success
    ).toBe(true);

    // directory/page must start with '/'
    expect(
      ConfigMenuNodeSchema.safeParse({
        id: "page-bad",
        parentId: null,
        name: "坏路由",
        type: "page",
        routePath: "no-leading-slash",
        perm: "",
        icon: "",
        sort: 1,
        isVisible: true,
        systemFixed: false,
      }).success
    ).toBe(false);

    // function requires non-null parentId and non-empty perm
    expect(
      ConfigMenuNodeSchema.safeParse({
        id: "fn-bad-parent",
        parentId: null,
        name: "无父级功能",
        type: "function",
        routePath: "",
        perm: "demo:read",
        icon: "",
        sort: 1,
        isVisible: true,
        systemFixed: false,
      }).success
    ).toBe(false);

    expect(
      ConfigMenuNodeSchema.safeParse({
        id: "fn-bad-perm",
        parentId: "entries",
        name: "无标识功能",
        type: "function",
        routePath: "",
        perm: "",
        icon: "",
        sort: 1,
        isVisible: true,
        systemFixed: false,
      }).success
    ).toBe(false);

    expect(
      ConfigMenuNodeSchema.safeParse({
        id: "fn-ok",
        parentId: "entries",
        name: "读取词条",
        type: "function",
        routePath: "",
        perm: "entries:read",
        icon: "",
        sort: 1,
        isVisible: true,
        systemFixed: false,
      }).success
    ).toBe(true);
  });

  it("validates simplified 2D RBAC ConfigUserSchema without productScopes (INV-02)", () => {
    const validUser = {
      id: "u-1",
      username: "alice",
      displayName: "爱丽丝",
      department: "翻译科",
      email: "alice@example.com",
      status: "active",
      isSuperAdmin: false,
      grants: {
        menuIds: ["dashboard", "entries"],
        functionItemIds: ["fn-dashboard-read"],
      },
    };
    const parsed = ConfigUserSchema.safeParse(validUser);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect("productScopes" in parsed.data.grants).toBe(false);
    }

    expect(
      ConfigUserSchema.safeParse({
        ...validUser,
        status: "suspended",
      }).success
    ).toBe(false);

    expect(
      ConfigUserSchema.safeParse({
        ...validUser,
        username: "",
      }).success
    ).toBe(false);

    // Unknown fields like productScopes should be rejected in strict grant schema
    expect(
      ConfigUserSchema.safeParse({
        ...validUser,
        grants: { ...validUser.grants, productScopes: [] },
      }).success
    ).toBe(false);
  });

  it("validates ConfigSectionIdSchema (4 modules only)", () => {
    expect(ConfigSectionIdSchema.safeParse("users").success).toBe(true);
    expect(ConfigSectionIdSchema.safeParse("menus").success).toBe(true);
    expect(ConfigSectionIdSchema.safeParse("rules").success).toBe(true);
    expect(ConfigSectionIdSchema.safeParse("environment").success).toBe(true);
    expect(ConfigSectionIdSchema.safeParse("templates").success).toBe(false);
    expect(ConfigSectionIdSchema.safeParse("automation").success).toBe(false);
    expect(ConfigSectionIdSchema.safeParse("vectors").success).toBe(false);
    expect(ConfigSectionIdSchema.safeParse("permissions").success).toBe(false);
  });

  it("rejects invalid product rules", () => {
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
  });

  it("keeps vectorSchemas compatible for glossary consumer (INV-01)", () => {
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
    expect(VECTOR_SCENE_KEYS).toEqual([
      "entry.search_recommend",
      "glossary.search_recommend",
      "glossary.cluster_qc",
      "dashboard.ci_guard_disambiguation",
    ]);
    const seed = makeSeedConfigCenterData();
    const clusterScene = seed.vectorScenes.find((item) => item.key === "glossary.cluster_qc");
    if (clusterScene?.key !== "glossary.cluster_qc") {
      throw new Error("cluster scene missing");
    }
    expect(VectorSceneSchema.safeParse(clusterScene).success).toBe(true);
    expect(
      VectorSceneSchema.safeParse({
        ...clusterScene,
        clusterOptions: { ...clusterScene.clusterOptions, languages: ["klingon"] },
      }).success
    ).toBe(false);
  });
});
