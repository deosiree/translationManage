import {
  applyExternalEntryPatch,
  listProductEntriesMerged,
} from "@/modules/entries/adapters/mockEntriesAdapter";
import { createMockStore } from "@/shared/mock/storage";
import { type CrossPageSelection, resolveSelectedIds } from "@/shared/selection/crossPageSelection";
import { normalizeGlossaryScope, sortAndGroupConflicts } from "../domain/constants";
import type { GlossaryPort, GlossaryScopeContext } from "../domain/port";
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
  GlossaryScope,
  PagedResult,
  PendingEntryFilter,
  PendingEntryQueryParams,
  PendingReviewEntryItem,
  QaActionResult,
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
  getGeneratedTokenConflicts,
  getGeneratedTokenTerms,
  getGlossaryProductOptions,
  getInitialClusterCandidates,
  getManualDiscoveryExtraCandidates,
} from "./glossaryGenerator";

export interface GlossaryPatchStoreState {
  entryTermPatches: Record<string, string>;
  deletedEntryTermIds: string[];
  addedEntryTerms: EntryTermRecord[];
  handledPendingEntryIds: string[];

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

  weeklyAutoResolvedCount: number;
  syncedToEntriesByProduct: Record<string, number>;
}

function createInitialGlossaryPatchState(): GlossaryPatchStoreState {
  return {
    entryTermPatches: {},
    deletedEntryTermIds: [],
    addedEntryTerms: [],
    handledPendingEntryIds: [],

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

    weeklyAutoResolvedCount: 62,
    syncedToEntriesByProduct: {},
  };
}

export const glossaryMockStore = createMockStore<GlossaryPatchStoreState>({
  key: "tm_glossary_v1",
  version: 2,
  label: "术语库数据",
  module: "glossary",
  createSeed: createInitialGlossaryPatchState,
});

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

