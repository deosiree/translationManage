import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  type CascadeTreeNode,
  getCascadeCheckState,
  setCascadeSelection,
} from "@/shared/selection/treeCascadeSelection";
import { getGlossaryPort } from "../adapters";
import type { QaScopeNode } from "../domain/types";

function filterNodes(nodes: readonly QaScopeNode[], keyword: string): QaScopeNode[] {
  const query = keyword.trim().toLocaleLowerCase();
  if (!query) return [...nodes];
  const filtered: QaScopeNode[] = [];
  for (const node of nodes) {
    const children = filterNodes(node.children ?? [], keyword);
    if (node.name.toLocaleLowerCase().includes(query) || children.length > 0) {
      filtered.push({ ...node, children });
    }
  }
  return filtered;
}

function collectModules(nodes: readonly QaScopeNode[], selected: ReadonlySet<string>): string[] {
  return nodes.flatMap((node) => [
    ...(node.kind === "module" && selected.has(node.id) ? [node.id] : []),
    ...collectModules(node.children ?? [], selected),
  ]);
}

function collectProducts(nodes: readonly QaScopeNode[], selected: ReadonlySet<string>): string[] {
  return nodes.flatMap((node) => [
    ...(node.kind === "product" && selected.has(node.id) ? [node.id] : []),
    ...collectProducts(node.children ?? [], selected),
  ]);
}

function collectProductIds(nodes: readonly QaScopeNode[], selected: ReadonlySet<string>): string[] {
  const moduleIds = collectModules(nodes, selected);
  const selectedProducts = collectProducts(nodes, selected);
  const productsFromModules = moduleIds.map((id) => id.slice(0, id.lastIndexOf(":")));
  return Array.from(new Set([...selectedProducts, ...productsFromModules]));
}

interface QaScopePickerModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (productIds: string[], moduleIds: string[]) => void;
}

export function QaScopePickerModal({ open, onClose, onConfirm }: QaScopePickerModalProps) {
  const [keyword, setKeyword] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const { data = [] } = useQuery({
    queryKey: ["glossary", "qa-scope-tree"],
    enabled: open,
    queryFn: () => getGlossaryPort().getQaScopeTree(),
  });
  const filteredTree = useMemo(() => filterNodes(data, keyword), [data, keyword]);
  const treeNodes = data as readonly CascadeTreeNode[];

  useEffect(() => {
    if (!open) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open, onClose]);

  if (!open) return null;

  function render(nodes: readonly QaScopeNode[], depth = 0) {
    return nodes.map((node) => {
      const state = getCascadeCheckState(treeNodes, selected, node.id);
      return (
        <div key={node.id}>
          <label
            className="flex items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-slate-50"
            style={{ paddingLeft: `${8 + depth * 18}px` }}
          >
            <input
              type="checkbox"
              checked={state === "checked"}
              ref={(element) => {
                if (element) element.indeterminate = state === "indeterminate";
              }}
              onChange={(event) =>
                setSelected((current) =>
                  setCascadeSelection(treeNodes, current, node.id, event.target.checked)
                )
              }
            />
            <span>{node.name}</span>
            {node.kind === "module" && <span className="text-slate-400">模块</span>}
          </label>
          {node.children && render(node.children, depth + 1)}
        </div>
      );
    });
  }

  function confirm() {
    const moduleIds = collectModules(data, selected);
    const productIds = collectProductIds(data, selected);
    onConfirm(productIds, moduleIds);
    setSelected(new Set());
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="质检范围选择"
      className="absolute inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-semibold">选择质检范围</h3>
          <button
            type="button"
            aria-label="关闭质检范围弹窗"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="border-b border-slate-100 p-3">
          <label className="flex items-center gap-2 rounded-lg border border-slate-300 px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              aria-label="搜索质检范围"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="输入名称"
              className="w-full text-xs outline-none"
            />
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-3">{render(filteredTree)}</div>
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3">
          <span className="text-xs text-slate-500">
            已选 {collectProductIds(data, selected).length} 个产品 ·{" "}
            {collectModules(data, selected).length} 个模块
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              取消
            </button>
            <button
              type="button"
              disabled={collectProductIds(data, selected).length === 0}
              onClick={confirm}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-45"
            >
              应用范围
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
