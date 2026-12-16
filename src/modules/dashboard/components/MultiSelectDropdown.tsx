import { ChevronDown, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
export interface MultiSelectOption {
  value: string;
  label: string;
}
interface Props {
  label: string;
  emptyLabel?: string;
  options: readonly MultiSelectOption[];
  selected: readonly string[];
  onChange: (selected: string[]) => void;
}
export function MultiSelectDropdown({ label, emptyLabel, options, selected, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const closeOutside = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, []);
  const visible = options.filter((option) =>
    option.label.toLocaleLowerCase().includes(search.toLocaleLowerCase())
  );
  const selectedInOptions = options.filter((option) => selected.includes(option.value));
  const allSelected = options.length > 0 && selectedInOptions.length === options.length;
  const summary =
    selectedInOptions.length === 0
      ? (emptyLabel ?? "未选择")
      : allSelected
        ? `全部（${options.length}项）`
        : selectedInOptions.length <= 2
          ? selectedInOptions.map((item) => item.label).join("、")
          : `已选 ${selectedInOptions.length} 项`;
  const toggle = (value: string) =>
    onChange(
      selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]
    );
  const allVisibleSelected =
    visible.length > 0 && visible.every((item) => selected.includes(item.value));
  return (
    <div ref={root} className="relative flex min-w-0 flex-col gap-1">
      <span className="font-medium text-slate-600">{label}</span>
      <div className="relative flex gap-1">
        <button
          type="button"
          aria-label={label}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex h-[30px] min-w-0 flex-1 items-center justify-between gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-left text-xs"
        >
          <span className="truncate">{summary}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
        </button>
        {selectedInOptions.length > 0 && (emptyLabel !== undefined || !allSelected) && (
          <button
            type="button"
            aria-label={`清空${label}`}
            onClick={() =>
              onChange(
                selected.filter((value) => !options.some((option) => option.value === value))
              )
            }
            className="flex h-[30px] w-7 shrink-0 items-center justify-center rounded border border-slate-300 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-3 w-3" />
          </button>
        )}
        {open && (
          <div className="absolute left-0 top-full z-40 mt-1 w-full min-w-48 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
            <input
              type="search"
              aria-label={`搜索${label}`}
              placeholder="输入关键字筛选选项..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="mb-2 w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
            />
            <div className="mb-1 flex items-center justify-between border-b border-slate-100 pb-1 text-xs">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  aria-label={`全选${label}`}
                  checked={allVisibleSelected}
                  onChange={(event) => {
                    const current = new Set(selected);
                    for (const option of visible) {
                      if (event.target.checked) current.add(option.value);
                      else current.delete(option.value);
                    }
                    onChange(Array.from(current));
                  }}
                />
                全选
              </label>
              <button
                type="button"
                onClick={() =>
                  onChange(
                    selected.filter((value) => !options.some((option) => option.value === value))
                  )
                }
                className="text-blue-700"
              >
                清空
              </button>
            </div>
            <div className="max-h-44 overflow-y-auto">
              {visible.map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1.5 text-xs hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(option.value)}
                    onChange={() => toggle(option.value)}
                  />
                  {option.label}
                </label>
              ))}
              {visible.length === 0 && (
                <div className="px-1.5 py-2 text-xs text-slate-400">无匹配选项</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
