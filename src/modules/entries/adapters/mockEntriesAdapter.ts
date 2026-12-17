import { getGlossaryPort } from "@/modules/glossary/adapters";
import type {
  EntryReviewApprovalResult,
  EntryReviewCandidate,
} from "@/shared/contracts/entryReview";
import { createMockStore } from "@/shared/mock/storage";
import { getEntriesConfigView } from "../domain/configConsume";
import {
  buildImportTargetIndex,
  type ImportTargetIndex,
  previewImportRows,
} from "../domain/csvExchange";
import { entryKeyOf } from "../domain/identity";
import type {
  EntriesPort,
  ImportPreviewRow,
  ImportResult,
  ImportRow,
  PreTranslateOutcome,
  PreTranslateRequest,
} from "../domain/port";
import {
  applyConflictResolutions,
  moduleNameOf,
  normalizeTranslation,
  planPreTranslate,
} from "../domain/pretranslate";
import { evaluateQualityRules, firstBlockingMessage } from "../domain/qualityRules";
import { afterContentEdit, deriveLegacyStatus, emptyReviewMap } from "../domain/reviewStatus";
import { buildRebaselineResult, createSnapshot } from "../domain/snapshot";
import type {
  EntryContentSnapshot,
  EntryEditablePatch,
  EntryLanguageCode,
  EntryPageResult,
  EntryQueryFilter,
  EntryQueryParams,
  EntryRecord,
  PreTranslateConfig,
  ProductTreeNode,
  ReviewStatus,
  SnapshotRebaselineResult,
} from "../domain/types";
import { getGeneratedProductEntries } from "./entryGenerator";
import { PRODUCT_TREE_SEED } from "./productTreeSeed";

export interface EntriesPatchState {
  /** 每产品每词条的内容补丁（仅 translations）。 */
  patches: Record<string, Record<string, EntryEditablePatch>>;
  /** 每产品每词条每语种的审核状态。 */
  reviewByLanguage: Record<
    string,
    Record<string, Partial<Record<EntryLanguageCode, ReviewStatus>>>
  >;
  /** 每个产品的未提交内容改动（词条 ID 列表）。 */
  dirtyByProduct: Record<string, string[]>;
  /** 每产品最近一次内容快照。 */
  snapshots: Record<string, EntryContentSnapshot>;
  /** 产品是否曾经建立过快照（用于区分「首次进入」与「快照丢失」门禁，M-6）。 */
  snapshotSeen: Record<string, boolean>;
}

export const entriesMockStore = createMockStore<EntriesPatchState>({
  key: "tm_entries_v1",
  version: 3,
  label: "词条列表数据",
  module: "entries",
  createSeed: () => ({
    patches: {},
    reviewByLanguage: {},
    dirtyByProduct: {},
    snapshots: {},
    snapshotSeen: {},
  }),
});

const textEncoder = new TextEncoder();

/** 「基于文件」Mock 映射表：普通文件按源词条文本映射（稳定标识缺失时按词条文本命中）。 */
const MOCK_PLAIN_FILE: Partial<Record<EntryLanguageCode, Record<string, string>>> = {
  english: {
    确认保存当前修改: "Confirm and save changes",
    画面: "Screen",
    告警: "Alarm",
  },
  russian: { 画面: "Экран", 告警: "Тревога", 确认保存当前修改: "Подтвердить и сохранить" },
  spanish: { 画面: "Pantalla", 告警: "Alarma" },
  french: { 画面: "Écran", 告警: "Alarme" },
};

/** 「基于文件 · 聚合文件」Mock 映射表：按聚合字段（词条 + Tag + Comment）命中。 */
const MOCK_AGGREGATE_FILE: Partial<Record<EntryLanguageCode, Record<string, string>>> = {
  english: {
    "画面::ui::界面": "Screen",
    "确认保存当前修改::ui::通用按钮文案": "Confirm current changes",
  },
  russian: { "画面::ui::界面": "Экран", "确认保存当前修改::ui::通用按钮文案": "Подтвердить" },
  spanish: { "画面::ui::界面": "Pantalla" },
  french: { "画面::ui::界面": "Écran" },
};

