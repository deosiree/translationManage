import { configCenterMockStore } from "@/modules/config/adapters/mockConfigAdapter";
import {
  applyExternalEntryPatch,
  listProductEntriesMerged,
} from "@/modules/entries/adapters/mockEntriesAdapter";
import type {
  EntryReviewApprovalResult,
  EntryReviewCandidate,
} from "@/shared/contracts/entryReview";
import { createMockStore } from "@/shared/mock/storage";
import { type CrossPageSelection, resolveSelectedIds } from "@/shared/selection/crossPageSelection";
import {
  ARCHIVED_PRODUCT_IDS,
  normalizeGlossaryScope,
  SIMILARITY_DEFAULT_THRESHOLD,
  SIMILARITY_DEFAULT_TOP_K,
  sortAndGroupConflicts,
} from "../domain/constants";
import type { GlossaryPort, GlossaryScopeContext } from "../domain/port";
import {
  buildOrphanRecordsFromClusters,
  buildSimilarityByField,
  buildTermClusters,
  type ClusterSourceItem,
  editSimilarity,
  entryTermPool,
  tokenTermPool,
} from "../domain/similarityEngine";
import type {
  AcceptClusterCandidatePayload,
  ClusterDiscoveryState,
  CreateTokenTermPayload,
  EntryConflictFilter,
  EntryConflictItem,
  EntryConflictPageResult,
  EntryConflictQueryParams,
  EntryTermFilter,
  EntryTermQueryParams,
  EntryTermRecord,
  GlossaryOverviewStats,
  GlossaryProductOption,
  GlossaryQaLanguage,
  OrphanCleanupState,
  OrphanDisposition,
  PagedResult,
  QaActionResult,
  QaScopeNode,
  SimilarityCandidate,
  SimilarityCluster,
  SimilarityDisposition,
  SimilarityObjectKind,
  SimilarityQueryParams,
  SimilarTermQueryParams,
  SimilarTermResult,
  TermClusterQueryParams,
  TermRelationRecord,
  TokenClusterBucket,
  TokenConflictFilter,
  TokenConflictItem,
  TokenConflictPageResult,
  TokenConflictQueryParams,
  TokenTermFilter,
  TokenTermQueryParams,
  TokenTermRecord,
  UpdateTokenTermPayload,
} from "../domain/types";
import {
  buildMockRelations,
  getGeneratedEntryConflicts,
  getGeneratedEntryTerms,
  getGeneratedLargeClusterFixture,
  getGeneratedOrphanTerms,
  getGeneratedTokenConflicts,
  getGeneratedTokenTerms,
  getGlossaryProductOptions,
  getInitialClusterCandidates,
  getManualDiscoveryExtraCandidates,
} from "./glossaryGenerator";

export interface GlossaryPatchStoreState {
  entryTermPatches: Record<string, string>;
  entryTermReferencePatches: Record<string, number>;
  deletedEntryTermIds: string[];
  addedEntryTerms: EntryTermRecord[];

  resolvedEntryConflictIds: string[];
  rejectedEntryConflictIds: string[];
  exemptEntryConflictIds: string[];
  tweakedEntryTranslates: Record<string, string>;

  addedTokenTerms: TokenTermRecord[];
  tokenTermPatches: Record<string, UpdateTokenTermPayload>;
  deletedTokenTermIds: string[];

  clusterCandidateStatus: Record<string, "pending" | "accepted" | "ignored">;
  clusterRunCount: number;
  lastClusterAt: string;

  resolvedTokenConflictIds: string[];
  rejectedTokenConflictIds: string[];
  exemptTokenConflictIds: string[];
  dynamicTokenConflicts: TokenConflictItem[];
  dynamicEntryConflicts: EntryConflictItem[];

  weeklyAutoResolvedCount: number;
  syncedToEntriesByProduct: Record<string, number>;

  // v0.3 相似检查 / 空挂清理 / 销警边界
  similarityDispositions: Record<string, SimilarityDisposition>;
  orphanDispositions: Record<string, OrphanDisposition>;
  tokenOrphanDispositions: Record<string, OrphanDisposition>;
  clusterDispositions: Record<string, SimilarityDisposition>;
}

function createInitialGlossaryPatchState(): GlossaryPatchStoreState {
  return {
    entryTermPatches: {},
    entryTermReferencePatches: {},
    deletedEntryTermIds: [],
    addedEntryTerms: [],

    resolvedEntryConflictIds: [],
    rejectedEntryConflictIds: [],
    exemptEntryConflictIds: [],
    tweakedEntryTranslates: {},

    addedTokenTerms: [],
    tokenTermPatches: {},
    deletedTokenTermIds: [],

    clusterCandidateStatus: {},
    clusterRunCount: 0,
    lastClusterAt: "2026-12-14 02:00",

    resolvedTokenConflictIds: [],
    rejectedTokenConflictIds: [],
    exemptTokenConflictIds: [],
    dynamicTokenConflicts: [],
    dynamicEntryConflicts: [],

    weeklyAutoResolvedCount: 62,
    syncedToEntriesByProduct: {},

    similarityDispositions: {},
    orphanDispositions: {},
    tokenOrphanDispositions: {},
    clusterDispositions: {},
  };
}

export const glossaryMockStore = createMockStore<GlossaryPatchStoreState>({
  key: "tm_glossary_v1",
  version: 5,
  label: "术语库数据",
  module: "glossary",
  createSeed: createInitialGlossaryPatchState,
});

function getEntryModuleName(entry: { entrySource: string; diFileName: string }): string {
  const segments = entry.entrySource.replaceAll("\\", "/").split("/").filter(Boolean);
  const fileName = segments.at(-1) ?? entry.diFileName;
  const modulePath =
    segments.length > 1 ? segments.slice(0, -1).join("/") : fileName.replace(/\.[^.]+$/, "");
  return modulePath || entry.diFileName;
}

function getEntryModuleId(productId: string, entry: { entrySource: string; diFileName: string }) {
  return `${productId}:${getEntryModuleName(entry)}`;
}

function paginate<T>(items: readonly T[], page: number, pageSize: number): PagedResult<T> {
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(items.length / safeSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    total: items.length,
    page: safePage,
    pageSize: safeSize,
  };
}

function paginateConflictGroups<T extends { groupKey: string }>(
  items: readonly T[],
  page: number,
  pageSize: number
): PagedResult<T> & { groupTotal: number } {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    const group = grouped.get(item.groupKey) ?? [];
    group.push(item);
    grouped.set(item.groupKey, group);
  }

  const groups = Array.from(grouped.values());
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(groups.length / safeSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * safeSize;
  return {
    items: groups.slice(start, start + safeSize).flat(),
    total: items.length,
    groupTotal: groups.length,
    page: safePage,
    pageSize: safeSize,
  };
}

function inDepartmentScope(
  visibleScope: EntryTermRecord["visibleScope"],
  scopeCtx: GlossaryScopeContext
): boolean {
  if (scopeCtx.canSwitchScope) return true;
  return visibleScope === normalizeGlossaryScope(scopeCtx.userDepartment);
}

function deptReferenceOf(term: { referenceCount: number; deptReferenceCount?: number }): number {
  return term.deptReferenceCount ?? term.referenceCount;
}

/** 部门范围内全库词条池（含空挂），供全库聚类与空挂清理共用。 */
function buildEntryClusterPool(
  state: GlossaryPatchStoreState,
  scopeCtx: GlossaryScopeContext
): ClusterSourceItem[] {
  const deleted = new Set(state.deletedEntryTermIds);
  const active: ClusterSourceItem[] = getMergedEntryTerms(state)
    .filter((term) => inDepartmentScope(term.visibleScope, scopeCtx))
    .map((term) => ({
      id: term.id,
      text: term.term,
      translate: term.translate,
      language: term.language,
      comment: term.comment,
      visibleScope: term.visibleScope,
      referenceCount: deptReferenceOf(term),
    }));
  const orphans: ClusterSourceItem[] = getGeneratedOrphanTerms()
    .filter((seed) => !deleted.has(seed.id))
    .filter((seed) => inDepartmentScope(seed.visibleScope, scopeCtx))
    .map((seed) => ({
      id: seed.id,
      text: seed.term,
      translate: seed.translate,
      language: seed.language,
      comment: seed.comment,
      visibleScope: seed.visibleScope,
      referenceCount: 0,
    }));
  const largeClusterFixture = getGeneratedLargeClusterFixture()
    .filter((item) => !deleted.has(item.id))
    .filter((item) => inDepartmentScope(item.visibleScope, scopeCtx));
  return [...active, ...orphans, ...largeClusterFixture];
}

