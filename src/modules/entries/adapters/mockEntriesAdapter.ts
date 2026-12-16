import { getGlossaryPort } from "@/modules/glossary/adapters";
import type {
  EntryReviewApprovalResult,
  EntryReviewCandidate,
} from "@/shared/contracts/entryReview";
import { createMockStore } from "@/shared/mock/storage";
import type { EntriesPort } from "../domain/port";
import type {
  EntryEditablePatch,
  EntryLanguageCode,
  EntryPageResult,
  EntryQueryFilter,
  EntryQueryParams,
  EntryRecord,
  ProductTreeNode,
  TranslateStatus,
} from "../domain/types";
import { getGeneratedProductEntries } from "./entryGenerator";
import { PRODUCT_TREE_SEED } from "./productTreeSeed";

export interface EntriesPatchState {
  patches: Record<string, Record<string, EntryEditablePatch>>;
  dirtyByProduct: Record<string, string[]>;
}

export const entriesMockStore = createMockStore<EntriesPatchState>({
  key: "tm_entries_v1",
  version: 2,
  label: "词条列表数据",
  module: "entries",
  createSeed: () => ({ patches: {}, dirtyByProduct: {} }),
});

const textEncoder = new TextEncoder();

function getEntryModuleName(record: EntryRecord): string {
  const segments = record.entrySource.split("/").filter(Boolean);
  const fileName = segments[segments.length - 1] ?? record.diFileName;
  const modulePath =
    segments.length > 1 ? segments.slice(0, -1).join("/") : fileName.replace(/\.[^.]+$/, "");
  return modulePath || record.diFileName;
}

function addProductModules(nodes: readonly ProductTreeNode[]): ProductTreeNode[] {
  return nodes.map((node) => {
    if (node.kind === "product") {
      const counts = new Map<string, number>();
      for (const entry of listProductEntriesMerged(node.id)) {
        const moduleName = getEntryModuleName(entry);
        counts.set(moduleName, (counts.get(moduleName) ?? 0) + 1);
      }
      const modules: ProductTreeNode[] = [...counts]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([moduleName, entryCount]) => ({
          id: `${node.id}:module:${moduleName}`,
          name: moduleName,
          kind: "module",
          moduleName,
          path: `${node.path} / ${moduleName}`,
          entryCount,
        }));
      return { ...node, children: modules };
    }
    return node.children ? { ...node, children: addProductModules(node.children) } : node;
  });
}

function matchText(actual: string, expected: string | undefined, exactMatch: boolean): boolean {
  const query = expected?.trim() ?? "";
  if (!query) {
    return true;
  }
  if (exactMatch) {
    return actual === query;
  }
  return actual.toLowerCase().includes(query.toLowerCase());
}

function getTargetTranslationTexts(
  record: EntryRecord,
  language: EntryLanguageCode | "" | undefined
): string[] {
  if (language) {
    return [record.translations[language]];
  }
  return Object.values(record.translations);
}

function matchesFilter(record: EntryRecord, filter: EntryQueryFilter): boolean {
  if (filter.includeIds !== undefined && !filter.includeIds.includes(record.id)) {
    return false;
  }
  const exact = Boolean(filter.exactMatch);

  if (filter.includeIds && !filter.includeIds.includes(record.id)) {
    return false;
  }

  if (
    filter.entry?.trim() &&
    !matchText(record.entry, filter.entry, exact) &&
    !matchText(record.key, filter.entry, exact)
  ) {
    return false;
  }
  if (filter.entryStatus && record.entryStatus !== filter.entryStatus) {
    return false;
  }
  if (filter.translateStatus) {
    if (filter.translateStatus === "untranslated" && filter.language) {
      const langText = record.translations[filter.language].trim();
      if (langText.length > 0 && record.translateStatus !== "untranslated") {
        return false;
      }
    } else if (record.translateStatus !== filter.translateStatus) {
      return false;
    }
  }
  if (filter.translate?.trim()) {
    const candidates = getTargetTranslationTexts(record, filter.language);
    if (!candidates.some((text) => matchText(text, filter.translate, exact))) {
      return false;
    }
  }
  if (filter.moduleNames) {
    if (!filter.moduleNames.includes(getEntryModuleName(record))) {
      return false;
    }
  }
  if (!matchText(record.tag, filter.tag, exact)) {
    return false;
  }
  if (!matchText(record.entrySource, filter.entrySource, exact)) {
    return false;
  }
  if (!matchText(record.comment, filter.comment, exact)) {
    return false;
  }
  if (!matchText(record.diFileName, filter.diFileName, exact)) {
    return false;
  }
  if (!matchText(record.updater, filter.updater, exact)) {
    return false;
  }
  if (filter.maxByteLimit && filter.maxByteLimit > 0) {
    const limit = filter.maxByteLimit;
    const targets = filter.language
      ? [record.translations[filter.language]]
      : [
          record.translations.english,
          record.translations.russian,
          record.translations.spanish,
          record.translations.french,
        ];
    if (!targets.some((text) => textEncoder.encode(text).length > limit)) {
      return false;
    }
  }
  return true;
}

