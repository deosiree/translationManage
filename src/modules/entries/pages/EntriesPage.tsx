import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { EntriesJumpSearch } from "@/shared/contracts/dashboardJump";
import { resolveEntriesJumpSearch } from "@/shared/contracts/dashboardJump";
import { useBreadcrumbStore } from "@/shared/layout/breadcrumbStore";
import { EntryFilterBar } from "../components/EntryFilterBar";
import { EntryProductTree } from "../components/EntryProductTree";
import { EntryTable } from "../components/EntryTable";
import { EntryToolbar } from "../components/EntryToolbar";
import { ExportEntriesModal } from "../components/ExportEntriesModal";
import { PreTranslateModal } from "../components/PreTranslateModal";
import { useEntriesWorkspace } from "../hooks/useEntriesWorkspace";

export function EntriesPage() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as EntriesJumpSearch;
  const setSubLabel = useBreadcrumbStore((s) => s.setSubLabel);
  const selectedIdsSignature = search.selectedIds?.join(",");
  const resolvedJump = useMemo(
    () =>
      resolveEntriesJumpSearch({
        product: search.product,
        onlySelected: search.onlySelected,
        from: search.from,
        filterSummary: search.filterSummary,
        selectionRef: search.selectionRef,
        selectedIds: selectedIdsSignature ? selectedIdsSignature.split(",") : undefined,
      }),
    [
      search.product,
      search.onlySelected,
      search.from,
      search.filterSummary,
      search.selectionRef,
      selectedIdsSignature,
    ]
  );
  const ws = useEntriesWorkspace(resolvedJump);
  const [commitNote, setCommitNote] = useState("");

  function handleExitJumpSelection() {
    ws.exitJumpSelection();
    void navigate({ to: "/entries", search: { product: ws.selectedProductId }, replace: true });
  }

  function handleSelectProduct(productId: string) {
    ws.selectProduct(productId);
    if (
      ws.isJumpSelectionActive ||
      search.onlySelected ||
      search.selectionRef ||
      search.selectedIds?.length
    ) {
      void navigate({ to: "/entries", search: { product: productId }, replace: true });
    }
  }

  useEffect(() => {
    setSubLabel(ws.selectedProduct?.name ?? null);
  }, [ws.selectedProduct?.name, setSubLabel]);

  useEffect(() => {
    return () => {
      setSubLabel(null);
    };
  }, [setSubLabel]);

  function navigateToSync() {
    void navigate({
      to: "/sync",
      search: { product: ws.selectedProduct?.name },
    });
  }

  return (
    <section className="flex items-start gap-4">
      <EntryProductTree
        tree={ws.tree}
        selectedProductId={ws.selectedProductId}
        onSelectProduct={handleSelectProduct}
        loading={ws.loadingTree}
      />

      <div className="flex-1 min-w-0 space-y-3">
        {ws.banner && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 flex flex-wrap items-center justify-between gap-2"
          >
            <span>{ws.banner.text}</span>
            <div className="flex items-center gap-3">
              {ws.banner.showSyncLink && (
                <Link
                  to="/sync"
                  search={{ product: ws.selectedProduct?.name }}
                  className="font-semibold text-blue-700 hover:underline"
                >
                  前往同步管理做 Git Diff →
                </Link>
              )}
              <button
                type="button"
                aria-label="关闭提示"
                onClick={() => ws.setBanner(null)}
                className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {ws.isJumpSelectionActive && ws.jumpIncludeIds && (
          <div
            role="status"
            className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <div className="font-semibold">
                已从首页仪表盘带入 {ws.jumpIncludeIds.length}{" "}
                条问题词条（当前仅展示带入项，已默认勾选）
              </div>
              {ws.jumpMeta?.filterSummary && (
                <div className="mt-1 text-indigo-700">来源摘要：{ws.jumpMeta.filterSummary}</div>
              )}
            </div>
            <div className="flex items-center gap-3">
              <Link
                to="/dashboard"
                search={{ product: ws.selectedProductId }}
                className="font-medium text-indigo-700 hover:underline"
              >
                返回首页仪表盘
              </Link>
              <button
                type="button"
                onClick={handleExitJumpSelection}
                className="rounded-lg border border-indigo-300 bg-white px-3 py-1.5 font-medium text-indigo-800 hover:bg-indigo-100"
              >
                退出仅看选中，恢复全部词条
              </button>
            </div>
          </div>
        )}

        <EntryFilterBar
          draftFilter={ws.draftFilter}
          visibleFilters={ws.visibleFilters}
          onDraftChange={ws.setDraftFilter}
          onVisibleFiltersChange={ws.setVisibleFilters}
          onSearch={() => ws.applySearch()}
          onReset={ws.resetSearch}
        />

        <EntryToolbar
          total={ws.total}
          selectedCount={ws.selectedCount}
          isAllSelected={ws.headerCheckState === "checked"}
          dirtyCount={ws.dirtyCount}
          visibleColumns={ws.visibleColumns}
          onVisibleColumnsChange={ws.setVisibleColumns}
          onClearSelection={ws.clearSelection}
          onOpenCommit={() => {
            setCommitNote("");
            ws.setCommitModalOpen(true);
          }}
          onOpenPreTranslate={() => ws.setPreTranslateTarget({ mode: "batch" })}
          onOpenExport={() => ws.setExportModalOpen(true)}
          onGoSync={navigateToSync}
        />

        <EntryTable
          items={ws.items}
          total={ws.total}
          page={ws.page}
          pageSize={ws.pageSize}
          loading={ws.loadingEntries}
          selection={ws.selection}
          headerCheckState={ws.headerCheckState}
          visibleColumns={ws.visibleColumns}
          editingEntryId={ws.editingEntryId}
          savingInline={ws.savingInline}
          onToggleSelectAll={ws.handleToggleSelectAll}
          onToggleRow={ws.handleToggleRow}
          onStartEdit={(row) => ws.setEditingEntryId(row.id)}
          onCancelEdit={() => ws.setEditingEntryId(null)}
          onSaveEdit={ws.saveInlineEdit}
          onSinglePreTranslate={(row) => ws.setPreTranslateTarget({ mode: "single", entry: row })}
          onPageChange={ws.changePage}
          onPageSizeChange={ws.changePageSize}
        />
      </div>

      {ws.preTranslateTarget !== null && (
        <PreTranslateModal
          open
          scope={ws.actionScope}
          submitting={ws.submittingPreTranslate}
          onClose={() => ws.setPreTranslateTarget(null)}
          onSubmit={ws.submitPreTranslate}
        />
      )}

      {ws.exportModalOpen && (
        <ExportEntriesModal
          open
          total={ws.total}
          selectedCount={ws.selectedCount}
          visibleColumns={ws.visibleColumns}
          onClose={() => ws.setExportModalOpen(false)}
          onConfirm={(summary) => {
            ws.setExportModalOpen(false);
            ws.setBanner({ text: summary, showSyncLink: false });
          }}
        />
      )}

      {ws.commitModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="提交冻结本地修改"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">提交冻结 DB 修改</h3>
              <button
                type="button"
                aria-label="关闭提交弹窗"
                onClick={() => ws.setCommitModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-600 leading-relaxed">
                当前产品「<strong>{ws.selectedProduct?.name}</strong>」有{" "}
                <strong className="text-amber-700">{ws.dirtyCount}</strong>{" "}
                条未提交修改。提交冻结后将生成本地快照，供同步管理与对应 Git 远端分支做 Diff 对比。
              </p>
              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-700">提交备注（可选）</span>
                <input
                  type="text"
                  placeholder="例如：完成设备告警词条校对"
                  value={commitNote}
                  onChange={(e) => setCommitNote(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              </label>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 bg-slate-50">
              <button
                type="button"
                onClick={() => ws.setCommitModalOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={ws.submittingCommit}
                onClick={() => ws.submitCommit(commitNote)}
                className="rounded-lg bg-amber-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
              >
                {ws.submittingCommit ? "提交中..." : "确认提交冻结"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