function buildTokenClusterPool(
  state: GlossaryPatchStoreState,
  scopeCtx: GlossaryScopeContext
): ClusterSourceItem[] {
  return getMergedTokenTerms(state)
    .filter((term) => inDepartmentScope(term.visibleScope, scopeCtx))
    .map((term) => ({
      id: term.id,
      text: term.token,
      translate: term.standardTranslate,
      language: term.language,
      comment: term.comment,
      visibleScope: term.visibleScope,
      referenceCount: deptReferenceOf(term),
    }));
}

function clustersFor(
  state: GlossaryPatchStoreState,
  params: { objectKind?: "entry" | "token" },
  scopeCtx: GlossaryScopeContext,
  forceRebuild = false
): { clusters: ReturnType<typeof buildTermClusters>; pool: ClusterSourceItem[] } {
  const isToken = params.objectKind === "token";
  const settings = getGlossaryClusterSettings();
  const pool = isToken
    ? buildTokenClusterPool(state, scopeCtx)
    : buildEntryClusterPool(state, scopeCtx);
  const cached = isToken ? tokenClusterCache.get("token") : entryClusterCache.get("entry");
  let clusters: ReturnType<typeof buildTermClusters>;
  if (
    !forceRebuild &&
    cached &&
    cached.threshold === settings.threshold &&
    cached.orphanRatioThreshold === settings.orphanRatioThreshold &&
    cached.checkOptions.useComment === settings.checkOptions.useComment &&
    cached.checkOptions.useLanguage === settings.checkOptions.useLanguage &&
    cached.checkOptions.languages.join(",") === settings.checkOptions.languages.join(",") &&
    cached.poolSignature === poolSignature(pool)
  ) {
    clusters = cached.clusters;
  } else {
    clusters = buildTermClusters(pool, settings.threshold, settings.orphanRatioThreshold, true, {
      ...settings.checkOptions,
      ...(forceRebuild ? { forceRebuild: true } : {}),
    });
    const entry = {
      threshold: settings.threshold,
      orphanRatioThreshold: settings.orphanRatioThreshold,
      checkOptions: settings.checkOptions,
      poolSignature: poolSignature(pool),
      clusters,
    };
    if (isToken) tokenClusterCache.set("token", entry);
    else entryClusterCache.set("entry", entry);
  }
  return {
    clusters: clusters.map((cluster) => ({
      ...cluster,
      languages: [...cluster.languages],
      members: cluster.members.map((member) => ({ ...member })),
      ...(cluster.matchedMemberIds ? { matchedMemberIds: [...cluster.matchedMemberIds] } : {}),
      status: state.clusterDispositions[cluster.id] ?? "pending",
    })),
    pool,
  };
}

const entryClusterCache = new Map<
  string,
  {
    threshold: number;
    orphanRatioThreshold: number;
    checkOptions: ReturnType<typeof getGlossaryClusterSettings>["checkOptions"];
    poolSignature: string;
    clusters: ReturnType<typeof buildTermClusters>;
  }
>();
const tokenClusterCache = new Map<
  string,
  {
    threshold: number;
    orphanRatioThreshold: number;
    checkOptions: ReturnType<typeof getGlossaryClusterSettings>["checkOptions"];
    poolSignature: string;
    clusters: ReturnType<typeof buildTermClusters>;
  }
>();

function poolSignature(pool: readonly ClusterSourceItem[]): string {
  return pool
    .map(
      (item) =>
        `${item.id}\u0001${item.text}\u0001${item.translate}\u0001${item.language}\u0001${item.comment}\u0001${item.visibleScope}\u0001${item.referenceCount}`
    )
    .join("\u0002");
}

function getGlossaryClusterSettings() {
  const scene = configCenterMockStore
    .get()
    .vectorScenes.find((item) => item.key === "glossary.cluster_qc");
  if (!scene || scene.key !== "glossary.cluster_qc") {
    throw new Error("配置中心缺少固定场景 glossary.cluster_qc");
  }
  return {
    threshold: Math.round(scene.threshold * 100),
    orphanRatioThreshold: scene.clusterOptions.orphanRatioThreshold,
    checkOptions: {
      useComment: scene.clusterOptions.useComment,
      useLanguage: scene.clusterOptions.useLanguage,
      languages: scene.clusterOptions.languages,
    },
  };
}

function filterWritableProducts<T extends { productId: string }>(items: readonly T[]): T[] {
  return items.filter((item) => !ARCHIVED_PRODUCT_IDS.has(item.productId));
}

function matchesClusterFilter(
  member: SimilarityCluster["members"][number],
  filter: TermClusterQueryParams["filter"]
): boolean {
  const keyword = filter.keyword?.trim().toLocaleLowerCase() ?? "";
  const term = filter.term?.trim().toLocaleLowerCase() ?? "";
  const translate = filter.translate?.trim().toLocaleLowerCase() ?? "";
  return (
    (!keyword ||
      `${member.text} ${member.translate} ${member.comment}`
        .toLocaleLowerCase()
        .includes(keyword)) &&
    (!term || member.text.toLocaleLowerCase().includes(term)) &&
    (!translate || member.translate.toLocaleLowerCase().includes(translate))
  );
}

function getMergedEntryTerms(state: GlossaryPatchStoreState): EntryTermRecord[] {
  const deleted = new Set(state.deletedEntryTermIds);
  const combined = [...state.addedEntryTerms, ...getGeneratedEntryTerms()];
  return combined
    .filter((item) => !deleted.has(item.id))
    .map((item) => {
      const patchedTranslate = state.entryTermPatches[item.id];
      return {
        ...item,
        ...(patchedTranslate !== undefined ? { translate: patchedTranslate } : {}),
        ...(state.entryTermReferencePatches[item.id] !== undefined
          ? { referenceCount: state.entryTermReferencePatches[item.id] }
          : {}),
      };
    });
}

