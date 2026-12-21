import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Edit3,
  FolderPlus,
  FolderTree,
  MoreHorizontal,
  Package,
  PackagePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Unlink,
} from "lucide-react";
import { type MouseEvent as ReactMouseEvent, useEffect, useMemo, useRef, useState } from "react";
import type { GitSyncStatus, ProductTreeNode } from "./types";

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
  /** 是否在产品与模块节点展示 Git/模块状态标识（Issue #26）。 */
  showGitStatus?: boolean;
  /** 冲突解决或历史版本比对模式下禁用树节点右键增删改。 */
  contextMenuDisabled?: boolean;
  onCreateDirectory?: (parentNode: ProductTreeNode) => void;
  onCreateProduct?: (parentNode: ProductTreeNode) => void;
  onEditNode?: (node: ProductTreeNode) => void;
}

interface ContextMenuState {
  node: ProductTreeNode;
  x: number;
  y: number;
}

function isProductNode(node: ProductTreeNode): boolean {
  return node.type === "product" || node.kind === "product";
}

function isModuleNode(node: ProductTreeNode): boolean {
  return node.type === "module" || node.kind === "module";
}

function isDirectoryNode(node: ProductTreeNode): boolean {
  return node.type === "directory" || node.kind === "department";
}

function isCompanyNode(node: ProductTreeNode): boolean {
  return node.type === "company" || node.kind === "company";
}

