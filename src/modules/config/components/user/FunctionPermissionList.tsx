import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { ConfigMenuNode } from "@/shared/contracts/configCenter";
import { Badge, Button, inputClass } from "../ConfigUi";

export interface FunctionPermissionListProps {
  activePage: ConfigMenuNode | null;
  functionNodes: readonly ConfigMenuNode[];
  selectedFunctionIds: readonly string[];
  pageChecked: boolean;
  readonly?: boolean;
  onToggleFunction: (functionId: string, checked: boolean) => void;
  onScopeAction: (scopeFunctionIds: string[], selectAll: boolean) => void;
}

export function FunctionPermissionList({
  activePage,
  functionNodes,
  selectedFunctionIds,
  pageChecked,
  readonly = false,
  onToggleFunction,
  onScopeAction,
}: FunctionPermissionListProps) {
  const [keyword, setKeyword] = useState("");
  const selectedSet = useMemo(() => new Set(selectedFunctionIds), [selectedFunctionIds]);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return functionNodes;
    return functionNodes.filter(
      (item) => item.name.toLowerCase().includes(q) || item.perm.toLowerCase().includes(q)
    );
  }, [functionNodes, keyword]);

  const scopeFunctionIds = useMemo(() => filtered.map((item) => item.id), [filtered]);
  const controlsDisabled = readonly || !pageChecked || !activePage;

  return (
    <section
      aria-label="功能项权限"
      className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-2">
        <div className="text-xs font-semibold text-slate-800">
          功能项权限{activePage ? ` · ${activePage.name}` : ""}
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            disabled={controlsDisabled || scopeFunctionIds.length === 0}
            onClick={() => onScopeAction(scopeFunctionIds, true)}
          >
            全选
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={controlsDisabled || scopeFunctionIds.length === 0}
            onClick={() => onScopeAction(scopeFunctionIds, false)}
          >
            清空
          </Button>
        </div>
      </div>

      <div className="border-b border-slate-100 px-3 py-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            aria-label="搜索功能项权限"
            value={keyword}
            disabled={!activePage || functionNodes.length === 0}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索功能名称或权限标识"
            className={`${inputClass} pl-8`}
          />
        </div>
      </div>

      {activePage && !pageChecked && !readonly && (
        <div className="border-b border-amber-100 bg-amber-50/80 px-3 py-1.5 text-[11px] text-amber-800">
          请先在左侧勾选该页面，再配置页面功能项权限。
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {!activePage ? (
          <div className="py-10 text-center text-xs text-slate-400">请在左侧选择菜单页面</div>
        ) : functionNodes.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">该页面未配置功能项</div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">未找到匹配的功能项</div>
        ) : (
          <div className="space-y-2">
            {filtered.map((item) => (
              <label
                key={item.id}
                className={`flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 px-3 py-2 text-xs transition-colors ${
                  controlsDisabled
                    ? "bg-slate-50/70 text-slate-400 cursor-not-allowed"
                    : "bg-white text-slate-800 hover:bg-slate-50 cursor-pointer"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label={item.name}
                    checked={selectedSet.has(item.id)}
                    disabled={controlsDisabled}
                    onChange={(event) => onToggleFunction(item.id, event.target.checked)}
                    className="h-3.5 w-3.5 shrink-0 accent-slate-900 disabled:cursor-not-allowed"
                  />
                  <span className="truncate font-medium">{item.name}</span>
                  {!item.isVisible && <Badge tone="slate">隐藏</Badge>}
                </span>
                <span className="shrink-0 font-mono text-[10px] text-slate-400">{item.perm}</span>
              </label>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