function applyEntryPatch(
  base: EntryRecord,
  patch: EntryEditablePatch | undefined,
  dirtySet: ReadonlySet<string>
): EntryRecord {
  const isDirty = dirtySet.has(base.id);
  if (!patch) {
    return isDirty ? { ...base, isDirty: true } : base;
  }
  return {
    ...base,
    comment: patch.comment ?? base.comment,
    tag: patch.tag ?? base.tag,
    translateStatus: patch.translateStatus ?? base.translateStatus,
    translations: patch.translations
      ? { ...base.translations, ...patch.translations }
      : base.translations,
    isDirty,
  };
}

/** Read merged product entries (deterministic seeds + incremental user/glossary patches). */
export function listProductEntriesMerged(productId: string): EntryRecord[] {
  const baseEntries = getGeneratedProductEntries(productId);
  const storeState = entriesMockStore.get();
  const productPatches = storeState.patches[productId] ?? {};
  const dirtySet = new Set(storeState.dirtyByProduct[productId] ?? []);
  return baseEntries.map((item) => applyEntryPatch(item, productPatches[item.id], dirtySet));
}

/** Apply an external patch (e.g. Loop 4 glossary alignment) to an entry record in entriesMockStore. */
export function applyExternalEntryPatch(
  productId: string,
  entryId: string,
  patch: EntryEditablePatch,
  options: { markDirty?: boolean } = {}
): EntryRecord | null {
  const base = getGeneratedProductEntries(productId).find((item) => item.id === entryId);
  if (!base) {
    return null;
  }

  const shouldMarkDirty = options.markDirty ?? true;
  const updatedState = entriesMockStore.update((current) => {
    const prevProductPatches = current.patches[productId] ?? {};
    const prevPatch = prevProductPatches[entryId];
    const mergedPatch: EntryEditablePatch = {
      ...prevPatch,
      ...patch,
      translations:
        prevPatch?.translations || patch.translations
          ? { ...prevPatch?.translations, ...patch.translations }
          : undefined,
    };
    const prevDirty = current.dirtyByProduct[productId] ?? [];
    const nextDirty =
      shouldMarkDirty && !prevDirty.includes(entryId) ? [...prevDirty, entryId] : prevDirty;

    return {
      patches: {
        ...current.patches,
        [productId]: {
          ...prevProductPatches,
          [entryId]: mergedPatch,
        },
      },
      dirtyByProduct: {
        ...current.dirtyByProduct,
        [productId]: nextDirty,
      },
    };
  });

  const dirtySet = new Set(updatedState.dirtyByProduct[productId] ?? []);
  return applyEntryPatch(base, updatedState.patches[productId]?.[entryId], dirtySet);
}

export class MockEntriesAdapter implements EntriesPort {
  async getProductTree(): Promise<ProductTreeNode[]> {
    return structuredClone(addProductModules(PRODUCT_TREE_SEED));
  }

  async getProductModules(productId: string): Promise<string[]> {
    const moduleNames = new Set(listProductEntriesMerged(productId).map(getEntryModuleName));
    return [...moduleNames].sort((left, right) => left.localeCompare(right));
  }

  async queryEntries(params: EntryQueryParams): Promise<EntryPageResult> {
    const merged = listProductEntriesMerged(params.productId);
    const dirtyIds = entriesMockStore.get().dirtyByProduct[params.productId] ?? [];
    const filtered = merged.filter((item) => matchesFilter(item, params.filter));

    const safePageSize = Math.max(1, params.pageSize);
    const totalPages = Math.max(1, Math.ceil(filtered.length / safePageSize));
    const safePage = Math.min(Math.max(1, params.page), totalPages);
    const start = (safePage - 1) * safePageSize;

    return {
      items: filtered.slice(start, start + safePageSize),
      total: filtered.length,
      page: safePage,
      pageSize: safePageSize,
      dirtyCount: dirtyIds.length,
    };
  }

  async updateEntryPatch(
    productId: string,
    entryId: string,
    patch: EntryEditablePatch
  ): Promise<EntryRecord> {
    const current = listProductEntriesMerged(productId).find((item) => item.id === entryId);
    const changedTranslation = Object.entries(patch.translations ?? {}).some(
      ([language, translation]) =>
        translation !== undefined &&
        translation !== current?.translations[language as EntryLanguageCode]
    );
    const normalizedPatch =
      current?.translateStatus === "rejected" && changedTranslation
        ? { ...patch, translateStatus: "pending_review" as const }
        : patch;
    const updated = applyExternalEntryPatch(productId, entryId, normalizedPatch, {
      markDirty: true,
    });
    if (!updated) {
      throw new Error(`Entry ${entryId} not found in product ${productId}`);
    }
    return updated;
  }

