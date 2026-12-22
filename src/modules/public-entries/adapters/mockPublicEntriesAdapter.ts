import { createMockStore, type MockStore } from "@/shared/mock/storage";
import { matchTextPattern } from "@/shared/utils/textPatternMatch";
import { DEFAULT_PUBLIC_ENTRY_MAX_BYTE, PUBLIC_ENTRY_LANGUAGES } from "../domain/constants";
import {
  formatPublicEntryTimestamp,
  hasAnyTranslation,
  normalizeTranslations,
  publicEntryIdentityKey,
} from "../domain/identity";
import {
  applyPublicEntryImportPlan,
  buildPublicEntryTemplateCsvBytes,
  exportPublicEntriesToCsvBytes,
  planPublicEntryImportFromBytes,
} from "../domain/importPlanner";
import type { PublicEntriesExportRequest, PublicEntriesPort } from "../domain/port";
import type {
  CreatePublicEntryPayload,
  PublicEntryFilter,
  PublicEntryImportPlan,
  PublicEntryImportResult,
  PublicEntryLanguageCode,
  PublicEntryPageResult,
  PublicEntryQueryParams,
  PublicEntryRecord,
  UpdatePublicEntryPayload,
} from "../domain/types";
import { createPublicEntriesSeed } from "./seed";

export const PUBLIC_ENTRIES_STORAGE_KEY = "tm_public_entries_v1";

const ALL_LANGUAGE_CODES: readonly PublicEntryLanguageCode[] = PUBLIC_ENTRY_LANGUAGES.map(
  (lang) => lang.code
);

const publicEntriesStore: MockStore<PublicEntryRecord[]> = createMockStore<PublicEntryRecord[]>({
  key: PUBLIC_ENTRIES_STORAGE_KEY,
  version: 1,
  label: "公共词条库",
  module: "public-entries",
  createSeed: createPublicEntriesSeed,
});

function matchesFilter(record: PublicEntryRecord, filter: PublicEntryFilter): boolean {
  const opts = filter.fieldSearchOptions;
  if (!matchTextPattern(record.entry, filter.entry, opts?.entry)) {
    return false;
  }
  if (!matchTextPattern(record.comment, filter.comment, opts?.comment)) {
    return false;
  }
  if (!matchTextPattern(record.tag, filter.tag, opts?.tag)) {
    return false;
  }
  if (!matchTextPattern(record.entrySource, filter.entrySource, opts?.entrySource)) {
    return false;
  }
  if (!matchTextPattern(record.diFileName, filter.diFileName, opts?.diFileName)) {
    return false;
  }
  if (!matchTextPattern(record.updater, filter.updater, opts?.updater)) {
    return false;
  }
  if (filter.entryStatuses && filter.entryStatuses.length > 0) {
    if (!filter.entryStatuses.includes(record.entryStatus)) {
      return false;
    }
  }
  if (typeof filter.maxByteLimit === "number" && Number.isFinite(filter.maxByteLimit)) {
    if (record.maxByte > filter.maxByteLimit) {
      return false;
    }
  }

  const targetLangs =
    filter.languages && filter.languages.length > 0 ? filter.languages : ALL_LANGUAGE_CODES;

  if (filter.translate && filter.translate.length > 0) {
    const matched = targetLangs.some((lang) =>
      matchTextPattern(record.translations[lang], filter.translate, opts?.translate)
    );
    if (!matched) {
      return false;
    }
  }

  if (filter.completenessList && filter.completenessList.length > 0) {
    const wantsComplete = filter.completenessList.includes("complete");
    const wantsMissing = filter.completenessList.includes("missing");
    if (wantsComplete !== wantsMissing) {
      const isComplete = targetLangs.every((lang) => record.translations[lang].trim().length > 0);
      if (wantsComplete && !isComplete) return false;
      if (wantsMissing && isComplete) return false;
    }
  }

  return true;
}

export class MockPublicEntriesAdapter implements PublicEntriesPort {
  private readonly store: MockStore<PublicEntryRecord[]>;

  constructor(store: MockStore<PublicEntryRecord[]> = publicEntriesStore) {
    this.store = store;
  }

  reset(): void {
    this.store.reset();
  }

