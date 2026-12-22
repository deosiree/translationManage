import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Columns3, Download, Plus, Trash2, Upload, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/modules/auth";
import { useBreadcrumbStore } from "@/shared/layout/breadcrumbStore";
import { getPublicEntriesPort } from "../adapters";
import { PublicEntryExportModal } from "../components/PublicEntryExportModal";
import { PublicEntryFilterBar } from "../components/PublicEntryFilterBar";
import { PublicEntryFormModal } from "../components/PublicEntryFormModal";
import { PublicEntryImportModal } from "../components/PublicEntryImportModal";
import { PublicEntryTable } from "../components/PublicEntryTable";
import {
  DEFAULT_PUBLIC_ENTRY_COLUMN_KEYS,
  DEFAULT_PUBLIC_ENTRY_FILTER_KEYS,
  PUBLIC_ENTRY_TABLE_COLUMN_DEFS,
  type PublicEntryColumnKey,
  type PublicEntryFilterConditionKey,
} from "../domain/constants";
import type {
  CreatePublicEntryPayload,
  PublicEntryFilter,
  PublicEntryImportPlan,
  PublicEntryRecord,
} from "../domain/types";

const PAGE_SIZE = 20;

function triggerCsvDownload(bytes: Uint8Array, fileName: string): void {
  const blob = new Blob([bytes.slice().buffer], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function PublicEntriesPage() {
  const port = getPublicEntriesPort();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const setSubLabel = useBreadcrumbStore((s) => s.setSubLabel);
  const operatorName = user?.displayName || user?.username || "系统管理员";

  const [draftFilter, setDraftFilter] = useState<PublicEntryFilter>({});
  const [appliedFilter, setAppliedFilter] = useState<PublicEntryFilter>({});
  const [visibleFilters, setVisibleFilters] = useState<PublicEntryFilterConditionKey[]>([
    ...DEFAULT_PUBLIC_ENTRY_FILTER_KEYS,
  ]);
  const [visibleColumns, setVisibleColumns] = useState<PublicEntryColumnKey[]>([
    ...DEFAULT_PUBLIC_ENTRY_COLUMN_KEYS,
  ]);
  const [columnPrefsOpen, setColumnPrefsOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [formState, setFormState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    record: PublicEntryRecord | null;
  }>({ open: false, mode: "create", record: null });
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [deleteTargets, setDeleteTargets] = useState<PublicEntryRecord[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    setSubLabel(null);
    return () => {
      setSubLabel(null);
    };
  }, [setSubLabel]);

  const listQuery = useQuery({
    queryKey: ["public-entries", "list", appliedFilter, page, PAGE_SIZE],
    queryFn: () =>
      port.queryEntries({
        filter: appliedFilter,
        page,
        pageSize: PAGE_SIZE,
      }),
  });

  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function refreshList() {
    await queryClient.invalidateQueries({ queryKey: ["public-entries"] });
  }

  function handleSearch() {
    setPage(1);
    setSelectedIds(new Set());
    setAppliedFilter({ ...draftFilter });
  }

  function handleReset() {
    setDraftFilter({});
    setAppliedFilter({});
    setPage(1);
    setSelectedIds(new Set());
  }

  function toggleColumn(key: PublicEntryColumnKey) {
    setVisibleColumns((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function toggleSelectPage(checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const item of items) {
        if (checked) {
          next.add(item.id);
        } else {
          next.delete(item.id);
        }
      }
      return next;
    });
  }

  async function handleFormSubmit(payload: CreatePublicEntryPayload) {
    setBusy(true);
    try {
      if (formState.mode === "create") {
        await port.createEntry({ ...payload, updater: operatorName });
        setNotice({ kind: "success", text: `已新增公共词条「${payload.entry}」` });
      } else if (formState.record) {
        await port.updateEntry(formState.record.id, { ...payload, updater: operatorName });
        setNotice({ kind: "success", text: `已保存公共词条「${payload.entry}」` });
      }
      setFormState({ open: false, mode: "create", record: null });
      await refreshList();
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTargets || deleteTargets.length === 0) return;
    setBusy(true);
    try {
      const ids = deleteTargets.map((item) => item.id);
      const result = await port.deleteEntries(ids);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) {
          next.delete(id);
        }
        return next;
      });
      setDeleteTargets(null);
      setNotice({ kind: "success", text: `已删除 ${result.deletedCount} 条公共词条` });
      await refreshList();
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "删除失败，请稍后重试",
      });
      setDeleteTargets(null);
    } finally {
      setBusy(false);
    }
  }

  function handleBatchDeleteClick() {
    if (selectedIds.size === 0) return;
    const selectedItems = items.filter((item) => selectedIds.has(item.id));
    const missingIds = Array.from(selectedIds).filter(
      (id) => !selectedItems.some((item) => item.id === id)
    );
    const placeholderRecords: PublicEntryRecord[] = missingIds.map((id) => ({
      id,
      entry: id,
      comment: "",
      translations: { english: "", russian: "", spanish: "", french: "", chinese: "" },
      entryStatus: "active",
      tag: "",
      entrySource: "",
      diFileName: "",
      maxByte: 128,
      updater: "",
      updatedAt: "",
    }));
    setDeleteTargets([...selectedItems, ...placeholderRecords]);
  }

  async function handleConfirmExport(scope: "selection" | "filtered") {
    setBusy(true);
    try {
      const bytes = await port.exportEntriesCsvBytes({
        selectedIds: scope === "selection" ? Array.from(selectedIds) : undefined,
        filter: appliedFilter,
      });
      const count = scope === "selection" ? selectedIds.size : total;
      triggerCsvDownload(bytes, "public-entries.csv");
      setExportOpen(false);
      setNotice({ kind: "success", text: `已导出 ${count} 条公共词条（UTF-8 BOM CSV）` });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "导出失败，请稍后重试",
      });
    } finally {
      setBusy(false);
    }
  }

  function handleDownloadTemplate() {
    const bytes = port.buildTemplateCsvBytes();
    triggerCsvDownload(bytes, "public-entries-template.csv");
    setNotice({ kind: "success", text: "已下载标准模板 CSV（UTF-8 BOM）" });
  }

  async function handleConfirmImport(plan: PublicEntryImportPlan) {
    setBusy(true);
    try {
      const result = await port.applyImportPlan(plan, operatorName);
      setImportOpen(false);
      setPage(1);
      setNotice({
        kind: "success",
        text: `导入完成：新增 ${result.addedCount} 条，更新 ${result.updatedCount} 条，跳过异常 ${result.skippedCount} 条`,
      });
      await refreshList();
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "导入失败，请稍后重试",
      });
    } finally {
      setBusy(false);
    }
  }

  const visibleColumnSet = new Set(visibleColumns);

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-hidden">
      <PublicEntryFilterBar
        draftFilter={draftFilter}
        visibleFilters={visibleFilters}
        onDraftChange={setDraftFilter}
        onVisibleFiltersChange={setVisibleFilters}
        onSearch={handleSearch}
        onReset={handleReset}
      />

      {notice && (
        <div
          role={notice.kind === "error" ? "alert" : "status"}
          className={`flex shrink-0 items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs ${
            notice.kind === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            aria-label="关闭提示"
            onClick={() => setNotice(null)}
            className="rounded p-0.5 hover:bg-black/5 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div
        role="toolbar"
        aria-label="公共词条操作栏"
        className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5"
      >
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span>已选 {selectedIds.size} 条</span>
          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-blue-600 hover:underline cursor-pointer"
            >
              清空选择
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFormState({ open: true, mode: "create", record: null })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>新增</span>
          </button>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer transition-colors"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>导入</span>
          </button>

          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>导出</span>
          </button>

          <button
            type="button"
            disabled={selectedIds.size === 0}
            onClick={handleBatchDeleteClick}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100 disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>删除</span>
          </button>

          <button
            type="button"
            onClick={() => setColumnPrefsOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer transition-colors"
          >
            <Columns3 className="h-3.5 w-3.5" />
            <span>列设置</span>
          </button>
        </div>

        {columnPrefsOpen && (
          <div className="absolute right-3.5 top-full z-20 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
            <div className="mb-2 text-xs font-semibold text-slate-800">显示表格列</div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {PUBLIC_ENTRY_TABLE_COLUMN_DEFS.map((def) => (
                <label
                  key={def.key}
                  className={`inline-flex items-center gap-1.5 rounded px-1.5 py-1 ${
                    def.required
                      ? "text-slate-400 cursor-not-allowed"
                      : "text-slate-700 hover:bg-slate-50 cursor-pointer"
                  }`}
                >
                  <input
                    type="checkbox"
                    aria-label={`显示列 ${def.label}`}
                    disabled={def.required}
                    checked={Boolean(def.required) || visibleColumnSet.has(def.key)}
                    onChange={() => {
                      if (!def.required) {
                        toggleColumn(def.key);
                      }
                    }}
                  />
                  <span>{def.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      <PublicEntryTable
        items={items}
        page={page}
        pageSize={PAGE_SIZE}
        loading={listQuery.isLoading}
        visibleColumns={visibleColumns}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
        onToggleSelectPage={toggleSelectPage}
        onEdit={(record) => setFormState({ open: true, mode: "edit", record })}
        onDelete={(record) => setDeleteTargets([record])}
      />

      <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs text-slate-600">
        <span>
          第 {page} / {totalPages} 页，共 {total} 条
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 hover:border-blue-400 hover:text-blue-600 disabled:opacity-40 cursor-pointer"
          >
            上一页
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 hover:border-blue-400 hover:text-blue-600 disabled:opacity-40 cursor-pointer"
          >
            下一页
          </button>
        </div>
      </div>

      <PublicEntryFormModal
        open={formState.open}
        mode={formState.mode}
        initialRecord={formState.record}
        submitting={busy}
        onClose={() => setFormState({ open: false, mode: "create", record: null })}
        onSubmit={handleFormSubmit}
      />

      <PublicEntryImportModal
        open={importOpen}
        submitting={busy}
        onClose={() => setImportOpen(false)}
        onDownloadTemplate={handleDownloadTemplate}
        onPreviewFile={(bytes, fileName) => port.previewImportFromBytes(bytes, fileName)}
        onConfirmImport={handleConfirmImport}
      />

      <PublicEntryExportModal
        open={exportOpen}
        total={total}
        selectedCount={selectedIds.size}
        exporting={busy}
        onClose={() => setExportOpen(false)}
        onConfirm={(scope) => void handleConfirmExport(scope)}
      />

      {deleteTargets && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="确认删除公共词条"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-semibold text-slate-900">
              确认删除公共词条
            </div>
            <div className="p-5 text-xs text-slate-600 leading-relaxed">
              确定要删除选中的 <strong>{deleteTargets.length}</strong>{" "}
              条公共词条吗？删除后无法撤销。
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button
                type="button"
                onClick={() => setDeleteTargets(null)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmDelete()}
                className="rounded-lg bg-red-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {busy ? "删除中..." : "确认删除"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
