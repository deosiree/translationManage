import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Columns3, Download, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DashboardIssueRow, DashboardQualitySnapshot } from "../domain/types";
import { downloadIssuesCsv } from "../utils/exportIssuesCsv";
import { countEntryAndIssue, getIssueEntryKey } from "../utils/issueStats";
import {
  type DashboardDetailTab,
  DashboardFilterBar,
  type DashboardFilters,
  dashboardDefaultFilters,
  showIssueCountFor,
} from "./DashboardFilterBar";

interface Props {
  snapshot: DashboardQualitySnapshot;
  onJumpToEntries: (entryIds: string[], summary: string) => void;
}

const ALL_COLUMNS = [
  ["format", "类型"],
  ["dimension", "检查维度"],
  ["language", "语种"],
  ["rule", "规则"],
  ["reviewStatus", "审核状态"],
  ["reason", "问题原因"],
  ["english", "英文"],
  ["russian", "俄文"],
  ["spanish", "西文"],
  ["chinese", "中文"],
  ["missing", "缺项语言"],
  ["filename", "文件名"],
  ["sync", "DB 同步状态"],
  ["tag", "tag"],
  ["comment", "comment"],
  ["path", "相对路径"],
  ["locations", "全部定位"],
  ["properties", "属性明细"],
] as const;

type ColumnKey = (typeof ALL_COLUMNS)[number][0];

/** 两个页签的表格列集合不同：问题详情有检查维度/规则/缺项语言，审核详情只有审核状态。 */
const TAB_COLUMNS: Record<DashboardDetailTab, readonly ColumnKey[]> = {
  issue: [
    "format",
    "dimension",
    "language",
    "rule",
    "reason",
    "english",
    "russian",
    "spanish",
    "chinese",
    "missing",
    "filename",
    "sync",
    "tag",
    "comment",
    "path",
    "locations",
    "properties",
  ],
  review: [
    "format",
    "language",
    "reviewStatus",
    "missing",
    "english",
    "russian",
    "spanish",
    "chinese",
    "filename",
    "sync",
    "tag",
    "comment",
    "path",
    "locations",
    "properties",
  ],
};
const TAB_DEFAULT_COLUMNS: Record<DashboardDetailTab, readonly ColumnKey[]> = {
  issue: [
    "format",
    "dimension",
    "language",
    "rule",
    "reason",
    "english",
    "russian",
    "spanish",
    "chinese",
    "missing",
    "filename",
    "sync",
  ],
  review: [
    "format",
    "language",
    "reviewStatus",
    "missing",
    "english",
    "russian",
    "spanish",
    "chinese",
    "filename",
    "sync",
  ],
};

const TAB_LABELS: Record<DashboardDetailTab, string> = { issue: "问题详情", review: "审核详情" };

export { countEntryAndIssue, getIssueEntryKey };

function columnLabel(key: ColumnKey, tab: DashboardDetailTab): string {
  if (key === "missing") return tab === "review" ? "缺项语种" : "缺项语言";
  return ALL_COLUMNS.find(([column]) => column === key)?.[1] ?? key;
}

const LANGUAGE_LABELS: Record<string, string> = {
  english: "英文",
  russian: "俄文",
  spanish: "西文",
  chinese: "中文",
};

/** 行的缺项语种：审核详情可有多个语种，问题详情按行语种单值。 */
function missingLanguagesOf(row: DashboardIssueRow): string[] {
  // 审核行显式给出缺项语种，空数组表示无缺项（如审核通过）；只有字段缺省时才回退到行语种。
  if (row.missingLanguages !== undefined) return [...row.missingLanguages];
  if (row.dimension === "completeness" || row.dimension === "review") return [row.language];
  return [];
}

function columnPrefsKey(tab: DashboardDetailTab) {
  return `tm_dashboard_col_prefs_v5_${tab}`;
}

function readColumnPrefs(tab: DashboardDetailTab): ColumnKey[] {
  try {
    const saved = JSON.parse(localStorage.getItem(columnPrefsKey(tab)) ?? "null");
    const valid = Array.isArray(saved)
      ? saved.filter(
          (item): item is ColumnKey =>
            typeof item === "string" && TAB_COLUMNS[tab].some((key) => key === item)
        )
      : [];
    return valid.length > 0 ? valid : [...TAB_DEFAULT_COLUMNS[tab]];
  } catch {
    return [...TAB_DEFAULT_COLUMNS[tab]];
  }
}

