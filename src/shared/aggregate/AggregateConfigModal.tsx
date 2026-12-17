import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { AGGREGATE_DEFAULT_FIELDS, type AggregateFieldDef } from "./core";

interface AggregateConfigModalProps {
  open: boolean;
  fieldOptions: readonly AggregateFieldDef[];
  /** 当前已生效字段（用于「上次配置」提示不参与默认）。 */
  onClose: () => void;
  onConfirm: (fields: string[]) => void;
}

/**
 * 聚合配置模态框（DP-13 / AT-29 / AT-40）：
 * 每次打开都从默认「词条 + Tag + Comment」开始，不记忆上次选择。
 * 至少选一项，全不选时「确定」禁用。
 */
export function AggregateConfigModal({
  open,
  fieldOptions,
  onClose,
  onConfirm,
}: AggregateConfigModalProps) {
  const [selected, setSelected] = useState<string[]>([...AGGREGATE_DEFAULT_FIELDS]);

  // 每次打开重置为默认（不记忆）。
  useEffect(() => {
    if (open) {
      setSelected([...AGGREGATE_DEFAULT_FIELDS]);
    }
  }, [open]);

  if (!open) return null;

  function toggle(key: string) {
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  }

  const valid = selected.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="聚合配置"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">聚合配置</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              按所选字段全部相等分组；只改变视图，不修改词条数据
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭聚合配置"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 max-h-80 overflow-y-auto space-y-1">
          {fieldOptions.map((field) => (
            <label
              key={field.key}
              className="flex items-center gap-2 text-xs text-slate-700 py-1 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selected.includes(field.key)}
                onChange={() => toggle(field.key)}
              />
              <span>{field.label}</span>
            </label>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 bg-slate-50">
          <span className="text-[11px] text-slate-500">已选 {selected.length} 个字段</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!valid}
              onClick={() => onConfirm(selected)}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-40 cursor-pointer"
            >
              确定
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
