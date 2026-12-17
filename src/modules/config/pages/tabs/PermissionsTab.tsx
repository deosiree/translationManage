import { Building2, ChevronRight, Pencil, Shield, ShieldCheck, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ConfigDepartment, ConfigUser, MenuId } from "@/shared/contracts/configCenter";
import { MENU_TREE, PRODUCT_SCOPED_MENU_IDS } from "@/shared/contracts/configCenter";
import { listDepartments, listProductNodes } from "@/shared/product-tree";
import {
  Badge,
  Button,
  cardClass,
  PageHeader,
  SectionHeader,
  SubpageHeader,
} from "../../components/ConfigUi";
import { SearchableMultiSelect } from "../../components/SearchableMultiSelect";
import { intersectGrants, pruneUserGrantsOnDeptShrink } from "../../domain/configLogic";
import type { EditorGuard, TabCtx } from "./context";

function Checkbox({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <label
      className={`inline-flex items-center gap-1.5 text-[11px] transition-colors ${
        disabled ? "text-slate-300" : "text-slate-700 hover:text-slate-900 cursor-pointer"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900 disabled:cursor-not-allowed"
      />
      <span>{label}</span>
    </label>
  );
}

interface GrantTreeProps {
  menuIds: string[];
  functionItemIds: string[];
  productIds: string[];
  allDisabled?: boolean;
  deptLimit?: { menuIds: string[]; functionItemIds: string[]; productIds: string[] };
  onChange: (next: { menuIds: MenuId[]; functionItemIds: string[]; productIds: string[] }) => void;
}

function GrantTreeEditor({
  menuIds,
  functionItemIds,
  productIds,
  allDisabled,
  deptLimit,
  onChange,
}: GrantTreeProps) {
  const products = listProductNodes();
  const isProductScoped = (id: string): boolean =>
    (PRODUCT_SCOPED_MENU_IDS as readonly string[]).includes(id);
  const hasProductMenu = menuIds.some(isProductScoped);
  const toggleMenu = (menuId: string, checked: boolean) => {
    if (checked) {
      onChange({ menuIds: [...menuIds, menuId] as MenuId[], functionItemIds, productIds });
    } else {
      const menu = MENU_TREE.find((m) => m.id === menuId);
      const ids = new Set(menu?.functionItems.map((f) => f.id) ?? []);
      const nextMenus = menuIds.filter((m) => m !== menuId);
      const stillProduct = nextMenus.some(isProductScoped);
      onChange({
        menuIds: nextMenus as MenuId[],
        functionItemIds: functionItemIds.filter((f) => !ids.has(f)),
        productIds: stillProduct ? productIds : [],
      });
    }
  };
  const toggleFunction = (itemId: string, checked: boolean) => {
    onChange({
      menuIds: menuIds as MenuId[],
      functionItemIds: checked
        ? Array.from(new Set([...functionItemIds, itemId]))
        : functionItemIds.filter((f) => f !== itemId),
      productIds,
    });
  };
  const productOptions = products.map((product) => ({
    value: product.id,
    label: product.name,
    description: product.path,
    disabled:
      Boolean(allDisabled) || Boolean(deptLimit && !deptLimit.productIds.includes(product.id)),
  }));
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
      <div className={`${cardClass} p-3.5`}>
        <SectionHeader
          title={
            <span className="inline-flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-slate-400" />
              菜单权限树
            </span>
          }
          description="控制可见的一级功能入口"
        />
        <div className="mt-3 space-y-2">
          {MENU_TREE.map((menu) => {
            const disabled =
              Boolean(allDisabled) || Boolean(deptLimit && !deptLimit.menuIds.includes(menu.id));
            return (
              <div
                key={menu.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-1.5"
              >
                <Checkbox
                  label={menu.label}
                  checked={menuIds.includes(menu.id)}
                  disabled={disabled}
                  onChange={(next) => toggleMenu(menu.id, next)}
                />
                {menu.needsProduct && <Badge tone="slate">按产品</Badge>}
              </div>
            );
          })}
        </div>
      </div>
      <div className={`${cardClass} p-3.5`}>
        <SectionHeader
          title={
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
              功能项权限树
            </span>
          }
          description="细粒度操作权限，受菜单权限联动"
        />
        <div className="mt-3 space-y-2.5">
          {MENU_TREE.map((menu) => (
            <div key={menu.id}>
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                {menu.label}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5 rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-1.5">
                {menu.functionItems.map((item) => (
                  <Checkbox
                    key={item.id}
                    label={item.label}
                    checked={functionItemIds.includes(item.id)}
                    disabled={
                      Boolean(allDisabled) ||
                      !menuIds.includes(menu.id) ||
                      Boolean(deptLimit && !deptLimit.functionItemIds.includes(item.id))
                    }
                    onChange={(next) => toggleFunction(item.id, next)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className={`${cardClass} p-3.5`}>
        <SectionHeader title="产品范围" description="仅对按产品隔离的菜单生效" />
        <div className="mt-3 space-y-2">
          {hasProductMenu ? (
            <SearchableMultiSelect
              ariaLabel="产品范围"
              options={productOptions}
              value={productIds}
              onChange={(next) =>
                onChange({ menuIds: menuIds as MenuId[], functionItemIds, productIds: next })
              }
              disabled={Boolean(allDisabled)}
              placeholder="搜索或选择产品"
              emptyText="没有匹配的产品"
            />
          ) : (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 py-5 text-center text-[11px] text-slate-400">
              未勾选涉及产品的菜单，产品范围不可选
            </div>
          )}
          {hasProductMenu && (
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-2 text-[10px] leading-relaxed text-slate-500">
              已选 {productIds.length} 个产品；部门缩权时，用户超出上限的产品范围会自动裁剪。
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function PermissionsTab({ ctx }: { ctx: TabCtx }) {
  const departments = useMemo(() => listDepartments(), []);
  const [selectedDeptId, setSelectedDeptId] = useState(departments[0]?.id ?? "");
  const selectedDept = ctx.data.departments.find((d) => d.id === selectedDeptId);
  const deptUsers = ctx.data.users.filter((u) => u.departmentId === selectedDeptId);
  const deptNode = departments.find((d) => d.id === selectedDeptId);

  const subId = ctx.subpage?.id;
  if (subId?.startsWith("dept:")) {
    const deptId = subId.slice(5);
    const dept = ctx.data.departments.find((d) => d.id === deptId);
    if (dept) {
      return <DeptEditPage key={`${deptId}:${ctx.subpage?.mode}`} ctx={ctx} dept={dept} />;
    }
  }
  if (subId?.startsWith("user:")) {
    const userId = subId.slice(5);
    const user = ctx.data.users.find((u) => u.userId === userId);
    const dept = ctx.data.departments.find((d) => d.id === user?.departmentId);
    if (user && dept) {
      return (
        <UserEditPage key={`${userId}:${ctx.subpage?.mode}`} ctx={ctx} user={user} dept={dept} />
      );
    }
  }

  const companies = ["思源宏瑞", "清能", "中研院"];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        eyebrow="治理 · 访问控制"
        title="权限配置"
        description="按部门与用户维护三维权限；个人权限始终受部门上限约束，缩权时自动裁剪用户授权。"
      />
      <div className="flex min-h-0 flex-1 gap-4 overflow-hidden">
        <aside className={`${cardClass} w-60 shrink-0 overflow-y-auto p-3`}>
          <div className="mb-2 flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            <Building2 className="h-3 w-3" />
            部门树
          </div>
          {companies.map((company) => (
            <div key={company} className="mb-3">
              <div className="mb-1 px-1 text-[11px] font-semibold text-slate-500">{company}</div>
              <div className="space-y-0.5">
                {departments
                  .filter((d) => d.companyName === company)
                  .map((dept) => {
                    const active = selectedDeptId === dept.id;
                    const count = ctx.data.users.filter((u) => u.departmentId === dept.id).length;
                    return (
                      <button
                        key={dept.id}
                        type="button"
                        onClick={() => setSelectedDeptId(dept.id)}
                        className={`group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-all duration-150 cursor-pointer ${
                          active
                            ? "bg-slate-900 text-white shadow-sm"
                            : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <span className="min-w-0 truncate">
                          {dept.name}
                          {dept.readOnly ? "（只读）" : ""}
                        </span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${
                            active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
          <div className="mt-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-2 text-[10px] leading-relaxed text-slate-500">
            测试科为全局只读部门；超级管理员仅后端数据库可修改。
          </div>
        </aside>
        <div className={`${cardClass} flex min-w-0 flex-1 flex-col overflow-hidden`}>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">{deptNode?.name}</h3>
                {deptNode?.readOnly && <Badge tone="amber">全局只读</Badge>}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  用户 {deptUsers.length} 位
                </span>
                {selectedDept && (
                  <>
                    <span>菜单 {selectedDept.grants.menuIds.length} 项</span>
                    <span>功能项 {selectedDept.grants.functionItemIds.length} 项</span>
                    <span>
                      产品 {selectedDept.grants.productScopes[0]?.productIds.length ?? 0} 个
                    </span>
                  </>
                )}
              </div>
            </div>
            <Button
              variant="secondary"
              disabled={!selectedDept}
              icon={<Pencil className="h-3.5 w-3.5" />}
              onClick={() => selectedDept && ctx.openSubpage(`dept:${selectedDept.id}`, "edit")}
            >
              部门配置
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 text-slate-500 backdrop-blur">
                <tr>
                  <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">
                    用户
                  </th>
                  <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">
                    GitLab 账号
                  </th>
                  <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">
                    授权概览
                  </th>
                  <th className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-[0.08em]">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {deptUsers.map((user) => (
                  <tr
                    key={user.userId}
                    className="border-b border-slate-100/80 transition-colors last:border-b-0 hover:bg-slate-50/70"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">
                          {user.displayName.slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-medium text-slate-900">
                            {user.displayName}
                            {user.isSuperAdmin && <Badge tone="violet">超级管理员</Badge>}
                          </div>
                          <div className="text-[10px] text-slate-400">{deptNode?.name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {user.gitlabAccount}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone="slate">菜单 {user.grants.menuIds.length}</Badge>
                        <Badge tone="slate">功能 {user.grants.functionItemIds.length}</Badge>
                        <Badge tone="slate">
                          产品 {user.grants.productScopes[0]?.productIds.length ?? 0}
                        </Badge>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<ChevronRight className="h-3.5 w-3.5" />}
                        onClick={() => ctx.openSubpage(`user:${user.userId}`, "edit")}
                      >
                        编辑
                      </Button>
                    </td>
                  </tr>
                ))}
                {deptUsers.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-xs text-slate-400">
                      当前部门暂无用户
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function DeptEditPage({ ctx, dept }: { ctx: TabCtx; dept: ConfigDepartment }) {
  const [grant, setGrant] = useState(() => ({ ...dept.grants }));
  const mode = ctx.subpage?.mode ?? "view";
  const readOnly = dept.readOnly;
  const productIds = grant.productScopes[0]?.productIds ?? [];
  const grantRef = useRef(grant);
  grantRef.current = grant;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const handlersRef = useRef<EditorGuard>({
    isDirty: () => false,
    save: () => false,
    discard: () => undefined,
  });
  handlersRef.current = {
    isDirty: () => JSON.stringify(grantRef.current) !== JSON.stringify(dept.grants),
    save: () => {
      if (readOnly) return false;
      const nextDept = { ...dept, grants: grantRef.current };
      const shrink = pruneUserGrantsOnDeptShrink(nextDept, ctxRef.current.data.users);
      ctxRef.current.setData({
        ...ctxRef.current.data,
        departments: ctxRef.current.data.departments.map((d) => (d.id === dept.id ? nextDept : d)),
        users: shrink.users,
      });
      ctxRef.current.notify(
        shrink.pruned.length > 0
          ? `已保存部门配置；裁剪用户 ${shrink.pruned.length} 位：${shrink.pruned
              .map((p) => `${p.displayName}（产品:${p.removedProductIds.join(",") || "-"}）`)
              .join("；")}`
          : "已保存部门配置"
      );
      return true;
    },
    discard: () => setGrant({ ...dept.grants }),
  };
  useEffect(() => {
    ctxRef.current.registerEditor({
      isDirty: () => handlersRef.current.isDirty(),
      save: () => handlersRef.current.save(),
      discard: () => handlersRef.current.discard(),
    });
    return () => {
      ctxRef.current.registerEditor(null);
    };
  }, []);
  const save = () => {
    if (!handlersRef.current.save()) return;
    ctx.closeSubpage();
  };
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pr-1">
      <SubpageHeader
        title={`部门配置 · ${dept.name}`}
        description="调整部门权限上限；缩小范围会同步裁剪下属用户的越权授权。"
        mode={mode}
        onBack={ctx.closeSubpage}
        onEdit={
          mode === "view" && !readOnly
            ? () => ctx.openSubpage(`dept:${dept.id}`, "edit")
            : undefined
        }
        onSave={mode === "edit" && !readOnly ? save : undefined}
      />
      {readOnly && (
        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
          测试科为全局只读部门，所有权限项锁定，不可保存写权限。
        </div>
      )}
      <GrantTreeEditor
        menuIds={grant.menuIds}
        functionItemIds={grant.functionItemIds}
        productIds={productIds}
        allDisabled={mode === "view" || readOnly}
        onChange={(next) =>
          setGrant({
            menuIds: next.menuIds,
            functionItemIds: next.functionItemIds,
            productScopes:
              next.productIds.length > 0
                ? [{ departmentId: dept.id, productIds: next.productIds }]
                : [],
          })
        }
      />
    </div>
  );
}

function UserEditPage({
  ctx,
  user,
  dept,
}: {
  ctx: TabCtx;
  user: ConfigUser;
  dept: ConfigDepartment;
}) {
  const [grant, setGrant] = useState(() => ({ ...user.grants }));
  const mode = ctx.subpage?.mode ?? "view";
  const superAdmin = user.isSuperAdmin;
  const deptProductIds = dept.grants.productScopes[0]?.productIds ?? [];
  const grantRef = useRef(grant);
  grantRef.current = grant;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const handlersRef = useRef<EditorGuard>({
    isDirty: () => false,
    save: () => false,
    discard: () => undefined,
  });
  handlersRef.current = {
    isDirty: () => JSON.stringify(grantRef.current) !== JSON.stringify(user.grants),
    save: () => {
      const intersected = intersectGrants(grantRef.current, dept.grants).grant;
      const nextUser = { ...user, grants: intersected };
      ctxRef.current.setData({
        ...ctxRef.current.data,
        users: ctxRef.current.data.users.map((u) => (u.userId === user.userId ? nextUser : u)),
      });
      ctxRef.current.notify("已保存用户权限");
      return true;
    },
    discard: () => setGrant({ ...user.grants }),
  };
  useEffect(() => {
    if (superAdmin) return;
    ctxRef.current.registerEditor({
      isDirty: () => handlersRef.current.isDirty(),
      save: () => handlersRef.current.save(),
      discard: () => handlersRef.current.discard(),
    });
    return () => {
      ctxRef.current.registerEditor(null);
    };
  }, [superAdmin]);
  const save = () => {
    const intersected = intersectGrants(grant, dept.grants);
    const nextUser = { ...user, grants: intersected.grant };
    ctx.setData({
      ...ctx.data,
      users: ctx.data.users.map((u) => (u.userId === user.userId ? nextUser : u)),
    });
    ctx.notify(
      intersected.removedMenuIds.length +
        intersected.removedFunctionItemIds.length +
        intersected.removedProductIds.length >
        0
        ? "已保存用户权限，超出部门上限的部分已被裁剪"
        : "已保存用户权限"
    );
    ctx.closeSubpage();
  };
  if (superAdmin) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <SubpageHeader
          title={`用户权限 · ${user.displayName}`}
          description="超级管理员拥有全部菜单与功能项权限。"
          mode={mode}
          onBack={ctx.closeSubpage}
        />
        <div className="mb-3 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-xs text-violet-800">
          超级管理员：仅后端数据库可修改，界面只读展示全部权限。
        </div>
        <GrantTreeEditor
          menuIds={MENU_TREE.map((m) => m.id)}
          functionItemIds={MENU_TREE.flatMap((m) => m.functionItems.map((f) => f.id))}
          productIds={listProductNodes().map((p) => p.id)}
          allDisabled
          onChange={() => undefined}
        />
      </div>
    );
  }
  const deptLimit = {
    menuIds: dept.grants.menuIds,
    functionItemIds: dept.grants.functionItemIds,
    productIds: deptProductIds,
  };
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pr-1">
      <SubpageHeader
        title={`用户权限 · ${user.displayName}`}
        description={`所属部门：${dept.name}（个人权限 ≤ 部门上限，保存时自动取交集）`}
        mode={mode}
        onBack={ctx.closeSubpage}
        onEdit={mode === "view" ? () => ctx.openSubpage(`user:${user.userId}`, "edit") : undefined}
        onSave={mode === "edit" ? save : undefined}
      />
      <GrantTreeEditor
        menuIds={grant.menuIds}
        functionItemIds={grant.functionItemIds}
        productIds={grant.productScopes[0]?.productIds ?? []}
        allDisabled={mode === "view"}
        deptLimit={deptLimit}
        onChange={(next) =>
          setGrant({
            menuIds: next.menuIds,
            functionItemIds: next.functionItemIds,
            productScopes:
              next.productIds.length > 0
                ? [{ departmentId: dept.id, productIds: next.productIds }]
                : [],
          })
        }
      />
    </div>
  );
}
