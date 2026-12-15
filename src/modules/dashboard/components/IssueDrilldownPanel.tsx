import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, Download, FileCode2, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type {
  DashboardFileIssueSummary,
  DashboardIssueRow,
  DashboardIssueRuleId,
  DashboardIssueSeverity,
  DashboardQualitySnapshot,
  DashboardReviewStatusId,
} from "../domain/types";
import { downloadIssuesCsv } from "../utils/exportIssuesCsv";

export interface IssueDrilldownFilterState {
  filePath: string | null;
  moduleName: string | null;
  ruleId: DashboardIssueRuleId | null;
  reviewStatusId: DashboardReviewStatusId | null;
  category: "all" | "eval" | "review";
  severity: "all" | DashboardIssueSeverity;
  language: string;
  keyword: string;
}

interface IssueDrilldownPanelProps {
  snapshot: DashboardQualitySnapshot;
  filter: IssueDrilldownFilterState;
  onUpdateFilter: (patch: Partial<IssueDrilldownFilterState>) => void;
  onClearFilter: () => void;
  onJumpToEntries: (entryIds: string[], filterSummary: string) => void;
}

export function IssueDrilldownPanel({
  snapshot,
  filter,
  onUpdateFilter,
  onClearFilter,
  onJumpToEntries,
}: IssueDrilldownPanelProps) {
  const [selectedIssueIds, setSelectedIssueIds] = useState<ReadonlySet<string>>(() => new Set());
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  useEffect(() => {
    setSelectedIssueIds(new Set());
    setExportMessage(null);
  }, []);

  const filteredIssues = useMemo(() => {
    const q = filter.keyword.trim().toLowerCase();
    return snapshot.issues.filter((row) => {
      if (filter.filePath && row.relativePath !== filter.filePath) return false;
      if (filter.moduleName && row.moduleName !== filter.moduleName) return false;
      if (filter.ruleId && row.ruleId !== filter.ruleId) return false;
      if (filter.reviewStatusId && row.reviewStatusId !== filter.reviewStatusId) return false;
      if (filter.category !== "all" && row.issueCategory !== filter.category) return false;
      if (filter.severity !== "all" && row.severity !== filter.severity) return false;
      if (filter.language && row.language !== filter.language) return false;
      if (q) {
        const haystack = [
          row.sourceText,
          row.tag,
          row.comment,
          row.relativePath,
          row.translation,
          row.ruleLabel,
          row.reason,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [snapshot.issues, filter]);

  const canJump = snapshot.jumpCapability.canJumpToEntries;

  const selectableFilteredRows = useMemo(
    () =>
      canJump
        ? filteredIssues.filter(
            (row) => row.syncState === "synced" && typeof row.entryId === "string" && row.entryId
          )
        : [],
    [canJump, filteredIssues]
  );

  const selectedRows = useMemo(
    () => filteredIssues.filter((row) => selectedIssueIds.has(row.issueId)),
    [filteredIssues, selectedIssueIds]
  );

  const selectedJumpEntryIds = useMemo(() => {
    const ids: string[] = [];
    const seen = new Set<string>();
    for (const row of selectedRows) {
      if (row.syncState === "synced" && row.entryId && !seen.has(row.entryId)) {
        seen.add(row.entryId);
        ids.push(row.entryId);
      }
    }
    return ids;
  }, [selectedRows]);

  const isAllSelectableChecked =
    selectableFilteredRows.length > 0 &&
    selectableFilteredRows.every((row) => selectedIssueIds.has(row.issueId));

  const hasActiveFilter = Boolean(
    filter.filePath ||
      filter.moduleName ||
      filter.ruleId ||
      filter.reviewStatusId ||
      filter.category !== "all" ||
      filter.severity !== "all" ||
      filter.language ||
      filter.keyword.trim()
  );

  function toggleAllSelectable() {
    if (!canJump || selectableFilteredRows.length === 0) return;
    setSelectedIssueIds((prev) => {
      const next = new Set(prev);
      if (isAllSelectableChecked) {
        for (const row of selectableFilteredRows) {
          next.delete(row.issueId);
        }
      } else {
        for (const row of selectableFilteredRows) {
          next.add(row.issueId);
        }
      }
      return next;
    });
  }

  function toggleRow(row: DashboardIssueRow) {
    if (!canJump || row.syncState !== "synced" || !row.entryId) return;
    setSelectedIssueIds((prev) => {
      const next = new Set(prev);
      if (next.has(row.issueId)) {
        next.delete(row.issueId);
      } else {
        next.add(row.issueId);
      }
      return next;
    });
  }

  function handleExportCsv() {
    const targetRows = selectedRows.length > 0 ? selectedRows : filteredIssues;
    const res = downloadIssuesCsv(targetRows, {
      productName: snapshot.product.name,
      source: snapshot.source,
      branch: snapshot.branch?.name,
      rangeLabel: snapshot.range?.label,
    });
    setExportMessage(`已导出 ${targetRows.length} 条问题词条到 ${res.filename}`);
  }

  function handleJump() {
    if (!canJump || selectedJumpEntryIds.length === 0) return;
    const summaryParts: string[] = [
      snapshot.source === "git" ? `Git 视角(${snapshot.branch?.name ?? "-"})` : "DB 视角",
    ];
    if (filter.filePath) summaryParts.push(filter.filePath);
    if (filter.ruleId) summaryParts.push(filter.ruleId);
    if (filter.reviewStatusId) summaryParts.push(filter.reviewStatusId);
    onJumpToEntries(selectedJumpEntryIds, summaryParts.join(" · "));
  }

  function renderFileButton(file: DashboardFileIssueSummary) {
    const active = filter.filePath === file.relativePath;
    return (
      <button
        key={file.fileId}
        type="button"
        onClick={() => onUpdateFilter({ filePath: active ? null : file.relativePath })}
        className={`w-full rounded-lg border p-2.5 text-left text-xs cursor-pointer transition-colors space-y-1 ${
          active ? "border-blue-600 bg-blue-50/70" : "border-slate-200 bg-white hover:bg-slate-50"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-900 min-w-0">
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono uppercase text-slate-700">
              {file.format}
            </span>
            <span className="truncate">{file.fileName}</span>
          </span>
          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
            {file.totalIssues}
          </span>
        </div>
        <div className="truncate font-mono text-[11px] text-slate-500" title={file.relativePath}>
          {file.relativePath}
        </div>
        <div className="flex flex-wrap gap-1.5 text-[10px]">
          {file.blockingCount > 0 && (
            <span className="rounded bg-red-50 px-1.5 py-0.5 text-red-700">
              阻断 {file.blockingCount}
            </span>
          )}
          {file.reportOnlyCount > 0 && (
            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">
              仅报告 {file.reportOnlyCount}
            </span>
          )}
          {file.reviewIssueCount > 0 && (
            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-indigo-700">
              待审/冲突 {file.reviewIssueCount}
            </span>
          )}
          {file.pendingSyncCount > 0 && (
            <span className="rounded bg-orange-50 px-1.5 py-0.5 text-orange-700">
              待同步 {file.pendingSyncCount}
            </span>
          )}
        </div>
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            问题文件与问题词条下钻（{filteredIssues.length} / {snapshot.issues.length} 条）
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            点击左侧问题文件缩小范围；勾选已同步词条后可一键带入「词条管理」修改，或导出 CSV
            清单分发处理。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filteredIssues.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            导出问题清单 (CSV)
          </button>

          <button
            type="button"
            disabled={!canJump || selectedJumpEntryIds.length === 0}
            onClick={handleJump}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed cursor-pointer"
          >
            一键跳转词条管理修复（已选 {selectedJumpEntryIds.length} 条）
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {!canJump && snapshot.jumpCapability.disabledReason && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
          <span>{snapshot.jumpCapability.disabledReason}</span>
        </div>
      )}

      {exportMessage && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
        >
          {exportMessage}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-y border-slate-100 py-2.5 text-xs">
        <select
          aria-label="筛选问题分类"
          value={filter.category}
          onChange={(e) =>
            onUpdateFilter({ category: e.target.value as "all" | "eval" | "review" })
          }
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="all">全部分类</option>
          <option value="eval">翻译 Eval 体检</option>
          {snapshot.source === "db" && <option value="review">DB 审核状态</option>}
        </select>

        <select
          aria-label="筛选问题分级"
          value={filter.severity}
          onChange={(e) =>
            onUpdateFilter({
              severity: e.target.value as "all" | DashboardIssueSeverity,
            })
          }
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="all">全部分级</option>
          <option value="blocking">仅阻断</option>
          <option value="report_only">仅报告</option>
        </select>

        <select
          aria-label="筛选问题语种"
          value={filter.language}
          onChange={(e) => onUpdateFilter({ language: e.target.value })}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="">全部语种</option>
          <option value="english">英文 (en_US)</option>
          <option value="spanish">西文 (es_ES)</option>
          <option value="russian">俄文 (ru_RU)</option>
          <option value="french">法文 (fr_FR)</option>
          <option value="chinese">中文 (zh_CN)</option>
        </select>

        <div className="relative flex-1 min-w-48">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="搜索问题词条"
            placeholder="搜索原文、tag、comment、文件或问题原因..."
            value={filter.keyword}
            onChange={(e) => onUpdateFilter({ keyword: e.target.value })}
            className="w-full rounded-lg border border-slate-300 pl-8 pr-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
          />
        </div>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={onClearFilter}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            清空筛选
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-4 space-y-2 max-h-[28rem] overflow-y-auto pr-1">
          <button
            type="button"
            onClick={() => onUpdateFilter({ filePath: null })}
            className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
              filter.filePath === null
                ? "border-blue-600 bg-blue-50 text-blue-700"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <FileCode2 className="h-3.5 w-3.5" />
              全部问题文件 ({snapshot.files.length})
            </span>
            <span>{snapshot.issues.length} 条</span>
          </button>

          {snapshot.files.map(renderFileButton)}
        </div>

        <div className="lg:col-span-8 overflow-x-auto rounded-lg border border-slate-200 max-h-[28rem] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-2.5 w-8">
                  <input
                    type="checkbox"
                    aria-label="全选当前可跳转的问题词条"
                    disabled={!canJump || selectableFilteredRows.length === 0}
                    checked={isAllSelectableChecked}
                    onChange={toggleAllSelectable}
                    className="cursor-pointer disabled:cursor-not-allowed"
                  />
                </th>
                <th className="py-2.5 px-2.5">词条身份（Source / tag / comment）</th>
                <th className="py-2.5 px-2.5">文件与定位</th>
                <th className="py-2.5 px-2.5">语种与译文</th>
                <th className="py-2.5 px-2.5">问题详情</th>
                <th className="py-2.5 px-2.5">DB 同步状态</th>
              </tr>
            </thead>
            <tbody>
              {filteredIssues.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    当前筛选条件下暂无问题词条。
                  </td>
                </tr>
              ) : (
                filteredIssues.map((row) => {
                  const rowSelectable =
                    canJump && row.syncState === "synced" && Boolean(row.entryId);
                  const checked = selectedIssueIds.has(row.issueId);
                  return (
                    <tr
                      key={row.issueId}
                      className={`border-b border-slate-100 align-top ${
                        row.syncState === "pending_sync" ? "bg-orange-50/40" : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="py-2.5 px-2.5">
                        <input
                          type="checkbox"
                          aria-label={`选择问题词条 ${row.sourceText}`}
                          disabled={!rowSelectable}
                          checked={checked}
                          onChange={() => toggleRow(row)}
                          className="cursor-pointer disabled:cursor-not-allowed"
                        />
                      </td>
                      <td className="py-2.5 px-2.5 space-y-1 max-w-xs">
                        <div className="font-medium text-slate-900">{row.sourceText}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          tag: {row.tag || "-"}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          comment: {row.comment || "-"}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 space-y-1">
                        <div className="font-mono text-[11px] text-slate-800">
                          {row.relativePath}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.locations.join(" · ")}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 space-y-1 max-w-xs">
                        <div className="font-medium text-slate-700">{row.languageLabel}</div>
                        <div className="font-mono text-[11px] text-slate-700 break-all">
                          {row.translation || (
                            <span className="italic text-red-600">（空译文）</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 space-y-1 max-w-xs">
                        <span
                          className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            row.severity === "blocking"
                              ? "bg-red-100 text-red-800"
                              : row.issueCategory === "review"
                                ? "bg-indigo-100 text-indigo-800"
                                : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {row.ruleLabel}
                        </span>
                        <div className="text-[11px] text-slate-600">{row.reason}</div>
                      </td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap space-y-1">
                        {row.syncState === "pending_sync" ? (
                          <>
                            <span className="inline-block rounded bg-orange-100 px-2 py-0.5 text-[11px] font-medium text-orange-800">
                              待同步
                            </span>
                            <div>
                              <Link
                                to="/sync"
                                search={{ product: snapshot.product.name }}
                                className="text-[11px] font-medium text-blue-700 hover:underline"
                              >
                                去同步管理 →
                              </Link>
                            </div>
                          </>
                        ) : (
                          <span className="inline-block rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                            已同步
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