function getEntryModuleName(record: EntryRecord): string {
  return moduleNameOf(record.entrySource, record.diFileName);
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
  // 语种维度：选定语种时完整度与审核状态只筛该语种（FR-02）。
  if (filter.language) {
    const text = record.translations[filter.language];
    if (filter.completeness === "missing" && text.trim().length > 0) return false;
    if (filter.completeness === "complete" && text.trim().length === 0) return false;
    if (filter.reviewStatus && record.reviewByLanguage[filter.language] !== filter.reviewStatus) {
      return false;
    }
  }
  if (filter.translateStatus) {
    if (filter.translateStatus === "translated") {
      if (filter.language) {
        if (record.translations[filter.language].trim().length === 0) return false;
      }
    } else if (filter.translateStatus === "untranslated") {
      if (filter.language) {
        if (record.translations[filter.language].trim().length > 0) return false;
      } else if (record.translateStatus !== "untranslated") {
        return false;
      }
    } else if (record.translateStatus !== filter.translateStatus) {
      return false;
    }
  }
  if (filter.translate?.trim()) {
    const candidates = filter.language
      ? [record.translations[filter.language]]
      : Object.values(record.translations);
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
  reviewPatch: Partial<Record<EntryLanguageCode, ReviewStatus>> | undefined,
  isDirty: boolean
): EntryRecord {
  const translations = patch?.translations
    ? { ...base.translations, ...patch.translations }
    : base.translations;
  const reviewByLanguage: Record<EntryLanguageCode, ReviewStatus> = {
    ...(base.reviewByLanguage ?? emptyReviewMap()),
    ...(reviewPatch ?? {}),
  };
  return {
    ...base,
    translations,
    reviewByLanguage,
    translateStatus: deriveLegacyStatus({ translations }, reviewByLanguage),
    isDirty,
  };
}

/** Read merged product entries (deterministic seeds + content/review patches). */
export function listProductEntriesMerged(productId: string): EntryRecord[] {
  const baseEntries = getGeneratedProductEntries(productId);
  const storeState = entriesMockStore.get();
  const productPatches = storeState.patches[productId] ?? {};
  const productReviews = storeState.reviewByLanguage[productId] ?? {};
  const dirtySet = new Set(storeState.dirtyByProduct[productId] ?? []);
  return baseEntries.map((item) =>
    applyEntryPatch(item, productPatches[item.id], productReviews[item.id], dirtySet.has(item.id))
  );
}

function parseLanguagesFromPatch(patch: EntryEditablePatch): EntryLanguageCode[] {
  return patch.translations ? (Object.keys(patch.translations) as EntryLanguageCode[]) : [];
}

/**
 * 外部补丁入口（glossary 回写 / 兼容旧调用）。
 * - 只允许 translations 与审核状态字段；其余字段忽略（INV-04）
 * - 写内容 → 对应语种审核态 approved/rejected 回 pending（词条管理处规则）
 * - markDirty=false 时只改审核态、不计 dirty（INV-15）
 */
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
  const currentMerged = listProductEntriesMerged(productId).find((item) => item.id === entryId);
  const currentReview: Partial<Record<EntryLanguageCode, ReviewStatus>> = {
    ...(currentMerged?.reviewByLanguage ?? emptyReviewMap()),
    ...(entriesMockStore.get().reviewByLanguage[productId]?.[entryId] ?? {}),
  };
  const languages = parseLanguagesFromPatch(patch);
  const incomingTranslations: Partial<Record<EntryLanguageCode, string>> = {};
  for (const language of languages) {
    const next = patch.translations?.[language];
    if (next !== undefined) incomingTranslations[language] = normalizeTranslation(next);
  }
  // 只对与「当前生效值」不同的语种判定内容变更（INV-01 该语种语义，M-1）。
  const changedLanguages = languages.filter((language) => {
    const next = incomingTranslations[language];
    return (
      next !== undefined &&
      next !==
        normalizeTranslation(currentMerged?.translations[language] ?? base.translations[language])
    );
  });
  const contentChanged = changedLanguages.length > 0;
  const reviewUpdate: Partial<Record<EntryLanguageCode, ReviewStatus>> = {
    ...currentReview,
  };
  if (patch.reviewByLanguage) {
    for (const [language, status] of Object.entries(patch.reviewByLanguage)) {
      if (status) reviewUpdate[language as EntryLanguageCode] = status;
    }
  }
  if (patch.translateStatus) {
    const mapped: ReviewStatus | null =
      patch.translateStatus === "approved"
        ? "approved"
        : patch.translateStatus === "rejected"
          ? "rejected"
          : patch.translateStatus === "pending_review"
            ? "pending_review"
            : null;
    if (mapped) {
      const targets = languages.length > 0 ? languages : (["english"] as EntryLanguageCode[]);
      for (const language of targets) reviewUpdate[language] = mapped;
    }
  }
  if (contentChanged && shouldMarkDirty) {
    for (const language of changedLanguages) {
      const status = reviewUpdate[language];
      if (status) reviewUpdate[language] = afterContentEdit(status);
    }
  }

  entriesMockStore.update((current) => {
    const prevProductPatches = current.patches[productId] ?? {};
    const prevPatch = prevProductPatches[entryId];
    const mergedPatch: EntryEditablePatch = {
      translations:
        prevPatch?.translations || Object.keys(incomingTranslations).length > 0
          ? { ...prevPatch?.translations, ...incomingTranslations }
          : undefined,
      // 兼容 glossary 旧契约：patches[pid][eid].translateStatus 反映 english 审核态
      translateStatus: reviewUpdate.english ?? prevPatch?.translateStatus ?? undefined,
    };
    const prevDirty = current.dirtyByProduct[productId] ?? [];
    const seedChanged = Object.entries(mergedPatch.translations ?? {}).some(
      ([language, value]) =>
        normalizeTranslation(value) !==
        normalizeTranslation(base.translations[language as EntryLanguageCode])
    );
    const dirtySet = new Set(prevDirty);
    if (contentChanged && shouldMarkDirty) {
      if (seedChanged) dirtySet.add(entryId);
      else dirtySet.delete(entryId);
    }
    return {
      ...current,
      patches: {
        ...current.patches,
        [productId]: { ...prevProductPatches, [entryId]: mergedPatch },
      },
      reviewByLanguage: {
        ...current.reviewByLanguage,
        [productId]: {
          ...(current.reviewByLanguage[productId] ?? {}),
          [entryId]: reviewUpdate,
        },
      },
      dirtyByProduct: {
        ...current.dirtyByProduct,
        [productId]: [...dirtySet],
      },
    };
  });

  const merged = listProductEntriesMerged(productId).find((item) => item.id === entryId);
  return merged ?? null;
}

