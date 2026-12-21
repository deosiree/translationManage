import { CaseSensitive, Regex, WholeWord, X } from "lucide-react";
import { type KeyboardEvent, useId, useMemo, useRef } from "react";
import { type TextSearchOptions, validateRegexPattern } from "@/shared/utils/textPatternMatch";

export interface PatternSearchInputProps {
  id?: string;
  ariaLabel: string;
  value: string;
  options?: TextSearchOptions;
  onChange: (value: string) => void;
  onOptionsChange: (options: TextSearchOptions) => void;
  placeholder?: string;
  disabled?: boolean;
  clearable?: boolean;
  className?: string;
  inputClassName?: string;
}

const PATTERN_TOGGLE_DEFS: readonly {
  key: "caseSensitive" | "wholeWord" | "useRegex";
  label: string;
  shortcut: string;
  Icon: typeof CaseSensitive;
}[] = [
  { key: "caseSensitive", label: "区分大小写", shortcut: "Alt+C", Icon: CaseSensitive },
  { key: "wholeWord", label: "全字匹配", shortcut: "Alt+W", Icon: WholeWord },
  { key: "useRegex", label: "使用正则表达式", shortcut: "Alt+R", Icon: Regex },
];

/**
 * 全局高级模式搜索输入框：
 * 在输入框右侧内嵌「区分大小写 (Aa)」「全字匹配 (ab)」「使用正则表达式 (.*)」开关与快捷键（Alt+C/W/R），
 * 启用正则时实时校验语法并以非侵入浮动提示报错。
 */
export function PatternSearchInput({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  onOptionsChange,
  placeholder,
  disabled = false,
  clearable = true,
  className = "",
  inputClassName = "",
}: PatternSearchInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-regex-error`;
  const inputRef = useRef<HTMLInputElement>(null);

  const validation = useMemo(
    () => validateRegexPattern(value, Boolean(options?.useRegex)),
    [options?.useRegex, value]
  );

  function toggleOption(key: "caseSensitive" | "wholeWord" | "useRegex") {
    if (disabled) return;
    onOptionsChange({
      ...options,
      [key]: !options?.[key],
    });
  }

  function handleClear() {
    if (disabled) return;
    onChange("");
    inputRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (disabled || !event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === "c") {
      event.preventDefault();
      toggleOption("caseSensitive");
    } else if (key === "w") {
      event.preventDefault();
      toggleOption("wholeWord");
    } else if (key === "r") {
      event.preventDefault();
      toggleOption("useRegex");
    }
  }

  const shellClass = !validation.valid
    ? "border-red-400 focus-within:border-red-500 focus-within:ring-2 focus-within:ring-red-500/15"
    : "border-slate-300 hover:border-slate-400 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/15";

  return (
    <div className={`relative flex flex-col ${className}`}>
      <div
        className={`flex items-center w-full rounded-lg border bg-white text-xs transition-[border-color,box-shadow] duration-150 ease-out ${shellClass} ${
          disabled ? "bg-slate-50 opacity-60" : ""
        }`}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          aria-label={ariaLabel}
          aria-invalid={!validation.valid || undefined}
          aria-describedby={validation.error ? errorId : undefined}
          placeholder={placeholder}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          className={`min-w-0 flex-1 bg-transparent py-1.5 pl-2.5 pr-1 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none ${inputClassName}`}
        />

        <div className="flex shrink-0 items-center gap-0.5 pr-1">
          {clearable && value.length > 0 && !disabled && (
            <button
              type="button"
              aria-label={`清空${ariaLabel}`}
              title="清空"
              onMouseDown={(event) => event.preventDefault()}
              onClick={handleClear}
              className="inline-flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}

          {PATTERN_TOGGLE_DEFS.map(({ key, label, shortcut, Icon }) => {
            const active = Boolean(options?.[key]);
            return (
              <button
                key={key}
                type="button"
                disabled={disabled}
                aria-label={`${ariaLabel} ${label}`}
                aria-pressed={active}
                title={`${label} (${shortcut})`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => toggleOption(key)}
                className={`inline-flex h-6 w-6 items-center justify-center rounded transition-[background-color,color,box-shadow] duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? "bg-blue-100 text-blue-700 ring-1 ring-inset ring-blue-300"
                    : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>

      {!validation.valid && validation.error && (
        <div
          id={errorId}
          role="alert"
          className="absolute left-0 right-0 top-full z-30 mt-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] leading-snug text-red-700 shadow-sm"
        >
          正则表达式无效：{validation.error}
        </div>
      )}
    </div>
  );
}
