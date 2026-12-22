import {
  PUBLIC_ENTRY_STATUS_LABELS,
  PUBLIC_ENTRY_TABLE_COLUMN_DEFS,
  type PublicEntryColumnKey,
} from "../domain/constants";
import type { PublicEntryRecord } from "../domain/types";

export interface PublicEntryTableProps {
  items: readonly PublicEntryRecord[];
  page: number;
  pageSize: number;
  loading: boolean;
  visibleColumns: readonly PublicEntryColumnKey[];
  selectedIds: ReadonlySet<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectPage: (checked: boolean) => void;
  onEdit: (record: PublicEntryRecord) => void;
  onDelete: (record: PublicEntryRecord) => void;
}

function renderCellValue(
  record: PublicEntryRecord,
  columnKey: PublicEntryColumnKey,
  rowIndex: number
) {
  switch (columnKey) {
    case "index":
      return <span className="tabular-nums text-slate-500">{rowIndex}</span>;
    case "comment":
      return (
        <span className="text-slate-600 break-words">
          {record.comment || <em className="text-slate-300">-</em>}
        </span>
      );
    case "entry":
      return <span className="font-medium text-slate-900 break-words">{record.entry}</span>;
    case "english":
    case "russian":
    case "spanish":
    case "french":
    case "chinese": {
      const value = record.translations[columnKey];
      return value ? (
        <span className="text-slate-700 break-words whitespace-pre-wrap">{value}</span>
      ) : (
        <span className="text-slate-300">-</span>
      );
    }
    case "entryStatus":
      return (
        <span
          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
            record.entryStatus === "active"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-slate-200 bg-slate-100 text-slate-600"
          }`}
        >
          {PUBLIC_ENTRY_STATUS_LABELS[record.entryStatus]}
        </span>
      );
    case "tag":
      return <span className="text-slate-600">{record.tag || "-"}</span>;
    case "entrySource":
      return (
        <span className="font-mono text-[11px] text-slate-600">{record.entrySource || "-"}</span>
      );
    case "diFileName":
      return (
        <span className="font-mono text-[11px] text-slate-600">{record.diFileName || "-"}</span>
      );
    case "maxByte":
      return <span className="tabular-nums text-slate-600">{record.maxByte}</span>;
    case "updater":
      return <span className="text-slate-600">{record.updater}</span>;
    case "updatedAt":
      return <span className="tabular-nums text-[11px] text-slate-500">{record.updatedAt}</span>;
  }
}

export function PublicEntryTable({
  items,
  page,
  pageSize,
  loading,
  visibleColumns,
  selectedIds,
  onToggleSelect,
  onToggleSelectPage,
  onEdit,
  onDelete,
}: PublicEntryTableProps) {
  const visibleSet = new Set(visibleColumns);
  const columns = PUBLIC_ENTRY_TABLE_COLUMN_DEFS.filter(
    (def) => def.required || visibleSet.has(def.key)
  );
  const allPageSelected = items.length > 0 && items.every((item) => selectedIds.has(item.id));
  const rowOffset = (page - 1) * pageSize;

  return (
    <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[960px] border-collapse text-left text-xs">
        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-slate-600">
          <tr>
            <th className="w-10 px-3 py-2.5 text-center">
              <input
                type="checkbox"
                aria-label="全选当前页"
                checked={allPageSelected}
                onChange={(event) => onToggleSelectPage(event.target.checked)}
              />
            </th>
            {columns.map((col) => (
              <th
                key={col.key}
                className={`px-3 py-2.5 font-semibold whitespace-nowrap ${
                  col.key === "index" ? "w-14 text-center" : ""
                }`}
              >
                {col.label}
              </th>
            ))}
            <th className="w-28 px-3 py-2.5 font-semibold text-right whitespace-nowrap">操作</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {loading ? (
            <tr>
              <td colSpan={columns.length + 2} className="px-4 py-12 text-center text-slate-400">
                正在加载公共词条...
              </td>
            </tr>
          ) : items.length === 0 ? (
            <tr>
              <td colSpan={columns.length + 2} className="px-4 py-12 text-center text-slate-400">
                暂无符合条件的公共词条
              </td>
            </tr>
          ) : (
            items.map((record, index) => {
              const checked = selectedIds.has(record.id);
              return (
                <tr
                  key={record.id}
                  className={`transition-colors hover:bg-blue-50/40 ${
                    checked ? "bg-blue-50/60" : ""
                  }`}
                >
                  <td className="px-3 py-2.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`选择词条 ${record.entry}`}
                      checked={checked}
                      onChange={() => onToggleSelect(record.id)}
                    />
                  </td>
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-3 py-2.5 align-top max-w-[260px] ${
                        col.key === "index" ? "text-center" : ""
                      }`}
                    >
                      {renderCellValue(record, col.key, rowOffset + index + 1)}
                    </td>
                  ))}
                  <td className="px-3 py-2.5 align-top text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit(record)}
                        className="text-blue-600 hover:text-blue-700 hover:underline font-medium cursor-pointer"
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(record)}
                        className="text-red-600 hover:text-red-700 hover:underline font-medium cursor-pointer"
                      >
                        删除
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