function getMergedEntryTerms(state: GlossaryPatchStoreState): EntryTermRecord[] {
  const deleted = new Set(state.deletedEntryTermIds);
  const combined = [...state.addedEntryTerms, ...getGeneratedEntryTerms()];
  return combined
    .filter((item) => !deleted.has(item.id))
    .map((item) => {
      const patchedTranslate = state.entryTermPatches[item.id];
      return patchedTranslate !== undefined ? { ...item, translate: patchedTranslate } : item;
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

  return terms.filter((item) => {
    if (lockedScope && item.visibleScope !== lockedScope) {
      return false;
    }
    if (filter.language && item.language !== filter.language) {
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

function collectPendingReviewEntries(
  state: GlossaryPatchStoreState,
  filter: PendingEntryFilter
): PendingReviewEntryItem[] {
  const handled = new Set(state.handledPendingEntryIds);
  const existingTerms = new Set(getMergedEntryTerms(state).map((t) => t.term));
  const products = getGlossaryProductOptions().filter((p) => p.entryCount > 0);
  const targetProducts = filter.productId
    ? products.filter((p) => p.id === filter.productId)
    : products;

  const targetLang: GlossaryQaLanguage =
    filter.language && filter.language !== "chinese" ? filter.language : "english";
  const q = filter.keyword?.trim().toLowerCase() ?? "";
  const items: PendingReviewEntryItem[] = [];

  for (const prod of targetProducts) {
    const entries = listProductEntriesMerged(prod.id);
    for (const entry of entries) {
      if (entry.translateStatus !== "pending_review") {
        continue;
      }
      const compositeId = `${prod.id}:${entry.id}`;
      if (handled.has(compositeId) || existingTerms.has(entry.translations.chinese)) {
        continue;
      }
      const translate = entry.translations[targetLang];
      if (!translate.trim()) {
        continue;
      }
      if (
        q &&
        !entry.entry.toLowerCase().includes(q) &&
        !translate.toLowerCase().includes(q) &&
        !entry.updater.toLowerCase().includes(q)
      ) {
        continue;
      }
      items.push({
        id: compositeId,
        productId: prod.id,
        productName: prod.name,
        entryId: entry.id,
        term: entry.entry,
        translate,
        language: targetLang,
        comment: entry.comment,
        source: entry.entrySource,
        updater: entry.updater,
        updatedAt: entry.updatedAt,
      });
    }
  }
  return items;
}

function getMergedEntryConflicts(
  state: GlossaryPatchStoreState,
  productId: string
): EntryConflictItem[] {
  const resolved = new Set(state.resolvedEntryConflictIds);
  const rejected = new Set(state.rejectedEntryConflictIds);
  const exempt = new Set(state.exemptEntryConflictIds);

  return getGeneratedEntryConflicts(productId)
    .filter((item) => !resolved.has(item.id))
    .map((item) => {
      const tweaked = state.tweakedEntryTranslates[item.id];
      return {
        ...item,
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
  return merged.filter((item) => {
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
    if (filter.domain && item.domain !== filter.domain) {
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
  return merged.filter((item) => {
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
    const pendingEntries = collectPendingReviewEntries(state, {});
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
      pendingReviewEntryCount: pendingEntries.length,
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

  async queryPendingReviewEntries(
    params: PendingEntryQueryParams
  ): Promise<PagedResult<PendingReviewEntryItem>> {
    const state = glossaryMockStore.get();
    const filtered = collectPendingReviewEntries(state, params.filter);
    return paginate(filtered, params.page, params.pageSize);
  }

  async approvePendingEntries(
    selection: CrossPageSelection,
    filter: PendingEntryFilter,
    reviewerName: string,
    visibleScope: GlossaryScope
  ): Promise<{ approvedCount: number }> {
    const state = glossaryMockStore.get();
    const filtered = collectPendingReviewEntries(state, filter);
    const selectedIds = new Set(resolveSelectedIds(selection, filtered));
    const chosen = filtered.filter((item) => selectedIds.has(item.id));
    if (chosen.length === 0) {
      return { approvedCount: 0 };
    }

    const newTerms: EntryTermRecord[] = chosen.map((item, idx) => ({
      id: `e-app-${Date.now()}-${idx}`,
      term: item.term,
      translate: item.translate,
      language: item.language,
      visibleScope,
      reviewer: reviewerName,
      referenceCount: 1,
      comment: item.comment,
      updatedAt: "2026-12-14 15:40",
    }));

    for (const item of chosen) {
      applyExternalEntryPatch(
        item.productId,
        item.entryId,
        { translateStatus: "approved" },
        { markDirty: false }
      );
    }

    glossaryMockStore.update((cur) => ({
      ...cur,
      addedEntryTerms: [...newTerms, ...cur.addedEntryTerms],
      handledPendingEntryIds: [...cur.handledPendingEntryIds, ...chosen.map((item) => item.id)],
    }));

    return { approvedCount: chosen.length };
  }

  async rejectPendingEntries(
    selection: CrossPageSelection,
    filter: PendingEntryFilter
  ): Promise<{ rejectedCount: number }> {
    const state = glossaryMockStore.get();
    const filtered = collectPendingReviewEntries(state, filter);
    const selectedIds = new Set(resolveSelectedIds(selection, filtered));
    const chosen = filtered.filter((item) => selectedIds.has(item.id));
    if (chosen.length === 0) {
      return { rejectedCount: 0 };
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
      handledPendingEntryIds: [...cur.handledPendingEntryIds, ...chosen.map((item) => item.id)],
    }));

    return { rejectedCount: chosen.length };
  }

  async queryEntryConflicts(params: EntryConflictQueryParams): Promise<EntryConflictPageResult> {
    const state = glossaryMockStore.get();
    const merged = getMergedEntryConflicts(state, params.filter.productId);
    const byLang = merged.filter((item) => item.language === params.filter.language);
    const pendingCount = byLang.filter((item) => !item.exempt).length;
    const exemptCount = byLang.filter((item) => item.exempt).length;

    const filtered = filterEntryConflicts(merged, params.filter);
    const grouped = sortAndGroupConflicts(filtered);
    const paged = paginate(grouped, params.page, params.pageSize);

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
    const filtered = filterEntryConflicts(getMergedEntryConflicts(state, filter.productId), filter);
    const selectedIds = new Set(resolveSelectedIds(selection, filtered));
    const chosen = filtered.filter((item) => selectedIds.has(item.id));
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
    const filtered = filterEntryConflicts(getMergedEntryConflicts(state, filter.productId), filter);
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
    const filtered = filterEntryConflicts(getMergedEntryConflicts(state, filter.productId), filter);
    const selectedIds = new Set(resolveSelectedIds(selection, filtered));
    const chosen = filtered.filter((item) => selectedIds.has(item.id));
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
    const filtered = filterEntryConflicts(getMergedEntryConflicts(state, filter.productId), filter);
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
      throw new Error("统一译文不能为空");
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
      throw new Error("词元原文和标准译文均不能为空");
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
    const merged = getMergedTokenConflicts(state, params.filter.productId);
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
    const grouped = sortAndGroupConflicts(filtered);
    const paged = paginate(grouped, params.page, params.pageSize);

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
    const filtered = filterTokenConflicts(getMergedTokenConflicts(state, filter.productId), filter);
    const selectedIds = new Set(resolveSelectedIds(selection, filtered));
    const chosen = filtered.filter((item) => selectedIds.has(item.id));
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
    const filtered = filterTokenConflicts(getMergedTokenConflicts(state, filter.productId), filter);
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
    const filtered = filterTokenConflicts(getMergedTokenConflicts(state, filter.productId), filter);
    const selectedIds = new Set(resolveSelectedIds(selection, filtered));
    const chosen = filtered.filter((item) => selectedIds.has(item.id));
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
    const filtered = filterTokenConflicts(getMergedTokenConflicts(state, filter.productId), filter);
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
}
