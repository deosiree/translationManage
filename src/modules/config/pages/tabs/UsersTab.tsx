import { KeyRound, Pencil, Plus, Search, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { ConfigUser } from "@/shared/contracts/configCenter";
import {
  Badge,
  Button,
  cardClass,
  inputClass,
  PageHeader,
  selectClass,
  tableCellClass,
  tableHeadClass,
  tableRowClass,
} from "../../components/ConfigUi";
import { UserEditDialog } from "../../components/user/UserEditDialog";
import {
  canDeleteUsers,
  canDisableUser,
  canRevokeSuperAdmin,
  countEnabledSuperAdmins,
  summarizeUserPermissions,
} from "../../domain/userPermLogic";
import type { TabCtx } from "./context";

export function UsersTab({ ctx }: { ctx: TabCtx }) {
  const users = ctx.data.users;
  const menus = ctx.data.menus;

  const [keyword, setKeyword] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const [dialogState, setDialogState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    tab: "basic" | "permission";
    user: ConfigUser | null;
  }>({ open: false, mode: "create", tab: "basic", user: null });

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    run: () => void;
  } | null>(null);

  const departments = useMemo(() => {
    return Array.from(new Set(users.map((u) => u.department).filter(Boolean)));
  }, [users]);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return users.filter((u) => {
      if (deptFilter && u.department !== deptFilter) return false;
      if (statusFilter && u.status !== statusFilter) return false;
      if (q) {
        const hit =
          u.displayName.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [deptFilter, keyword, statusFilter, users]);

  const enabledAdminCount = countEnabledSuperAdmins(users);
  const selectableUsers = filtered.filter((u) => !u.isSuperAdmin);
  const allSelectableChecked =
    selectableUsers.length > 0 && selectableUsers.every((u) => selectedIds.includes(u.id));

  const toggleSelect = (id: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? Array.from(new Set([...prev, id])) : prev.filter((item) => item !== id)
    );
  };

  const toggleSelectAll = (checked: boolean) => {
    const ids = selectableUsers.map((u) => u.id);
    if (checked) {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
    } else {
      const idSet = new Set(ids);
      setSelectedIds((prev) => prev.filter((item) => !idSet.has(item)));
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSaveUser = (saved: ConfigUser) => {
    const exists = users.some((u) => u.id === saved.id);
    const nextUsers = exists
      ? users.map((u) => (u.id === saved.id ? saved : u))
      : [...users, saved];
    ctx.setData({ ...ctx.data, users: nextUsers });
    setDialogState((prev) => ({ ...prev, open: false }));
    ctx.notify(
      exists ? `已保存用户「${saved.displayName}」` : `已新建用户「${saved.displayName}」`
    );
  };

  const requestToggleStatus = (user: ConfigUser) => {
    const nextStatus: ConfigUser["status"] = user.status === "active" ? "disabled" : "active";
    if (nextStatus === "disabled" && !canDisableUser(users, user.id)) {
      ctx.notify("至少保留一名启用中的超级管理员，不能停用");
      return;
    }
    const nextUsers = users.map((u) => (u.id === user.id ? { ...u, status: nextStatus } : u));
    ctx.setData({ ...ctx.data, users: nextUsers });
    ctx.notify(
      nextStatus === "disabled" ? `已停用「${user.displayName}」` : `已启用「${user.displayName}」`
    );
  };

  const requestToggleSuperAdmin = (user: ConfigUser) => {
    if (user.isSuperAdmin) {
      if (!canRevokeSuperAdmin(users, user.id)) {
        ctx.notify("至少保留一名启用中的超级管理员，不能取消超管");
        return;
      }
      setConfirmState({
        title: `取消「${user.displayName}」的超管身份？`,
        message: "取消后该用户将改为普通用户，需按需配置菜单与功能项权限。",
        confirmLabel: "确认取消超管",
        run: () => {
          const nextUsers = users.map((u) =>
            u.id === user.id ? { ...u, isSuperAdmin: false } : u
          );
          ctx.setData({ ...ctx.data, users: nextUsers });
          ctx.notify(`已取消「${user.displayName}」的超级管理员身份`);
          setConfirmState(null);
        },
      });
    } else {
      setConfirmState({
        title: `将「${user.displayName}」设为超级管理员？`,
        message: "超级管理员默认拥有全部菜单与功能项权限，不再受普通权限树约束。",
        confirmLabel: "确认设为超管",
        danger: true,
        run: () => {
          const allMenuIds = menus.filter((m) => m.type !== "function").map((m) => m.id);
          const allFuncIds = menus.filter((m) => m.type === "function").map((m) => m.id);
          const nextUsers = users.map((u) =>
            u.id === user.id
              ? {
                  ...u,
                  isSuperAdmin: true,
                  status: "active" as const,
                  grants: { menuIds: allMenuIds, functionItemIds: allFuncIds },
                }
              : u
          );
          ctx.setData({ ...ctx.data, users: nextUsers });
          setSelectedIds((prev) => prev.filter((id) => id !== user.id));
          ctx.notify(`已将「${user.displayName}」设为超级管理员`);
          setConfirmState(null);
        },
      });
    }
  };

  const requestDeleteUsers = (ids: string[]) => {
    if (ids.length === 0) return;
    if (!canDeleteUsers(users, ids)) {
      ctx.notify("至少保留一名启用中的超级管理员，不能删除");
      return;
    }
    setConfirmState({
      title: ids.length === 1 ? "确认删除该用户？" : `确认批量删除 ${ids.length} 名用户？`,
      message: "删除后用户账号及其菜单/功能项授权将一并移除（Mock 本地数据）。",
      confirmLabel: "确认删除",
      danger: true,
      run: () => {
        const idSet = new Set(ids);
        ctx.setData({ ...ctx.data, users: users.filter((u) => !idSet.has(u.id)) });
        setSelectedIds((prev) => prev.filter((id) => !idSet.has(id)));
        ctx.notify(`已删除 ${ids.length} 名用户`);
        setConfirmState(null);
      },
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        eyebrow="配置管理 · 简化 RBAC"
        title="用户管理"
        description="一个用户即一套独立权限；直接配置菜单与功能项，实时读取「菜单管理」维护的全局菜单树。"
        actions={
          <>
            <Badge tone="blue">启用超管 {enabledAdminCount} 人</Badge>
            <Button
              variant="danger"
              size="sm"
              disabled={selectedIds.length === 0}
              icon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => requestDeleteUsers(selectedIds)}
            >
              批量删除
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() =>
                setDialogState({ open: true, mode: "create", tab: "basic", user: null })
              }
            >
              新建用户
            </Button>
          </>
        }
      />

      <div className={`${cardClass} flex min-h-0 flex-1 flex-col overflow-hidden`}>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2.5">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="搜索用户"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索姓名 / 账号 / 邮箱"
              className={`${inputClass} pl-8`}
            />
          </div>
          <select
            aria-label="筛选部门"
            value={deptFilter}
            onChange={(event) => setDeptFilter(event.target.value)}
            className={selectClass}
          >
            <option value="">全部部门</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
          <select
            aria-label="筛选状态"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className={selectClass}
          >
            <option value="">全部状态</option>
            <option value="active">启用</option>
            <option value="disabled">停用</option>
          </select>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr>
                <th className={`${tableHeadClass} w-10 text-center`}>
                  <input
                    type="checkbox"
                    aria-label="全选用户"
                    checked={allSelectableChecked}
                    onChange={(event) => toggleSelectAll(event.target.checked)}
                    className="accent-slate-900 cursor-pointer"
                  />
                </th>
                <th className={`${tableHeadClass} min-w-[110px]`}>姓名</th>
                <th className={`${tableHeadClass} min-w-[120px]`}>账号</th>
                <th className={`${tableHeadClass} w-28`}>所属部门</th>
                <th className={`${tableHeadClass} w-28 text-center`}>身份</th>
                <th className={`${tableHeadClass} w-20 text-center`}>状态</th>
                <th className={`${tableHeadClass} min-w-[240px]`}>权限摘要</th>
                <th className={`${tableHeadClass} w-[360px] text-right whitespace-nowrap`}>操作</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((user) => {
                const summary = summarizeUserPermissions(user, menus);
                const expanded = expandedIds.has(user.id);
                const canExpand = !user.isSuperAdmin && summary.fullLabels.length > 3;
                const disableBtn = user.status === "active" && !canDisableUser(users, user.id);
                const revokeBtn = user.isSuperAdmin && !canRevokeSuperAdmin(users, user.id);
                const deleteBtn = !canDeleteUsers(users, [user.id]);
                return (
                  <tr key={user.id} className={tableRowClass}>
                    <td className={`${tableCellClass} text-center`}>
                      <input
                        type="checkbox"
                        aria-label={`选择用户 ${user.displayName}`}
                        checked={selectedIds.includes(user.id)}
                        disabled={user.isSuperAdmin}
                        onChange={(event) => toggleSelect(user.id, event.target.checked)}
                        className="accent-slate-900 disabled:cursor-not-allowed cursor-pointer"
                      />
                    </td>
                    <td className={`${tableCellClass} font-medium text-slate-900`}>
                      {user.displayName}
                    </td>
                    <td className={`${tableCellClass} font-mono text-[11px] text-slate-600`}>
                      {user.username}
                    </td>
                    <td className={`${tableCellClass} text-slate-600`}>{user.department || "—"}</td>
                    <td className={`${tableCellClass} text-center`}>
                      <Badge tone={user.isSuperAdmin ? "red" : "slate"}>
                        {user.isSuperAdmin ? "超级管理员" : "普通用户"}
                      </Badge>
                    </td>
                    <td className={`${tableCellClass} text-center`}>
                      <Badge tone={user.status === "active" ? "green" : "slate"}>
                        {user.status === "active" ? "启用" : "停用"}
                      </Badge>
                    </td>
                    <td className={`${tableCellClass} text-slate-600`}>
                      <div className="space-y-1">
                        <div>{expanded ? summary.fullLabels.join("、") : summary.summary}</div>
                        {canExpand && (
                          <button
                            type="button"
                            onClick={() => toggleExpand(user.id)}
                            className="text-[11px] font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                          >
                            {expanded ? "收起" : "展开"}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className={`${tableCellClass} text-right whitespace-nowrap`}>
                      <div className="inline-flex flex-nowrap items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Pencil className="h-3 w-3" />}
                          onClick={() =>
                            setDialogState({ open: true, mode: "edit", tab: "basic", user })
                          }
                        >
                          编辑
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<KeyRound className="h-3 w-3" />}
                          onClick={() =>
                            setDialogState({ open: true, mode: "edit", tab: "permission", user })
                          }
                        >
                          菜单权限
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={revokeBtn}
                          icon={
                            user.isSuperAdmin ? (
                              <ShieldOff className="h-3 w-3" />
                            ) : (
                              <ShieldCheck className="h-3 w-3" />
                            )
                          }
                          onClick={() => requestToggleSuperAdmin(user)}
                        >
                          {user.isSuperAdmin ? "取消超管" : "设为超管"}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={disableBtn}
                          onClick={() => requestToggleStatus(user)}
                        >
                          {user.status === "active" ? "停用" : "启用"}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={deleteBtn}
                          icon={<Trash2 className="h-3 w-3" />}
                          onClick={() => requestDeleteUsers([user.id])}
                          className={
                            deleteBtn ? "" : "text-red-600 hover:bg-red-50 hover:text-red-700"
                          }
                        >
                          删除
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-xs text-slate-400">
                    未找到匹配的用户
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <UserEditDialog
        open={dialogState.open}
        mode={dialogState.mode}
        initialTab={dialogState.tab}
        allUsers={users}
        allMenus={menus}
        user={dialogState.user}
        onClose={() => setDialogState((prev) => ({ ...prev, open: false }))}
        onSave={handleSaveUser}
      />

      {confirmState && (
        <div
          role="dialog"
          aria-label="操作确认"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[1px]"
        >
          <div className="config-modal-enter w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_24px_64px_rgba(15,23,42,0.18)]">
            <div className="space-y-1.5">
              <div className="text-sm font-semibold text-slate-900">{confirmState.title}</div>
              <div className="text-xs leading-relaxed text-slate-500">{confirmState.message}</div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setConfirmState(null)}>
                取消
              </Button>
              <Button
                variant={confirmState.danger ? "dangerSolid" : "primary"}
                size="sm"
                onClick={confirmState.run}
              >
                {confirmState.confirmLabel}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
