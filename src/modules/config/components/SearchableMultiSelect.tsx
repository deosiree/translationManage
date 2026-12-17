import { Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

export interface MultiSelectOption {
  value: string;
  label: string;
  description?: string;
  badge?: string;
  disabled?: boolean;
  keywords?: string;
}

export interface SearchableMultiSelectProps {
  ariaLabel: string;
  options: readonly MultiSelectOption[];
  value: readonly string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  emptyText?: string;
  className?: string;
}

export function SearchableMultiSelect({
  ariaLabel,
  options,
  value,
  onChange,
  placeholder = "请选择",
  disabled = false,
  emptyText = "没有匹配项",
  className = "",
}: SearchableMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selectedOptions = useMemo(
    () =>
      value
        .map((selectedValue) => options.find((option) => option.value === selectedValue))
        .filter((option): option is MultiSelectOption => Boolean(option)),
    [options, value]
  );

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return options;
    return options.filter((option) => {
      const haystack = [option.label, option.description ?? "", option.value, option.keywords ?? ""]
        .join(" ")
        .toLowerCase();
      return haystack.includes(keyword);
    });
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
  }, [open]);

  const openMenu = () => {
    if (disabled) return;
    setHighlighted(0);
    setOpen((previous) => !previous);
  };

  const toggleOption = (option: MultiSelectOption) => {
    if (option.disabled) return;
    if (value.includes(option.value)) {
      onChange(value.filter((item) => item !== option.value));
    } else {
      onChange([...value, option.value]);
    }
  };

  const removeValue = (target: string) => {
    onChange(value.filter((item) => item !== target));
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlighted((index) => Math.min(index + 1, Math.max(filtered.length - 1, 0)));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlighted((index) => Math.max(index - 1, 0));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const option = filtered[highlighted];
      if (option) toggleOption(option);
    }
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <div
        role="combobox"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-disabled={disabled}
        onClick={openMenu}
        onKeyDown={(event) => {
          if (disabled) return;
          if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
            event.preventDefault();
            openMenu();
          }
          if (event.key === "Escape") {
            setOpen(false);
          }
        }}
        className={`flex min-h-8 w-full flex-wrap items-center gap-1 rounded-lg border bg-white px-2 py-1 text-xs shadow-[0_1px_1px_rgba(15,23,42,0.02)] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/10 ${
          open
            ? "border-slate-400 ring-2 ring-slate-900/5"
            : "border-slate-200 hover:border-slate-300"
        } ${disabled ? "cursor-not-allowed bg-slate-50 opacity-70" : "cursor-pointer"}`}
      >
        {selectedOptions.length > 0 ? (
          selectedOptions.map((option) => (
            <span
              key={option.value}
              className="inline-flex max-w-full items-center gap-1 rounded-md border border-slate-200 bg-slate-50 py-0.5 pl-1.5 pr-0.5 text-[11px] text-slate-700"
            >
              <span className="truncate">{option.label}</span>
              {!disabled && (
                <button
                  type="button"
                  aria-label={`移除 ${option.label}`}
                  title={`移除 ${option.label}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    removeValue(option.value);
                  }}
                  className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))
        ) : (
          <span className="text-slate-400">{placeholder}</span>
        )}
        <ChevronDown
          className={`ml-auto h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </div>

      {open && !disabled && (
        <div className="config-popover-enter absolute left-0 top-full z-40 mt-1.5 w-full min-w-[260px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12)]">
          <div className="flex items-center gap-1.5 border-b border-slate-100 px-2.5 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              ref={searchRef}
              aria-label={`搜索 ${ariaLabel}`}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setHighlighted(0);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="输入关键词搜索…"
              className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => setQuery("")}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <div
            role="listbox"
            aria-label={ariaLabel}
            aria-multiselectable="true"
            className="max-h-60 overflow-y-auto p-1"
          >
            {filtered.length === 0 ? (
              <div className="px-2 py-5 text-center text-[11px] text-slate-400">{emptyText}</div>
            ) : (
              filtered.map((option, index) => {
                const selected = value.includes(option.value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    aria-disabled={option.disabled}
                    disabled={option.disabled}
                    onMouseEnter={() => setHighlighted(index)}
                    onClick={() => toggleOption(option)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                      option.disabled
                        ? "cursor-not-allowed text-slate-300"
                        : index === highlighted
                          ? "bg-slate-100 text-slate-900 cursor-pointer"
                          : "text-slate-700 cursor-pointer"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        selected
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-300 bg-white"
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate font-medium">{option.label}</span>
                        {option.badge && (
                          <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1 py-0.5 text-[10px] text-slate-500">
                            {option.badge}
                          </span>
                        )}
                      </span>
                      {option.description && (
                        <span className="mt-0.5 block truncate text-[10px] text-slate-400">
                          {option.description}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
