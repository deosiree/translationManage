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
import { useEffect, useMemo, useRef, useState } from "react";
import type { ProductTreeNode } from "./types";

export interface ProductTreeProps {
  tree: readonly ProductTreeNode[];
  selectedProductId: string;
  selectedModuleName: string | null;
  selectedProductIds: readonly string[];
  onSelectProduct: (productId: string) => void;
  onSelectModule: (productId: string, moduleName: string) => void;
  loading?: boolean;
  className?: string;
  collapsible?: boolean;
  checkable?: boolean;
  checkedProductIds?: readonly string[];
  onToggleProducts?: (productIds: string[], next: boolean) => void;
  isProductCheckDisabled?: (productId: string) => boolean;
  onToggleProductCheck?: (productId: string) => void;
  onClearProductChecks?: () => void;
}

function collectProductIds(nodes: readonly ProductTreeNode[]): string[] {
  const ids: string[] = [];
  for (const node of nodes) {
    if (node.kind === "product") ids.push(node.id);
    if (node.children && node.children.length > 0) {
      ids.push(...collectProductIds(node.children));
    }
  }
  return ids;
}

function filterTree(nodes: readonly ProductTreeNode[], query: string): ProductTreeNode[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return [...nodes];
  }
  const result: ProductTreeNode[] = [];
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

function collectExpandableIds(nodes: readonly ProductTreeNode[]): string[] {
  const ids: string[] = [];
  for (const node of nodes) {
    if (node.children && node.children.length > 0) {
      ids.push(node.id);
      ids.push(...collectExpandableIds(node.children));
    }
  }
  return ids;
}

function TreeCheckbox({
  checked,
  indeterminate = false,
  disabled = false,
  label,
  onChange,
}: {
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={inputRef}
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
      onClick={(event) => event.stopPropagation()}
      className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-slate-900 disabled:cursor-not-allowed cursor-pointer"
    />
  );
}