function queryRows(
  rows: readonly DashboardIssueRow[],
  filters: DashboardFilters,
  source: string,
  tab: DashboardDetailTab
) {
  return rows.filter((row) => {
    if (tab === "issue" && !filters.dimensions.includes(row.dimension)) return false;
    if (!filters.languages.includes(row.language)) return false;
    if (tab === "review") {
      if (!filters.statuses.includes(row.reviewStatusId ?? "pending_review")) return false;
    }
    if (filters.missingLanguages.length > 0) {
      if (tab === "review") {
        if (!missingLanguagesOf(row).some((code) => filters.missingLanguages.includes(code)))
          return false;
      } else if (
        row.dimension !== "completeness" ||
        !filters.missingLanguages.includes(row.language)
      )
        return false;
    }
    if (tab === "issue" && row.dimension === "credibility") {
      if (!filters.rules.includes(row.ruleId ?? "placeholder")) return false;
    }
    if (filters.sync && row.syncState !== filters.sync) return false;
    if (filters.format && row.format !== filters.format) return false;
    if (tab === "issue" && filters.scope && row.completenessScope !== filters.scope) return false;
    const matches = (actual: string, expected: string) =>
      !expected ||
      (filters.exact
        ? actual === expected
        : actual.toLocaleLowerCase().includes(expected.toLocaleLowerCase()));
    if (
      !matches(row.sourceText, filters.source) ||
      !matches(row.reason, filters.reason) ||
      !matches(row.tag, filters.tag) ||
      !matches(row.comment, filters.comment) ||
      !matches(row.fileName, filters.fileName) ||
      !matches(row.relativePath, filters.relativePath) ||
      !matches(row.locations.join(" "), filters.location)
    )
      return false;
    if (
      filters.translation &&
      !filters.languages.some((language) =>
        matches(
          row.translations[language as keyof typeof row.translations] ?? "",
          filters.translation
        )
      )
    )
      return false;
    if (source === "git" && tab === "review") return false;
    return matches(row.attributes, filters.attributes);
  });
}

