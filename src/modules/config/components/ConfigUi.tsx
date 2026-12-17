import { ArrowLeft, ChevronRight, Pencil, Save } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "dangerSolid";
type ButtonSize = "sm" | "md" | "lg";

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/10 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-45 active:scale-[0.98] cursor-pointer";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-slate-900 text-white shadow-sm hover:bg-slate-800",
  secondary:
    "border border-slate-200 bg-white text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900",
  ghost: "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
  danger: "border border-red-200 bg-white text-red-600 hover:border-red-300 hover:bg-red-50",
  dangerSolid: "bg-red-600 text-white shadow-sm hover:bg-red-700",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "h-7 px-2.5 text-[11px]",
  md: "h-8 px-3 text-xs",
  lg: "h-9 px-4 text-[13px]",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
}

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={`${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
    >
      {icon}
      {children}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  tone?: "default" | "danger" | "primary";
  size?: "sm" | "md";
}

export function IconButton({
  label,
  tone = "default",
  size = "sm",
  className = "",
  children,
  ...props
}: IconButtonProps) {
  const toneClass =
    tone === "danger"
      ? "text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
      : tone === "primary"
        ? "border-slate-900 bg-slate-900 text-white hover:bg-slate-800"
        : "text-slate-500 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900";
  const sizeClass = size === "sm" ? "h-7 w-7" : "h-8 w-8";
  return (
    <button
      type="button"
      {...props}
      aria-label={label}
      title={label}
      className={`inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/10 disabled:cursor-not-allowed disabled:opacity-40 active:scale-95 cursor-pointer ${sizeClass} ${toneClass} ${className}`}
    >
      {children}
    </button>
  );
}

type BadgeTone = "slate" | "green" | "amber" | "red" | "blue" | "violet";

const BADGE_TONES: Record<BadgeTone, string> = {
  slate: "border-slate-200 bg-slate-50 text-slate-600",
  green: "border-emerald-200 bg-emerald-50 text-emerald-700",
  amber: "border-amber-200 bg-amber-50 text-amber-700",
  red: "border-red-200 bg-red-50 text-red-700",
  blue: "border-blue-200 bg-blue-50 text-blue-700",
  violet: "border-violet-200 bg-violet-50 text-violet-700",
};

export function Badge({
  tone = "slate",
  children,
  className = "",
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium leading-none ${BADGE_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Toggle({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/10 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer ${
        checked ? "bg-slate-900" : "bg-slate-200"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-[18px]" : "translate-x-[3px]"
        }`}
      />
    </button>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-1">
        {eyebrow && (
          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            {eyebrow}
          </div>
        )}
        <h2 className="text-[17px] font-semibold tracking-tight text-slate-900">{title}</h2>
        {description && <div className="text-xs leading-relaxed text-slate-500">{description}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-slate-900">{title}</div>
        {description && (
          <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{description}</div>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </div>
  );
}

export const inputClass =
  "h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 shadow-[0_1px_1px_rgba(15,23,42,0.02)] transition-colors focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/5 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";

export const selectClass =
  "h-8 rounded-lg border border-slate-200 bg-white px-2.5 pr-7 text-xs text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/5 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";

export const textareaClass =
  "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 shadow-[0_1px_1px_rgba(15,23,42,0.02)] transition-colors focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/5 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";

export const tableHeadClass =
  "sticky top-0 z-10 border-b border-slate-200/80 bg-slate-50/95 px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 backdrop-blur";

export const tableCellClass = "px-3 py-2.5 align-middle text-xs text-slate-700";

export const tableRowClass =
  "border-b border-slate-100/90 transition-colors last:border-b-0 hover:bg-slate-50/70";

export const cardClass =
  "rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]";

export const subtleCardClass = "rounded-xl border border-slate-200/70 bg-slate-50/50";

export function Field({
  label,
  hint,
  required,
  children,
  className = "",
}: {
  label: ReactNode;
  hint?: ReactNode;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`block space-y-1.5 ${className}`}>
      <span className="flex items-center gap-1 text-[11px] font-medium text-slate-600">
        {label}
        {required && <span className="text-red-500">*</span>}
      </span>
      {children}
      {hint && <span className="block text-[10px] leading-relaxed text-slate-400">{hint}</span>}
    </div>
  );
}

export function SubpageHeader({
  title,
  description,
  mode,
  onBack,
  onEdit,
  onSave,
  editLabel = "编辑",
  saveLabel = "保存",
  saveDisabled,
  backLabel = "返回列表",
}: {
  title: string;
  description?: ReactNode;
  mode: "view" | "edit";
  onBack: () => void;
  onEdit?: () => void;
  onSave?: () => void;
  editLabel?: string;
  saveLabel?: string;
  saveDisabled?: boolean;
  backLabel?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {backLabel}
          </button>
          <ChevronRight className="h-3 w-3 text-slate-300" />
          <span className="truncate font-medium text-slate-700">配置中心</span>
          <ChevronRight className="h-3 w-3 text-slate-300" />
          <Badge tone={mode === "edit" ? "blue" : "slate"}>
            {mode === "edit" ? "编辑中" : "浏览"}
          </Badge>
        </div>
        <h2 className="truncate text-[17px] font-semibold tracking-tight text-slate-900">
          {title}
        </h2>
        {description && <div className="text-xs leading-relaxed text-slate-500">{description}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {mode === "view" && onEdit && (
          <Button variant="primary" icon={<Pencil className="h-3.5 w-3.5" />} onClick={onEdit}>
            {editLabel}
          </Button>
        )}
        {mode === "edit" && onSave && (
          <Button
            variant="primary"
            icon={<Save className="h-3.5 w-3.5" />}
            onClick={onSave}
            disabled={saveDisabled}
          >
            {saveLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
