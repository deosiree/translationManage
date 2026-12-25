import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ConfigMenuNode, ConfigUser } from "@/shared/contracts/configCenter";
import { buildMenuTree, getPageFunctions } from "../../domain/menuLogic";
import {
  applyMenuToggle,
  applyScopeFunctionSelection,
  applyScopeMenuSelection,
  buildPageFuncRatio,
  canDisableUser,
  fillSelectChain,
  sanitizeUserMenuPerms,
  stripFunctionsToPageTree,
  validateUserDraft,
} from "../../domain/userPermLogic";
import { Button, Field, inputClass, Toggle } from "../ConfigUi";
import { FunctionPermissionList } from "./FunctionPermissionList";
import { MenuPermissionTree } from "./MenuPermissionTree";

export interface UserEditDialogProps {
  open: boolean;
  mode: "create" | "edit";
  initialTab?: "basic" | "permission";
  allUsers: readonly ConfigUser[];
  allMenus: readonly ConfigMenuNode[];
  user?: ConfigUser | null;
  onClose: () => void;
  onSave: (user: ConfigUser) => void;
}

function makeInitialUserDraft(
  mode: "create" | "edit",
  user: ConfigUser | null | undefined,
  allMenus: readonly ConfigMenuNode[]
): { draft: ConfigUser; gapIds: string[] } {
  if (mode === "edit" && user) {
    const filled = fillSelectChain(user.grants.menuIds, user.grants.functionItemIds, allMenus);
    return {
      draft: {
        ...user,
        grants: {
          menuIds: filled.menuIds,
          functionItemIds: [...user.grants.functionItemIds],
        },
      },
      gapIds: filled.gapIds,
    };
  }
  return {
    draft: {
      id: `u-${Date.now()}`,
      username: "",
      displayName: "",
      department: "通用平台部",
      email: "",
      status: "active",
      isSuperAdmin: false,
      grants: {
        menuIds: allMenus.some((m) => m.id === "dashboard") ? ["dashboard"] : [],
        functionItemIds: allMenus.some((m) => m.id === "fn-dashboard-read")
          ? ["fn-dashboard-read"]
          : [],
      },
    },
    gapIds: [],
  };
}

