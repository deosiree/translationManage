import {
  Building2,
  ChevronDown,
  ChevronRight,
  FolderTree,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { DashboardProductTreeNode } from "../domain/types";

interface DashboardProductTreeProps {
  tree: readonly DashboardProductTreeNode[];
  selectedProductId: string;
  onSelectProduct: (productId: string) => void;
  loading?: boolean;
}

function filterTree(
  nodes: readonly DashboardProductTreeNode[],
  query: string
): DashboardProductTreeNode[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return [...nodes];
  }
  const result: DashboardProductTreeNode[] = [];
  for (const node of nodes) {
    const matchedSelf = node.name.toLowerCase().includes(q);
    const filteredChildren = node.children ? filterTree(node.children, q) : [];
    if (matchedSelf || filteredChildren.length > 0) {
      result.push({
        ...node,
        children: matchedSelf && !filteredChildren.length ? node.children : filteredChildren,
      });
    }
  }
  return result;
}

function collectExpandableIds(nodes: readonly DashboardProductTreeNode[]): string[] {
  const ids: string[] = [];
  for (const node of nodes) {
    if (node.children && node.children.length > 0) {
      ids.push(node.id);
      ids.push(...collectExpandableIds(node.children));
    }
  }
  return ids;
}

export function DashboardProductTree({
  tree,
  selectedProductId,
  onSelectProduct,
  loading = false,
}: DashboardProductTreeProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [manualCollapsedIds, setManualCollapsedIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );

  const filteredTree = useMemo(() => filterTree(tree, keyword), [tree, keyword]);
  const allExpandableIds = useMemo(
    () => new Set(collectExpandableIds(filteredTree)),
    [filteredTree]
  );

  function toggleExpand(nodeId: string) {
    setManualCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }

  function renderNodes(nodes: readonly DashboardProductTreeNode[], depth = 0) {
    return nodes.map((node) => {
      const hasChildren = Boolean(node.children && node.children.length > 0);
      const isExpanded =
        keyword.trim().length > 0 ||
        (allExpandableIds.has(node.id) && !manualCollapsedIds.has(node.id));
      const isProduct = node.kind === "product";
      const isSelected = isProduct && node.id === selectedProductId;

      return (
        <div key={node.id} className="space-y-0.5">
          <button
            type="button"
            onClick={() => {
              if (isProduct) {
                onSelectProduct(node.id);
              } else if (hasChildren) {
                toggleExpand(node.id);
              }
            }}
            style={{ paddingLeft: `${depth * 12 + 8}px` }}
            className={`w-full flex items-center justify-between gap-1.5 rounded-md pr-2 py-1.5 text-left text-xs cursor-pointer transition-colors ${
              isSelected
                ? "bg-blue-600 text-white font-medium"
                : isProduct
                  ? "text-slate-700 hover:bg-slate-100"
                  : "text-slate-800 hover:bg-slate-100/70 font-medium"
            }`}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              {hasChildren ? (
                isExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" />
                )
              ) : (
                <span className="w-3.5 shrink-0" />
              )}
              {node.kind === "company" && (
                <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              )}
              {node.kind === "department" && (
                <FolderTree className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              )}
              {node.kind === "product" && (
                <Package
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isSelected ? "text-white" : "text-emerald-600"
                  }`}
                />
              )}
              <span className="truncate" title={node.path}>
                {node.name}
              </span>
            </span>

            {isProduct && (
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono ${
                  isSelected
                    ? "bg-blue-500 text-white"
                    : node.entryCount > 0
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-400"
                }`}
              >
                {node.entryCount}
              </span>
            )}
          </button>

          {hasChildren && isExpanded && node.children && (
            <div className="space-y-0.5">{renderNodes(node.children, depth + 1)}</div>
          )}
        </div>
      );
    });
  }

  if (collapsed) {
    return (
      <div className="w-10 shrink-0 rounded-xl border border-slate-200 bg-white py-3 flex flex-col items-center">
        <button
          type="button"
          title="展开产品树"
          aria-label="展开产品树"
          onClick={() => setCollapsed(false)}
          className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <aside className="w-64 shrink-0 rounded-xl border border-slate-200 bg-white p-3 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800">产品状态树</span>
        <button
          type="button"
          title="收起产品树"
          aria-label="收起产品树"
          onClick={() => setCollapsed(true)}
          className="rounded-md p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
        >
          <PanelLeftClose className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="relative">
        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          aria-label="搜索产品树"
          placeholder="关键字搜索公司/部门/产品"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          className="w-full rounded-lg border border-slate-300 pl-8 pr-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
        />
      </div>

      <div className="max-h-[calc(100vh-14rem)] overflow-y-auto pr-0.5 space-y-0.5">
        {loading ? (
          <div className="py-6 text-center text-xs text-slate-400">正在加载产品树...</div>
        ) : filteredTree.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">未匹配到产品</div>
        ) : (
          renderNodes(filteredTree)
        )}
      </div>
    </aside>
  );
}