export function IssueDrilldownPanel({ snapshot, onJumpToEntries }: Props) {
  const [tab, setTab] = useState<DashboardDetailTab>("issue");
  const [filtersByTab, setFiltersByTab] = useState<Record<DashboardDetailTab, DashboardFilters>>(
    () => ({
      issue: dashboardDefaultFilters(snapshot.source, "issue"),
      review: dashboardDefaultFilters(snapshot.source, "review"),
    })
  );
  const [moduleByTab, setModuleByTab] = useState<Record<DashboardDetailTab, string>>({
    issue: "",
    review: "",
  });
  const [selectedByTab, setSelectedByTab] = useState<
    Record<DashboardDetailTab, ReadonlySet<string>>
  >(() => ({ issue: new Set(), review: new Set() }));
  const [pageByTab, setPageByTab] = useState<Record<DashboardDetailTab, number>>({
    issue: 1,
    review: 1,
  });
  const [pageSize, setPageSize] = useState(20);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  const columnsRef = useRef<HTMLDivElement>(null);
  const headerCheckboxRef = useRef<HTMLInputElement>(null);
  const [columnsByTab, setColumnsByTab] = useState<Record<DashboardDetailTab, ColumnKey[]>>(() => ({
    issue: readColumnPrefs("issue"),
    review: readColumnPrefs("review"),
  }));

  const filters = filtersByTab[tab];
  const module = moduleByTab[tab];
  const page = pageByTab[tab];
  const columns = columnsByTab[tab];
  const selected = selectedByTab[tab];
  const setSelected = (
    next: ReadonlySet<string> | ((prior: ReadonlySet<string>) => ReadonlySet<string>)
  ) =>
    setSelectedByTab((prior) => ({
      ...prior,
      [tab]: typeof next === "function" ? next(prior[tab]) : next,
    }));
  const tabRows = tab === "review" ? snapshot.reviewDetails : snapshot.issues;

  useEffect(() => {
    localStorage.setItem(columnPrefsKey(tab), JSON.stringify(columns));
  }, [columns, tab]);
  useEffect(() => {
    const closeOutside = (event: MouseEvent) => {
      if (!columnsRef.current?.contains(event.target as Node)) setColumnsOpen(false);
    };
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setColumnsOpen(false);
    };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, []);
  useEffect(() => {
    setFiltersByTab({
      issue: dashboardDefaultFilters(snapshot.source, "issue"),
      review: dashboardDefaultFilters(snapshot.source, "review"),
    });
  }, [snapshot.source]);

  const setFilters = (value: DashboardFilters) =>
    setFiltersByTab((prior) => ({ ...prior, [tab]: value }));
  const setModule = (value: string) => setModuleByTab((prior) => ({ ...prior, [tab]: value }));
  const setPage = (value: number) => setPageByTab((prior) => ({ ...prior, [tab]: value }));
  const setColumns = (value: ColumnKey[]) =>
    setColumnsByTab((prior) => ({ ...prior, [tab]: value }));

  const showIssueCount = showIssueCountFor(filters, tab);

  const matching = useMemo(
    () => queryRows(tabRows, filters, snapshot.source, tab),
    [tabRows, filters, snapshot.source, tab]
  );
  const filtered = matching.filter((row) => !module || row.moduleName === module);
  // 已选是跨模块、跨筛选条件的全局集合：切换模块、页签或改查询条件都不会丢失已选统计。
  const selectedRows = useMemo(
    () => tabRows.filter((row) => selected.has(row.issueId)),
    [tabRows, selected]
  );
  const visibleSelectedCount = useMemo(
    () => filtered.filter((row) => selected.has(row.issueId)).length,
    [filtered, selected]
  );
  const selectedModuleSummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of selectedRows)
      counts.set(row.moduleName, (counts.get(row.moduleName) ?? 0) + 1);
    return [...counts].map(([name, count]) => `${name} ${count}`).join(" / ");
  }, [selectedRows]);
  const filteredCounts = countEntryAndIssue(filtered);
  const selectedCounts = countEntryAndIssue(selectedRows);
  const jumpableSelectedEntryIds = Array.from(
    new Set(
      selectedRows
        .filter((row) => Boolean(row.entryId) && row.syncState !== "pending_sync")
        .flatMap((row) => (row.entryId ? [row.entryId] : []))
    )
  );
  const pendingSelectedCount = selectedRows.filter(
    (row) => !row.entryId || row.syncState === "pending_sync"
  ).length;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);
  const modules = Array.from(new Set(matching.map((row) => row.moduleName))).sort();
  const availableColumns = TAB_COLUMNS[tab].map((key) => [key, columnLabel(key, tab)] as const);
  const visibleColumns = availableColumns.filter(([key]) => columns.includes(key));

  useEffect(() => {
    if (headerCheckboxRef.current)
      headerCheckboxRef.current.indeterminate =
        visibleSelectedCount > 0 && visibleSelectedCount < filtered.length;
  }, [visibleSelectedCount, filtered.length]);

  const countsText = (entryCount: number, issueCount: number) =>
    showIssueCount ? `${entryCount} 词条 / ${issueCount} 问题` : `${entryCount} 词条`;

  const toggleRow = (row: DashboardIssueRow) =>
    setSelected((prior) => {
      const next = new Set(prior);
      if (next.has(row.issueId)) next.delete(row.issueId);
      else next.add(row.issueId);
      return next;
    });
  const cell = (row: DashboardIssueRow, key: string) => {
    if (key === "format") return row.format.toUpperCase();
    if (key === "dimension")
      return row.dimension === "completeness"
        ? "完整性"
        : row.dimension === "credibility"
          ? "可信度"
          : "审核状态";
    if (key === "language") return row.languageLabel;
    if (key === "rule") return row.dimension === "credibility" ? row.ruleLabel : "—";
    if (key === "reviewStatus") return row.dimension === "review" ? row.ruleLabel : "—";
    if (key === "reason") return row.reason;
    if (key === "english" || key === "russian" || key === "spanish" || key === "chinese")
      return row.translations[key] || "—";
    if (key === "missing") {
      const labels = missingLanguagesOf(row).map((code) => LANGUAGE_LABELS[code] ?? code);
      return labels.length > 0 ? labels.join("、") : "—";
    }
    if (key === "filename") return row.fileName;
    if (key === "sync")
      return row.syncState === "pending_sync" ? (
        <span>
          待同步{" "}
          <Link to="/sync" search={{ product: snapshot.product.name }} className="text-blue-700">
            去同步管理 →
          </Link>
        </span>
      ) : (
        "已同步"
      );
    if (key === "tag") return row.tag;
    if (key === "comment") return row.comment;
    if (key === "path") return row.relativePath;
    if (key === "locations") return row.locations.join(" · ");
    if (key === "properties") return row.attributes;
    return "";
  };

  return (
    <section className="flex flex-1 min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
      <header className="shrink-0 flex items-center justify-between gap-3 border-b border-slate-200 px-3 py-2">
        <div role="tablist" aria-label="详情页签" className="flex items-center gap-1">
          {(["issue", "review"] as const).map((id) => {
            const disabled = id === "review" && snapshot.source !== "db";
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                disabled={disabled}
                onClick={() => {
                  setTab(id);
                  setExportMessage("");
                }}
                className={`rounded-md border px-2.5 py-1 text-sm font-semibold transition-colors ${
                  tab === id
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : "border-transparent text-slate-600 hover:bg-slate-100"
                } ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
              >
                {TAB_LABELS[id]}
              </button>
            );
          })}
        </div>
        <span className="whitespace-nowrap text-xs tabular-nums text-slate-500">
          {filteredCounts.entryCount} 词条
          {showIssueCount && ` / ${filteredCounts.issueCount} 问题`}
        </span>
      </header>
      {!snapshot.jumpCapability.canJumpToEntries && snapshot.jumpCapability.disabledReason && (
        <div
          role="alert"
          className="shrink-0 border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          {snapshot.jumpCapability.disabledReason}
        </div>
      )}
      {exportMessage && (
        <div
          role="status"
          className="shrink-0 flex items-center justify-between bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
        >
          <span>{exportMessage}</span>
          <button type="button" aria-label="关闭导出提示" onClick={() => setExportMessage("")}>
            ×
          </button>
        </div>
      )}
      <DashboardFilterBar
        source={snapshot.source}
        tab={tab}
        value={filters}
        onChange={(value) => {
          setFilters(value);
          setPage(1);
        }}
        onReset={() => {
          setFilters(dashboardDefaultFilters(snapshot.source, tab));
          setModule("");
          setPage(1);
        }}
      />
      <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden">
        <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 overflow-hidden">
          <div className="shrink-0 flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600">
            <span>模块</span>
            <span>{showIssueCount ? "词条 / 问题" : "词条"}</span>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {[["", "全部模块"] as const, ...modules.map((name) => [name, name] as const)].map(
              ([name, label]) => {
                const rows = name ? matching.filter((row) => row.moduleName === name) : matching;
                const counts = countEntryAndIssue(rows);
                return (
                  <button
                    key={name || "all"}
                    type="button"
                    onClick={() => {
                      setModule(name);
                      setPage(1);
                    }}
                    className={`flex w-full justify-between rounded px-2 py-1.5 text-left text-xs ${module === name ? "border border-blue-600 bg-blue-50 font-medium text-blue-700" : "border border-transparent text-slate-700 hover:bg-slate-100"}`}
                  >
                    <span>{label}</span>
                    <span
                      className={`tabular-nums ${module === name ? "text-blue-700" : "text-slate-500"}`}
                    >
                      {countsText(counts.entryCount, counts.issueCount)}
                    </span>
                  </button>
                );
              }
            )}
          </div>
        </aside>
        <div className="flex flex-1 min-h-0 min-w-0 flex-col overflow-hidden">
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/60 px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              {selectedRows.length > 0 && (
                <span
                  title={`跨模块已选：${selectedModuleSummary || "—"}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700"
                >
                  已选 {countsText(selectedCounts.entryCount, selectedCounts.issueCount)}
                  {visibleSelectedCount < selectedRows.length && (
                    <span className="font-normal text-blue-600/80">
                      当前视图 {visibleSelectedCount}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label="清空选择"
                    onClick={() => setSelected(new Set())}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {selectedRows.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelected(new Set())}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  清空已选
                </button>
              )}
              {selectedRows.length > 0 &&
                snapshot.jumpCapability.canJumpToEntries &&
                pendingSelectedCount > 0 && (
                  <span className="text-[11px] text-amber-800">
                    {jumpableSelectedEntryIds.length === 0
                      ? "所选均为待同步项，请先去同步管理"
                      : `含 ${pendingSelectedCount} 条待同步，跳转将自动跳过`}
                  </span>
                )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={selectedRows.length === 0}
                onClick={() => {
                  const exported = downloadIssuesCsv(selectedRows, {
                    productName: snapshot.product.name,
                    source: snapshot.source,
                    branch: snapshot.branch?.name,
                    rangeLabel: snapshot.range?.label,
                  });
                  setExportMessage(
                    showIssueCount
                      ? `已导出 ${selectedCounts.entryCount} 词条（${selectedCounts.issueCount} 问题）到 ${exported.filename}`
                      : `已导出 ${selectedCounts.entryCount} 词条到 ${exported.filename}`
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                导出
              </button>
              <button
                type="button"
                disabled={
                  !snapshot.jumpCapability.canJumpToEntries || jumpableSelectedEntryIds.length === 0
                }
                onClick={() =>
                  onJumpToEntries(
                    jumpableSelectedEntryIds,
                    `${TAB_LABELS[tab]} ${countsText(selectedCounts.entryCount, selectedCounts.issueCount)}`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40"
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                去词条管理修复
              </button>
              <div ref={columnsRef} className="relative">
                <button
                  type="button"
                  onClick={() => setColumnsOpen(!columnsOpen)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Columns3 className="h-3.5 w-3.5" />
                  列设置
                </button>
                {columnsOpen && (
                  <div className="absolute right-0 top-full mt-1.5 z-40 w-48 rounded-xl border border-slate-200 bg-white p-2.5 shadow-lg">
                    <div className="border-b border-slate-100 pb-1 text-[11px] font-semibold text-slate-700">
                      表格展示列
                    </div>
                    <div className="max-h-60 space-y-1 overflow-y-auto pt-1">
                      {availableColumns.map(([key, label]) => (
                        <label
                          key={key}
                          className="flex items-center gap-2 py-0.5 text-xs text-slate-700"
                        >
                          <input
                            type="checkbox"
                            checked={columns.includes(key)}
                            onChange={() =>
                              setColumns(
                                columns.includes(key)
                                  ? columns.filter((item) => item !== key)
                                  : [...columns, key]
                              )
                            }
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="min-w-max border-collapse text-xs">
              <thead className="sticky top-0 z-20 bg-slate-50">
                <tr>
                  <th className="sticky left-0 z-30 w-9 min-w-9 max-w-9 bg-slate-50 px-2 py-2">
                    <input
                      ref={headerCheckboxRef}
                      aria-label="全选当前筛选的全部问题"
                      title={`勾选/取消勾选当前筛选全部 ${filtered.length} 条`}
                      type="checkbox"
                      checked={filtered.length > 0 && visibleSelectedCount === filtered.length}
                      disabled={filtered.length === 0}
                      onChange={(event) =>
                        setSelected((prior) => {
                          const next = new Set(prior);
                          for (const row of filtered) {
                            if (event.target.checked) next.add(row.issueId);
                            else next.delete(row.issueId);
                          }
                          return next;
                        })
                      }
                    />
                  </th>
                  <th className="sticky left-9 z-30 border-r border-slate-200 bg-slate-50 px-2 py-2 text-left">
                    词条
                  </th>
                  {visibleColumns.map(([key, label]) => (
                    <th key={key} className="px-2 py-2 text-left">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr
                    key={row.issueId}
                    className={`border-t border-slate-100 align-top hover:bg-slate-50 ${selected.has(row.issueId) ? "bg-blue-50/40" : ""}`}
                  >
                    <td
                      className={`sticky left-0 z-10 w-9 min-w-9 max-w-9 px-2 py-2 ${selected.has(row.issueId) ? "bg-blue-50" : "bg-white"}`}
                    >
                      <input
                        type="checkbox"
                        aria-label={`选择问题词条 ${row.sourceText}`}
                        checked={selected.has(row.issueId)}
                        onChange={() => toggleRow(row)}
                      />
                    </td>
                    <td
                      className={`sticky left-9 z-10 max-w-64 border-r border-slate-200 px-2 py-2 font-medium ${selected.has(row.issueId) ? "bg-blue-50" : "bg-white"}`}
                    >
                      {row.sourceText}
                    </td>
                    {visibleColumns.map(([key]) => (
                      <td key={key} className="max-w-72 whitespace-pre-wrap px-2 py-2">
                        {cell(row, key)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                第 {page} / {pageCount} 页
              </span>
              <select
                aria-label="每页条数"
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}
                className="rounded border px-1.5 py-1"
              >
                {[20, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size} 条/页
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="rounded border px-2 py-1 disabled:opacity-40"
              >
                上一页
              </button>
              <button
                type="button"
                disabled={page >= pageCount}
                onClick={() => setPage(page + 1)}
                className="rounded border px-2 py-1 disabled:opacity-40"
              >
                下一页
              </button>
            </div>
          </footer>
        </div>
      </div>
    </section>
  );
}