export function UserEditDialog({
  open,
  mode,
  initialTab = "basic",
  allUsers,
  allMenus,
  user,
  onClose,
  onSave,
}: UserEditDialogProps) {
  const [activeTab, setActiveTab] = useState<"basic" | "permission">(initialTab);
  const [draft, setDraft] = useState<ConfigUser>(
    () => makeInitialUserDraft(mode, user, allMenus).draft
  );
  const [gapIds, setGapIds] = useState<string[]>([]);
  const [activePageId, setActivePageId] = useState<string>("");
  const [errors, setErrors] = useState<string[]>([]);

  const pageTree = useMemo(() => stripFunctionsToPageTree(buildMenuTree(allMenus)), [allMenus]);

  useEffect(() => {
    if (open) {
      const init = makeInitialUserDraft(mode, user, allMenus);
      setDraft(init.draft);
      setGapIds(init.gapIds);
      setActiveTab(initialTab);
      setErrors([]);
      const firstPage = allMenus.find((m) => m.type === "page");
      setActivePageId(firstPage?.id ?? "");
    }
  }, [allMenus, initialTab, mode, open, user]);

  const pageFuncRatio = useMemo(
    () => buildPageFuncRatio(allMenus, draft.grants.functionItemIds),
    [allMenus, draft.grants.functionItemIds]
  );

  const activePage = activePageId
    ? (allMenus.find((m) => m.id === activePageId && m.type === "page") ?? null)
    : null;
  const activePageFunctions = useMemo(
    () => (activePage ? getPageFunctions(allMenus, activePage.id) : []),
    [activePage, allMenus]
  );

  if (!open) return null;

  const isSuperAdmin = draft.isSuperAdmin;
  const disableStatusSwitch =
    mode === "edit" && Boolean(user) && !canDisableUser(allUsers, user?.id ?? "");
  const dialogTitle = mode === "create" ? "新建用户" : `编辑用户 · ${user?.displayName ?? ""}`;

  const handleToggleMenuNode = (nodeId: string, checked: boolean) => {
    if (isSuperAdmin) return;
    const nextGrants = applyMenuToggle(
      draft.grants.menuIds,
      draft.grants.functionItemIds,
      nodeId,
      checked,
      allMenus
    );
    setDraft((prev) => ({ ...prev, grants: nextGrants }));
    // Shrink gapIds when user manually interacts with nodes
    setGapIds((prev) => prev.filter((id) => id !== nodeId && nextGrants.menuIds.includes(id)));
  };

  const handleScopeMenus = (scopeMenuIds: string[], selectAll: boolean) => {
    if (isSuperAdmin) return;
    const nextGrants = applyScopeMenuSelection(
      draft.grants.menuIds,
      draft.grants.functionItemIds,
      scopeMenuIds,
      selectAll,
      allMenus
    );
    setDraft((prev) => ({ ...prev, grants: nextGrants }));
    setGapIds((prev) => prev.filter((id) => nextGrants.menuIds.includes(id)));
  };

  const handleToggleFunction = (functionId: string, checked: boolean) => {
    if (isSuperAdmin || !activePage) return;
    setDraft((prev) => ({
      ...prev,
      grants: {
        ...prev.grants,
        functionItemIds: checked
          ? Array.from(new Set([...prev.grants.functionItemIds, functionId]))
          : prev.grants.functionItemIds.filter((id) => id !== functionId),
      },
    }));
  };

  const handleScopeFunctions = (scopeFuncIds: string[], selectAll: boolean) => {
    if (isSuperAdmin || !activePage) return;
    setDraft((prev) => ({
      ...prev,
      grants: {
        ...prev.grants,
        functionItemIds: applyScopeFunctionSelection(
          prev.grants.functionItemIds,
          scopeFuncIds,
          selectAll
        ),
      },
    }));
  };

  const handleSave = () => {
    const cleanedGrants = isSuperAdmin
      ? {
          menuIds: allMenus.filter((m) => m.type !== "function").map((m) => m.id),
          functionItemIds: allMenus.filter((m) => m.type === "function").map((m) => m.id),
        }
      : sanitizeUserMenuPerms(draft.grants.menuIds, draft.grants.functionItemIds, allMenus);
    const normalized: ConfigUser = {
      ...draft,
      username: draft.username.trim(),
      displayName: draft.displayName.trim(),
      department: draft.department.trim(),
      email: draft.email.trim(),
      grants: cleanedGrants,
    };
    const result = validateUserDraft(allUsers, normalized, mode);
    if (!result.ok) {
      setErrors(result.errors);
      setActiveTab("basic");
      return;
    }
    onSave(normalized);
  };

  return (
    <div
      role="dialog"
      aria-label={dialogTitle}
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[1px]"
    >
      <div className="config-modal-enter flex h-[80vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_24px_64px_rgba(15,23,42,0.18)]">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{dialogTitle}</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              一个用户即一套独立菜单与功能项权限（无部门上限与产品范围裁剪）
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭用户弹窗"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 border-b border-slate-100 bg-slate-50/50 px-5 pt-2">
          <div role="tablist" aria-label="用户编辑页签" className="flex items-center gap-1">
            {(
              [
                ["basic", "基础信息"],
                ["permission", "菜单权限"],
              ] as const
            ).map(([tabId, label]) => {
              const active = activeTab === tabId;
              return (
                <button
                  key={tabId}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tabId)}
                  className={`rounded-t-lg border border-b-0 px-4 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "border-slate-200 bg-white text-slate-900"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-5">
          {errors.length > 0 && (
            <div
              role="alert"
              className="mb-3 shrink-0 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {errors.join("；")}
            </div>
          )}

          {activeTab === "basic" ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="姓名" required>
                <input
                  aria-label="姓名"
                  value={draft.displayName}
                  onChange={(event) => {
                    setDraft((prev) => ({ ...prev, displayName: event.target.value }));
                    setErrors([]);
                  }}
                  placeholder="例如：张三"
                  className={inputClass}
                />
              </Field>
              <Field label="登录账号" required hint="全局唯一，编辑时不可修改">
                <input
                  aria-label="登录账号"
                  value={draft.username}
                  disabled={mode === "edit"}
                  onChange={(event) => {
                    setDraft((prev) => ({ ...prev, username: event.target.value }));
                    setErrors([]);
                  }}
                  placeholder="例如：zhangsan"
                  className={`${inputClass} font-mono`}
                />
              </Field>
              <Field label="所属部门" hint="仅用于列表筛选与展示标签，不限制权限上限">
                <input
                  aria-label="所属部门"
                  value={draft.department}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, department: event.target.value }))
                  }
                  placeholder="例如：翻译科"
                  className={inputClass}
                />
              </Field>
              <Field label="邮箱">
                <input
                  aria-label="邮箱"
                  type="email"
                  value={draft.email}
                  onChange={(event) => setDraft((prev) => ({ ...prev, email: event.target.value }))}
                  placeholder="zhangsan@example.com"
                  className={inputClass}
                />
              </Field>
              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 md:col-span-2">
                <div>
                  <div className="text-xs font-medium text-slate-800">账号状态</div>
                  {disableStatusSwitch && (
                    <div className="text-[11px] text-amber-700">
                      至少保留一名启用中的超级管理员，不可停用
                    </div>
                  )}
                </div>
                <Toggle
                  label="启用账号"
                  checked={draft.status === "active"}
                  disabled={disableStatusSwitch}
                  onChange={(next) =>
                    setDraft((prev) => ({ ...prev, status: next ? "active" : "disabled" }))
                  }
                />
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col gap-3">
              {isSuperAdmin && (
                <div className="shrink-0 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  超级管理员默认拥有全部权限，无需单独绑定菜单或功能项。
                </div>
              )}
              <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-2">
                <MenuPermissionTree
                  tree={pageTree}
                  selectedMenuIds={draft.grants.menuIds}
                  pageFuncRatio={pageFuncRatio}
                  gapIds={gapIds}
                  activePageId={activePageId}
                  disabled={isSuperAdmin}
                  onSelectPage={(node) => {
                    if (node.type === "page") setActivePageId(node.id);
                  }}
                  onToggleNode={handleToggleMenuNode}
                  onScopeAction={handleScopeMenus}
                />
                <FunctionPermissionList
                  activePage={activePage}
                  functionNodes={activePageFunctions}
                  selectedFunctionIds={draft.grants.functionItemIds}
                  pageChecked={Boolean(activePage && draft.grants.menuIds.includes(activePage.id))}
                  readonly={isSuperAdmin}
                  onToggleFunction={handleToggleFunction}
                  onScopeAction={handleScopeFunctions}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <Button variant="ghost" size="sm" onClick={onClose}>
            {isSuperAdmin ? "关闭" : "取消"}
          </Button>
          {!isSuperAdmin && (
            <Button variant="primary" size="sm" onClick={handleSave}>
              保存
            </Button>
          )}
          {isSuperAdmin && activeTab === "basic" && (
            <Button variant="primary" size="sm" onClick={handleSave}>
              保存
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
