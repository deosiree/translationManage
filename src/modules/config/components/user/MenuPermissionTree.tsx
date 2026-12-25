import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ConfigMenuNode } from "@/shared/contracts/configCenter";
import { filterMenuTree, type MenuTreeNode } from "../../domain/menuLogic";
import type { PageFuncRatio } from "../../domain/userPermLogic";
import { Badge, Button, inputClass } from "../ConfigUi";

export interface MenuPermissionTreeProps {
  tree: readonly MenuTreeNode[];
  selectedMenuIds: readonly string[];
  pageFuncRatio: Readonly<Record<string, PageFuncRatio>>;
  gapIds: readonly string[];
  activePageId: string;
  disabled?: boolean;
  onSelectPage: (node: ConfigMenuNode) => void;
  onToggleNode: (nodeId: string, checked: boolean) => void;
  onScopeAction: (scopeMenuIds: string[], selectAll: boolean) => void;
}

function collectVisibleMenuIds(nodes: readonly MenuTreeNode[]): string[] {
  const ids: string[] = [];
  const walk = (list: readonly MenuTreeNode[]) => {
    for (const node of list) {
      if (node.type === "function") continue;
      ids.push(node.id);
      walk(node.children);
    }
  };
  walk(nodes);
  return ids;
}

function collectDescendantMenuIds(node: MenuTreeNode): string[] {
  const ids: string[] = [];
  const walk = (list: readonly MenuTreeNode[]) => {
    for (const child of list) {
      if (child.type === "function") continue;
      ids.push(child.id);
      walk(child.children);
    }
  };
  walk(node.children);
  return ids;
}

function TreeCheck({
  label,
  checked,
  indeterminate,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = Boolean(indeterminate);
    }
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
      className="h-3.5 w-3.5 shrink-0 accent-slate-900 disabled:cursor-not-allowed cursor-pointer"
    />
  );
}

export function MenuPermissionTree({
  tree,
  selectedMenuIds,
  pageFuncRatio,
  gapIds,
  activePageId,
  disabled = false,
  onSelectPage,
  onToggleNode,
  onScopeAction,
}: MenuPermissionTreeProps) {
  const [keyword, setKeyword] = useState("");
  const selectedSet = useMemo(() => new Set(selectedMenuIds), [selectedMenuIds]);
  const gapSet = useMemo(() => new Set(gapIds), [gapIds]);

  const filteredTree = useMemo(() => filterMenuTree(tree, keyword), [keyword, tree]);
  const scopeMenuIds = useMemo(() => collectVisibleMenuIds(filteredTree), [filteredTree]);

  const renderNodes = (nodes: readonly MenuTreeNode[], depth: number) =>
    nodes.map((node) => {
      if (node.type === "function") return null;
      const isDir = node.type === "directory";
      const descMenuIds = isDir ? collectDescendantMenuIds(node) : [];
      const selfChecked = selectedSet.has(node.id);
      const checkedChildCount = descMenuIds.filter((id) => selectedSet.has(id)).length;
      const indeterminate =
        isDir &&
        descMenuIds.length > 0 &&
        checkedChildCount > 0 &&
        checkedChildCount < descMenuIds.length;
      const ratio = pageFuncRatio[node.id];
      const active = activePageId === node.id;

      return (
        <div key={node.id}>
          <div
            className={`flex items-center gap-1.5 rounded-lg py-1.5 pr-2 transition-colors ${
              active ? "bg-blue-50 text-blue-900" : "hover:bg-slate-50"
            }`}
            style={{ paddingLeft: `${8 + depth * 18}px` }}
          >
            <TreeCheck
              label={`菜单 ${node.name}`}
              checked={selfChecked}
              indeterminate={indeterminate}
              disabled={disabled}
              onChange={(checked) => onToggleNode(node.id, checked)}
            />
            <button
              type="button"
              onClick={() => onSelectPage(node)}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs cursor-pointer"
            >
              <Badge tone={isDir ? "amber" : "blue"}>{isDir ? "目录" : "页面"}</Badge>
              <span className="truncate font-medium text-slate-800">{node.name}</span>
              {!isDir && ratio && (
                <span className="shrink-0 font-mono text-[10px] text-slate-500">
                  ({ratio.selected}/{ratio.total})
                </span>
              )}
              {gapSet.has(node.id) && (
                <Badge tone="blue" className="shrink-0">
                  补链
                </Badge>
              )}
              {!node.isVisible && (
                <Badge tone="slate" className="shrink-0">
                  隐藏
                </Badge>
              )}
            </button>
          </div>
          {node.children.length > 0 && renderNodes(node.children, depth + 1)}
        </div>
      );
    });

  return (
    <section
      aria-label="菜单权限树"
      className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-2">
        <div className="text-xs font-semibold text-slate-800">菜单权限</div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled || scopeMenuIds.length === 0}
            onClick={() => onScopeAction(scopeMenuIds, true)}
          >
            全选
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled || scopeMenuIds.length === 0}
            onClick={() => onScopeAction(scopeMenuIds, false)}
          >
            清空
          </Button>
        </div>
      </div>

      <div className="border-b border-slate-100 px-3 py-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            aria-label="搜索菜单权限"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索菜单名称或路由"
            className={`${inputClass} pl-8`}
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
        {filteredTree.length > 0 ? (
          renderNodes(filteredTree, 0)
        ) : (
          <div className="py-10 text-center text-xs text-slate-400">未找到匹配的菜单</div>
        )}
      </div>
    </section>
  );
}