export function ProductTree({
  tree,
  selectedProductId,
  selectedModuleName,
  selectedProductIds,
  onSelectProduct,
  onSelectModule,
  loading = false,
  className,
  collapsible = true,
  checkable = false,
  checkedProductIds = [],
  onToggleProducts,
  isProductCheckDisabled,
  onToggleProductCheck,
  onClearProductChecks,
}: ProductTreeProps) {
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
  const checkedSet = useMemo(() => new Set(checkedProductIds), [checkedProductIds]);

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

  function renderNodes(nodes: readonly ProductTreeNode[], depth = 0, parentProductId?: string) {
    return nodes.map((node) => {
      const hasChildren = Boolean(node.children && node.children.length > 0);
      const isExpanded =
        keyword.trim().length > 0 ||
        (allExpandableIds.has(node.id) && !manualCollapsedIds.has(node.id));
      const isProduct = node.kind === "product";
      const isModule = node.kind === "module";
      const moduleProductId = isProduct ? node.id : parentProductId;
      const isSelected = isProduct
        ? node.id === selectedProductId && selectedModuleName === null
        : isModule &&
          moduleProductId === selectedProductId &&
          node.moduleName === selectedModuleName;
      const moduleLabel =
        isModule && selectedProductIds.length > 1 && moduleProductId
          ? `${findProductName(tree, moduleProductId)}/${node.name}`
          : node.name;

      const descendantProductIds = isProduct ? [node.id] : collectProductIds(node.children ?? []);
      const showCheckbox = checkable && descendantProductIds.length > 0;
      const toggleIds = descendantProductIds.filter(
        (productId) => !isProductCheckDisabled?.(productId)
      );
      const nodeCheckDisabled = showCheckbox && toggleIds.length === 0;
      const checkedCount = descendantProductIds.filter((productId) =>
        checkedSet.has(productId)
      ).length;
      const nodeChecked = showCheckbox && checkedCount === descendantProductIds.length;
      const nodeIndeterminate = showCheckbox && checkedCount > 0 && !nodeChecked;
      const checkboxLabel = isProduct ? `选择产品 ${node.name}` : `选择 ${node.name} 下全部产品`;

      const rowActive = isSelected || (checkable && isProduct && nodeChecked);
      const stateClass = rowActive
        ? checkable
          ? "bg-blue-50 text-blue-800 font-medium"
          : "bg-blue-600 text-white font-medium"
        : isProduct || isModule
          ? "text-slate-700 hover:bg-slate-100"
          : "text-slate-800 hover:bg-slate-100/70 font-medium";

      return (
        <div key={node.id} className="space-y-0.5">
          <div className="flex items-center gap-1">
            {hasChildren ? (
              <button
                type="button"
                aria-label={`${isExpanded ? "收起" : "展开"} ${node.name}`}
                onClick={() => toggleExpand(node.id)}
                style={{ marginLeft: `${depth * 12 + 4}px` }}
                className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                {isExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>
            ) : (
              <span className="w-5 shrink-0" style={{ marginLeft: `${depth * 12 + 4}px` }} />
            )}
            {showCheckbox && (
              <TreeCheckbox
                checked={nodeChecked}
                indeterminate={nodeIndeterminate}
                disabled={nodeCheckDisabled}
                label={checkboxLabel}
                onChange={(next) => onToggleProducts?.(toggleIds, next)}
              />
            )}
            {!checkable && isProduct && onToggleProductCheck && (
              <input
                type="checkbox"
                aria-label={`多选产品 ${node.name}`}
                checked={selectedProductIds.includes(node.id)}
                onChange={() => onToggleProductCheck(node.id)}
                onClick={(event) => event.stopPropagation()}
                className="ml-1 shrink-0 cursor-pointer"
              />
            )}
            <button
              type="button"
              onClick={() => {
                if (checkable) {
                  if (isProduct) {
                    if (!nodeCheckDisabled) {
                      onToggleProducts?.(toggleIds, !nodeChecked);
                    }
                  } else if (hasChildren) {
                    toggleExpand(node.id);
                  }
                  return;
                }
                if (isProduct) {
                  onSelectProduct(node.id);
                } else if (isModule && moduleProductId && node.moduleName) {
                  onSelectModule(moduleProductId, node.moduleName);
                } else if (hasChildren) {
                  toggleExpand(node.id);
                }
              }}
              className={`min-w-0 flex-1 flex items-center justify-between gap-1.5 rounded-md px-2 py-1.5 text-left text-xs cursor-pointer transition-colors ${stateClass}`}
              aria-label={node.kind === "module" ? `模块 ${moduleLabel}` : node.name}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                {node.kind === "company" && (
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                )}
                {node.kind === "department" && (
                  <FolderTree className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                )}
                {node.kind === "product" && (
                  <Package
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isSelected
                        ? "text-white"
                        : checkable && nodeChecked
                          ? "text-blue-600"
                          : "text-emerald-600"
                    }`}
                  />
                )}
                {isModule && (
                  <FolderTree
                    className={`h-3.5 w-3.5 shrink-0 ${isSelected ? "text-white" : "text-blue-500"}`}
                  />
                )}
                <span className="truncate" title={node.path}>
                  {moduleLabel}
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
          </div>

          {hasChildren && isExpanded && node.children && (
            <div className="space-y-0.5">
              {renderNodes(node.children, depth + 1, isProduct ? node.id : parentProductId)}
            </div>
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
    <aside
      className={`${className ?? "w-64 shrink-0"} rounded-xl border border-slate-200 bg-white p-3 flex flex-col gap-3`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800">产品状态树</span>
        {collapsible && (
          <button
            type="button"
            title="收起产品树"
            aria-label="收起产品树"
            onClick={() => setCollapsed(true)}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {!checkable && (onToggleProductCheck || onClearProductChecks) && (
        <div className="flex items-center justify-between gap-1.5 px-1 text-[11px] text-slate-500">
          <span>产品树多选</span>
          {selectedProductIds.length > 0 && onClearProductChecks && (
            <button
              type="button"
              onClick={onClearProductChecks}
              className="text-blue-600 hover:underline cursor-pointer"
            >
              清空多选（{selectedProductIds.length}）
            </button>
          )}
        </div>
      )}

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

      <div className="min-h-0 flex-1 overflow-y-auto space-y-0.5 pr-0.5">
        {loading ? (
          <div className="py-6 text-center text-xs text-slate-400">正在加载产品树...</div>
        ) : filteredTree.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">暂无匹配产品</div>
        ) : (
          renderNodes(filteredTree)
        )}
      </div>
    </aside>
  );
}

function findProductName(nodes: readonly ProductTreeNode[], productId: string): string {
  for (const node of nodes) {
    if (node.id === productId) return node.name;
    const found = findProductName(node.children ?? [], productId);
    if (found) return found;
  }
  return productId;
}