  async queryEntries(params: PublicEntryQueryParams): Promise<PublicEntryPageResult> {
    const all = this.store.get();
    const filtered = all.filter((record) => matchesFilter(record, params.filter));
    const pageSize = Math.max(1, params.pageSize);
    const total = filtered.length;
    const maxPage = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(1, params.page), maxPage);
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      total,
      page,
      pageSize,
    };
  }

  async createEntry(payload: CreatePublicEntryPayload): Promise<PublicEntryRecord> {
    const entry = payload.entry.trim();
    const comment = (payload.comment ?? "").trim();
    if (!entry) {
      throw new Error("词条内容不能为空");
    }
    const translations = normalizeTranslations(payload.translations);
    if (!hasAnyTranslation(translations)) {
      throw new Error("至少需要填写 1 个语种的翻译");
    }
    const maxByte = payload.maxByte ?? DEFAULT_PUBLIC_ENTRY_MAX_BYTE;
    if (!Number.isSafeInteger(maxByte) || maxByte <= 0) {
      throw new Error("字节限制必须为正整数");
    }

    const identity = publicEntryIdentityKey(entry, comment);
    const current = this.store.get();
    if (current.some((item) => publicEntryIdentityKey(item.entry, item.comment) === identity)) {
      throw new Error(`公共词条「${entry}」${comment ? `（${comment}）` : ""}已存在，请勿重复添加`);
    }

    const record: PublicEntryRecord = {
      id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      entry,
      comment,
      translations,
      entryStatus: payload.entryStatus ?? "active",
      tag: (payload.tag ?? "").trim(),
      entrySource: (payload.entrySource ?? "").trim(),
      diFileName: (payload.diFileName ?? "").trim(),
      maxByte,
      updater: (payload.updater ?? "系统管理员").trim() || "系统管理员",
      updatedAt: formatPublicEntryTimestamp(),
    };

    this.store.set([record, ...current]);
    return record;
  }

  async updateEntry(id: string, patch: UpdatePublicEntryPayload): Promise<PublicEntryRecord> {
    const current = this.store.get();
    const index = current.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new Error("未找到要编辑的公共词条");
    }
    const target = current[index];
    if (!target) {
      throw new Error("未找到要编辑的公共词条");
    }

    const nextEntry = patch.entry !== undefined ? patch.entry.trim() : target.entry;
    const nextComment = patch.comment !== undefined ? patch.comment.trim() : target.comment;
    if (!nextEntry) {
      throw new Error("词条内容不能为空");
    }

    const nextTranslations = patch.translations
      ? normalizeTranslations({ ...target.translations, ...patch.translations })
      : { ...target.translations };
    if (!hasAnyTranslation(nextTranslations)) {
      throw new Error("至少需要填写 1 个语种的翻译");
    }

    const nextMaxByte = patch.maxByte !== undefined ? patch.maxByte : target.maxByte;
    if (!Number.isSafeInteger(nextMaxByte) || nextMaxByte <= 0) {
      throw new Error("字节限制必须为正整数");
    }

    const nextIdentity = publicEntryIdentityKey(nextEntry, nextComment);
    const conflict = current.some(
      (item) => item.id !== id && publicEntryIdentityKey(item.entry, item.comment) === nextIdentity
    );
    if (conflict) {
      throw new Error(
        `公共词条「${nextEntry}」${nextComment ? `（${nextComment}）` : ""}已存在，无法保存重复主键`
      );
    }

    const updated: PublicEntryRecord = {
      ...target,
      entry: nextEntry,
      comment: nextComment,
      translations: nextTranslations,
      entryStatus: patch.entryStatus ?? target.entryStatus,
      tag: patch.tag !== undefined ? patch.tag.trim() : target.tag,
      entrySource: patch.entrySource !== undefined ? patch.entrySource.trim() : target.entrySource,
      diFileName: patch.diFileName !== undefined ? patch.diFileName.trim() : target.diFileName,
      maxByte: nextMaxByte,
      updater: (patch.updater ?? target.updater).trim() || target.updater,
      updatedAt: formatPublicEntryTimestamp(),
    };

    const nextList = [...current];
    nextList[index] = updated;
    this.store.set(nextList);
    return updated;
  }

  async deleteEntries(ids: readonly string[]): Promise<{ deletedCount: number }> {
    const idSet = new Set(ids);
    if (idSet.size === 0) {
      return { deletedCount: 0 };
    }
    const current = this.store.get();
    const nextList = current.filter((item) => !idSet.has(item.id));
    const deletedCount = current.length - nextList.length;
    if (deletedCount > 0) {
      this.store.set(nextList);
    }
    return { deletedCount };
  }

  async exportEntriesCsvBytes(request: PublicEntriesExportRequest): Promise<Uint8Array> {
    const all = this.store.get();
    if (request.selectedIds && request.selectedIds.length > 0) {
      const selectedSet = new Set(request.selectedIds);
      const selected = all.filter((item) => selectedSet.has(item.id));
      return exportPublicEntriesToCsvBytes(selected);
    }
    const filtered = all.filter((item) => matchesFilter(item, request.filter));
    return exportPublicEntriesToCsvBytes(filtered);
  }

  async previewImportFromBytes(
    bytes: Uint8Array,
    fileName: string
  ): Promise<PublicEntryImportPlan> {
    const existing = this.store.get();
    return planPublicEntryImportFromBytes(bytes, fileName, existing);
  }

  async applyImportPlan(
    plan: PublicEntryImportPlan,
    updater: string
  ): Promise<PublicEntryImportResult> {
    if (plan.fileError || plan.validCount === 0) {
      return {
        addedCount: 0,
        updatedCount: 0,
        skippedCount: plan.invalidCount,
      };
    }
    const current = this.store.get();
    const applied = applyPublicEntryImportPlan(current, plan, {
      updater: updater.trim() || "系统管理员",
    });
    this.store.set(applied.nextRecords);
    return {
      addedCount: applied.addedCount,
      updatedCount: applied.updatedCount,
      skippedCount: applied.skippedCount,
    };
  }

  buildTemplateCsvBytes(): Uint8Array {
    return buildPublicEntryTemplateCsvBytes();
  }
}