/** 词条管理处审核状态写入：不计 dirty，不改快照（INV-01/INV-02）。 */
function writeReviewState(
  productId: string,
  entryIds: readonly string[],
  language: EntryLanguageCode,
  status: ReviewStatus
): { updatedCount: number; dirtyCount: number } {
  let changed = 0;
  entriesMockStore.update((current) => {
    const productReviews = { ...(current.reviewByLanguage[productId] ?? {}) };
    changed = 0;
    for (const entryId of entryIds) {
      const prev = productReviews[entryId] ?? {};
      if (prev[language] !== status) changed += 1;
      productReviews[entryId] = { ...prev, [language]: status };
    }
    return {
      ...current,
      reviewByLanguage: {
        ...current.reviewByLanguage,
        [productId]: productReviews,
      },
    };
  });
  return {
    updatedCount: changed,
    dirtyCount: entriesMockStore.get().dirtyByProduct[productId]?.length ?? 0,
  };
}

function collectImportEntries(
  productIds: readonly string[]
): { productId: string; id: string; entry: string; comment: string }[] {
  const out: { productId: string; id: string; entry: string; comment: string }[] = [];
  for (const productId of productIds) {
    for (const entry of listProductEntriesMerged(productId)) {
      out.push({
        productId: entry.productId,
        id: entry.id,
        entry: entry.entry,
        comment: entry.comment,
      });
    }
  }
  return out;
}

function buildTargetIndex(productIds: readonly string[]): ImportTargetIndex {
  return buildImportTargetIndex(collectImportEntries(productIds));
}

