import { SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type {
  DashboardDataSource,
  DashboardIssueRuleId,
  DashboardReviewStatusId,
} from "../domain/types";
import { MultiSelectDropdown, type MultiSelectOption } from "./MultiSelectDropdown";

export type DashboardDetailTab = "issue" | "review";

export interface DashboardFilters {
  dimensions: string[];
  languages: string[];
  rules: DashboardIssueRuleId[];
  statuses: DashboardReviewStatusId[];
  missingLanguages: string[];
  reason: string;
  source: string;
  translation: string;
  tag: string;
  comment: string;
  location: string;
  fileName: string;
  relativePath: string;
  attributes: string;
  format: "" | "ts" | "dic";
  scope: "" | "internal_zh" | "third_party";
  sync: "" | "synced" | "pending_sync";
  exact: boolean;
}

interface Props {
  source: DashboardDataSource;
  tab: DashboardDetailTab;
  value: DashboardFilters;
  onChange: (value: DashboardFilters) => void;
  onReset: () => void;
}

const DIMENSIONS: MultiSelectOption[] = [
  { value: "completeness", label: "完整性" },
  { value: "credibility", label: "可信度" },
];
const LANGUAGES: MultiSelectOption[] = [
  { value: "english", label: "英文" },
  { value: "russian", label: "俄文" },
  { value: "spanish", label: "西文" },
  { value: "chinese", label: "中文" },
];
const RULES: { value: DashboardIssueRuleId; label: string }[] = [
  { value: "placeholder", label: "占位符不一致" },
  { value: "abnormal_char", label: "显示异常字符" },
  { value: "consecutive_space", label: "连续普通空格" },
  { value: "purity", label: "翻译纯度" },
  { value: "entity_disambiguation", label: "实体消歧" },
];
const STATUSES: { value: DashboardReviewStatusId; label: string }[] = [
  { value: "pending_review", label: "待审核" },
  { value: "rejected", label: "审核不通过" },
  { value: "approved", label: "审核通过" },
];
const DEFAULTS: DashboardFilters = {
  dimensions: ["completeness", "credibility"],
  languages: LANGUAGES.map((item) => item.value),
  rules: RULES.map((item) => item.value),
  statuses: STATUSES.map((item) => item.value),
  missingLanguages: [],
  reason: "",
  source: "",
  translation: "",
  tag: "",
  comment: "",
  location: "",
  fileName: "",
  relativePath: "",
  attributes: "",
  format: "",
  scope: "",
  sync: "",
  exact: false,
};

/** 两个详情页签的查询条件集合不同：问题详情无审核状态，审核详情无检查维度/规则/缺项语言。 */
const FIELDS: readonly {
  key: keyof DashboardFilters;
  label: string;
  defaultVisible: boolean;
  kind: "search" | "multi" | "select" | "exact";
  tabs: readonly DashboardDetailTab[];
}[] = [
  { key: "dimensions", label: "检查维度", defaultVisible: true, kind: "multi", tabs: ["issue"] },
  { key: "rules", label: "规则", defaultVisible: true, kind: "multi", tabs: ["issue"] },
  { key: "statuses", label: "审核状态", defaultVisible: true, kind: "multi", tabs: ["review"] },
  {
    key: "missingLanguages",
    label: "缺项语言",
    defaultVisible: true,
    kind: "multi",
    tabs: ["issue", "review"],
  },
  {
    key: "languages",
    label: "语种",
    defaultVisible: true,
    kind: "multi",
    tabs: ["issue", "review"],
  },
  { key: "source", label: "词条", defaultVisible: true, kind: "search", tabs: ["issue", "review"] },
  {
    key: "translation",
    label: "翻译内容",
    defaultVisible: true,
    kind: "search",
    tabs: ["issue", "review"],
  },
  {
    key: "sync",
    label: "DB 同步状态",
    defaultVisible: true,
    kind: "select",
    tabs: ["issue", "review"],
  },
  {
    key: "exact",
    label: "精确匹配",
    defaultVisible: true,
    kind: "exact",
    tabs: ["issue", "review"],
  },
  {
    key: "reason",
    label: "问题原因",
    defaultVisible: false,
    kind: "search",
    tabs: ["issue"],
  },
  { key: "tag", label: "tag", defaultVisible: false, kind: "search", tabs: ["issue", "review"] },
  {
    key: "comment",
    label: "comment",
    defaultVisible: false,
    kind: "search",
    tabs: ["issue", "review"],
  },
  {
    key: "location",
    label: "全部定位",
    defaultVisible: false,
    kind: "search",
    tabs: ["issue", "review"],
  },
  {
    key: "fileName",
    label: "文件名",
    defaultVisible: false,
    kind: "search",
    tabs: ["issue", "review"],
  },
  {
    key: "relativePath",
    label: "相对路径",
    defaultVisible: false,
    kind: "search",
    tabs: ["issue", "review"],
  },
  {
    key: "attributes",
    label: "属性明细",
    defaultVisible: false,
    kind: "search",
    tabs: ["issue", "review"],
  },
  {
    key: "format",
    label: "类型",
    defaultVisible: false,
    kind: "select",
    tabs: ["issue", "review"],
  },
  {
    key: "scope",
    label: "词条范围",
    defaultVisible: false,
    kind: "select",
    tabs: ["issue", "review"],
  },
];
const MULTI_OPTIONS: Partial<Record<keyof DashboardFilters, MultiSelectOption[]>> = {
  dimensions: DIMENSIONS,
  languages: LANGUAGES,
  rules: RULES,
  statuses: STATUSES,
  missingLanguages: LANGUAGES,
};

function fieldsFor(tab: DashboardDetailTab) {
  return FIELDS.filter((field) => field.tabs.includes(tab));
}
function defaultVisibleFor(tab: DashboardDetailTab) {
  return fieldsFor(tab)
    .filter((field) => field.defaultVisible)
    .map((field) => field.key);
}
function prefsKey(tab: DashboardDetailTab) {
  return `tm_dashboard_filter_prefs_v5_${tab}`;
}

function readVisible(tab: DashboardDetailTab): (keyof DashboardFilters)[] {
  const allowed = fieldsFor(tab);
  try {
    const stored = JSON.parse(localStorage.getItem(prefsKey(tab)) ?? "null");
    const valid = Array.isArray(stored)
      ? stored.filter(
          (item): item is keyof DashboardFilters =>
            typeof item === "string" && allowed.some((field) => field.key === item)
        )
      : [];
    return valid.length > 0 ? valid : defaultVisibleFor(tab);
  } catch {
    return defaultVisibleFor(tab);
  }
}

export function DashboardFilterBar({ source, tab, value, onChange, onReset }: Props) {
  const [open, setOpen] = useState(false);
  const preferencesRef = useRef<HTMLDivElement>(null);
  /* 规则只在勾选「可信度」时出现，缺项语言只在勾选「完整性」时出现。 */
  const tabFields = fieldsFor(tab).filter((field) => {
    if (tab !== "issue") return true;
    if (field.key === "rules") return value.dimensions.includes("credibility");
    if (field.key === "missingLanguages") return value.dimensions.includes("completeness");
    return true;
  });
  /* 两个页签各自保存可见条件，切换页签时互不影响。 */
  const [visibleByTab, setVisibleByTab] = useState<
    Record<DashboardDetailTab, (keyof DashboardFilters)[]>
  >(() => ({ issue: readVisible("issue"), review: readVisible("review") }));
  const visible = visibleByTab[tab];
  const setVisible = (next: (keyof DashboardFilters)[]) =>
    setVisibleByTab((prior) => ({ ...prior, [tab]: next }));

  useEffect(() => {
    localStorage.setItem(prefsKey(tab), JSON.stringify(visible));
  }, [visible, tab]);
  useEffect(() => {
    const closeOutside = (event: MouseEvent) => {
      if (!preferencesRef.current?.contains(event.target as Node)) setOpen(false);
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

  const change = (key: keyof DashboardFilters, next: string | string[] | boolean) =>
    onChange({ ...value, [key]: next } as DashboardFilters);
  const fieldLabel = (field: (typeof FIELDS)[number]) =>
    field.key === "missingLanguages" && tab === "review" ? "缺项语种" : field.label;
  const input = (field: (typeof FIELDS)[number]) => {
    if (field.key === "statuses" && source !== "db") return null;
    if (field.kind === "exact" || !visible.includes(field.key)) return null;
    if (field.kind === "multi") {
      const allOptions = MULTI_OPTIONS[field.key] ?? [];
      return (
        <MultiSelectDropdown
          key={field.key}
          label={fieldLabel(field)}
          emptyLabel={field.key === "missingLanguages" ? "不限" : undefined}
          options={allOptions}
          selected={value[field.key] as string[]}
          onChange={(selected) => change(field.key, selected)}
        />
      );
    }
    if (field.kind === "search")
      return (
        <label key={field.key} className="flex min-w-0 flex-col gap-1">
          <span className="font-medium text-slate-600">{fieldLabel(field)}</span>
          <input
            value={value[field.key] as string}
            onChange={(event) => change(field.key, event.target.value)}
            className="h-[30px] w-full rounded-lg border border-slate-300 px-2.5 text-xs"
          />
        </label>
      );
    const options =
      field.key === "sync"
        ? [
            ["", "全部"],
            ["synced", "已同步"],
            ["pending_sync", "待同步"],
          ]
        : field.key === "format"
          ? [
              ["", "全部"],
              ["ts", "TS"],
              ["dic", "DIC"],
            ]
          : [
              ["", "全部"],
              ["internal_zh", "中文词条"],
              ["third_party", "其他词条"],
            ];
    return (
      <label key={field.key} className="flex min-w-0 flex-col gap-1">
        <span className="font-medium text-slate-600">{fieldLabel(field)}</span>
        <select
          value={value[field.key] as string}
          onChange={(event) => change(field.key, event.target.value)}
          className="h-[30px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
        >
          {options.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
    );
  };

  return (
    <div className="shrink-0 space-y-2 border-b border-slate-200 bg-white p-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 text-xs">
        {tabFields.filter((field) => field.kind !== "exact").map(input)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-xs">
        <label className="inline-flex items-center gap-1.5 text-slate-600">
          <input
            type="checkbox"
            aria-label="精确匹配"
            checked={value.exact}
            onChange={(event) => change("exact", event.target.checked)}
          />
          精确匹配
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onReset}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            重置
          </button>
          <div ref={preferencesRef} className="relative">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              展示条件
            </button>
            {open && (
              <div className="absolute right-0 top-full mt-1.5 z-40 w-48 rounded-xl border border-slate-200 bg-white p-2.5 shadow-lg">
                <div className="border-b border-slate-100 pb-1 text-[11px] font-semibold text-slate-700">
                  勾选展示筛选条件
                </div>
                <div className="max-h-60 space-y-1 overflow-y-auto pt-1">
                  {tabFields
                    .filter((field) => field.kind !== "exact")
                    .filter((field) => field.key !== "statuses" || source === "db")
                    .map((field) => (
                      <label key={field.key} className="flex items-center gap-2 py-0.5 text-xs">
                        <input
                          type="checkbox"
                          checked={visible.includes(field.key)}
                          onChange={() =>
                            setVisible(
                              visible.includes(field.key)
                                ? visible.filter((item) => item !== field.key)
                                : [...visible, field.key]
                            )
                          }
                        />
                        {fieldLabel(field)}
                      </label>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function dashboardDefaultFilters(
  source: DashboardDataSource,
  tab: DashboardDetailTab = "issue"
): DashboardFilters {
  return {
    ...DEFAULTS,
    ...(tab === "review"
      ? {
          dimensions: [],
          rules: [],
          // 审核详情默认只看「待审核 + 审核不通过」：用户通常不关心已通过的词条
          statuses: STATUSES.map((item) => item.value).filter((id) => id !== "approved"),
        }
      : { statuses: [] }),
    ...(tab === "issue" && source !== "db" ? { statuses: [] } : {}),
  };
}

/** 问题详情是否展示「问题数」：仅当检查维度包含可信度时才有行级问题计数。 */
export function showIssueCountFor(filters: DashboardFilters, tab: DashboardDetailTab): boolean {
  if (tab !== "issue") return false;
  return filters.dimensions.includes("credibility");
}
