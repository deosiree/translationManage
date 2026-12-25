import { useNavigate, useSearch } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AggregateConfigModal } from "@/shared/aggregate/AggregateConfigModal";
import { GroupDetailDialog } from "@/shared/aggregate/GroupDetailDialog";
import type { EntriesJumpSearch } from "@/shared/contracts/dashboardJump";
import { resolveEntriesJumpSearch } from "@/shared/contracts/dashboardJump";
import { EntriesConflictView } from "../components/EntriesConflictView";
import { EntriesHistoryDiffView } from "../components/EntriesHistoryDiffView";
import { EntryFilterBar } from "../components/EntryFilterBar";
import { EntryProductTree } from "../components/EntryProductTree";
import { EntryTable, type EntryTableHandle } from "../components/EntryTable";
import { EntryToolbar } from "../components/EntryToolbar";
import { ExportEntriesModal } from "../components/ExportEntriesModal";
import { GitCommitModal } from "../components/GitCommitModal";
import { PreTranslateModal } from "../components/PreTranslateModal";
import { ProductTreeNodeModal } from "../components/ProductTreeNodeModal";
import {
  AGGREGATE_FIELD_OPTIONS,
  ENTRY_LANGUAGES,
  REVIEW_STATUS_OPTIONS,
} from "../domain/constants";
import { useEntriesWorkspace } from "../hooks/useEntriesWorkspace";

const STATUS_LABEL = new Map(REVIEW_STATUS_OPTIONS.map((item) => [item.value, item.label]));

const GROUP_DETAIL_COLUMNS = [
  { key: "product", label: "产品/分支" },
  { key: "module", label: "模块" },
  { key: "entryId", label: "词条 ID" },
  { key: "entry", label: "源词条" },
  { key: "comment", label: "Comment" },
  { key: "translation", label: "翻译" },
  { key: "review", label: "审核状态" },
  { key: "updater", label: "修改人" },
];

