import type { ReactNode } from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  ariaLabel?: string;
}

interface SegmentedControlProps<T extends string> {
  label: string;
  value: T;
  options: readonly [SegmentedOption<T>, SegmentedOption<T>];
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: SegmentedControlProps<T>) {
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value)
  );

  return (
    <fieldset className="flex min-w-0 flex-col gap-1 border-0 p-0">
      <legend className="text-[10px] font-medium text-slate-500">{label}</legend>
      <div className="relative grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-100 p-0.5">
        <span
          aria-hidden="true"
          className="absolute bottom-0.5 left-0.5 top-0.5 w-[calc(50%-2px)] rounded-md bg-white shadow-sm transition-transform duration-[250ms] ease-out"
          style={{ transform: `translateX(${selectedIndex * 100}%)` }}
        />
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-label={option.ariaLabel}
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={`relative z-10 min-w-24 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              value === option.value ? "text-blue-700" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
