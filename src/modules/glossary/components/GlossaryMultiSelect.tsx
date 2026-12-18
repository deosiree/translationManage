import { ChevronDown, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

export interface GlossaryMultiSelectOption {
  value: string;
  label: string;
}

interface GlossaryMultiSelectProps {
  label: string;
  options: readonly GlossaryMultiSelectOption[];
  value: readonly string[];
  onChange: (value: string[]) => void;
  ariaLabel?: string;
  className?: string;
  searchable?: boolean;
  selectAllLabel?: string;
}

export function GlossaryMultiSelect({
  label,
  options,
  value,
  onChange,
  ariaLabel,
  className = "",
  searchable = false,
  selectAllLabel = "全选",
}: GlossaryMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = useMemo(() => new Set(value), [value]);
  const visibleOptions = useMemo(() => {
    const query = keyword.trim().toLocaleLowerCase();
    return query
      ? options.filter((option) => option.label.toLocaleLowerCase().includes(query))
      : options;
  }, [keyword, options]);
  const selectedLabels = options
    .filter((option) => selected.has(option.value))
    .map((option) => option.label);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function toggle(valueToToggle: string) {
    const next = new Set(selected);
    if (next.has(valueToToggle)) next.delete(valueToToggle);
    else next.add(valueToToggle);
    onChange([...next]);
  }

  function toggleVisible() {
    const allVisibleSelected = visibleOptions.every((option) => selected.has(option.value));
    const next = new Set(selected);
    visibleOptions.forEach((option) => {
      if (allVisibleSelected) next.delete(option.value);
      else next.add(option.value);
    });
    onChange([...next]);
  }

  return (
    <div className={`relative flex min-w-36 flex-col gap-1 ${className}`} ref={rootRef}>
      <span className="text-[10px] font-medium text-slate-500">{label}</span>
      <button
        type="button"
        aria-label={ariaLabel ?? label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-[31px] items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-left text-xs text-slate-700 hover:border-slate-400 cursor-pointer"
      >
        <span className="truncate">
          {selectedLabels.length ? selectedLabels.join("、") : "全部"}
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-40 mt-1 min-w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          {searchable && (
            <label className="flex items-center gap-2 border-b border-slate-100 px-2.5 py-2">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                aria-label={`搜索${label}`}
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                className="min-w-0 flex-1 text-xs outline-none"
              />
            </label>
          )}
          <button
            type="button"
            onClick={toggleVisible}
            className="w-full border-b border-slate-100 px-3 py-2 text-left text-[11px] text-blue-600 hover:bg-blue-50 cursor-pointer"
          >
            {selectAllLabel} / 清空
          </button>
          <div
            role="listbox"
            aria-label={label}
            aria-multiselectable="true"
            className="max-h-56 overflow-y-auto p-1"
          >
            {visibleOptions.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={selected.has(option.value)}
                  onChange={() => toggle(option.value)}
                  className="h-3.5 w-3.5 rounded border-slate-300"
                />
                <span>{option.label}</span>
              </label>
            ))}
            {visibleOptions.length === 0 && (
              <div className="px-3 py-4 text-center text-xs text-slate-400">无匹配选项</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
