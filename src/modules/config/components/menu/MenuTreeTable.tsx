import {
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  Pencil,
  Plus,
  Settings2,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import type { ConfigMenuNode } from "@/shared/contracts/configCenter";
import type { MenuTreeNode } from "../../domain/menuLogic";
import { Badge, Button, tableCellClass, tableHeadClass, tableRowClass } from "../ConfigUi";

export type MenuTableColumnKey =
  "name" | "type" | "routePath" | "isVisible" | "sort" | "functionCount" | "actions";

export interface MenuTableColumnDef {
  key: MenuTableColumnKey;
  label: string;
  required?: boolean;
  defaultVisible: boolean;
}

export const MENU_TABLE_COLUMNS: readonly MenuTableColumnDef[] = [
  { key: "name", label: "菜单名称", required: true, defaultVisible: true },
  { key: "type", label: "类型", defaultVisible: true },
  { key: "routePath", label: "路由路径", defaultVisible: true },
  { key: "isVisible", label: "显示状态", defaultVisible: true },
  { key: "sort", label: "排序", defaultVisible: true },
  { key: "functionCount", label: "功能项", defaultVisible: true },
  { key: "actions", label: "操作", required: true, defaultVisible: true },
];

export const MENU_COLUMN_STORAGE_KEY = "tm_menu_manage_columns";

export function loadVisibleMenuColumns(): MenuTableColumnKey[] {
  const defaults = MENU_TABLE_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.key);
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(MENU_COLUMN_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaults;
    const validKeys = new Set(MENU_TABLE_COLUMNS.map((c) => c.key));
    const filtered = parsed.filter(
      (item): item is MenuTableColumnKey =>
        typeof item === "string" && validKeys.has(item as MenuTableColumnKey)
    );
    const merged = new Set<MenuTableColumnKey>(filtered);
    for (const col of MENU_TABLE_COLUMNS) {
      if (col.required) merged.add(col.key);
    }
    return MENU_TABLE_COLUMNS.map((c) => c.key).filter((key) => merged.has(key));
  } catch {
    return defaults;
  }
}

export function saveVisibleMenuColumns(keys: readonly MenuTableColumnKey[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MENU_COLUMN_STORAGE_KEY, JSON.stringify(keys));
}

interface FlatDisplayRow {
  node: MenuTreeNode;
  depth: number;
  hasChildMenus: boolean;
}

export interface MenuTreeTableProps {
  nodes: readonly MenuTreeNode[];
  allMenus: readonly ConfigMenuNode[];
  visibleColumns: readonly MenuTableColumnKey[];
  onEdit: (node: ConfigMenuNode) => void;
  onAddChild: (parent: ConfigMenuNode) => void;
  onConfigureFunctions: (page: ConfigMenuNode) => void;
  onDelete: (node: ConfigMenuNode) => void;
  emptyText?: string;
}