function collectProductIds(nodes: readonly ProductTreeNode[]): string[] {
  const ids: string[] = [];
  for (const node of nodes) {
    if (isProductNode(node)) ids.push(node.id);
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

function gitStatusMeta(status: GitSyncStatus | undefined): {
  resolvedStatus: GitSyncStatus;
  label: string;
  iconClass: string;
  selectedIconClass: string;
  Icon: typeof CheckCircle2;
} {
  switch (status) {
    case "conflict":
      return {
        resolvedStatus: "conflict",
        label: "冲突",
        iconClass: "text-red-500",
        selectedIconClass: "text-white",
        Icon: AlertCircle,
      };
    case "modified":
      return {
        resolvedStatus: "modified",
        label: "已修改",
        iconClass: "text-amber-500",
        selectedIconClass: "text-white",
        Icon: CircleDot,
      };
    case "unbound":
      return {
        resolvedStatus: "unbound",
        label: "未绑定 Git",
        iconClass: "text-slate-400",
        selectedIconClass: "text-white/80",
        Icon: Unlink,
      };
    default:
      return {
        resolvedStatus: "synced",
        label: "已同步",
        iconClass: "text-emerald-500",
        selectedIconClass: "text-white",
        Icon: CheckCircle2,
      };
  }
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
  showGitStatus = false,
  contextMenuDisabled = false,
  onCreateDirectory,
  onCreateProduct,
  onEditNode,
}: ProductTreeProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [manualCollapsedIds, setManualCollapsedIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const supportsContextActions = Boolean(
    !contextMenuDisabled && !checkable && (onCreateDirectory || onCreateProduct || onEditNode)
  );

  useEffect(() => {
    if (contextMenuDisabled) {
      setContextMenu(null);
    }
  }, [contextMenuDisabled]);

  useEffect(() => {
    if (!contextMenu) return;
    function handleWindowClose() {
      setContextMenu(null);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setContextMenu(null);
      }
    }
    window.addEventListener("click", handleWindowClose);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("click", handleWindowClose);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [contextMenu]);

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

  function openNodeMenu(node: ProductTreeNode, event: ReactMouseEvent<HTMLElement>) {
    if (!supportsContextActions || isModuleNode(node)) return;
    event.preventDefault();
    event.stopPropagation();
    const x = Math.min(
      event.clientX || 120,
      typeof window !== "undefined" ? window.innerWidth - 180 : 120
    );
    const y = Math.min(
      event.clientY || 120,
      typeof window !== "undefined" ? window.innerHeight - 160 : 120
    );
    setContextMenu({ node, x: Math.max(12, x), y: Math.max(12, y) });
  }

  function renderNodes(nodes: readonly ProductTreeNode[], depth = 0, parentProductId?: string) {
    return nodes.map((node) => {
      const hasChildren = Boolean(node.children && node.children.length > 0);
      const isExpanded =
        keyword.trim().length > 0 ||
        (allExpandableIds.has(node.id) && !manualCollapsedIds.has(node.id));
      const isProduct = isProductNode(node);
      const isModule = isModuleNode(node);
      const isDirectory = isDirectoryNode(node);
      const isCompany = isCompanyNode(node);
      const moduleProductId = isProduct ? node.id : parentProductId;
      const resolvedModuleName = node.moduleName ?? node.name;
      const isSelected = isProduct
        ? node.id === selectedProductId && selectedModuleName === null
        : isModule &&
          moduleProductId === selectedProductId &&
          resolvedModuleName === selectedModuleName;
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

      const statusMeta = showGitStatus ? gitStatusMeta(node.gitStatus) : null;
      const canContextOnNode = supportsContextActions && !isModule;

      return (
        <div key={node.id} className="space-y-0.5">
          <div className="group flex items-center gap-1">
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
              onContextMenu={(event) => openNodeMenu(node, event)}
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
                } else if (isModule && moduleProductId && resolvedModuleName) {
                  onSelectModule(moduleProductId, resolvedModuleName);
                } else if (hasChildren) {
                  toggleExpand(node.id);
                }
              }}
              className={`min-w-0 flex-1 flex items-center justify-between gap-1.5 rounded-md px-2 py-1.5 text-left text-xs cursor-pointer transition-colors ${stateClass}`}
              aria-label={isModule ? `模块 ${moduleLabel}` : node.name}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                {isCompany && <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-500" />}
                {isDirectory && <FolderTree className="h-3.5 w-3.5 shrink-0 text-amber-600" />}
                {isProduct && (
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

              <span className="flex items-center gap-1 shrink-0">
                {(isProduct || isModule) &&
                  statusMeta &&
                  (() => {
                    const StatusIcon = statusMeta.Icon;
                    return (
                      <span
                        role="img"
                        data-testid={
                          isProduct ? `product-status-${node.id}` : `module-status-${node.id}`
                        }
                        data-git-status={statusMeta.resolvedStatus}
                        title={statusMeta.label}
                        aria-label={statusMeta.label}
                        className="inline-flex items-center justify-center shrink-0"
                      >
                        <StatusIcon
                          aria-hidden="true"
                          className={`h-3.5 w-3.5 ${
                            isSelected ? statusMeta.selectedIconClass : statusMeta.iconClass
                          }`}
                        />
                      </span>
                    );
                  })()}
                {isProduct && !showGitStatus && (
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
              </span>
            </button>
            {canContextOnNode && (
              <button
                type="button"
                aria-label="更多操作"
                title="右键或点击操作节点"
                onClick={(event) => openNodeMenu(node, event)}
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer transition-opacity"
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>
            )}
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
      className={`${className ?? "w-68 shrink-0"} rounded-xl border border-slate-200 bg-white p-3 flex flex-col gap-2.5 relative`}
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

      {!checkable && selectedProductIds.length > 0 && onClearProductChecks && (
        <div className="flex items-center justify-end px-1 text-[11px]">
          <button
            type="button"
            onClick={onClearProductChecks}
            className="text-blue-600 hover:underline cursor-pointer"
          >
            清空多选（{selectedProductIds.length}）
          </button>
        </div>
      )}

      <div className="relative">
        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          aria-label="搜索产品树"
          placeholder="关键字搜索目录/产品"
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

      {contextMenu && supportsContextActions && (
        <div
          role="menu"
          tabIndex={-1}
          aria-label={`节点菜单 ${contextMenu.node.name}`}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setContextMenu(null);
            }
          }}
          className="fixed z-50 w-40 rounded-lg border border-slate-200 bg-white py-1 shadow-xl text-xs text-slate-700"
        >
          {!isProductNode(contextMenu.node) && onCreateDirectory && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const target = contextMenu.node;
                setContextMenu(null);
                onCreateDirectory(target);
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
            >
              <FolderPlus className="h-3.5 w-3.5 text-amber-600" />
              <span>创建目录</span>
            </button>
          )}
          {!isProductNode(contextMenu.node) && onCreateProduct && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const target = contextMenu.node;
                setContextMenu(null);
                onCreateProduct(target);
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
            >
              <PackagePlus className="h-3.5 w-3.5 text-emerald-600" />
              <span>创建产品</span>
            </button>
          )}
          {onEditNode && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const target = contextMenu.node;
                setContextMenu(null);
                onEditNode(target);
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5 text-blue-600" />
              <span>编辑</span>
            </button>
          )}
        </div>
      )}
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