export function EntriesPage() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as EntriesJumpSearch;
  const [commitModalMode, setCommitModalMode] = useState<"commit" | "sync">("commit");
  const tableRef = useRef<EntryTableHandle>(null);
  const [batchEditing, setBatchEditing] = useState(false);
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
  const ws = useEntriesWorkspace({
    productId: resolvedJump.productId,
    entryIds: resolvedJump.entryIds,
    onlySelected: resolvedJump.onlySelected,
    fromDashboard: resolvedJump.fromDashboard,
    fromSync: resolvedJump.fromSync,
    filterSummary: resolvedJump.filterSummary,
    view: search.entriesView,
  });

  const productLabel = ws.selectedProduct?.name ?? ws.selectedProductId;

  const batchResetSignature = [
    ws.selectedProductId,
    ws.treeSelectedIds.join(","),
    ws.selectedModuleName ?? "",
    ws.page,
    ws.pageSize,
    ws.aggregateFields?.join(",") ?? "",
    JSON.stringify(ws.appliedFilter),
    ws.viewMode,
  ].join("|");
  const previousBatchResetSignature = useRef(batchResetSignature);
  useEffect(() => {
    if (previousBatchResetSignature.current === batchResetSignature) return;
    previousBatchResetSignature.current = batchResetSignature;
    tableRef.current?.cancelBatchEdit();
  }, [batchResetSignature]);

  if (!ws.canRead) {
    return (
      <section
        role="alert"
        aria-label="无权限访问词条管理"
        className="flex h-full items-center justify-center"
      >
        <div className="rounded-xl border border-slate-200 bg-white px-8 py-10 text-center shadow-sm space-y-2">
          <h1 className="text-base font-semibold text-slate-900">403 无权访问</h1>
          <p className="text-xs text-slate-500">当前账号缺少 entries:read 权限，词条数据未加载。</p>
        </div>
      </section>
    );
  }

  const bannerNode = ws.banner ? (
    <div
      role={ws.banner.tone === "error" ? "alert" : "status"}
      className={`shrink-0 rounded-xl border px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
        ws.banner.tone === "error"
          ? "border-red-200 bg-red-50 text-red-800"
          : "border-emerald-200 bg-emerald-50 text-emerald-800"
      }`}
    >
      <span>{ws.banner.text}</span>
      <div className="flex items-center gap-3">
        {(ws.banner.conflictIds?.length ?? 0) > 0 && (
          <button
            type="button"
            onClick={() =>
              void navigate({
                to: "/glossary",
                search: {
                  view: "entry-qa",
                  selectedIds: ws.banner?.conflictIds ?? [],
                  productIds: ws.banner?.conflictProductIds ?? [],
                  onlySelected: true,
                },
              })
            }
            className="font-semibold text-violet-700 hover:underline cursor-pointer"
          >
            去术语库消警 →
          </button>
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
  ) : null;

  return (
    <section className="flex h-full min-h-0 min-w-0 items-stretch gap-4 overflow-hidden">
      <EntryProductTree
        tree={ws.tree}
        selectedProductId={ws.selectedProductId}
        selectedModuleName={ws.selectedModuleName}
        selectedProductIds={ws.treeSelectedIds}
        onSelectProduct={ws.selectProduct}
        onSelectModule={ws.selectModule}
        onToggleProductCheck={ws.toggleTreeProduct}
        onClearProductChecks={ws.clearTreeProducts}
        showGitStatus
        contextMenuDisabled={ws.viewMode !== "table"}
        onCreateDirectory={(parentNode) =>
          ws.setTreeModalState({ mode: "create-directory", parentNode })
        }
        onCreateProduct={(parentNode) =>
          ws.setTreeModalState({ mode: "create-product", parentNode })
        }
        onEditNode={(node) => ws.setTreeModalState({ mode: "edit-node", node })}
        loading={ws.loadingTree}
      />

      {ws.viewMode === "conflict" ? (
        <div className="flex flex-1 min-h-0 min-w-0 flex-col gap-3 overflow-hidden">
          {bannerNode}
          <EntriesConflictView
            mode="conflict"
            productName={productLabel}
            moduleName={ws.selectedModuleName}
            isGitBound={ws.isGitBound}
            groups={ws.conflictGroups}
            loading={ws.loadingConflicts}
            busy={ws.resolvingConflict}
            onBack={() => ws.setViewMode("table")}
            onResolveItem={(fileId, entryId, lang, resolution) =>
              void ws.resolveConflictItem(fileId, entryId, lang, resolution)
            }
            onResolveItems={(targets, resolution) =>
              void ws.resolveConflictItems(targets, resolution)
            }
          />
        </div>
      ) : ws.viewMode === "history" ? (
        <div className="flex flex-1 min-h-0 min-w-0 flex-col gap-3 overflow-hidden">
          {bannerNode}
          <EntriesHistoryDiffView
            productName={productLabel}
            moduleName={ws.selectedModuleName}
            diff={ws.historyDiff}
            loading={ws.loadingHistoryDiff}
            onBack={() => ws.setViewMode("table")}
            onSelectCommit={(hash) => ws.setSelectedCommitHash(hash)}
            onPush={() => void ws.pushHistoryDiff()}
            pushBusy={ws.pushingHistoryDiff}
          />
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 min-w-0 flex-col gap-3 overflow-hidden">
          {bannerNode}

          {ws.isJumpSelectionActive && ws.jumpIncludeIds && (
            <div className="shrink-0">
              <div
                role="status"
                className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="font-semibold">
                    已从{ws.jumpMeta?.fromSync ? "同步管理" : "首页仪表盘"}带入{" "}
                    {ws.jumpIncludeIds.length} 条词条（当前仅展示带入项，已默认勾选）
                  </div>
                  {ws.jumpMeta?.filterSummary && (
                    <div className="mt-1 text-indigo-700">
                      来源摘要：{ws.jumpMeta.filterSummary}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={ws.exitJumpSelection}
                    className="rounded-lg border border-indigo-300 bg-white px-3 py-1.5 font-medium text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                  >
                    退出仅看选中，恢复全部词条
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="shrink-0">
            <EntryFilterBar
              draftFilter={ws.draftFilter}
              visibleFilters={ws.visibleFilters}
              similarActive={Boolean(ws.appliedFilter.similarQuery)}
              onDraftChange={ws.setDraftFilter}
              onVisibleFiltersChange={ws.setVisibleFilters}
              onSearch={ws.applySearch}
              onSimilarSearch={ws.applySimilarSearch}
              onReset={ws.resetSearch}
            />
          </div>

          {ws.appliedFilter.similarQuery && (
            <div
              role="status"
              className="shrink-0 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2 text-xs text-indigo-900 flex items-center justify-between gap-2"
            >
              <span>
                近似查询结果：基于当前词条库按相似度降序排列，共匹配 <strong>{ws.total}</strong> 条
              </span>
              <button
                type="button"
                onClick={ws.applySearch}
                className="text-indigo-700 font-medium hover:underline cursor-pointer"
              >
                返回普通查询
              </button>
            </div>
          )}

          <div className="shrink-0">
            <EntryToolbar
              total={ws.total}
              aggregateGroupCount={ws.aggregateGroupCount}
              rawTotal={ws.total}
              selectedCount={ws.selectedCount}
              selectedProductCount={ws.selectedProductCount}
              isAllSelected={ws.headerCheckState === "checked"}
              modifiedCount={ws.modifiedCount}
              hasLocalChanges={ws.hasLocalChanges}
              aheadCount={ws.aheadCount}
              behindCount={ws.behindCount}
              conflictCount={ws.conflictCount}
              isGitBound={ws.isGitBound}
              gitBusy={ws.gitBusy}
              visibleColumns={ws.visibleColumns}
              onVisibleColumnsChange={ws.setVisibleColumns}
              onClearSelection={ws.clearSelection}
              onPullGit={() => void ws.pullGit()}
              onPushGit={() => void ws.pushGit()}
              onSyncGit={() => {
                if (ws.hasLocalChanges && ws.canEdit) {
                  setCommitModalMode("sync");
                  ws.setCommitModalOpen(true);
                  return;
                }
                void ws.syncGit();
              }}
              onOpenCommit={() => {
                setCommitModalMode("commit");
                ws.setCommitModalOpen(true);
              }}
              onOpenConflict={() => ws.setViewMode("conflict")}
              onOpenHistoryDiff={() => ws.setViewMode("history")}
              onOpenPreTranslate={() => ws.openPreTranslate({ mode: "batch" })}
              canEdit={ws.canEdit}
              editingEntryId={ws.editingEntryId}
              selectedGroupCount={ws.selectedGroupCount}
              batchEditing={batchEditing}
              batchSaving={ws.savingBatch}
              onStartBatchEdit={() => {
                tableRef.current?.startBatchEdit();
              }}
              onSaveBatchEdit={() => {
                void tableRef.current?.saveBatchEdit();
              }}
              onCancelBatchEdit={() => {
                tableRef.current?.cancelBatchEdit();
              }}
              onOpenExport={() => ws.setExportModalOpen(true)}
              aggregateFields={ws.aggregateFields}
              aggregateBusy={ws.aggregateBusy}
              onOpenAggregateConfig={() => ws.setAggregateConfigOpen(true)}
              onCancelAggregate={ws.cancelAggregate}
              disabled={!ws.canEdit || ws.snapshotMissing}
            />
          </div>

          <EntryTable
            ref={tableRef}
            items={ws.items}
            total={ws.total}
            page={ws.page}
            pageSize={ws.pageSize}
            loading={ws.loadingEntries}
            selection={ws.selection as never}
            headerCheckState={ws.headerCheckState}
            visibleColumns={ws.visibleColumns}
            editingEntryId={ws.editingEntryId}
            savingInline={ws.savingInline}
            canEdit={ws.canEdit && !ws.snapshotMissing}
            aggregateFields={ws.aggregateFields}
            aggregateBusy={ws.aggregateBusy}
            impactKey={ws.aggregateImpactKey}
            pageGroups={ws.pageGroups}
            allGroups={ws.allGroups}
            displayTotal={ws.aggregateGroupCount ?? ws.total}
            selectedEntries={ws.selectedEntries}
            selectedGroupKeys={ws.selectedGroupKeys}
            groupHeaderCheckState={ws.groupHeaderCheckState}
            onToggleSelectAll={ws.handleToggleSelectAll}
            onToggleRow={ws.handleToggleRow}
            onToggleGroup={ws.handleToggleGroup}
            onToggleSelectAllGroups={ws.handleToggleSelectAllGroups}
            onStartEdit={(row) => ws.setEditingEntryId(`${row.productId}::${row.id}`)}
            onCancelEdit={() => ws.setEditingEntryId(null)}
            onSaveEdit={(entry, patch) => ws.saveInlineEdit(entry, patch)}
            onSaveGroupEdit={ws.saveGroupEdit}
            onSaveBatchEdits={ws.saveBatchEdits}
            onBatchEditingChange={setBatchEditing}
            onOpenGroupDetail={(group) => ws.setGroupDetail({ group })}
            onSinglePreTranslate={(row) => ws.openPreTranslate({ mode: "single", entry: row })}
            onPageChange={ws.changePage}
            onPageSizeChange={ws.changePageSize}
          />
        </div>
      )}

      {ws.preTranslateTarget !== null && (
        <PreTranslateModal
          open
          scope={ws.actionScope}
          scopeEntries={ws.preTranslateScopeEntries}
          submitting={ws.submittingPreTranslate}
          canReview={ws.canReview}
          configView={ws.configView}
          blankPolicyDisabled={ws.blankPolicyDisabled}
          stage={ws.preTranslateStage}
          conflicts={ws.preTranslateConflicts}
          keptBlankCount={ws.preTranslateKeptBlank}
          onPreview={ws.previewPreTranslate}
          onApply={ws.applyPreTranslate}
          onClose={ws.closePreTranslate}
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

      <AggregateConfigModal
        open={ws.aggregateConfigOpen}
        fieldOptions={AGGREGATE_FIELD_OPTIONS}
        onClose={() => ws.setAggregateConfigOpen(false)}
        onConfirm={ws.confirmAggregate}
      />

      <GroupDetailDialog
        open={ws.groupDetail !== null}
        title={ws.groupDetail ? `${ws.groupDetail.group.count} 条同组词条` : ""}
        rows={ws.groupDetail?.group.rows ?? []}
        columnLabels={GROUP_DETAIL_COLUMNS}
        rowKey={(row) => `${row.productId}::${row.id}`}
        cellOf={(row, key) => {
          switch (key) {
            case "product":
              return row.sourceProductPath ?? row.productId;
            case "module":
              return row.entrySource;
            case "entryId":
              return row.id;
            case "entry":
              return row.entry;
            case "comment":
              return row.comment;
            case "translation":
              return ENTRY_LANGUAGES.map((lang) => row.translations[lang.code] || "-").join(" / ");
            case "review":
              return ENTRY_LANGUAGES.map(
                (lang) =>
                  `${lang.label}:${STATUS_LABEL.get(row.reviewByLanguage[lang.code] ?? "pending_review") ?? ""}`
              ).join(" / ");
            case "updater":
              return row.updater;
            default:
              return "";
          }
        }}
        onClose={() => ws.setGroupDetail(null)}
      />

      <ProductTreeNodeModal
        state={ws.treeModalState}
        submitting={ws.submittingTreeNode}
        onClose={() => ws.setTreeModalState(null)}
        onSubmitDirectory={ws.createDirectory}
        onSubmitProduct={ws.createProduct}
        onSubmitEdit={ws.editTreeNode}
      />

      <GitCommitModal
        open={ws.commitModalOpen}
        mode={commitModalMode}
        productName={productLabel}
        modifiedCount={ws.modifiedCount}
        submitting={ws.gitBusy}
        onClose={() => {
          ws.setCommitModalOpen(false);
          setCommitModalMode("commit");
        }}
        onConfirm={async (message) => {
          await ws.commitGit(message);
          if (commitModalMode === "sync") {
            await ws.syncGit();
          }
        }}
      />

      {ws.snapshotMissing && ws.viewMode === "table" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="缺少内容快照"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">缺少内容快照</h3>
            </div>
            <div className="p-5 text-xs text-slate-600 space-y-2">
              <p>
                当前产品「{ws.selectedProduct?.name ?? ws.selectedProductId}
                」缺少内容快照，操作区已临时禁用。
              </p>
              <p>是否要重新拉取并创建快照？拉取后将做全量 hash 比较，找出待提交的本地修改。</p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 bg-slate-50">
              <button
                type="button"
                onClick={() => void ws.refreshSnapshot()}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                稍后处理
              </button>
              <button
                type="button"
                disabled={ws.refreshing}
                onClick={() => void ws.rebaseline()}
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {ws.refreshing ? "拉取中..." : "重新拉取"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