function filterEntryTerms(
  terms: readonly EntryTermRecord[],
  filter: EntryTermFilter,
  scopeCtx: GlossaryScopeContext
): EntryTermRecord[] {
  const lockedScope = scopeCtx.canSwitchScope
    ? filter.visibleScope || ""
    : normalizeGlossaryScope(scopeCtx.userDepartment);
  const q = filter.keyword?.trim().toLowerCase() ?? "";
  const commentQuery = filter.comment?.trim().toLowerCase() ?? "";

  return terms.filter((item) => {
    if (lockedScope && item.visibleScope !== lockedScope) {
      return false;
    }
    if (filter.language && item.language !== filter.language) {
      return false;
    }
    if (commentQuery && !item.comment.toLowerCase().includes(commentQuery)) {
      return false;
    }
    if (
      q &&
      !item.term.toLowerCase().includes(q) &&
      !item.translate.toLowerCase().includes(q) &&
      !item.reviewer.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });
}

function getMergedEntryConflicts(
  state: GlossaryPatchStoreState,
  productId: string
): EntryConflictItem[] {
  const resolved = new Set(state.resolvedEntryConflictIds);
  const rejected = new Set(state.rejectedEntryConflictIds);
  const exempt = new Set(state.exemptEntryConflictIds);

  const entryById = new Map(listProductEntriesMerged(productId).map((entry) => [entry.id, entry]));
  return [
    ...state.dynamicEntryConflicts.filter((item) => item.productId === productId),
    ...getGeneratedEntryConflicts(productId),
  ]
    .filter((item) => !resolved.has(item.id))
    .map((item) => {
      const tweaked = state.tweakedEntryTranslates[item.id];
      const entry = entryById.get(item.entryId);
      return {
        ...item,
        ...(entry
          ? {
              module: getEntryModuleName(entry),
              tag: entry.tag,
              dictionaryName: entry.diFileName,
              version: getGlossaryProductOptions()
                .find((product) => product.id === productId)
                ?.path.split(" / ")
                .at(-1),
              updater: entry.updater,
              updatedAt: entry.updatedAt,
            }
          : {}),
        productTranslate: tweaked ?? item.productTranslate,
        translateStatus: rejected.has(item.id) ? "rejected" : item.translateStatus,
        exempt: exempt.has(item.id),
      };
    });
}

function filterEntryConflicts(
  merged: readonly EntryConflictItem[],
  filter: EntryConflictFilter
): EntryConflictItem[] {
  const q = filter.keyword?.trim().toLowerCase() ?? "";
  const entryLookupByProduct = new Map<
    string,
    Map<string, ReturnType<typeof listProductEntriesMerged>[number]>
  >();
  const findEntry = (productId: string, entryId: string) => {
    let lookup = entryLookupByProduct.get(productId);
    if (!lookup) {
      lookup = new Map(listProductEntriesMerged(productId).map((entry) => [entry.id, entry]));
      entryLookupByProduct.set(productId, lookup);
    }
    return lookup.get(entryId);
  };
  return merged.filter((item) => {
    if (
      filter.productIds &&
      filter.productIds.length > 0 &&
      !filter.productIds.includes(item.productId)
    )
      return false;
    if (filter.selectedIds && !filter.selectedIds.includes(item.id)) return false;
    if (filter.excludedIds?.includes(item.id)) return false;
    if (item.language !== filter.language) {
      return false;
    }
    const inExemptView = filter.view === "exempt";
    if (item.exempt !== inExemptView) {
      return false;
    }
    if (filter.translateStatusFilter && item.translateStatus !== filter.translateStatusFilter) {
      return false;
    }
    if (filter.moduleIds && filter.moduleIds.length > 0) {
      const entry = findEntry(item.productId, item.entryId);
      const moduleId = entry
        ? getEntryModuleId(item.productId, entry)
        : `${item.productId}:unknown`;
      if (!filter.moduleIds.includes(moduleId)) return false;
    }
    if (
      q &&
      !item.term.toLowerCase().includes(q) &&
      !item.comment.toLowerCase().includes(q) &&
      !item.productTranslate.toLowerCase().includes(q) &&
      !item.standardTranslate.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });
}

function getMergedTokenTerms(state: GlossaryPatchStoreState): TokenTermRecord[] {
  const deleted = new Set(state.deletedTokenTermIds);
  const combined = [...state.addedTokenTerms, ...getGeneratedTokenTerms()];
  return combined
    .filter((item) => !deleted.has(item.id))
    .map((item) => {
      const patch = state.tokenTermPatches[item.id];
      return patch ? { ...item, ...patch } : item;
    });
}

function filterTokenTerms(
  terms: readonly TokenTermRecord[],
  filter: TokenTermFilter,
  scopeCtx: GlossaryScopeContext
): TokenTermRecord[] {
  const lockedScope = scopeCtx.canSwitchScope
    ? filter.visibleScope || ""
    : normalizeGlossaryScope(scopeCtx.userDepartment);
  const q = filter.keyword?.trim().toLowerCase() ?? "";

  return terms.filter((item) => {
    if (lockedScope && item.visibleScope !== lockedScope) {
      return false;
    }
    if (filter.language && item.language !== filter.language) {
      return false;
    }
    if (filter.modules && filter.modules.length > 0 && !filter.modules.includes(item.domain)) {
      return false;
    }
    if (
      filter.comment &&
      !item.comment.toLocaleLowerCase().includes(filter.comment.trim().toLocaleLowerCase())
    ) {
      return false;
    }
    if (
      q &&
      !item.token.toLowerCase().includes(q) &&
      !item.standardTranslate.toLowerCase().includes(q) &&
      !item.forbiddenTranslates.some((f) => f.toLowerCase().includes(q))
    ) {
      return false;
    }
    return true;
  });
}

function getMergedTokenConflicts(
  state: GlossaryPatchStoreState,
  productId: string
): TokenConflictItem[] {
  const resolved = new Set(state.resolvedTokenConflictIds);
  const rejected = new Set(state.rejectedTokenConflictIds);
  const exempt = new Set(state.exemptTokenConflictIds);
  const dynamicForProduct = state.dynamicTokenConflicts.filter((c) => c.productId === productId);

  return [...dynamicForProduct, ...getGeneratedTokenConflicts(productId)]
    .filter((item) => !resolved.has(item.id))
    .map((item) => ({
      ...item,
      translateStatus: rejected.has(item.id) ? "rejected" : item.translateStatus,
      exempt: exempt.has(item.id),
    }));
}

function filterTokenConflicts(
  merged: readonly TokenConflictItem[],
  filter: TokenConflictFilter
): TokenConflictItem[] {
  const q = filter.keyword?.trim().toLowerCase() ?? "";
  const entryLookupByProduct = new Map<
    string,
    Map<string, ReturnType<typeof listProductEntriesMerged>[number]>
  >();
  const findEntry = (productId: string, entryId: string) => {
    let lookup = entryLookupByProduct.get(productId);
    if (!lookup) {
      lookup = new Map(listProductEntriesMerged(productId).map((entry) => [entry.id, entry]));
      entryLookupByProduct.set(productId, lookup);
    }
    return lookup.get(entryId);
  };
  return merged.filter((item) => {
    if (
      filter.productIds &&
      filter.productIds.length > 0 &&
      !filter.productIds.includes(item.productId)
    )
      return false;
    if (filter.selectedIds && !filter.selectedIds.includes(item.id)) return false;
    if (filter.excludedIds?.includes(item.id)) return false;
    if (item.language !== filter.language) {
      return false;
    }
    const inExemptView = filter.view === "exempt";
    if (item.exempt !== inExemptView) {
      return false;
    }
    if (filter.tokenId && item.tokenId !== filter.tokenId) {
      return false;
    }
    if (filter.moduleIds && filter.moduleIds.length > 0) {
      const entry = findEntry(item.productId, item.entryId);
      const moduleId = entry
        ? getEntryModuleId(item.productId, entry)
        : `${item.productId}:unknown`;
      if (!filter.moduleIds.includes(moduleId)) return false;
    }
    if (
      q &&
      !item.term.toLowerCase().includes(q) &&
      !item.token.toLowerCase().includes(q) &&
      !item.productTranslate.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });
}

function getEntryConflictsForFilter(
  state: GlossaryPatchStoreState,
  filter: EntryConflictFilter
): EntryConflictItem[] {
  const productIds = filter.productIds?.length ? filter.productIds : [filter.productId];
  return productIds.flatMap((productId) => getMergedEntryConflicts(state, productId));
}

function getTokenConflictsForFilter(
  state: GlossaryPatchStoreState,
  filter: TokenConflictFilter
): TokenConflictItem[] {
  const productIds = filter.productIds?.length ? filter.productIds : [filter.productId];
  return productIds.flatMap((productId) => getMergedTokenConflicts(state, productId));
}

function buildQaScopeTree(): QaScopeNode[] {
  const companies = new Map<string, Map<string, QaScopeNode>>();
  for (const product of getGlossaryProductOptions()) {
    const [companyName = "公司", departmentName = "部门"] = product.path.split(" / ");
    let departments = companies.get(companyName);
    if (!departments) {
      departments = new Map();
      companies.set(companyName, departments);
    }
    let department = departments.get(departmentName);
    if (!department) {
      department = {
        id: `dept:${companyName}:${departmentName}`,
        name: departmentName,
        kind: "department",
        children: [],
      };
      departments.set(departmentName, department);
    }
    const entries = listProductEntriesMerged(product.id);
    const modules = new Map<string, string>();
    for (const entry of entries) {
      const moduleName = getEntryModuleName(entry);
      modules.set(moduleName, moduleName);
    }
    department.children?.push({
      id: product.id,
      name: product.name,
      kind: "product",
      children: Array.from(modules.keys())
        .sort()
        .map((moduleName) => ({
          id: `${product.id}:${moduleName}`,
          name: `${product.name}/${moduleName}`,
          kind: "module",
        })),
    });
  }
  return Array.from(companies, ([companyName, departments]) => ({
    id: `company:${companyName}`,
    name: companyName,
    kind: "company" as const,
    children: Array.from(departments.values()),
  }));
}

function buildClusterState(state: GlossaryPatchStoreState): ClusterDiscoveryState {
  const baseCandidates = getInitialClusterCandidates();
  const extraCandidates = state.clusterRunCount > 0 ? getManualDiscoveryExtraCandidates() : [];
  const candidates = [...baseCandidates, ...extraCandidates].map((c) => ({
    ...c,
    status: state.clusterCandidateStatus[c.id] ?? c.status,
  }));

  return {
    snapshot: {
      lastRunAt: state.lastClusterAt,
      scannedProductCount: 3,
      scannedEntryCount: 3003,
      pendingCandidateCount: candidates.filter((c) => c.status === "pending").length,
      runCount: state.clusterRunCount,
    },
    candidates,
  };
}

export class MockGlossaryAdapter implements GlossaryPort {
  async getOverviewStats(scopeCtx: GlossaryScopeContext): Promise<GlossaryOverviewStats> {
    const state = glossaryMockStore.get();
    const entryTerms = filterEntryTerms(getMergedEntryTerms(state), {}, scopeCtx);
    const entryConflicts = getMergedEntryConflicts(state, "prod-develop").filter(
      (c) => !c.exempt && c.language === "english"
    );
    const tokenTerms = filterTokenTerms(getMergedTokenTerms(state), {}, scopeCtx);
    const clusterState = buildClusterState(state);
    const tokenConflicts = getMergedTokenConflicts(state, "prod-develop").filter(
      (c) => !c.exempt && c.language === "english"
    );
    const syncedToEntriesTotal = Object.values(state.syncedToEntriesByProduct).reduce(
      (sum, v) => sum + v,
      0
    );

    return {
      entryTermCount: entryTerms.length,
      entryConflictPendingCount: entryConflicts.length,
      tokenTermCount: tokenTerms.length,
      clusterPendingCount: clusterState.snapshot.pendingCandidateCount,
      tokenConflictPendingCount: tokenConflicts.length,
      weeklyAutoResolvedCount: state.weeklyAutoResolvedCount,
      syncedToEntriesTotal,
    };
  }

  async listProductOptions(): Promise<GlossaryProductOption[]> {
    return [...getGlossaryProductOptions()];
  }

  async getQaScopeTree(): Promise<QaScopeNode[]> {
    return buildQaScopeTree();
  }

  async querySimilarEntryTerms(
    params: SimilarTermQueryParams,
    scope: GlossaryScopeContext
  ): Promise<SimilarTermResult<EntryTermRecord>[]> {
    const keyword = params.keyword.trim();
    if (!keyword) return [];
    const threshold = Math.min(90, Math.max(50, params.threshold));
    const compareByComment = params.field === "comment";
    const compareByTranslation =
      params.field !== undefined && params.field !== "term" && !compareByComment;
    return filterEntryTerms(
      getMergedEntryTerms(glossaryMockStore.get()),
      {
        ...(params.language ? { language: params.language } : {}),
        ...(params.comment !== undefined ? { comment: params.comment } : {}),
        ...(params.visibleScope !== undefined ? { visibleScope: params.visibleScope } : {}),
      },
      scope
    )
      .map((term) => ({
        term,
        similarity: compareByComment
          ? editSimilarity(keyword, term.comment)
          : compareByTranslation
            ? editSimilarity(keyword, term.translate)
            : editSimilarity(keyword, term.term),
      }))
      .filter((result) => result.similarity >= threshold)
      .sort(
        (left, right) =>
          right.similarity - left.similarity || left.term.term.localeCompare(right.term.term)
      );
  }

  async querySimilarTokenTerms(
    params: SimilarTermQueryParams,
    scope: GlossaryScopeContext
  ): Promise<SimilarTermResult<TokenTermRecord>[]> {
    const keyword = params.keyword.trim();
    if (!keyword) return [];
    const threshold = Math.min(90, Math.max(50, params.threshold));
    const compareByComment = params.field === "comment";
    const compareByTranslation =
      params.field !== undefined && params.field !== "term" && !compareByComment;
    return filterTokenTerms(
      getMergedTokenTerms(glossaryMockStore.get()),
      {
        ...(params.language ? { language: params.language } : {}),
        ...(params.comment !== undefined ? { comment: params.comment } : {}),
        ...(params.visibleScope !== undefined ? { visibleScope: params.visibleScope } : {}),
        ...(params.modules !== undefined ? { modules: params.modules } : {}),
      },
      scope
    )
      .map((term) => ({
        term,
        similarity: compareByComment
          ? editSimilarity(keyword, term.comment)
          : compareByTranslation
            ? editSimilarity(keyword, term.standardTranslate)
            : editSimilarity(keyword, term.token),
      }))
      .filter((result) => result.similarity >= threshold)
      .sort(
        (left, right) =>
          right.similarity - left.similarity || left.term.token.localeCompare(right.term.token)
      );
  }

  async approveEntryTranslations(
    candidates: EntryReviewCandidate[]
  ): Promise<EntryReviewApprovalResult> {
    const state = glossaryMockStore.get();
    const terms = getMergedEntryTerms(state);
    const addedTerms: EntryTermRecord[] = [];
    const referencePatches: Record<string, number> = {};
    const conflicts: EntryReviewApprovalResult["conflicts"] = [];
    const dynamicConflicts: EntryConflictItem[] = [];
    let approvedCount = 0;

    for (const candidate of candidates) {
      const translation = candidate.translation.trim();
      if (!translation) continue;
      const existing = [...addedTerms, ...terms].find(
        (term) => term.term === candidate.term && term.language === candidate.language
      );
      if (existing && existing.translate.trim() !== translation) {
        const rows = getMergedEntryConflicts(state, candidate.productId).filter(
          (item) => item.term === candidate.term && item.language === candidate.language
        );
        const matching = rows.find(
          (item) =>
            item.entryId === candidate.entryId && item.productTranslate.trim() === translation
        );
        const conflictId =
          matching?.id ??
          `ec-review-${candidate.productId}-${candidate.entryId}-${candidate.language}`;
        if (!matching) {
          const productName =
            getGlossaryProductOptions().find((item) => item.id === candidate.productId)?.name ??
            candidate.productId;
          const dynamicConflict: EntryConflictItem = {
            id: conflictId,
            productId: candidate.productId,
            productName,
            entryId: candidate.entryId,
            term: candidate.term,
            comment: candidate.comment,
            source: candidate.source,
            language: candidate.language as GlossaryQaLanguage,
            productTranslate: translation,
            standardTermId: existing.id,
            standardTranslate: existing.translate,
            referenceCount: existing.referenceCount,
            translateStatus: "pending_review",
            exempt: false,
          };
          dynamicConflicts.push(dynamicConflict);
        }
        conflicts.push({ productId: candidate.productId, entryId: candidate.entryId, conflictId });
        continue;
      }

      if (existing) {
        referencePatches[existing.id] =
          (referencePatches[existing.id] ?? existing.referenceCount) + 1;
      } else {
        const id = `review-${candidate.productId}-${candidate.entryId}`;
        addedTerms.push({
          id,
          term: candidate.term,
          translate: translation,
          language: candidate.language,
          visibleScope: normalizeGlossaryScope(undefined),
          reviewer: candidate.updater,
          referenceCount: 1,
          comment: candidate.comment,
          updatedAt: candidate.updatedAt,
        });
      }
      if (!ARCHIVED_PRODUCT_IDS.has(candidate.productId)) {
        applyExternalEntryPatch(
          candidate.productId,
          candidate.entryId,
          { translateStatus: "approved" },
          { markDirty: false }
        );
      }
      approvedCount += 1;
    }

    if (
      addedTerms.length > 0 ||
      Object.keys(referencePatches).length > 0 ||
      dynamicConflicts.length > 0
    ) {
      glossaryMockStore.update((current) => ({
        ...current,
        addedEntryTerms: [...addedTerms, ...current.addedEntryTerms],
        entryTermReferencePatches: {
          ...current.entryTermReferencePatches,
          ...referencePatches,
        },
        dynamicEntryConflicts: [...dynamicConflicts, ...current.dynamicEntryConflicts],
      }));
    }
    return { approvedCount, conflicts };
  }

  async queryEntryTerms(params: EntryTermQueryParams): Promise<PagedResult<EntryTermRecord>> {
    const state = glossaryMockStore.get();
    const filtered = filterEntryTerms(getMergedEntryTerms(state), params.filter, {
      userDepartment: params.userDepartment,
      canSwitchScope: params.canSwitchScope,
    });
    return paginate(filtered, params.page, params.pageSize);
  }

  async updateEntryTermTranslate(id: string, translate: string): Promise<EntryTermRecord> {
    const trimmed = translate.trim();
    if (!trimmed) {
      throw new Error("翻译内容不能为空");
    }
    const nextState = glossaryMockStore.update((cur) => ({
      ...cur,
      entryTermPatches: {
        ...cur.entryTermPatches,
        [id]: trimmed,
      },
    }));
    const updated = getMergedEntryTerms(nextState).find((item) => item.id === id);
    if (!updated) {
      throw new Error(`未找到术语 ${id}`);
    }
    return updated;
  }

  async deleteEntryTerms(
    selection: CrossPageSelection,
    filter: EntryTermFilter,
    scopeCtx: GlossaryScopeContext
  ): Promise<{ deletedCount: number }> {
    const state = glossaryMockStore.get();
    const filtered = filterEntryTerms(getMergedEntryTerms(state), filter, scopeCtx);
    const targetIds = resolveSelectedIds(selection, filtered);
    if (targetIds.length === 0) {
      return { deletedCount: 0 };
    }
    const targetSet = new Set(targetIds);
    glossaryMockStore.update((cur) => ({
      ...cur,
      addedEntryTerms: cur.addedEntryTerms.filter((item) => !targetSet.has(item.id)),
      deletedEntryTermIds: Array.from(new Set([...cur.deletedEntryTermIds, ...targetIds])),
    }));
    return { deletedCount: targetIds.length };
  }

  async listTermRelations(termId: string, kind: "entry" | "token"): Promise<TermRelationRecord[]> {
    const state = glossaryMockStore.get();
    if (kind === "entry") {
      const term = getMergedEntryTerms(state).find((item) => item.id === termId);
      if (!term) return [];
      return buildMockRelations(term.id, term.term, term.translate, term.referenceCount);
    }
    const token = getMergedTokenTerms(state).find((item) => item.id === termId);
    if (!token) return [];
    return buildMockRelations(token.id, token.token, token.standardTranslate, token.referenceCount);
  }

  async queryEntryConflicts(params: EntryConflictQueryParams): Promise<EntryConflictPageResult> {
    const state = glossaryMockStore.get();
    const merged = getEntryConflictsForFilter(state, params.filter);
    const byLang = merged.filter((item) => item.language === params.filter.language);
    const pendingCount = byLang.filter((item) => !item.exempt).length;
    const exemptCount = byLang.filter((item) => item.exempt).length;

    const filtered = filterEntryConflicts(merged, params.filter);
    const grouped = sortAndGroupConflicts(filtered);
    const paged = paginateConflictGroups(grouped, params.page, params.pageSize);

    return {
      ...paged,
      pendingCount,
      exemptCount,
      weeklyAutoResolvedCount: state.weeklyAutoResolvedCount,
      syncedToEntriesCount: state.syncedToEntriesByProduct[params.filter.productId] ?? 0,
    };
  }

  async alignEntryConflictsToStandard(
    selection: CrossPageSelection,
    filter: EntryConflictFilter
  ): Promise<QaActionResult> {
    const state = glossaryMockStore.get();
    const filtered = filterEntryConflicts(getEntryConflictsForFilter(state, filter), filter);
    const selectedIds = new Set(resolveSelectedIds(selection, filtered));
    const chosen = filterWritableProducts(filtered.filter((item) => selectedIds.has(item.id)));
    if (chosen.length === 0) {
      return { affectedCount: 0, syncedToEntriesCount: 0, productId: filter.productId };
    }

    for (const item of chosen) {
      applyExternalEntryPatch(
        item.productId,
        item.entryId,
        {
          translations: { [item.language]: item.standardTranslate },
          translateStatus: "approved",
        },
        { markDirty: true }
      );
    }

    const updatedState = glossaryMockStore.update((cur) => {
      const prevSynced = cur.syncedToEntriesByProduct[filter.productId] ?? 0;
      const chosenIds = chosen.map((c) => c.id);
      const chosenSet = new Set(chosenIds);
      return {
        ...cur,
        resolvedEntryConflictIds: Array.from(
          new Set([...cur.resolvedEntryConflictIds, ...chosenIds])
        ),
        rejectedEntryConflictIds: cur.rejectedEntryConflictIds.filter((id) => !chosenSet.has(id)),
        exemptEntryConflictIds: cur.exemptEntryConflictIds.filter((id) => !chosenSet.has(id)),
        weeklyAutoResolvedCount: cur.weeklyAutoResolvedCount + chosen.length,
        syncedToEntriesByProduct: {
          ...cur.syncedToEntriesByProduct,
          [filter.productId]: prevSynced + chosen.length,
        },
      };
    });

    return {
      affectedCount: chosen.length,
      syncedToEntriesCount: updatedState.syncedToEntriesByProduct[filter.productId] ?? 0,
      productId: filter.productId,
    };
  }

  async updateStandardFromEntryConflicts(
    selection: CrossPageSelection,
    filter: EntryConflictFilter
  ): Promise<QaActionResult> {
    const state = glossaryMockStore.get();
    const filtered = filterEntryConflicts(getEntryConflictsForFilter(state, filter), filter);
    const selectedIds = new Set(resolveSelectedIds(selection, filtered));
    const chosen = filtered.filter((item) => selectedIds.has(item.id));
    if (chosen.length === 0) {
      return { affectedCount: 0 };
    }

    glossaryMockStore.update((cur) => {
      const nextPatches = { ...cur.entryTermPatches };
      for (const item of chosen) {
        nextPatches[item.standardTermId] = item.productTranslate;
      }
      const chosenIds = chosen.map((c) => c.id);
      const chosenSet = new Set(chosenIds);
      return {
        ...cur,
        entryTermPatches: nextPatches,
        resolvedEntryConflictIds: Array.from(
          new Set([...cur.resolvedEntryConflictIds, ...chosenIds])
        ),
        rejectedEntryConflictIds: cur.rejectedEntryConflictIds.filter((id) => !chosenSet.has(id)),
        exemptEntryConflictIds: cur.exemptEntryConflictIds.filter((id) => !chosenSet.has(id)),
        weeklyAutoResolvedCount: cur.weeklyAutoResolvedCount + chosen.length,
      };
    });

    return { affectedCount: chosen.length };
  }

  async rejectEntryConflicts(
    selection: CrossPageSelection,
    filter: EntryConflictFilter
  ): Promise<QaActionResult> {
    const state = glossaryMockStore.get();
    const filtered = filterEntryConflicts(getEntryConflictsForFilter(state, filter), filter);
    const selectedIds = new Set(resolveSelectedIds(selection, filtered));
    const chosen = filterWritableProducts(filtered.filter((item) => selectedIds.has(item.id)));
    if (chosen.length === 0) {
      return { affectedCount: 0 };
    }

    for (const item of chosen) {
      applyExternalEntryPatch(
        item.productId,
        item.entryId,
        { translateStatus: "rejected" },
        { markDirty: false }
      );
    }

    glossaryMockStore.update((cur) => ({
      ...cur,
      rejectedEntryConflictIds: Array.from(
        new Set([...cur.rejectedEntryConflictIds, ...chosen.map((c) => c.id)])
      ),
    }));

    return { affectedCount: chosen.length };
  }

  async exemptEntryConflicts(
    selection: CrossPageSelection,
    filter: EntryConflictFilter,
    exempt: boolean
  ): Promise<QaActionResult> {
    const state = glossaryMockStore.get();
    const filtered = filterEntryConflicts(getEntryConflictsForFilter(state, filter), filter);
    const chosenIds = resolveSelectedIds(selection, filtered);
    if (chosenIds.length === 0) {
      return { affectedCount: 0 };
    }
    const chosenSet = new Set(chosenIds);

    glossaryMockStore.update((cur) => {
      const nextExempt = exempt
        ? Array.from(new Set([...cur.exemptEntryConflictIds, ...chosenIds]))
        : cur.exemptEntryConflictIds.filter((id) => !chosenSet.has(id));
      return {
        ...cur,
        exemptEntryConflictIds: nextExempt,
      };
    });

    return { affectedCount: chosenIds.length };
  }

  async tweakEntryConflict(conflictId: string, unifiedTranslate: string): Promise<QaActionResult> {
    const trimmed = unifiedTranslate.trim();
    if (!trimmed) {
      throw new Error("统一翻译不能为空");
    }

    const state = glossaryMockStore.get();
    let target: EntryConflictItem | undefined;
    for (const prod of getGlossaryProductOptions()) {
      target = getMergedEntryConflicts(state, prod.id).find((item) => item.id === conflictId);
      if (target) break;
    }
    if (!target) {
      return { affectedCount: 0 };
    }
    if (ARCHIVED_PRODUCT_IDS.has(target.productId)) {
      return { affectedCount: 0 };
    }

    applyExternalEntryPatch(
      target.productId,
      target.entryId,
      {
        translations: { [target.language]: trimmed },
        translateStatus: "approved",
      },
      { markDirty: true }
    );

    const updatedState = glossaryMockStore.update((cur) => {
      const prevSynced = cur.syncedToEntriesByProduct[target.productId] ?? 0;
      return {
        ...cur,
        entryTermPatches: {
          ...cur.entryTermPatches,
          [target.standardTermId]: trimmed,
        },
        tweakedEntryTranslates: {
          ...cur.tweakedEntryTranslates,
          [conflictId]: trimmed,
        },
        resolvedEntryConflictIds: Array.from(
          new Set([...cur.resolvedEntryConflictIds, conflictId])
        ),
        rejectedEntryConflictIds: cur.rejectedEntryConflictIds.filter((id) => id !== conflictId),
        exemptEntryConflictIds: cur.exemptEntryConflictIds.filter((id) => id !== conflictId),
        weeklyAutoResolvedCount: cur.weeklyAutoResolvedCount + 1,
        syncedToEntriesByProduct: {
          ...cur.syncedToEntriesByProduct,
          [target.productId]: prevSynced + 1,
        },
      };
    });

    return {
      affectedCount: 1,
      syncedToEntriesCount: updatedState.syncedToEntriesByProduct[target.productId] ?? 0,
      productId: target.productId,
    };
  }

  async queryTokenTerms(params: TokenTermQueryParams): Promise<PagedResult<TokenTermRecord>> {
    const state = glossaryMockStore.get();
    const filtered = filterTokenTerms(getMergedTokenTerms(state), params.filter, {
      userDepartment: params.userDepartment,
      canSwitchScope: params.canSwitchScope,
    });
    return paginate(filtered, params.page, params.pageSize);
  }

  async createTokenTerm(payload: CreateTokenTermPayload): Promise<TokenTermRecord> {
    const token = payload.token.trim();
    const standardTranslate = payload.standardTranslate.trim();
    if (!token || !standardTranslate) {
      throw new Error("词元原文和标准翻译均不能为空");
    }

    const record: TokenTermRecord = {
      id: `tok-custom-${Date.now()}`,
      token,
      standardTranslate,
      forbiddenTranslates: payload.forbiddenTranslates
        .map((w) => w.trim())
        .filter((w) => w.length > 0),
      allowedVariants: [],
      language: payload.language,
      domain: payload.domain,
      comment: payload.comment?.trim() ?? "",
      visibleScope: payload.visibleScope,
      referenceCount: 1,
      updatedAt: "2026-12-14 15:45",
    };

    glossaryMockStore.update((cur) => ({
      ...cur,
      addedTokenTerms: [record, ...cur.addedTokenTerms],
    }));

    return record;
  }

  async updateTokenTerm(id: string, patch: UpdateTokenTermPayload): Promise<TokenTermRecord> {
    const nextState = glossaryMockStore.update((cur) => ({
      ...cur,
      tokenTermPatches: {
        ...cur.tokenTermPatches,
        [id]: {
          ...cur.tokenTermPatches[id],
          ...patch,
        },
      },
    }));
    const updated = getMergedTokenTerms(nextState).find((item) => item.id === id);
    if (!updated) {
      throw new Error(`未找到词元 ${id}`);
    }
    return updated;
  }

  async deleteTokenTerms(
    selection: CrossPageSelection,
    filter: TokenTermFilter,
    scopeCtx: GlossaryScopeContext
  ): Promise<{ deletedCount: number }> {
    const state = glossaryMockStore.get();
    const filtered = filterTokenTerms(getMergedTokenTerms(state), filter, scopeCtx);
    const targetIds = resolveSelectedIds(selection, filtered);
    if (targetIds.length === 0) {
      return { deletedCount: 0 };
    }
    const targetSet = new Set(targetIds);
    glossaryMockStore.update((cur) => ({
      ...cur,
      addedTokenTerms: cur.addedTokenTerms.filter((item) => !targetSet.has(item.id)),
      deletedTokenTermIds: Array.from(new Set([...cur.deletedTokenTermIds, ...targetIds])),
    }));
    return { deletedCount: targetIds.length };
  }

  async getClusterDiscoveryState(): Promise<ClusterDiscoveryState> {
    return buildClusterState(glossaryMockStore.get());
  }

  async runClusterDiscovery(
    _scopeProductIds: string[],
    _minFrequency: number
  ): Promise<ClusterDiscoveryState> {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const nextState = glossaryMockStore.update((cur) => ({
      ...cur,
      clusterRunCount: cur.clusterRunCount + 1,
      lastClusterAt: `2026-12-14 ${hh}:${mm}`,
    }));
    return buildClusterState(nextState);
  }

  async acceptClusterCandidate(payload: AcceptClusterCandidatePayload): Promise<TokenTermRecord> {
    const state = glossaryMockStore.get();
    const candidate = buildClusterState(state).candidates.find((c) => c.id === payload.candidateId);
    if (!candidate) {
      throw new Error(`未找到推荐词元 ${payload.candidateId}`);
    }

    const selectedEn =
      payload.selectedTranslates.english || candidate.languageOptions.english[0]?.translate || "";
    const rejectedWords = payload.addRejectedToForbidden
      ? candidate.languageOptions.english
          .map((opt) => opt.translate)
          .filter((t) => t !== selectedEn)
      : [];

    let resultRecord: TokenTermRecord;
    const dynamicConflictsToInject: TokenConflictItem[] = [];

    if (payload.entityResolution === "merge_synonym" && candidate.similarExistingToken) {
      const existingId = candidate.similarExistingToken.id;
      const existing = getMergedTokenTerms(state).find((t) => t.id === existingId);
      const mergedForbidden = Array.from(
        new Set([...(existing?.forbiddenTranslates ?? []), ...rejectedWords])
      );
      const mergedVariants = Array.from(
        new Set([...(existing?.allowedVariants ?? []), candidate.token])
      );

      const nextState = glossaryMockStore.update((cur) => ({
        ...cur,
        tokenTermPatches: {
          ...cur.tokenTermPatches,
          [existingId]: {
            ...cur.tokenTermPatches[existingId],
            forbiddenTranslates: mergedForbidden,
          },
        },
        clusterCandidateStatus: {
          ...cur.clusterCandidateStatus,
          [candidate.id]: "accepted",
        },
      }));
      resultRecord =
        getMergedTokenTerms(nextState).find((t) => t.id === existingId) ??
        ({
          id: existingId,
          token: candidate.similarExistingToken.token,
          standardTranslate: selectedEn,
          forbiddenTranslates: mergedForbidden,
          allowedVariants: mergedVariants,
          language: "english",
          domain: payload.domain,
          comment: existing?.comment ?? "",
          visibleScope: payload.visibleScope,
          referenceCount: candidate.occurrenceCount,
          updatedAt: "2026-12-14 15:50",
        } satisfies TokenTermRecord);
    } else {
      const newId = `tok-cl-${candidate.id}`;
      resultRecord = {
        id: newId,
        token: candidate.token,
        standardTranslate: selectedEn,
        forbiddenTranslates: rejectedWords,
        allowedVariants: [],
        language: "english",
        domain: payload.domain,
        comment: "",
        visibleScope: payload.visibleScope,
        referenceCount: candidate.occurrenceCount,
        updatedAt: "2026-12-14 15:50",
      };

      const badWord = rejectedWords[0] || "Light Signal Board";
      const conflictSampleCount = Math.min(15, candidate.occurrenceCount);
      for (let i = 0; i < conflictSampleCount; i += 1) {
        const pad = String(i + 1).padStart(2, "0");
        const entryPad = String(900 + i).padStart(4, "0");
        dynamicConflictsToInject.push({
          id: `tc-dyn-${candidate.id}-${pad}`,
          productId: "prod-develop",
          productName: "develop",
          entryId: `prod-develop-entry-${entryPad}`,
          tokenId: newId,
          token: candidate.token,
          standardTranslate: selectedEn,
          forbiddenWord: badWord,
          term: i === 0 ? `保护动作${candidate.token}` : `${candidate.token}告警复归 #${pad}`,
          comment: "新增词元扫描命中",
          source: "alarm_ui.ts",
          language: "english",
          productTranslate: `Protection ${badWord} Alarm${i === 0 ? "" : ` #${pad}`}`,
          previewTranslate: `Protection ${selectedEn} Alarm${i === 0 ? "" : ` #${pad}`}`,
          translateStatus: "pending_review",
          exempt: false,
        });
      }

      glossaryMockStore.update((cur) => ({
        ...cur,
        addedTokenTerms: [resultRecord, ...cur.addedTokenTerms.filter((t) => t.id !== newId)],
        dynamicTokenConflicts: [
          ...dynamicConflictsToInject,
          ...cur.dynamicTokenConflicts.filter((c) => c.tokenId !== newId),
        ],
        clusterCandidateStatus: {
          ...cur.clusterCandidateStatus,
          [candidate.id]: "accepted",
        },
      }));
    }

    return resultRecord;
  }

  async ignoreClusterCandidate(candidateId: string): Promise<void> {
    glossaryMockStore.update((cur) => ({
      ...cur,
      clusterCandidateStatus: {
        ...cur.clusterCandidateStatus,
        [candidateId]: "ignored",
      },
    }));
  }

  async queryTokenConflicts(params: TokenConflictQueryParams): Promise<TokenConflictPageResult> {
    const state = glossaryMockStore.get();
    const merged = getTokenConflictsForFilter(state, params.filter);
    const byLang = merged.filter((item) => item.language === params.filter.language);
    const pendingItems = byLang.filter((item) => !item.exempt);
    const exemptItems = byLang.filter((item) => item.exempt);

    const bucketMap = new Map<string, TokenClusterBucket>();
    for (const item of params.filter.view === "exempt" ? exemptItems : pendingItems) {
      const existing = bucketMap.get(item.tokenId);
      if (existing) {
        existing.count += 1;
      } else {
        bucketMap.set(item.tokenId, {
          tokenId: item.tokenId,
          token: item.token,
          standardTranslate: item.standardTranslate,
          count: 1,
        });
      }
    }

    const filtered = filterTokenConflicts(merged, params.filter);
    const grouped = sortAndGroupConflicts(filtered, (item) => item.tokenId);
    const paged = paginateConflictGroups(grouped, params.page, params.pageSize);

    return {
      ...paged,
      pendingCount: pendingItems.length,
      exemptCount: exemptItems.length,
      buckets: Array.from(bucketMap.values()),
      weeklyAutoResolvedCount: state.weeklyAutoResolvedCount,
      syncedToEntriesCount: state.syncedToEntriesByProduct[params.filter.productId] ?? 0,
    };
  }

  async calibrateTokenConflicts(
    selection: CrossPageSelection,
    filter: TokenConflictFilter
  ): Promise<QaActionResult> {
    const state = glossaryMockStore.get();
    const filtered = filterTokenConflicts(getTokenConflictsForFilter(state, filter), filter);
    const selectedIds = new Set(resolveSelectedIds(selection, filtered));
    const chosen = filterWritableProducts(filtered.filter((item) => selectedIds.has(item.id)));
    if (chosen.length === 0) {
      return { affectedCount: 0, syncedToEntriesCount: 0, productId: filter.productId };
    }

    for (const item of chosen) {
      applyExternalEntryPatch(
        item.productId,
        item.entryId,
        {
          translations: { [item.language]: item.previewTranslate },
          translateStatus: "approved",
        },
        { markDirty: true }
      );
    }

    const updated = glossaryMockStore.update((cur) => {
      const prevSynced = cur.syncedToEntriesByProduct[filter.productId] ?? 0;
      const chosenIds = chosen.map((c) => c.id);
      const chosenSet = new Set(chosenIds);
      return {
        ...cur,
        resolvedTokenConflictIds: Array.from(
          new Set([...cur.resolvedTokenConflictIds, ...chosenIds])
        ),
        rejectedTokenConflictIds: cur.rejectedTokenConflictIds.filter((id) => !chosenSet.has(id)),
        exemptTokenConflictIds: cur.exemptTokenConflictIds.filter((id) => !chosenSet.has(id)),
        weeklyAutoResolvedCount: cur.weeklyAutoResolvedCount + chosen.length,
        syncedToEntriesByProduct: {
          ...cur.syncedToEntriesByProduct,
          [filter.productId]: prevSynced + chosen.length,
        },
      };
    });

    return {
      affectedCount: chosen.length,
      syncedToEntriesCount: updated.syncedToEntriesByProduct[filter.productId] ?? 0,
      productId: filter.productId,
    };
  }

  async acceptTokenVariants(
    selection: CrossPageSelection,
    filter: TokenConflictFilter
  ): Promise<QaActionResult> {
    const state = glossaryMockStore.get();
    const filtered = filterTokenConflicts(getTokenConflictsForFilter(state, filter), filter);
    const selectedIds = new Set(resolveSelectedIds(selection, filtered));
    const chosen = filtered.filter((item) => selectedIds.has(item.id));
    if (chosen.length === 0) {
      return { affectedCount: 0 };
    }

    const chosenIds = chosen.map((c) => c.id);
    const chosenSet = new Set(chosenIds);

    glossaryMockStore.update((cur) => ({
      ...cur,
      resolvedTokenConflictIds: Array.from(
        new Set([...cur.resolvedTokenConflictIds, ...chosenIds])
      ),
      rejectedTokenConflictIds: cur.rejectedTokenConflictIds.filter((id) => !chosenSet.has(id)),
      exemptTokenConflictIds: cur.exemptTokenConflictIds.filter((id) => !chosenSet.has(id)),
      weeklyAutoResolvedCount: cur.weeklyAutoResolvedCount + chosen.length,
    }));

    return { affectedCount: chosen.length };
  }

  async rejectTokenConflicts(
    selection: CrossPageSelection,
    filter: TokenConflictFilter
  ): Promise<QaActionResult> {
    const state = glossaryMockStore.get();
    const filtered = filterTokenConflicts(getTokenConflictsForFilter(state, filter), filter);
    const selectedIds = new Set(resolveSelectedIds(selection, filtered));
    const chosen = filterWritableProducts(filtered.filter((item) => selectedIds.has(item.id)));
    if (chosen.length === 0) {
      return { affectedCount: 0 };
    }

    for (const item of chosen) {
      applyExternalEntryPatch(
        item.productId,
        item.entryId,
        { translateStatus: "rejected" },
        { markDirty: false }
      );
    }

    glossaryMockStore.update((cur) => ({
      ...cur,
      rejectedTokenConflictIds: Array.from(
        new Set([...cur.rejectedTokenConflictIds, ...chosen.map((c) => c.id)])
      ),
    }));

    return { affectedCount: chosen.length };
  }

  async exemptTokenConflicts(
    selection: CrossPageSelection,
    filter: TokenConflictFilter,
    exempt: boolean
  ): Promise<QaActionResult> {
    const state = glossaryMockStore.get();
    const filtered = filterTokenConflicts(getTokenConflictsForFilter(state, filter), filter);
    const chosenIds = resolveSelectedIds(selection, filtered);
    if (chosenIds.length === 0) {
      return { affectedCount: 0 };
    }
    const chosenSet = new Set(chosenIds);

    glossaryMockStore.update((cur) => ({
      ...cur,
      exemptTokenConflictIds: exempt
        ? Array.from(new Set([...cur.exemptTokenConflictIds, ...chosenIds]))
        : cur.exemptTokenConflictIds.filter((id) => !chosenSet.has(id)),
    }));

    return { affectedCount: chosenIds.length };
  }

  // ⑤ v0.3 相似检查 / 空挂清理 / 销警边界 ───────────────────────────────────

  async querySimilarityCandidates(params: SimilarityQueryParams): Promise<SimilarityCandidate[]> {
    const state = glossaryMockStore.get();
    const keyword = (params.keyword ?? "").trim();
    const topK = params.topK ?? SIMILARITY_DEFAULT_TOP_K;
    const threshold = params.threshold ?? SIMILARITY_DEFAULT_THRESHOLD;
    if (!keyword) return [];

    const pool =
      params.objectKind === "entry"
        ? entryTermPool(getMergedEntryTerms(state))
        : tokenTermPool(getMergedTokenTerms(state));

    return buildSimilarityByField(pool, keyword, params.field, topK)
      .filter(
        (candidate) =>
          candidate.termSimilarity >= threshold || candidate.translateSimilarity >= threshold
      )
      .map((candidate) => ({
        ...candidate,
        status: state.similarityDispositions[candidate.id] ?? "pending",
      }));
  }

  async disposeSimilarityCandidate(
    candidateId: string,
    disposition: SimilarityDisposition
  ): Promise<QaActionResult> {
    glossaryMockStore.update((cur) => ({
      ...cur,
      similarityDispositions: { ...cur.similarityDispositions, [candidateId]: disposition },
    }));
    return { affectedCount: 1 };
  }

  async queryTermClusters(
    params: TermClusterQueryParams,
    scopeCtx: GlossaryScopeContext
  ): Promise<SimilarityCluster[]> {
    const state = glossaryMockStore.get();
    const { clusters } = clustersFor(state, params, scopeCtx);
    return clusters
      .map((cluster) => {
        const matchedMembers = cluster.members.filter((member) =>
          matchesClusterFilter(member, params.filter)
        );
        return {
          ...cluster,
          matchedMemberIds: matchedMembers.map((member) => member.id),
          matchedMemberCount: matchedMembers.length,
        };
      })
      .filter(
        (cluster) =>
          (params.includeSingletons || cluster.members.length >= 2) &&
          (params.filter.keyword || params.filter.term || params.filter.translate
            ? (cluster.matchedMemberCount ?? 0) > 0
            : true)
      );
  }

  async reclusterTerms(
    objectKind: SimilarityObjectKind,
    scopeCtx: GlossaryScopeContext
  ): Promise<SimilarityCluster[]> {
    const state = glossaryMockStore.get();
    return clustersFor(state, { objectKind }, scopeCtx, true).clusters.filter(
      (cluster) => cluster.members.length >= 2
    );
  }

  async resetIgnoredClusters(
    objectKind: SimilarityObjectKind,
    scopeCtx: GlossaryScopeContext
  ): Promise<QaActionResult> {
    const current = glossaryMockStore.get();
    const clusters = clustersFor(current, { objectKind }, scopeCtx).clusters;
    const visibleIds = new Set(clusters.map((cluster) => cluster.id));
    const ignoredIds = Object.entries(current.clusterDispositions)
      .filter(([id, disposition]) => visibleIds.has(id) && disposition === "ignore")
      .map(([id]) => id);
    if (ignoredIds.length === 0) return { affectedCount: 0 };
    glossaryMockStore.update((state) => {
      const clusterDispositions = { ...state.clusterDispositions };
      for (const id of ignoredIds) delete clusterDispositions[id];
      return { ...state, clusterDispositions };
    });
    return { affectedCount: ignoredIds.length };
  }

  async disposeCluster(
    clusterId: string,
    disposition: SimilarityDisposition
  ): Promise<QaActionResult> {
    glossaryMockStore.update((cur) => ({
      ...cur,
      clusterDispositions: { ...cur.clusterDispositions, [clusterId]: disposition },
    }));
    return { affectedCount: 1 };
  }

  async queryOrphanCleanup(
    scopeCtx: GlossaryScopeContext,
    objectKind: SimilarityObjectKind = "entry"
  ): Promise<OrphanCleanupState> {
    const state = glossaryMockStore.get();
    const { clusters, pool } = clustersFor(state, { objectKind }, scopeCtx);
    const termsById = new Map(pool.map((item) => [item.id, item]));
    const dispositionMap =
      objectKind === "token" ? state.tokenOrphanDispositions : state.orphanDispositions;
    const orphanRatioThreshold = getGlossaryClusterSettings().orphanRatioThreshold;
    const records = buildOrphanRecordsFromClusters(clusters, termsById, orphanRatioThreshold)
      .filter((record) => inDepartmentScope(record.visibleScope, scopeCtx))
      .map((record) => ({
        ...record,
        status: dispositionMap[record.id] ?? "pending",
      }));
    return { items: records, thresholds: { ratio: orphanRatioThreshold } };
  }

  async disposeOrphanTerm(
    termId: string,
    disposition: OrphanDisposition,
    objectKind: SimilarityObjectKind = "entry"
  ): Promise<QaActionResult> {
    glossaryMockStore.update((cur) => {
      const next = { ...cur };
      if (objectKind === "token") {
        next.tokenOrphanDispositions = {
          ...cur.tokenOrphanDispositions,
          [termId]: disposition,
        };
        if (disposition === "delete") {
          next.deletedTokenTermIds = Array.from(new Set([...cur.deletedTokenTermIds, termId]));
        }
        return next;
      }
      next.orphanDispositions = { ...cur.orphanDispositions, [termId]: disposition };
      if (disposition === "delete") {
        next.deletedEntryTermIds = Array.from(new Set([...cur.deletedEntryTermIds, termId]));
      }
      return next;
    });
    return { affectedCount: 1 };
  }
}
