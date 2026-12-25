import { Columns3, Plus, Search, Settings } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ConfigMenuNode } from "@/shared/contracts/configCenter";
import { Button, cardClass, inputClass, PageHeader } from "../../components/ConfigUi";
import { FunctionConfigDialog } from "../../components/menu/FunctionConfigDialog";
import { MenuFormDialog } from "../../components/menu/MenuFormDialog";
import {
  loadVisibleMenuColumns,
  MENU_TABLE_COLUMNS,
  type MenuTableColumnKey,
  MenuTreeTable,
  saveVisibleMenuColumns,
} from "../../components/menu/MenuTreeTable";
import {
  buildMenuTree,
  type CascadeDeleteImpact,
  collectCascadeDeleteImpact,
  deleteMenusAndPruneUsers,
  filterMenuTree,
  getTopLevelMenus,
  upsertMenuNode,
} from "../../domain/menuLogic";
import type { TabCtx } from "./context";

export function MenusTab({ ctx }: { ctx: TabCtx }) {
  const menus = ctx.data.menus;
  const users = ctx.data.users;
  const topMenus = useMemo(() => getTopLevelMenus(menus), [menus]);
  const fullTree = useMemo(() => buildMenuTree(menus), [menus]);

  const [activeTopId, setActiveTopId] = useState<string>(() => topMenus[0]?.id ?? "");
  const [keyword, setKeyword] = useState("");
  const [visibleColumns, setVisibleColumns] = useState<MenuTableColumnKey[]>(() =>
    loadVisibleMenuColumns()
  );
  const [columnMenuOpen, setColumnMenuOpen] = useState(false);
  const [openTabActionId, setOpenTabActionId] = useState<string | null>(null);

  const [formState, setFormState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    node: ConfigMenuNode | null;
    defaultParentId: string | null;
  }>({ open: false, mode: "create", node: null, defaultParentId: null });

  const [funcDialogPageId, setFuncDialogPageId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    ids: string[];
    label: string;
    impact: CascadeDeleteImpact;
  } | null>(null);

  useEffect(() => {
    if (topMenus.length > 0 && !topMenus.some((item) => item.id === activeTopId)) {
      setActiveTopId(topMenus[0].id);
    }
  }, [activeTopId, topMenus]);

  const activeTopNode = fullTree.find((n) => n.id === activeTopId) ?? fullTree[0] ?? null;

  const displayedNodes = useMemo(() => {
    const trimmed = keyword.trim();
    if (trimmed) {
      return filterMenuTree(fullTree, trimmed);
    }
    if (!activeTopNode) return [];
    if (activeTopNode.type === "directory") {
      return activeTopNode.children.filter((c) => c.type !== "function");
    }
    return [activeTopNode];
  }, [activeTopNode, fullTree, keyword]);

  const funcDialogPage = funcDialogPageId
    ? (menus.find((m) => m.id === funcDialogPageId && m.type === "page") ?? null)
    : null;

  const toggleColumn = (key: MenuTableColumnKey) => {
    const def = MENU_TABLE_COLUMNS.find((c) => c.key === key);
    if (def?.required) return;
    setVisibleColumns((prev) => {
      const next = prev.includes(key)
        ? prev.filter((item) => item !== key)
        : MENU_TABLE_COLUMNS.map((c) => c.key).filter(
            (candidate) => candidate === key || prev.includes(candidate)
          );
      saveVisibleMenuColumns(next);
      return next;
    });
  };

  const handleSaveMenu = (node: ConfigMenuNode) => {
    const nextMenus = upsertMenuNode(menus, node);
    ctx.setData({ ...ctx.data, menus: nextMenus });
    if (node.parentId === null && node.type !== "function") {
      setActiveTopId(node.id);
    }
    setFormState((prev) => ({ ...prev, open: false }));
    ctx.notify(
      formState.mode === "create" ? `已新建菜单「${node.name}」` : `已保存菜单「${node.name}」`
    );
  };

  const handleSaveFunction = (fn: ConfigMenuNode) => {
    const nextMenus = upsertMenuNode(menus, fn);
    ctx.setData({ ...ctx.data, menus: nextMenus });
    ctx.notify(`已保存功能项「${fn.name}」`);
  };

  const handleDeleteFunctions = (functionIds: string[]) => {
    const result = deleteMenusAndPruneUsers(menus, users, functionIds);
    if (!result.ok) {
      ctx.notify(result.error ?? "删除失败");
      return;
    }
    ctx.setData({ ...ctx.data, menus: result.menus, users: result.users });
    ctx.notify(`已删除 ${functionIds.length} 个功能项，并同步清理用户授权`);
  };

  const requestDeleteMenu = (node: ConfigMenuNode) => {
    if (node.systemFixed) {
      ctx.notify("系统固定菜单禁止删除");
      return;
    }
    const impact = collectCascadeDeleteImpact(menus, users, [node.id]);
    setDeleteTarget({ ids: [node.id], label: node.name, impact });
    setOpenTabActionId(null);
  };

  const confirmDeleteMenu = () => {
    if (!deleteTarget) return;
    const result = deleteMenusAndPruneUsers(menus, users, deleteTarget.ids);
    if (!result.ok) {
      ctx.notify(result.error ?? "删除失败");
      setDeleteTarget(null);
      return;
    }
    ctx.setData({ ...ctx.data, menus: result.menus, users: result.users });
    ctx.notify(
      `已删除「${deleteTarget.label}」，并清理 ${result.impact.affectedUserIds.length} 名用户的相关授权`
    );
    setDeleteTarget(null);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        eyebrow="配置管理 · 全局菜单"
        title="菜单管理"
        description="维护全局菜单树（目录、页面）与页面级功能项；用户管理中的权限树实时同步此处配置。"
        actions={
          <>
            <div className="relative">
              <Button
                variant="secondary"
                size="sm"
                icon={<Columns3 className="h-3.5 w-3.5" />}
                onClick={() => setColumnMenuOpen((prev) => !prev)}
              >
                列设置
              </Button>
              {columnMenuOpen && (
                <div className="config-popover-enter absolute right-0 top-full z-20 mt-1.5 w-44 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                  <div className="mb-1 px-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    显示列
                  </div>
                  {MENU_TABLE_COLUMNS.map((col) => (
                    <label
                      key={col.key}
                      className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        aria-label={`显示列 ${col.label}`}
                        checked={visibleColumns.includes(col.key)}
                        disabled={Boolean(col.required)}
                        onChange={() => toggleColumn(col.key)}
                        className="accent-slate-900"
                      />
                      <span>{col.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() =>
                setFormState({
                  open: true,
                  mode: "create",
                  node: null,
                  defaultParentId: null,
                })
              }
            >
              新建菜单
            </Button>
          </>
        }
      />

      <div className={`${cardClass} flex min-h-0 flex-1 flex-col overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="顶级菜单">
            {topMenus.map((menu) => {
              const active = activeTopId === menu.id && !keyword.trim();
              const actionsOpen = openTabActionId === menu.id;
              return (
                <div key={menu.id} className="relative flex items-center">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setKeyword("");
                      setActiveTopId(menu.id);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-slate-900 text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {menu.name}
                  </button>
                  <button
                    type="button"
                    aria-label={`操作 ${menu.name}`}
                    onClick={() => setOpenTabActionId(actionsOpen ? null : menu.id)}
                    className="ml-0.5 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  >
                    <Settings className="h-3 w-3" />
                  </button>
                  {actionsOpen && (
                    <div className="config-popover-enter absolute left-0 top-full z-20 mt-1 w-32 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setFormState({
                            open: true,
                            mode: "edit",
                            node: menu,
                            defaultParentId: menu.parentId,
                          });
                          setOpenTabActionId(null);
                        }}
                        className="block w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        编辑
                      </button>
                      {menu.type === "directory" && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormState({
                              open: true,
                              mode: "create",
                              node: null,
                              defaultParentId: menu.id,
                            });
                            setOpenTabActionId(null);
                          }}
                          className="block w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          新建子菜单
                        </button>
                      )}
                      {menu.type === "page" && (
                        <button
                          type="button"
                          onClick={() => {
                            setFuncDialogPageId(menu.id);
                            setOpenTabActionId(null);
                          }}
                          className="block w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          功能项
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={menu.systemFixed}
                        onClick={() => requestDeleteMenu(menu)}
                        className="block w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                      >
                        删除
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="relative w-60">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="搜索菜单"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索名称 / 路由 / 标识"
              className={`${inputClass} pl-8`}
            />
          </div>
        </div>

        {keyword.trim() && (
          <div className="border-b border-slate-100 bg-blue-50/60 px-4 py-1.5 text-[11px] text-blue-700">
            已按关键字「{keyword.trim()}」筛选全部菜单
          </div>
        )}

        <MenuTreeTable
          nodes={displayedNodes}
          allMenus={menus}
          visibleColumns={visibleColumns}
          onEdit={(node) =>
            setFormState({
              open: true,
              mode: "edit",
              node,
              defaultParentId: node.parentId,
            })
          }
          onAddChild={(parent) =>
            setFormState({
              open: true,
              mode: "create",
              node: null,
              defaultParentId: parent.id,
            })
          }
          onConfigureFunctions={(page) => setFuncDialogPageId(page.id)}
          onDelete={requestDeleteMenu}
          emptyText={keyword.trim() ? "未找到匹配的菜单节点" : "该目录下暂无子菜单"}
        />
      </div>

      <MenuFormDialog
        open={formState.open}
        mode={formState.mode}
        allMenus={menus}
        initialNode={formState.node}
        defaultParentId={formState.defaultParentId}
        onClose={() => setFormState((prev) => ({ ...prev, open: false }))}
        onSubmit={handleSaveMenu}
      />

      <FunctionConfigDialog
        key={funcDialogPage?.id ?? "none"}
        open={Boolean(funcDialogPage)}
        page={funcDialogPage}
        allMenus={menus}
        onClose={() => setFuncDialogPageId(null)}
        onSaveFunction={handleSaveFunction}
        onDeleteFunctions={handleDeleteFunctions}
      />

      {deleteTarget && (
        <div
          role="dialog"
          aria-label="确认删除菜单"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[1px]"
        >
          <div className="config-modal-enter w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_24px_64px_rgba(15,23,42,0.18)]">
            <div className="space-y-1.5">
              <div className="text-sm font-semibold text-slate-900">
                确认删除「{deleteTarget.label}」？
              </div>
              <div className="text-xs leading-relaxed text-slate-500">
                将一并删除 {deleteTarget.impact.removedMenuIds.length} 个菜单节点、
                {deleteTarget.impact.removedFunctionIds.length} 个功能项，并自动清理{" "}
                {deleteTarget.impact.affectedUserIds.length} 名受影响用户的相关授权。
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(null)}>
                取消
              </Button>
              <Button variant="dangerSolid" size="sm" onClick={confirmDeleteMenu}>
                确认删除
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