  async preTranslateEntries(
    productId: string,
    entryIds: string[],
    languages: readonly EntryLanguageCode[],
    status: TranslateStatus
  ): Promise<{
    updatedCount: number;
    dirtyCount: number;
    conflicts: EntryReviewApprovalResult["conflicts"];
  }> {
    if (languages.length === 0) {
      throw new Error("请至少选择一个目标语种");
    }
    const entries = listProductEntriesMerged(productId);
    const selectedIds = new Set(entryIds);
    let updatedCount = 0;
    const reviewCandidates: EntryReviewCandidate[] = [];
    for (const entry of entries) {
      if (!selectedIds.has(entry.id)) continue;
      const translations: Partial<Record<EntryLanguageCode, string>> = {};
      for (const language of languages) {
        translations[language] = `Mock ${language}: ${entry.entry}`;
      }
      applyExternalEntryPatch(productId, entry.id, { translations }, { markDirty: true });
      if (status === "approved" && languages.length > 0) {
        for (const language of languages) {
          reviewCandidates.push({
            productId,
            entryId: entry.id,
            term: entry.entry,
            language,
            translation: translations[language] ?? "",
            comment: entry.comment,
            source: entry.entrySource,
            updater: entry.updater,
            updatedAt: entry.updatedAt,
          });
        }
      } else {
        applyExternalEntryPatch(
          productId,
          entry.id,
          { translateStatus: status },
          { markDirty: true }
        );
      }
      updatedCount += 1;
    }
    const approval =
      status === "approved"
        ? await this.reviewEntryTranslations(reviewCandidates, status)
        : { approvedCount: 0, conflicts: [] };
    const dirtyCount = entriesMockStore.get().dirtyByProduct[productId]?.length ?? 0;
    return { updatedCount, dirtyCount, conflicts: approval.conflicts };
  }

  async reviewEntryTranslations(
    candidates: readonly EntryReviewCandidate[],
    status: TranslateStatus
  ): Promise<EntryReviewApprovalResult> {
    const approval =
      status === "approved"
        ? await getGlossaryPort().approveEntryTranslations([...candidates])
        : { approvedCount: 0, conflicts: [] };
    const conflictKeys = new Set(
      approval.conflicts.map((item) => `${item.productId}:${item.entryId}`)
    );
    let approvedCount = 0;
    const uniqueCandidates = new Map<string, EntryReviewCandidate>();
    for (const candidate of candidates) {
      const key = `${candidate.productId}:${candidate.entryId}`;
      if (!uniqueCandidates.has(key)) uniqueCandidates.set(key, candidate);
    }
    for (const candidate of uniqueCandidates.values()) {
      const isConflict = conflictKeys.has(`${candidate.productId}:${candidate.entryId}`);
      const candidateStatus = status === "approved" && isConflict ? "pending_review" : status;
      const updated = applyExternalEntryPatch(
        candidate.productId,
        candidate.entryId,
        { translateStatus: candidateStatus },
        { markDirty: true }
      );
      if (updated && candidateStatus === "approved") approvedCount += 1;
    }
    return { approvedCount, conflicts: approval.conflicts };
  }

  async markProductDirty(productId: string, entryIds: string[]): Promise<{ dirtyCount: number }> {
    const baseEntries = getGeneratedProductEntries(productId);
    const targetIds =
      entryIds.length > 0 ? entryIds : baseEntries.slice(0, 3).map((item) => item.id);

    const updated = entriesMockStore.update((current) => {
      const existing = new Set(current.dirtyByProduct[productId] ?? []);
      for (const id of targetIds) {
        existing.add(id);
      }
      return {
        ...current,
        dirtyByProduct: {
          ...current.dirtyByProduct,
          [productId]: Array.from(existing),
        },
      };
    });

    return { dirtyCount: updated.dirtyByProduct[productId]?.length ?? 0 };
  }

  async commitProductChanges(
    productId: string,
    _message?: string
  ): Promise<{ committedCount: number; commitHash: string }> {
    const currentDirty = entriesMockStore.get().dirtyByProduct[productId] ?? [];
    const committedCount = new Set(currentDirty).size;

    entriesMockStore.update((current) => ({
      ...current,
      dirtyByProduct: {
        ...current.dirtyByProduct,
        [productId]: [],
      },
    }));

    const commitHash = Math.random().toString(16).slice(2, 9).padEnd(7, "0");
    return { committedCount, commitHash };
  }
}