export function MenuTreeTable({
  nodes,
  allMenus,
  visibleColumns,
  onEdit,
  onAddChild,
  onConfigureFunctions,
  onDelete,
  emptyText = "暂无菜单节点",
}: MenuTreeTableProps) {
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const show = (key: MenuTableColumnKey) => visibleColumns.includes(key);

  const functionCountByPage = new Map<string, number>();
  for (const item of allMenus) {
    if (item.type !== "function" || !item.parentId) continue;
    functionCountByPage.set(item.parentId, (functionCountByPage.get(item.parentId) ?? 0) + 1);
  }

  const rows: FlatDisplayRow[] = [];
  const walk = (list: readonly MenuTreeNode[], depth: number) => {
    for (const node of list) {
      if (node.type === "function") continue;
      const menuChildren = node.children.filter((c) => c.type !== "function");
      const hasChildMenus = menuChildren.length > 0;
      rows.push({ node, depth, hasChildMenus });
      if (hasChildMenus && !collapsedIds.has(node.id)) {
        walk(menuChildren, depth + 1);
      }
    }
  };
  walk(nodes, 0);

  const toggleExpand = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr>
            {show("name") && <th className={`${tableHeadClass} min-w-[200px]`}>菜单名称</th>}
            {show("type") && <th className={`${tableHeadClass} w-24 text-center`}>类型</th>}
            {show("routePath") && <th className={`${tableHeadClass} min-w-[180px]`}>路由路径</th>}
            {show("isVisible") && (
              <th className={`${tableHeadClass} w-24 text-center`}>显示状态</th>
            )}
            {show("sort") && <th className={`${tableHeadClass} w-20 text-center`}>排序</th>}
            {show("functionCount") && (
              <th className={`${tableHeadClass} w-24 text-center`}>功能项</th>
            )}
            {show("actions") && <th className={`${tableHeadClass} w-64 text-right`}>操作</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ node, depth, hasChildMenus }) => {
            const collapsed = collapsedIds.has(node.id);
            const funcCount = functionCountByPage.get(node.id) ?? 0;
            return (
              <tr key={node.id} className={tableRowClass}>
                {show("name") && (
                  <td className={tableCellClass}>
                    <div
                      className="flex items-center gap-1.5"
                      style={{ paddingLeft: `${depth * 20}px` }}
                    >
                      {hasChildMenus ? (
                        <button
                          type="button"
                          aria-label={collapsed ? `展开 ${node.name}` : `收起 ${node.name}`}
                          onClick={() => toggleExpand(node.id)}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                        >
                          {collapsed ? (
                            <ChevronRight className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      ) : (
                        <span className="inline-block w-4 shrink-0" />
                      )}
                      {node.type === "directory" ? (
                        <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 shrink-0 text-blue-500" />
                      )}
                      <span className="font-medium text-slate-900">{node.name}</span>
                      {node.systemFixed && <Badge tone="slate">系统</Badge>}
                    </div>
                  </td>
                )}
                {show("type") && (
                  <td className={`${tableCellClass} text-center`}>
                    <Badge tone={node.type === "directory" ? "amber" : "blue"}>
                      {node.type === "directory" ? "目录" : "页面"}
                    </Badge>
                  </td>
                )}
                {show("routePath") && (
                  <td className={`${tableCellClass} font-mono text-[11px] text-slate-600`}>
                    {node.routePath}
                  </td>
                )}
                {show("isVisible") && (
                  <td className={`${tableCellClass} text-center`}>
                    <Badge tone={node.isVisible ? "green" : "slate"}>
                      {node.isVisible ? "显示" : "隐藏"}
                    </Badge>
                  </td>
                )}
                {show("sort") && (
                  <td className={`${tableCellClass} text-center tabular-nums text-slate-600`}>
                    {node.sort}
                  </td>
                )}
                {show("functionCount") && (
                  <td className={`${tableCellClass} text-center tabular-nums text-slate-600`}>
                    {node.type === "page" ? funcCount : "—"}
                  </td>
                )}
                {show("actions") && (
                  <td className={`${tableCellClass} text-right`}>
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<Pencil className="h-3 w-3" />}
                        onClick={() => onEdit(node)}
                      >
                        编辑
                      </Button>
                      {node.type === "directory" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Plus className="h-3 w-3" />}
                          onClick={() => onAddChild(node)}
                        >
                          新建子菜单
                        </Button>
                      )}
                      {node.type === "page" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Settings2 className="h-3 w-3" />}
                          onClick={() => onConfigureFunctions(node)}
                        >
                          功能项 ({funcCount})
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={node.systemFixed}
                        title={node.systemFixed ? "系统固定菜单禁止删除" : "删除菜单"}
                        icon={<Trash2 className="h-3 w-3" />}
                        onClick={() => onDelete(node)}
                        className={
                          node.systemFixed ? "" : "text-red-600 hover:bg-red-50 hover:text-red-700"
                        }
                      >
                        删除
                      </Button>
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td
                colSpan={visibleColumns.length}
                className="px-4 py-12 text-center text-xs text-slate-400"
              >
                {emptyText}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
