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
    return structuredClone([...PRODUCT_TREE_SEED]);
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
    const updated = applyExternalEntryPatch(productId, entryId, patch, { markDirty: true });
    if (!updated) {
      throw new Error(`Entry ${entryId} not found in product ${productId}`);
    }
    return updated;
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