function validationErrorForImportRow(
  row: ImportRow,
  target: { productId: string; entryId: string }
): string | null {
  const entry = listProductEntriesMerged(target.productId).find(
    (item) => item.id === target.entryId
  );
  if (!entry || !row.language) return null;
  const probe: EntryRecord = {
    ...entry,
    translations: {
      ...entry.translations,
      [row.language]: normalizeTranslation(row.translation),
    },
  };
  const hits = evaluateQualityRules(probe, row.language, getEntriesConfigView().qualityRules);
  return firstBlockingMessage(hits);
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

  async queryMergedEntries(
    productIds: readonly string[],
    filter: EntryQueryFilter,
    page: number,
    pageSize: number
  ): Promise<EntryPageResult> {
    const storeState = entriesMockStore.get();
    const merged: EntryRecord[] = [];
    let dirtyCount = 0;
    const productNames = new Map<string, string>();
    const collectNames = (nodes: readonly ProductTreeNode[]) => {
      for (const node of nodes) {
        if (node.kind === "product") productNames.set(node.id, node.name);
        if (node.children) collectNames(node.children);
      }
    };
    collectNames(PRODUCT_TREE_SEED);
    for (const productId of productIds) {
      dirtyCount += storeState.dirtyByProduct[productId]?.length ?? 0;
      for (const entry of listProductEntriesMerged(productId)) {
        merged.push({
          ...entry,
          sourceProductPath: productNames.get(productId) ?? productId,
        });
      }
    }
    const filtered = merged.filter((item) => matchesFilter(item, filter));
    const safePageSize = Math.max(1, pageSize);
    const totalPages = Math.max(1, Math.ceil(filtered.length / safePageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * safePageSize;
    return {
      items: filtered.slice(start, start + safePageSize),
      total: filtered.length,
      page: safePage,
      pageSize: safePageSize,
      dirtyCount,
    };
  }

  async updateEntryPatch(
    productId: string,
    entryId: string,
    patch: EntryEditablePatch
  ): Promise<EntryRecord> {
    const current = listProductEntriesMerged(productId).find((item) => item.id === entryId);
    if (!current) {
      throw new Error(`Entry ${entryId} not found in product ${productId}`);
    }
    // INV-04 写白名单：只翻译内容进入内容通道。
    const updated = applyExternalEntryPatch(
      productId,
      entryId,
      { translations: patch.translations },
      { markDirty: true }
    );
    if (!updated) {
      throw new Error(`Entry ${entryId} not found in product ${productId}`);
    }
    return updated;
  }

  async updateReviewStatuses(
    productId: string,
    entryIds: readonly string[],
    language: EntryLanguageCode,
    status: ReviewStatus
  ): Promise<{ updatedCount: number; dirtyCount: number }> {
    return writeReviewState(productId, entryIds, language, status);
  }

  async preTranslate(request: PreTranslateRequest): Promise<PreTranslateOutcome> {
    const { productIds, entryIds, languages, config, strategy, status } = request;
    if (languages.length === 0) {
      throw new Error("请至少选择一个目标语种");
    }
    const targetIds = new Set(entryIds);
    let updatedCount = 0;
    let keptBlankCount = 0;
    const writtenKeys = new Set<string>();
    const conflictItems: NonNullable<PreTranslateOutcome["conflictItems"]> = [];
    const reviewCandidates: EntryReviewCandidate[] = [];
    const needsGlossaryIndex =
      config.source === "glossary" ||
      (config.source === "combo" &&
        (config.comboConditions ?? []).some((condition) => condition.source === "glossary"));
    const glossaryIndex = needsGlossaryIndex ? await this.loadGlossaryIndex(languages) : null;

    for (const productId of productIds) {
      const entries = listProductEntriesMerged(productId).filter(
        (entry) => targetIds.size === 0 || targetIds.has(entry.id)
      );
      const items = entries.map((entry) => ({
        productId,
        entryId: entry.id,
        entryText: entry.entry,
        tag: entry.tag,
        comment: entry.comment,
        selfTranslations: entry.translations,
        sourceTranslations: buildSourceTranslations(entry, config, productId, glossaryIndex),
        languages,
        strategy,
      }));
      const plan = planPreTranslate(items);
      for (const write of plan.writes) {
        if (request.dryRun) {
          updatedCount += 1;
          continue;
        }
        const updated = applyExternalEntryPatch(
          productId,
          write.entryId,
          { translations: { [write.language]: write.value } },
          { markDirty: true }
        );
        if (!updated) continue;
        updatedCount += 1;
        writtenKeys.add(`${productId}::${write.entryId}`);
        if (status === "approved") {
          reviewCandidates.push({
            productId,
            entryId: updated.id,
            term: updated.entry,
            language: write.language,
            translation: write.value,
            comment: updated.comment,
            source: updated.entrySource,
            updater: updated.updater,
            updatedAt: updated.updatedAt,
          });
        }
      }
      keptBlankCount += plan.keptBlank.length;
      for (const conflict of plan.conflicts) {
        conflictItems.push({
          productId: conflict.productId,
          entryId: conflict.entryId,
          language: conflict.language,
          entryText: conflict.entryText,
          tag: conflict.tag,
          comment: conflict.comment,
          sourceTranslation: conflict.sourceTranslation,
          selfTranslation: conflict.selfTranslation,
        });
      }
    }

    if (!request.dryRun && status === "approved" && reviewCandidates.length > 0) {
      await this.reviewEntryTranslations(reviewCandidates, status);
    } else if (!request.dryRun && status !== "pending_review") {
      // 仅对实际产生写入的行写审核态（Minor-5）。
      for (const productId of productIds) {
        const writtenEntries = listProductEntriesMerged(productId).filter((entry) =>
          writtenKeys.has(`${productId}::${entry.id}`)
        );
        for (const entry of writtenEntries) {
          for (const language of languages) {
            writeReviewState(productId, [entry.id], language, status);
          }
        }
      }
    }
    const dirtyTotal = productIds.reduce(
      (sum, productId) => sum + (entriesMockStore.get().dirtyByProduct[productId]?.length ?? 0),
      0
    );
    return {
      updatedCount,
      dirtyCount: dirtyTotal,
      conflicts: [],
      conflictItems,
      keptBlankCount,
    };
  }

  /** 加载术语库标准术语索引：key = 语种 + 身份证（词条 + Comment）。 */
  private async loadGlossaryIndex(
    languages: readonly EntryLanguageCode[]
  ): Promise<Map<string, string>> {
    const index = new Map<string, string>();
    try {
      const glossary = getGlossaryPort();
      for (const language of languages) {
        const page = await glossary.queryEntryTerms({
          filter: { language },
          page: 1,
          pageSize: 5000,
          userDepartment: "",
          canSwitchScope: true,
        });
        for (const term of page.items) {
          index.set(
            `${term.language}::${JSON.stringify([term.term.trim(), term.comment.trim()])}`,
            term.translate
          );
        }
      }
    } catch {
      // 术语库不可用时无命中，预翻译不写入。
    }
    return index;
  }

  async reviewEntryTranslations(
    candidates: readonly EntryReviewCandidate[],
    status: ReviewStatus
  ): Promise<EntryReviewApprovalResult> {
    const approval: EntryReviewApprovalResult =
      status === "approved"
        ? await getGlossaryPort().approveEntryTranslations([...candidates])
        : { approvedCount: 0, conflicts: [] };
    const conflictKeys = new Set(
      approval.conflicts.map((item) => `${item.productId}:${item.entryId}`)
    );
    const grouped = new Map<
      string,
      { productId: string; entryId: string; languages: Set<EntryLanguageCode> }
    >();
    for (const candidate of candidates) {
      const key = `${candidate.productId}::${candidate.entryId}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.languages.add(candidate.language);
      } else {
        grouped.set(key, {
          productId: candidate.productId,
          entryId: candidate.entryId,
          languages: new Set([candidate.language]),
        });
      }
    }
    let approvedCount = 0;
    for (const group of grouped.values()) {
      const isConflict = conflictKeys.has(`${group.productId}:${group.entryId}`);
      const appliedStatus: ReviewStatus =
        status === "approved" && isConflict ? "pending_review" : status;
      for (const language of group.languages) {
        writeReviewState(group.productId, [group.entryId], language, appliedStatus);
      }
      if (appliedStatus === "approved") approvedCount += 1;
    }
    return { approvedCount, conflicts: approval.conflicts };
  }

  async writebackReviewStatus(
    productId: string,
    entryId: string,
    language: EntryLanguageCode,
    status: ReviewStatus
  ): Promise<void> {
    writeReviewState(productId, [entryId], language, status);
  }

  async ensureSnapshot(productId: string): Promise<EntryContentSnapshot> {
    const existing = entriesMockStore.get().snapshots[productId];
    if (existing) {
      entriesMockStore.update((current) => ({
        ...current,
        snapshotSeen: { ...current.snapshotSeen, [productId]: true },
      }));
      return existing;
    }
    const snapshot = createSnapshot(
      productId,
      listProductEntriesMerged(productId),
      new Date().toISOString()
    );
    entriesMockStore.update((current) => ({
      ...current,
      snapshots: { ...current.snapshots, [productId]: snapshot },
      snapshotSeen: { ...current.snapshotSeen, [productId]: true },
    }));
    return snapshot;
  }

  async getSnapshot(productId: string): Promise<EntryContentSnapshot | null> {
    return entriesMockStore.get().snapshots[productId] ?? null;
  }

  /** 该产品此前是否已建过快照（true 且 getSnapshot 为 null ⇒ 快照丢失，进入缺快照门禁）。 */
  hasSeenSnapshot(productId: string): boolean {
    return Boolean(entriesMockStore.get().snapshotSeen[productId]);
  }

  /** 每次拉取更新快照，并用旧快照行级 hash 与当前内容逐条比对（M-4/M-5）。 */ async rebaselineSnapshot(
    productId: string
  ): Promise<SnapshotRebaselineResult> {
    const entries = listProductEntriesMerged(productId);
    const previous = entriesMockStore.get().snapshots[productId] ?? null;
    const snapshot = createSnapshot(productId, entries, new Date().toISOString());
    entriesMockStore.update((current) => ({
      ...current,
      snapshots: { ...current.snapshots, [productId]: snapshot },
    }));
    return buildRebaselineResult(previous, snapshot, entries);
  }

  async previewImport(rows: readonly ImportRow[]): Promise<ImportPreviewRow[]> {
    // 导入目标范围：产品树中所有产品（不硬编码三个大产品，Minor-4）。
    const productIds: string[] = [];
    const walk = (nodes: readonly ProductTreeNode[]) => {
      for (const node of nodes) {
        if (node.kind === "product") productIds.push(node.id);
        if (node.children) walk(node.children);
      }
    };
    walk(PRODUCT_TREE_SEED);
    const index = buildTargetIndex(productIds);
    const allowedLanguages = getEntriesConfigView().targetLanguages;
    const preview = previewImportRows(rows, {
      index,
      allowedLanguages,
      validationError: validationErrorForImportRow,
    });
    return preview;
  }

  async importTranslations(rows: readonly ImportPreviewRow[]): Promise<ImportResult> {
    const applied = rows.filter((row) => row.kind === "update");
    for (const row of applied) {
      if (!row.productId || !row.entryId || !row.language) continue;
      applyExternalEntryPatch(
        row.productId,
        row.entryId,
        { translations: { [row.language]: normalizeTranslation(row.translation) } },
        { markDirty: true }
      );
    }
    const dirtyByProduct: Record<string, number> = {};
    const state = entriesMockStore.get();
    for (const [productId, ids] of Object.entries(state.dirtyByProduct)) {
      dirtyByProduct[productId] = ids.length;
    }
    return {
      appliedCount: applied.length,
      failedRows: rows.filter((row) => row.kind !== "update"),
      dirtyByProduct,
    };
  }
}

/** 依据预翻译来源与策略，拼出每个词条的「来源翻译」映射。 */
function buildSourceTranslations(
  entry: EntryRecord,
  config: PreTranslateConfig,
  productId: string,
  glossaryIndex: Map<string, string> | null
): Partial<Record<EntryLanguageCode, string>> {
  const result: Partial<Record<EntryLanguageCode, string>> = {};
  switch (config.source) {
    case "glossary": {
      // 术语库身份证 = 词条 + Comment（命中即用，无优先级）
      for (const language of config.languages) {
        const key = `${language}::${JSON.stringify([entry.entry.trim(), entry.comment.trim()])}`;
        result[language] = glossaryIndex?.get(key) ?? "";
      }
      return result;
    }
    case "product": {
      const sourceIds = (config.productSourceIds ?? []).filter((id) => id !== productId);
      for (const sourceId of sourceIds) {
        const match = findProductSourceMatch(entry, sourceId);
        if (!match) continue;
        for (const language of config.languages) {
          if (!result[language]) result[language] = match.translations[language] ?? "";
        }
      }
      return result;
    }
    case "machine": {
      for (const language of config.languages) {
        result[language] = `[${config.machineEngine ?? "deepl"}] ${entry.entry}`;
      }
      return result;
    }
    case "file": {
      // 普通文件按稳定标识匹配 / 聚合文件按聚合字段匹配（Mock：可解析的固定映射表）。
      const fileSources = config.fileTab === "aggregate" ? MOCK_AGGREGATE_FILE : MOCK_PLAIN_FILE;
      const rawText = entry.entry.trim();
      const plainKey = rawText.replace(/^\[#\d+\]\s*/, "");
      const rawComment = entry.comment.trim();
      const baseComment = rawComment.replace(/\s*#\d+$/, "");
      const aggregateKey = `${plainKey}::${entry.tag.trim()}::${baseComment}`;
      for (const language of config.languages) {
        const table = fileSources[language];
        if (!table) continue;
        result[language] =
          config.fileTab === "aggregate" ? (table[aggregateKey] ?? "") : (table[plainKey] ?? "");
      }
      return result;
    }
    case "ai_rag": {
      // AI RAG（Mock）：先按 glossary 身份证精确命中，再用检索重排找到相似术语兜底，并附引用依据。
      for (const language of config.languages) {
        const key = `${language}::${JSON.stringify([entry.entry.trim(), entry.comment.trim()])}`;
        const exact = glossaryIndex?.get(key) ?? "";
        if (exact.trim()) {
          result[language] = exact;
          continue;
        }
        const candidates = [...(glossaryIndex?.entries() ?? [])]
          .filter(([entryKey]) => entryKey.startsWith(`${language}::`))
          .map(([entryKey, translation]) => {
            const parsed = JSON.parse(entryKey.slice(language.length + 2)) as [string, string];
            return { term: parsed[0], translation };
          })
          .filter(
            (item) =>
              item.term.includes(entry.entry) ||
              entry.entry.includes(item.term) ||
              item.term.toLowerCase().includes(entry.entry.toLowerCase())
          );
        result[language] = candidates[0]?.translation ?? `${entry.entry}`;
      }
      return result;
    }
    case "combo": {
      // 基于组合：按 conditions 顺序依次取首个非空来源（配置方案或自定义都走同一逻辑）。
      const sources = (config.comboConditions ?? [])
        .map((condition) => condition.source)
        .filter((sourceId) => sourceId !== "combo");
      for (const language of config.languages) {
        for (const sourceId of sources) {
          const sub = buildSourceTranslations(
            entry,
            { ...config, source: sourceId },
            productId,
            glossaryIndex
          );
          if (sub[language]?.trim()) {
            result[language] = sub[language];
            break;
          }
        }
      }
      return result;
    }
  }
}

function findProductSourceMatch(entry: EntryRecord, sourceProductId: string): EntryRecord | null {
  const candidates = listProductEntriesMerged(sourceProductId);
  if (candidates.length === 0) return null;
  const byId = candidates.find((item) => item.id === entry.id);
  if (byId) return byId;
  const identity = entryKeyOf(entry.productId, entry.id);
  void identity;
  const moduleName = getEntryModuleName(entry);
  const fileType = (entry.entrySource.split(".").pop() ?? "ts").toLowerCase();
  return (
    candidates.find(
      (item) =>
        item.entry === entry.entry &&
        item.tag === entry.tag &&
        item.comment === entry.comment &&
        getEntryModuleName(item) === moduleName &&
        (item.entrySource.split(".").pop() ?? "ts").toLowerCase() === fileType
    ) ?? null
  );
}

export { applyConflictResolutions };
