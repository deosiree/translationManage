import { Check, ChevronDown, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";

export interface TagMultiSelectOption {
  value: string;
  label: string;
  keywords?: string;
}

export interface TagMultiSelectProps {
  ariaLabel: string;
  options: readonly TagMultiSelectOption[];
  value: readonly string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Ant Design Select (mode="multiple") 风格的可输入多选下拉框：
 * 已选项以内联 Tag Chip 呈现，末尾输入区支持实时过滤选项、键盘导航、Backspace 退格删除及一键清空。
 */
export function TagMultiSelect({
  ariaLabel,
  options,
  value,
  onChange,
  placeholder = "请选择（可输入搜索）",
  emptyText = "无匹配选项",
  disabled = false,
  className = "",
}: TagMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const selectedOptions = useMemo(
    () =>
      value
        .map((selectedValue) => options.find((opt) => opt.value === selectedValue))
        .filter((opt): opt is TagMultiSelectOption => Boolean(opt)),
    [options, value]
  );

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return options;
    return options.filter((opt) => {
      const haystack = [opt.label, opt.value, opt.keywords ?? ""].join(" ").toLowerCase();
      return haystack.includes(keyword);
    });
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  function toggleOption(option: TagMultiSelectOption) {
    if (value.includes(option.value)) {
      onChange(value.filter((item) => item !== option.value));
    } else {
      onChange([...value, option.value]);
    }
    setQuery("");
    setHighlighted(0);
    inputRef.current?.focus();
  }

  function removeValue(target: string) {
    onChange(value.filter((item) => item !== target));
    inputRef.current?.focus();
  }

  function clearAll() {
    onChange([]);
    setQuery("");
    setHighlighted(0);
    inputRef.current?.focus();
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        setOpen(false);
        setQuery("");
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlighted(0);
      } else {
        setHighlighted((index) => Math.min(index + 1, Math.max(filtered.length - 1, 0)));
      }
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (open) {
        setHighlighted((index) => Math.max(index - 1, 0));
      }
      return;
    }
    if (event.key === "Enter" && open && filtered.length > 0) {
      event.preventDefault();
      const option = filtered[highlighted] ?? filtered[0];
      if (option) toggleOption(option);
      return;
    }
    if (event.key === "Backspace" && query.length === 0 && value.length > 0) {
      const last = value[value.length - 1];
      if (last !== undefined) {
        onChange(value.slice(0, -1));
      }
    }
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <div
        className={`flex min-h-[30px] w-full items-center gap-1 rounded-lg border bg-white px-2 py-0.5 text-xs transition-colors ${
          open
            ? "border-blue-500 ring-2 ring-blue-500/15"
            : "border-slate-300 hover:border-blue-400"
        } ${disabled ? "cursor-not-allowed bg-slate-50 opacity-70" : ""}`}
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
          {selectedOptions.map((option) => (
            <span
              key={option.value}
              title={option.label}
              className="inline-flex max-w-full items-center gap-1 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[11px] leading-4 text-slate-800"
            >
              <span className="truncate">{option.label}</span>
              {!disabled && (
                <button
                  type="button"
                  aria-label={`移除 ${option.label}`}
                  title={`移除 ${option.label}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={(event) => {
                    event.stopPropagation();
                    removeValue(option.value);
                  }}
                  className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              )}
            </span>
          ))}

          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label={ariaLabel}
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-controls={listboxId}
            aria-autocomplete="list"
            disabled={disabled}
            value={query}
            placeholder={selectedOptions.length === 0 ? placeholder : ""}
            onFocus={() => {
              if (!disabled) setOpen(true);
            }}
            onClick={() => {
              if (!disabled) setOpen(true);
            }}
            onChange={(event) => {
              setQuery(event.target.value);
              setHighlighted(0);
              if (!open) setOpen(true);
            }}
            onKeyDown={handleInputKeyDown}
            className="min-w-[60px] flex-1 bg-transparent py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed"
          />
        </div>

        <div className="flex shrink-0 items-center gap-0.5 pl-0.5">
          {!disabled && (value.length > 0 || query.length > 0) && (
            <button
              type="button"
              aria-label={`清空 ${ariaLabel}`}
              title={`清空 ${ariaLabel}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => {
                event.stopPropagation();
                clearAll();
              }}
              className="inline-flex h-4 w-4 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label={`${open ? "收起" : "展开"} ${ariaLabel}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              if (disabled) return;
              if (!open) {
                inputRef.current?.focus();
              }
              setOpen((previous) => !previous);
            }}
            className="inline-flex h-5 w-4 items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
            />
          </button>
        </div>
      </div>

      {open && !disabled && (
        <div
          id={listboxId}
          role="listbox"
          aria-multiselectable="true"
          aria-label={`${ariaLabel}选项`}
          className="config-popover-enter absolute left-0 top-full z-40 mt-1.5 w-full min-w-[200px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12)]"
        >
          <div className="max-h-56 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="px-3 py-3 text-center text-[11px] text-slate-400">{emptyText}</div>
            ) : (
              filtered.map((option, index) => {
                const selected = value.includes(option.value);
                const active = index === highlighted;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setHighlighted(index)}
                    onClick={() => toggleOption(option)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                      selected
                        ? "bg-blue-50 font-medium text-blue-700"
                        : active
                          ? "bg-slate-100 text-slate-900"
                          : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="truncate">{option.label}</span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />}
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
