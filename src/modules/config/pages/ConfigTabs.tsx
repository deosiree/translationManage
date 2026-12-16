import { useEffect, useMemo, useRef, useState } from "react";
import type {
  AutomationTask,
  ConfigCenterData,
  ConfigDepartment,
  ConfigUser,
  MenuId,
  ProductRule,
  RuleMode,
  RuleTemplate,
  VectorBase,
  VectorScene,
} from "@/shared/contracts/configCenter";
import {
  AutomationScripts,
  MENU_TREE,
  PRODUCT_SCOPED_MENU_IDS,
} from "@/shared/contracts/configCenter";
import { listDepartments, listProductNodes } from "@/shared/product-tree";
import {
  applyRuleImportPlan,
  applyTemplateImport,
  applyVectorModelChange,
  applyVectorTimeout,
  buildRuleImportPlan,
  buildTemplateImportPlan,
  cadenceLabel,
  canDeleteVectorScene,
  canSaveRule,
  deriveTemplateUsage,
  type ImportMode,
  type ImportPlan,
  intersectGrants,
  isFixedSceneKey,
  nextCopyName,
  precheckRuleIntersection,
  productName,
  pruneUserGrantsOnDeptShrink,
  RULE_PRECHECK_DEBOUNCE_MS,
  saveRuleWithProductMode,
  validateAutomationTask,
  validateVectorWeights,
  vectorGroupScenes,
} from "../domain/configLogic";
import type { ConfigSubpage } from "../domain/configTabs";

export interface EditorGuard {
  isDirty: () => boolean;
  save: () => boolean;
  discard: () => void;
}

export interface TabCtx {
  data: ConfigCenterData;
  setData: (next: ConfigCenterData) => void;
  subpage: ConfigSubpage | null;
  openSubpage: (id: string, mode: "view" | "edit") => void;
  closeSubpage: () => void;
  notify: (message: string) => void;
  registerEditor: (editor: EditorGuard | null) => void;
}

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
      className={`inline-flex items-center gap-1.5 text-xs ${disabled ? "text-slate-400" : "text-slate-700"}`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

function SubpageHeader({
  title,
  mode,
  onBack,
  onEdit,
  onSave,
}: {
  title: string;
  mode: "view" | "edit";
  onBack: () => void;
  onEdit?: () => void;
  onSave?: () => void;
}) {
  return (
    <div className="shrink-0 flex items-center justify-between border-b border-slate-200 pb-2 mb-3">
      <div className="flex items-center gap-2 text-xs">
        <button
          type="button"
          onClick={onBack}
          className="text-blue-600 hover:underline cursor-pointer"
        >
          返回列表
        </button>
        <span className="text-slate-400">/</span>
        <span className="font-semibold text-slate-800">{title}</span>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
          {mode === "edit" ? "编辑" : "浏览"}
        </span>
      </div>
      <div className="flex items-center gap-2">
        {mode === "view" && onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
          >
            编辑
          </button>
        )}
        {mode === "edit" && onSave && (
          <button
            type="button"
            onClick={onSave}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
          >
            保存
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------- Permissions Tab ----------------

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
  const toggleProduct = (productId: string, checked: boolean) => {
    onChange({
      menuIds: menuIds as MenuId[],
      functionItemIds,
      productIds: checked
        ? Array.from(new Set([...productIds, productId]))
        : productIds.filter((p) => p !== productId),
    });
  };
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
      <div className="rounded-lg border border-slate-200 p-3 space-y-1.5">
        <div className="text-xs font-semibold text-slate-700 mb-1">菜单权限树</div>
        {MENU_TREE.map((menu) => (
          <div key={menu.id}>
            <Checkbox
              label={menu.label}
              checked={menuIds.includes(menu.id)}
              disabled={allDisabled || (deptLimit ? !deptLimit.menuIds.includes(menu.id) : false)}
              onChange={(next) => toggleMenu(menu.id, next)}
            />
          </div>
        ))}
      </div>
      <div className="rounded-lg border border-slate-200 p-3 space-y-1.5">
        <div className="text-xs font-semibold text-slate-700 mb-1">功能项权限树</div>
        {MENU_TREE.map((menu) => (
          <div key={menu.id} className="mb-1">
            <div className="text-[11px] text-slate-500">{menu.label}</div>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {menu.functionItems.map((item) => (
                <Checkbox
                  key={item.id}
                  label={item.label}
                  checked={functionItemIds.includes(item.id)}
                  disabled={
                    allDisabled ||
                    !menuIds.includes(menu.id) ||
                    (deptLimit ? !deptLimit.functionItemIds.includes(item.id) : false)
                  }
                  onChange={(next) => toggleFunction(item.id, next)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-lg border border-slate-200 p-3 space-y-1.5">
        <div className="text-xs font-semibold text-slate-700 mb-1">产品范围</div>
        {hasProductMenu ? (
          <div className="max-h-64 overflow-y-auto space-y-1">
            {products.map((p) => (
              <Checkbox
                key={p.id}
                label={p.path}
                checked={productIds.includes(p.id)}
                disabled={allDisabled || (deptLimit ? !deptLimit.productIds.includes(p.id) : false)}
                onChange={(next) => toggleProduct(p.id, next)}
              />
            ))}
          </div>
        ) : (
          <div className="text-[11px] text-slate-400">未勾选涉及产品的菜单，产品范围不可选</div>
        )}
      </div>
    </div>
  );
}

function PermissionsTab({ ctx }: { ctx: TabCtx }) {
  const departments = useMemo(() => listDepartments(), []);
  const [selectedDeptId, setSelectedDeptId] = useState(departments[0]?.id ?? "");
  const selectedDept = ctx.data.departments.find((d) => d.id === selectedDeptId);
  const users = ctx.data.users.filter((u) => u.departmentId === selectedDeptId);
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

  return (
    <div className="flex min-h-0 flex-1 gap-3 overflow-hidden">
      <aside className="w-56 shrink-0 rounded-lg border border-slate-200 bg-white p-3 overflow-y-auto">
        <div className="text-xs font-semibold text-slate-800 mb-2">部门树</div>
        {["思源宏瑞", "清能", "中研院"].map((company) => (
          <div key={company} className="mb-2">
            <div className="text-[11px] font-medium text-slate-500">{company}</div>
            {departments
              .filter((d) => d.companyName === company)
              .map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDeptId(d.id)}
                  className={`block w-full rounded px-2 py-1 text-left text-xs cursor-pointer ${
                    selectedDeptId === d.id
                      ? "bg-blue-600 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {d.name}
                  {d.readOnly ? "（只读）" : ""}
                </button>
              ))}
          </div>
        ))}
      </aside>
      <div className="flex-1 min-w-0 flex flex-col gap-3 overflow-hidden rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs text-slate-600">
            {deptNode?.name} · 用户 {users.length} 位{deptNode?.readOnly ? " · 全局只读" : ""}
          </div>
          <button
            type="button"
            disabled={!selectedDept}
            onClick={() => selectedDept && ctx.openSubpage(`dept:${selectedDept.id}`, "edit")}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            部门配置
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2">用户</th>
                <th className="px-3 py-2">部门</th>
                <th className="px-3 py-2 text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.userId} className="border-b border-slate-100">
                  <td className="px-3 py-2">{u.displayName}</td>
                  <td className="px-3 py-2">{deptNode?.name}</td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => ctx.openSubpage(`user:${u.userId}`, "edit")}
                      className="rounded border border-slate-300 px-2 py-0.5 text-[11px] hover:bg-slate-50 cursor-pointer"
                    >
                      编辑
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function DeptEditPage({ ctx, dept }: { ctx: TabCtx; dept: ConfigDepartment }) {
  const [grant, setGrant] = useState(() => ({ ...dept.grants }));
  const mode = ctx.subpage?.mode ?? "view";
  const readOnly = dept.readOnly;
  const deptNode = listDepartments().find((d) => d.id === dept.id);
  const productIds = grant.productScopes[0]?.productIds ?? [];
  const grantRef = useRef(grant);
  grantRef.current = grant;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  useEffect(() => {
    ctxRef.current.registerEditor({
      isDirty: () => JSON.stringify(grantRef.current) !== JSON.stringify(dept.grants),
      save: () => {
        if (readOnly) return false;
        const nextDept = { ...dept, grants: grantRef.current };
        const shrink = pruneUserGrantsOnDeptShrink(nextDept, ctxRef.current.data.users);
        ctxRef.current.setData({
          ...ctxRef.current.data,
          departments: ctxRef.current.data.departments.map((d) =>
            d.id === dept.id ? nextDept : d
          ),
          users: shrink.users,
        });
        ctxRef.current.notify(
          shrink.pruned.length > 0
            ? `已保存部门配置；裁剪用户 ${shrink.pruned.length} 位：${shrink.pruned
                .map(
                  (p) =>
                    `${p.displayName}(菜单:${p.removedMenuIds.join(",") || "-"};功能项:${
                      p.removedFunctionItemIds.join(",") || "-"
                    };产品:${p.removedProductIds.join(",") || "-"})`
                )
                .join("；")}`
            : "已保存部门配置"
        );
        return true;
      },
      discard: () => setGrant({ ...dept.grants }),
    });
    return () => {
      ctxRef.current.registerEditor(null);
    };
  }, [dept, readOnly]);
  const propose = (next: {
    menuIds: MenuId[];
    functionItemIds: string[];
    productIds: string[];
  }) => {
    setGrant({
      menuIds: next.menuIds,
      functionItemIds: next.functionItemIds,
      productScopes:
        next.productIds.length > 0 ? [{ departmentId: dept.id, productIds: next.productIds }] : [],
    });
  };
  const save = () => {
    const nextDept = { ...dept, grants: grant };
    const shrink = pruneUserGrantsOnDeptShrink(nextDept, ctx.data.users);
    ctx.setData({
      ...ctx.data,
      departments: ctx.data.departments.map((d) => (d.id === dept.id ? nextDept : d)),
      users: shrink.users,
    });
    ctx.notify(
      shrink.pruned.length > 0
        ? `已保存部门配置；裁剪用户 ${shrink.pruned.length} 位：${shrink.pruned.map((p) => p.displayName).join("、")}`
        : "已保存部门配置"
    );
    ctx.closeSubpage();
  };
  return (
    <div>
      <SubpageHeader
        title={`部门配置 · ${dept.name}`}
        mode={mode}
        onBack={ctx.closeSubpage}
        onSave={mode === "edit" && !readOnly ? save : undefined}
      />
      {readOnly && (
        <div className="mb-2 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          测试科为全局只读部门，所有权限项锁定，不可保存写权限。
        </div>
      )}
      <GrantTreeEditor
        menuIds={grant.menuIds}
        functionItemIds={grant.functionItemIds}
        productIds={productIds}
        allDisabled={mode === "view" || readOnly}
        onChange={propose}
      />
      {deptNode?.readOnly === false && null}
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
  useEffect(() => {
    if (superAdmin) return;
    ctxRef.current.registerEditor({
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
    });
    return () => {
      ctxRef.current.registerEditor(null);
    };
  }, [user, dept, superAdmin]);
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
      <div>
        <SubpageHeader
          title={`用户权限 · ${user.displayName}`}
          mode={mode}
          onBack={ctx.closeSubpage}
        />
        <div className="mb-2 rounded border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
          超级管理员：仅后端数据库可修改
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
    <div>
      <SubpageHeader
        title={`用户权限 · ${user.displayName}`}
        mode={mode}
        onBack={ctx.closeSubpage}
        onSave={mode === "edit" ? save : undefined}
      />
      <div className="mb-2 text-xs text-slate-500">
        所属部门：{dept.name}（个人权限 ≤ 部门上限）
      </div>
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

// ---------------- Rules Tab ----------------

function RulesTab({ ctx }: { ctx: TabCtx }) {
  const products = listProductNodes();
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const product = products.find((p) => p.id === productId);
  const archived = ctx.data.archivedProductIds.includes(productId);
  const branch = product?.name ?? "";
  const rules = ctx.data.rules.filter((r) => r.productId === productId && r.branch === branch);

  const [showImport, setShowImport] = useState(false);
  const [importMode, setImportMode] = useState<ImportMode>("merge");
  const [confirmText, setConfirmText] = useState("");
  const [importPlan, setImportPlan] = useState<ImportPlan | null>(null);

  const subId = ctx.subpage?.id;
  if (subId?.startsWith("rule:")) {
    const rule = ctx.data.rules.find((r) => r.id === subId.slice(5));
    if (rule) {
      return (
        <RuleEditPage
          key={`${rule.id}:${ctx.subpage?.mode}`}
          ctx={ctx}
          rule={rule}
          archived={archived}
        />
      );
    }
  }

  const startImport = () => {
    const incoming = buildSampleImport(rules, productId, branch);
    setImportPlan(buildRuleImportPlan(rules, incoming, importMode));
    setShowImport(true);
  };

  const applyImport = () => {
    if (confirmText.trim().toUpperCase() !== "CONFIRM") return;
    const incoming = buildSampleImport(rules, productId, branch);
    const result = applyRuleImportPlan(rules, incoming, importMode);
    if (!result.ok) {
      ctx.notify(result.error ?? "导入失败");
      return;
    }
    const others = ctx.data.rules.filter(
      (r) => !(r.productId === productId && r.branch === branch)
    );
    ctx.setData({ ...ctx.data, rules: [...others, ...result.rules] });
    ctx.notify("导入完成");
    setShowImport(false);
    setConfirmText("");
  };

  const applyTemplate = (tpl: RuleTemplate) => {
    const tplRules: ProductRule[] = tpl.rules.map((r) => ({
      ...r,
      id: `rule-${productId}-${r.number}`,
      productId,
      branch,
    }));
    const kept = ctx.data.rules.filter(
      (r) =>
        !(r.productId === productId && r.branch === branch && tpl.ruleNumbers.includes(r.number))
    );
    ctx.setData({ ...ctx.data, rules: [...kept, ...tplRules] });
    ctx.notify(`已应用模板「${tpl.name}」`);
  };

  return (
    <div className="flex min-h-0 flex-1 gap-3 overflow-hidden">
      <aside className="w-56 shrink-0 rounded-lg border border-slate-200 bg-white p-3 overflow-y-auto">
        <div className="text-xs font-semibold text-slate-800 mb-2">产品状态树</div>
        {listDepartments().map((d) => (
          <div key={d.id} className="mb-2">
            <div className="text-[11px] text-slate-500">{d.name}</div>
            {products
              .filter((p) => p.path.includes(`/ ${d.name} /`) || p.path.endsWith(`/ ${d.name}`))
              .map((p) => {
                const isArchived = ctx.data.archivedProductIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProductId(p.id)}
                    className={`block w-full rounded px-2 py-1 text-left text-xs cursor-pointer ${
                      productId === p.id
                        ? "bg-blue-600 text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {p.name}
                    {isArchived ? "（归档）" : ""}
                  </button>
                );
              })}
          </div>
        ))}
      </aside>
      <div className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white p-3 flex flex-col gap-2 overflow-hidden">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-xs text-slate-600">
            {product?.name} · 分支 {branch} {archived ? "· 归档只读" : ""}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <label className="text-xs text-slate-600 inline-flex items-center gap-1">
              选用模板
              <select
                aria-label="选用模板"
                disabled={archived}
                value=""
                onChange={(e) => {
                  const tpl = ctx.data.templates.find((t) => t.id === e.target.value);
                  if (tpl) applyTemplate(tpl);
                  e.target.value = "";
                }}
                className="rounded border border-slate-300 px-2 py-1 text-xs"
              >
                <option value="">选择模板…</option>
                {ctx.data.templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={archived}
              onClick={startImport}
              className="rounded border border-slate-300 px-2 py-1 text-xs cursor-pointer disabled:opacity-50"
            >
              导入
            </button>
            <button
              type="button"
              onClick={() => ctx.notify(`已导出 ${product?.name} 规则（Mock）`)}
              className="rounded border border-slate-300 px-2 py-1 text-xs cursor-pointer"
            >
              导出
            </button>
          </div>
        </div>
        {showImport && importPlan && (
          <div className="rounded border border-indigo-200 bg-indigo-50 p-2 space-y-2 text-xs">
            <div className="flex items-center gap-2">
              <span>导入模式：</span>
              <label>
                <input
                  type="radio"
                  checked={importMode === "overwrite"}
                  onChange={() => setImportMode("overwrite")}
                />{" "}
                覆盖
              </label>
              <label>
                <input
                  type="radio"
                  checked={importMode === "merge"}
                  onChange={() => setImportMode("merge")}
                />{" "}
                合并
              </label>
            </div>
            <ul className="max-h-32 overflow-auto">
              {importPlan.rows.map((row) => (
                <li key={`${row.kind}-${row.id}`}>
                  {row.kind === "added" ? "新增" : row.kind === "changed" ? "变更" : "删除"}：
                  {row.label}（{row.id}）
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-2">
              <input
                aria-label="导入确认输入"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="输入 CONFIRM"
                className="rounded border border-slate-300 px-2 py-1"
              />
              <button
                type="button"
                onClick={applyImport}
                className="rounded bg-blue-600 px-2 py-1 text-white cursor-pointer"
              >
                应用导入
              </button>
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="rounded border px-2 py-1 cursor-pointer"
              >
                取消
              </button>
            </div>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2">名称</th>
                <th className="px-3 py-2">启用</th>
                <th className="px-3 py-2">描述</th>
                <th className="px-3 py-2 text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id} className="border-b border-slate-100">
                  <td className="px-3 py-2">{r.name}</td>
                  <td className="px-3 py-2">{r.enabled ? "启用" : "停用"}</td>
                  <td className="px-3 py-2">{r.description}</td>
                  <td className="px-3 py-2 text-right space-x-1">
                    <button
                      type="button"
                      onClick={() => ctx.openSubpage(`rule:${r.id}`, "view")}
                      className="rounded border px-2 py-0.5 cursor-pointer"
                    >
                      浏览
                    </button>
                    <button
                      type="button"
                      onClick={() => ctx.openSubpage(`rule:${r.id}`, "edit")}
                      className="rounded border px-2 py-0.5 cursor-pointer"
                    >
                      编辑
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function buildSampleImport(
  existing: readonly ProductRule[],
  productId: string,
  branch: string
): ProductRule[] {
  const base = existing[0];
  if (!base) return [];
  return [
    { ...base, id: base.id, name: `${base.name}（合并）`, description: "导入变更" },
    {
      ...base,
      id: `rule-${productId}-imported-${branch}`,
      number: 7,
      name: "导入新增规则",
      description: "新增",
    },
  ];
}

function RuleEditPage({
  ctx,
  rule,
  archived,
}: {
  ctx: TabCtx;
  rule: ProductRule;
  archived: boolean;
}) {
  const mode = ctx.subpage?.mode ?? "view";
  const [draft, setDraft] = useState(rule);
  const [precheck, setPrecheck] = useState<{ count: number; empty: boolean } | null>(null);
  const spaces = ["界面", "告警", "设置", "菜单"];
  const contentLevels = ["按钮", "提示语", "标题", "正文"];
  const languages = ["zh-CN", "en-US", "ja-JP", "de-DE"];
  const archivedScope = archived;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const canSaveRef = useRef(false);
  const saveRef = useRef<() => boolean>(() => false);

  saveRef.current = () => {
    if (archivedScope) return false;
    const result = precheckRuleIntersection(draftRef.current, ctxRef.current.data.sampleEntries);
    if (!canSaveRule(result)) return false;
    ctxRef.current.setData({
      ...ctxRef.current.data,
      rules: saveRuleWithProductMode(ctxRef.current.data.rules, draftRef.current),
    });
    ctxRef.current.notify("已保存规则");
    return true;
  };

  useEffect(() => {
    ctxRef.current.registerEditor({
      isDirty: () => JSON.stringify(draftRef.current) !== JSON.stringify(rule),
      save: () => saveRef.current(),
      discard: () => setDraft(rule),
    });
    return () => {
      ctxRef.current.registerEditor(null);
    };
  }, [rule]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const result = precheckRuleIntersection(draft, ctx.data.sampleEntries);
      setPrecheck({ count: result.count, empty: result.empty });
      canSaveRef.current = canSaveRule(result);
    }, RULE_PRECHECK_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [draft, ctx.data.sampleEntries]);

  const canSave = precheck !== null && !precheck.empty && !archived && mode === "edit";
  const save = () => {
    if (!canSave || !saveRef.current()) return;
    ctx.notify("已保存规则");
    ctx.closeSubpage();
  };
  const multi = (
    label: string,
    values: string[],
    selected: string[],
    onChange: (next: string[]) => void
  ) => (
    <div className="rounded border border-slate-200 p-2">
      <div className="text-xs font-medium text-slate-700 mb-1">{label}</div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {values.map((v) => (
          <Checkbox
            key={v}
            label={v}
            checked={selected.includes(v)}
            disabled={mode === "view" || archived}
            onChange={(next) => onChange(next ? [...selected, v] : selected.filter((s) => s !== v))}
          />
        ))}
      </div>
    </div>
  );

  return (
    <div>
      <SubpageHeader
        title={`规则 · ${rule.name}`}
        mode={mode}
        onBack={ctx.closeSubpage}
        onSave={mode === "edit" && !archived ? save : undefined}
      />
      {archived && <div className="mb-2 text-xs text-amber-700">归档产品规则只读</div>}
      <div className="space-y-3">
        <div className="flex items-center gap-3 text-xs">
          <span>启用：</span>
          <input
            type="checkbox"
            checked={draft.enabled}
            disabled={mode === "view" || archived}
            onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
          />
        </div>
        <fieldset disabled={mode === "view" || archived} className="space-y-1 text-xs">
          <span className="mr-2">名单类型（产品级互斥）：</span>
          {(["whitelist", "blacklist"] as RuleMode[]).map((m) => (
            <label key={m} className="inline-flex items-center gap-1 mr-3">
              <input
                type="radio"
                name="rule-mode"
                checked={draft.mode === m}
                onChange={() => {
                  setDraft({ ...draft, mode: m });
                }}
              />
              {m === "whitelist" ? "白名单" : "黑名单"}
            </label>
          ))}
        </fieldset>
        {multi("空间维度", spaces, draft.spaces, (next) => setDraft({ ...draft, spaces: next }))}
        {multi("内容层级维度", contentLevels, draft.contentLevels, (next) =>
          setDraft({ ...draft, contentLevels: next })
        )}
        {multi("语种维度", languages, draft.languages, (next) =>
          setDraft({ ...draft, languages: next })
        )}
        <div className="text-xs">
          三维 AND 预检：
          {precheck === null
            ? "校验中…"
            : precheck.empty
              ? "交集为空，禁止保存"
              : `命中 ${precheck.count} 条`}
        </div>
        {precheck?.empty && (
          <div className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-800">
            空间 AND 内容层级 AND 语种 交集为空，无法保存，请调整条件
          </div>
        )}
        {precheck && precheck.count > 0 && (
          <div className="max-h-32 overflow-auto text-[11px] text-slate-500">
            样本：
            {ctx.data.sampleEntries
              .filter(
                (s) =>
                  s.productId === draft.productId &&
                  draft.spaces.includes(s.space) &&
                  draft.contentLevels.includes(s.contentLevel) &&
                  draft.languages.includes(s.language)
              )
              .slice(0, 50)
              .map((s) => s.term)
              .join("、")}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------- Templates Tab ----------------

function TemplatesTab({ ctx }: { ctx: TabCtx }) {
  const templates = deriveTemplateUsage(ctx.data.templates, ctx.data.rules);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [importState, setImportState] = useState<{
    tplId: string;
    mode: ImportMode;
    plan: ImportPlan;
    confirm: string;
  } | null>(null);

  const subId = ctx.subpage?.id;
  if (subId?.startsWith("tpl:")) {
    const tpl = templates.find((t) => t.id === subId.slice(4));
    if (tpl) {
      return <TemplateEditPage key={`${tpl.id}:${ctx.subpage?.mode}`} ctx={ctx} template={tpl} />;
    }
  }

  const toggleSelected = (id: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? Array.from(new Set([...prev, id])) : prev.filter((s) => s !== id)
    );
  };
  const createTemplate = () => {
    const name = nextCopyName(
      "新模板",
      ctx.data.templates.map((t) => t.name)
    );
    ctx.setData({
      ...ctx.data,
      templates: [
        ...ctx.data.templates,
        { id: `tpl-${Date.now()}`, name, description: "", ruleNumbers: [], rules: [] },
      ],
    });
    ctx.notify("已新建模板");
  };
  const copyTemplate = () => {
    if (selectedIds.length === 0) return;
    const src = ctx.data.templates.find((t) => t.id === selectedIds[0]);
    if (!src) return;
    const name = nextCopyName(
      src.name,
      ctx.data.templates.map((t) => t.name)
    );
    ctx.setData({
      ...ctx.data,
      templates: [
        ...ctx.data.templates,
        {
          ...structuredClone(src),
          id: `tpl-copy-${Date.now()}`,
          name,
          selectedByProductIds: undefined,
        },
      ],
    });
    ctx.notify(`已拷贝模板「${src.name}」为「${name}」`);
  };
  const deleteTemplate = (id: string) => {
    ctx.setData({ ...ctx.data, templates: ctx.data.templates.filter((t) => t.id !== id) });
    setSelectedIds((prev) => prev.filter((s) => s !== id));
    setConfirmDelete(null);
    ctx.notify("已删除模板");
  };
  const openImport = (tpl: RuleTemplate) => {
    const incoming: RuleTemplate = {
      ...tpl,
      rules: [
        ...tpl.rules,
        {
          id: `${tpl.id}-import-rule`,
          number: 5,
          name: "导入规则",
          description: "导入",
          enabled: true,
          mode: "whitelist",
          spaces: ["界面"],
          contentLevels: ["按钮"],
          languages: ["zh-CN"],
        },
      ],
      ruleNumbers: [...tpl.ruleNumbers, 5],
    };
    setImportState({
      tplId: tpl.id,
      mode: "merge",
      plan: buildTemplateImportPlan(tpl, incoming, "merge"),
      confirm: "",
    });
  };
  const applyImport = () => {
    if (!importState) return;
    const tpl = ctx.data.templates.find((t) => t.id === importState.tplId);
    if (!tpl) return;
    const incoming: RuleTemplate = {
      ...tpl,
      rules: [
        ...tpl.rules,
        {
          id: `${tpl.id}-import-rule`,
          number: 5,
          name: "导入规则",
          description: "导入",
          enabled: true,
          mode: "whitelist",
          spaces: ["界面"],
          contentLevels: ["按钮"],
          languages: ["zh-CN"],
        },
      ],
    };
    const result = applyTemplateImport(tpl, incoming, importState.mode, importState.confirm);
    if (!result.ok) {
      ctx.notify(result.error ?? "导入失败");
      return;
    }
    ctx.setData({
      ...ctx.data,
      templates: ctx.data.templates.map((t) =>
        t.id === tpl.id ? (result.template as RuleTemplate) : t
      ),
    });
    ctx.notify("模板导入完成");
    setImportState(null);
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 flex flex-col gap-2 min-h-0 flex-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={createTemplate}
          className="rounded border border-slate-300 px-2 py-1 text-xs cursor-pointer"
        >
          新建
        </button>
        <button
          type="button"
          onClick={copyTemplate}
          className="rounded border border-slate-300 px-2 py-1 text-xs cursor-pointer"
        >
          拷贝
        </button>
        <button
          type="button"
          disabled={selectedIds.length === 0}
          onClick={() => setConfirmDelete(selectedIds[0])}
          className="rounded border border-slate-300 px-2 py-1 text-xs cursor-pointer disabled:opacity-50"
        >
          删除
        </button>
      </div>
      {confirmDelete && (
        <div className="rounded border border-red-200 bg-red-50 p-2 text-xs flex items-center gap-2">
          <span>确认删除模板？</span>
          <button
            type="button"
            onClick={() => deleteTemplate(confirmDelete)}
            className="rounded bg-red-600 px-2 py-1 text-white cursor-pointer"
          >
            确认删除
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(null)}
            className="rounded border px-2 py-1 cursor-pointer"
          >
            取消
          </button>
        </div>
      )}
      {importState && (
        <div className="rounded border border-indigo-200 bg-indigo-50 p-2 text-xs space-y-1">
          <div className="flex items-center gap-2">
            <label>
              <input
                type="radio"
                checked={importState.mode === "merge"}
                onChange={() => setImportState({ ...importState, mode: "merge" })}
              />{" "}
              合并
            </label>
            <label>
              <input
                type="radio"
                checked={importState.mode === "overwrite"}
                onChange={() => setImportState({ ...importState, mode: "overwrite" })}
              />{" "}
              覆盖
            </label>
          </div>
          <ul>
            {importState.plan.rows.map((r) => (
              <li key={`${r.kind}-${r.id}`}>
                {r.kind === "added" ? "新增" : r.kind === "changed" ? "变更" : "删除"}：{r.label}
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2">
            <input
              aria-label="模板导入确认输入"
              placeholder="输入 CONFIRM"
              value={importState.confirm}
              onChange={(e) => setImportState({ ...importState, confirm: e.target.value })}
              className="rounded border border-slate-300 px-2 py-1"
            />
            <button
              type="button"
              onClick={applyImport}
              className="rounded bg-blue-600 px-2 py-1 text-white cursor-pointer"
            >
              应用导入
            </button>
          </div>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2" />
              <th className="px-3 py-2">名称</th>
              <th className="px-3 py-2">描述</th>
              <th className="px-3 py-2 text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            {templates.map((t) => (
              <tr key={t.id} className="border-b border-slate-100">
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    aria-label={`选择 ${t.name}`}
                    checked={selectedIds.includes(t.id)}
                    onChange={(e) => toggleSelected(t.id, e.target.checked)}
                  />
                </td>
                <td className="px-3 py-2">{t.name}</td>
                <td className="px-3 py-2">{t.description}</td>
                <td className="px-3 py-2 text-right space-x-1">
                  <button
                    type="button"
                    onClick={() => ctx.openSubpage(`tpl:${t.id}`, "view")}
                    className="rounded border px-2 py-0.5 cursor-pointer"
                  >
                    浏览
                  </button>
                  <button
                    type="button"
                    onClick={() => ctx.openSubpage(`tpl:${t.id}`, "edit")}
                    className="rounded border px-2 py-0.5 cursor-pointer"
                  >
                    编辑
                  </button>
                  <button
                    type="button"
                    onClick={() => openImport(t)}
                    className="rounded border px-2 py-0.5 cursor-pointer"
                  >
                    导入
                  </button>
                  <button
                    type="button"
                    onClick={() => ctx.notify(`已导出模板「${t.name}」（Mock）`)}
                    className="rounded border px-2 py-0.5 cursor-pointer"
                  >
                    导出
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TemplateEditPage({ ctx, template }: { ctx: TabCtx; template: RuleTemplate }) {
  const mode = ctx.subpage?.mode ?? "view";
  const [draft, setDraft] = useState(template);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  useEffect(() => {
    ctxRef.current.registerEditor({
      isDirty: () => JSON.stringify(draftRef.current) !== JSON.stringify(template),
      save: () => {
        ctxRef.current.setData({
          ...ctxRef.current.data,
          templates: ctxRef.current.data.templates.map((t) =>
            t.id === template.id ? { ...draftRef.current, selectedByProductIds: undefined } : t
          ),
        });
        ctxRef.current.notify("已保存模板");
        return true;
      },
      discard: () => setDraft(template),
    });
    return () => {
      ctxRef.current.registerEditor(null);
    };
  }, [template]);
  const save = () => {
    ctx.setData({
      ...ctx.data,
      templates: ctx.data.templates.map((t) =>
        t.id === template.id ? { ...draft, selectedByProductIds: undefined } : t
      ),
    });
    ctx.notify("已保存模板");
    ctx.closeSubpage();
  };
  return (
    <div>
      <SubpageHeader
        title={`模板 · ${template.name}`}
        mode={mode}
        onBack={ctx.closeSubpage}
        onSave={mode === "edit" ? save : undefined}
      />
      <div className="space-y-2 text-xs">
        <div>
          名称：
          {mode === "edit" ? (
            <input
              aria-label="模板名称"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="rounded border border-slate-300 px-2 py-1"
            />
          ) : (
            draft.name
          )}
        </div>
        <div>
          描述：
          {mode === "edit" ? (
            <input
              aria-label="模板描述"
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              className="rounded border border-slate-300 px-2 py-1"
            />
          ) : (
            draft.description
          )}
        </div>
        <div>规则编号：{draft.ruleNumbers.join(", ")}</div>
        <div>规则明细：{draft.rules.map((r) => r.name).join("、") || "—"}</div>
        {mode === "view" && (
          <div>
            使用该模板的产品：
            {(template.selectedByProductIds ?? []).map((pid) => productName(pid)).join("、") ||
              "暂无"}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------- Automation Tab ----------------

function AutomationTab({ ctx }: { ctx: TabCtx }) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const subId = ctx.subpage?.id;
  if (subId?.startsWith("task:")) {
    const task = ctx.data.tasks.find((t) => t.id === subId.slice(5));
    if (task) {
      return <TaskEditPage key={`${task.id}:${ctx.subpage?.mode}`} ctx={ctx} task={task} />;
    }
  }
  const createTask = () => {
    ctx.setData({
      ...ctx.data,
      tasks: [
        ...ctx.data.tasks,
        {
          id: `task-${Date.now()}`,
          name: "新任务",
          description: "",
          enabled: false,
          scriptId: "script-glossary-check",
          productIds: [],
          cadence: "daily",
          time: "02:00",
          params: [],
        },
      ],
    });
    ctx.notify("已新建任务");
  };
  const deleteTask = (id: string) => {
    ctx.setData({ ...ctx.data, tasks: ctx.data.tasks.filter((t) => t.id !== id) });
    setSelectedIds((prev) => prev.filter((s) => s !== id));
    setConfirmDelete(null);
    ctx.notify("已删除任务");
  };
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 flex flex-col gap-2 min-h-0 flex-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={createTask}
          className="rounded border border-slate-300 px-2 py-1 text-xs cursor-pointer"
        >
          新建
        </button>
        <button
          type="button"
          disabled={selectedIds.length === 0}
          onClick={() => setConfirmDelete(selectedIds[0])}
          className="rounded border border-slate-300 px-2 py-1 text-xs cursor-pointer disabled:opacity-50"
        >
          删除
        </button>
      </div>
      {confirmDelete && (
        <div className="rounded border border-red-200 bg-red-50 p-2 text-xs flex items-center gap-2">
          <span>确认删除任务？</span>
          <button
            type="button"
            onClick={() => deleteTask(confirmDelete)}
            className="rounded bg-red-600 px-2 py-1 text-white cursor-pointer"
          >
            确认删除
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(null)}
            className="rounded border px-2 py-1 cursor-pointer"
          >
            取消
          </button>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2" />
              <th className="px-3 py-2">名称</th>
              <th className="px-3 py-2">描述</th>
              <th className="px-3 py-2">重复</th>
              <th className="px-3 py-2">时间</th>
              <th className="px-3 py-2 text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            {ctx.data.tasks.map((t) => (
              <tr key={t.id} className="border-b border-slate-100">
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    aria-label={`选择 ${t.name}`}
                    checked={selectedIds.includes(t.id)}
                    onChange={(e) =>
                      setSelectedIds((prev) =>
                        e.target.checked ? [...prev, t.id] : prev.filter((s) => s !== t.id)
                      )
                    }
                  />
                </td>
                <td className="px-3 py-2">{t.name}</td>
                <td className="px-3 py-2">{t.description}</td>
                <td className="px-3 py-2">{cadenceLabel(t.cadence)}</td>
                <td className="px-3 py-2">{t.time}</td>
                <td className="px-3 py-2 text-right space-x-1">
                  <button
                    type="button"
                    onClick={() => ctx.openSubpage(`task:${t.id}`, "view")}
                    className="rounded border px-2 py-0.5 cursor-pointer"
                  >
                    浏览
                  </button>
                  <button
                    type="button"
                    onClick={() => ctx.openSubpage(`task:${t.id}`, "edit")}
                    className="rounded border px-2 py-0.5 cursor-pointer"
                  >
                    编辑
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TaskEditPage({ ctx, task }: { ctx: TabCtx; task: AutomationTask }) {
  const mode = ctx.subpage?.mode ?? "view";
  const [draft, setDraft] = useState(task);
  const script = AutomationScripts.find((s) => s.id === draft.scriptId);
  const products = listProductNodes();
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    const check = validateAutomationTask(draft, ctx.data.archivedProductIds);
    if (!check.ok) {
      setError(check.errors.join("；"));
      return false;
    }
    const next = script?.needsProduct ? draft : { ...draft, productIds: [] };
    ctx.setData({ ...ctx.data, tasks: ctx.data.tasks.map((t) => (t.id === task.id ? next : t)) });
    ctx.notify("已保存任务");
    ctx.closeSubpage();
    return true;
  };
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    ctx.registerEditor({
      isDirty: () => JSON.stringify(draft) !== JSON.stringify(task),
      save: () => saveRef.current(),
      discard: () => setDraft(task),
    });
    return () => {
      ctx.registerEditor(null);
    };
  }, [draft, task, ctx]);
  return (
    <div>
      <SubpageHeader
        title={`自动化任务 · ${task.name}`}
        mode={mode}
        onBack={ctx.closeSubpage}
        onSave={mode === "edit" ? save : undefined}
      />
      <div className="space-y-2 text-xs">
        <div className="flex items-center gap-2">
          <span>名称</span>
          <input
            aria-label="任务名称"
            disabled={mode === "view"}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            className="rounded border border-slate-300 px-2 py-1"
          />
          <label className="inline-flex items-center gap-1">
            <input
              type="checkbox"
              disabled={mode === "view"}
              checked={draft.enabled}
              onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
            />{" "}
            启用
          </label>
        </div>
        <div className="flex items-center gap-2">
          <span>脚本</span>
          <select
            aria-label="任务脚本"
            disabled={mode === "view"}
            value={draft.scriptId}
            onChange={(e) => setDraft({ ...draft, scriptId: e.target.value })}
            className="rounded border border-slate-300 px-2 py-1"
          >
            {AutomationScripts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <span className="text-slate-500">
            {script?.channel === "glossary-check"
              ? "通道一：仅写术语检查与索引派生状态，不改译文、不提交"
              : "通道二：仅活跃产品；冲突挂起；前台在安全点让位"}
          </span>
        </div>
        {script?.needsProduct && (
          <div className="flex flex-wrap gap-2">
            {products.map((p) => (
              <Checkbox
                key={p.id}
                label={p.name}
                checked={draft.productIds.includes(p.id)}
                disabled={mode === "view"}
                onChange={(next) =>
                  setDraft({
                    ...draft,
                    productIds: next
                      ? [...draft.productIds, p.id]
                      : draft.productIds.filter((x) => x !== p.id),
                  })
                }
              />
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          <span>重复</span>
          {(["daily", "weekly", "monthly", "once"] as const).map((c) => (
            <label key={c} className="inline-flex items-center gap-1">
              <input
                type="radio"
                name="cadence"
                disabled={mode === "view"}
                checked={draft.cadence === c}
                onChange={() => setDraft({ ...draft, cadence: c })}
              />
              {cadenceLabel(c)}
            </label>
          ))}
          <input
            aria-label="执行时间"
            disabled={mode === "view"}
            value={draft.time}
            onChange={(e) => setDraft({ ...draft, time: e.target.value })}
            className="w-20 rounded border border-slate-300 px-2 py-1"
          />
        </div>
        <div className="space-y-1">
          <div className="font-medium text-slate-700">KV 参数</div>
          {draft.params.map((param, idx) => (
            <div key={`${param.key}:${param.value}`} className="flex items-center gap-2">
              <input
                aria-label={`参数 key ${idx}`}
                disabled={mode === "view"}
                value={param.key}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    params: draft.params.map((p, i) =>
                      i === idx ? { ...p, key: e.target.value } : p
                    ),
                  })
                }
                className="rounded border border-slate-300 px-2 py-1"
              />
              <span>=</span>
              <input
                aria-label={`参数 value ${idx}`}
                disabled={mode === "view"}
                value={param.value}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    params: draft.params.map((p, i) =>
                      i === idx ? { ...p, value: e.target.value } : p
                    ),
                  })
                }
                className="rounded border border-slate-300 px-2 py-1"
              />
              {mode === "edit" && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft({ ...draft, params: draft.params.filter((_, i) => i !== idx) })
                  }
                  className="rounded border px-2 py-0.5 cursor-pointer"
                >
                  删除
                </button>
              )}
            </div>
          ))}
          {mode === "edit" && (
            <button
              type="button"
              onClick={() =>
                setDraft({ ...draft, params: [...draft.params, { key: "", value: "" }] })
              }
              className="rounded border px-2 py-0.5 cursor-pointer"
            >
              增加参数
            </button>
          )}
        </div>
        {error && <div className="text-red-600">{error}</div>}
      </div>
    </div>
  );
}

// ---------------- Vectors Tab ----------------

type VectorView = "base" | "entries" | "glossary" | "review";

function VectorsTab({ ctx }: { ctx: TabCtx }) {
  const [view, setView] = useState<VectorView>("base");
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const subId = ctx.subpage?.id;
  if (subId === "base") {
    return (
      <VectorBaseEditPage key={`base:${ctx.subpage?.mode}`} ctx={ctx} base={ctx.data.vectorBase} />
    );
  }
  if (subId?.startsWith("scene:")) {
    const scene = ctx.data.vectorScenes.find((s) => s.key === decodeURIComponent(subId.slice(6)));
    if (scene) {
      return (
        <VectorSceneEditPage
          key={`${scene.key}:${ctx.subpage?.mode}`}
          ctx={ctx}
          scene={scene}
          view={view as "entries" | "glossary" | "review"}
        />
      );
    }
  }
  const grouped = vectorGroupScenes(ctx.data.vectorScenes);
  const scenes = view === "base" ? [] : grouped[view];

  const createScene = () => {
    if (view === "base") return;
    const key = `custom.${view}.${Date.now()}`;
    ctx.setData({
      ...ctx.data,
      vectorScenes: [
        ...ctx.data.vectorScenes,
        {
          key,
          label: "新场景",
          description: "",
          enabled: false,
          weights: { semanticWeight: 0.5, keywordWeight: 0.5 },
          topK: 10,
          threshold: 0.6,
          indexState: "UNINDEXED",
          group: view,
          productId: view === "entries" ? listProductNodes()[0]?.id : undefined,
        },
      ],
    });
    ctx.notify("已新建场景");
  };
  const copyScene = () => {
    if (view === "base" || selectedKeys.length === 0) return;
    const src = ctx.data.vectorScenes.find((s) => s.key === selectedKeys[0]);
    if (!src) return;
    ctx.setData({
      ...ctx.data,
      vectorScenes: [
        ...ctx.data.vectorScenes,
        {
          ...structuredClone(src),
          key: `${src.key}.copy.${Date.now()}`,
          label: `${src.label} (1)`,
          indexState: "UNINDEXED",
        },
      ],
    });
    ctx.notify("已拷贝场景");
  };
  const deleteScene = () => {
    if (view === "base" || selectedKeys.length === 0) return;
    const targets = ctx.data.vectorScenes.filter(
      (s) => selectedKeys.includes(s.key) && canDeleteVectorScene(s)
    );
    if (targets.length !== selectedKeys.length) {
      ctx.notify("固定场景不可删除");
      return;
    }
    ctx.setData({
      ...ctx.data,
      vectorScenes: ctx.data.vectorScenes.filter((s) => !selectedKeys.includes(s.key)),
    });
    setSelectedKeys([]);
    ctx.notify("已删除场景");
  };
  const simulateTimeout = () => {
    ctx.setData({
      ...ctx.data,
      vectorScenes: applyVectorTimeout(ctx.data.vectorScenes, "timeout"),
    });
    ctx.notify("向量请求超时 >3s，已降级为 DEGRADED");
  };
  const recoverTimeout = () => {
    ctx.setData({
      ...ctx.data,
      vectorScenes: applyVectorTimeout(ctx.data.vectorScenes, "recover"),
    });
    ctx.notify("向量服务已恢复，DEGRADED 恢复 READY");
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 flex flex-col gap-2 min-h-0 flex-1">
      <div
        className="flex flex-wrap gap-2 border-b border-slate-200 pb-2"
        role="tablist"
        aria-label="向量化二级标签"
      >
        {(
          [
            ["base", "向量化基座"],
            ["entries", "向量化词条"],
            ["glossary", "向量化术语库"],
            ["review", "向量化翻译审查"],
          ] as [VectorView, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            onClick={() => {
              setView(id);
              setSelectedKeys([]);
            }}
            className={`rounded px-2 py-1 text-xs cursor-pointer ${view === id ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-700"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {view === "base" ? (
        <div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2">名称</th>
                <th className="px-3 py-2">模型</th>
                <th className="px-3 py-2">默认权重</th>
                <th className="px-3 py-2">TopK</th>
                <th className="px-3 py-2">超时</th>
                <th className="px-3 py-2">索引状态</th>
                <th className="px-3 py-2 text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="px-3 py-2">{ctx.data.vectorBase.name}</td>
                <td className="px-3 py-2">{ctx.data.vectorBase.model}</td>
                <td className="px-3 py-2">
                  {ctx.data.vectorBase.semanticWeight} / {ctx.data.vectorBase.keywordWeight}
                </td>
                <td className="px-3 py-2">{ctx.data.vectorBase.topK}</td>
                <td className="px-3 py-2">{ctx.data.vectorBase.timeoutMs}ms</td>
                <td className="px-3 py-2">{ctx.data.vectorBase.indexState}</td>
                <td className="px-3 py-2 text-right space-x-1">
                  <button
                    type="button"
                    onClick={() => ctx.openSubpage("base", "view")}
                    className="rounded border px-2 py-0.5 cursor-pointer"
                  >
                    浏览
                  </button>
                  <button
                    type="button"
                    onClick={() => ctx.openSubpage("base", "edit")}
                    className="rounded border px-2 py-0.5 cursor-pointer"
                  >
                    编辑
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={createScene}
              className="rounded border border-slate-300 px-2 py-1 text-xs cursor-pointer"
            >
              新建
            </button>
            <button
              type="button"
              onClick={copyScene}
              className="rounded border border-slate-300 px-2 py-1 text-xs cursor-pointer"
            >
              拷贝
            </button>
            <button
              type="button"
              onClick={deleteScene}
              className="rounded border border-slate-300 px-2 py-1 text-xs cursor-pointer"
            >
              删除
            </button>
            <button
              type="button"
              onClick={simulateTimeout}
              className="rounded border border-slate-300 px-2 py-1 text-xs cursor-pointer"
            >
              模拟超时
            </button>
            <button
              type="button"
              onClick={recoverTimeout}
              className="rounded border border-slate-300 px-2 py-1 text-xs cursor-pointer"
            >
              恢复
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2" />
                  <th className="px-3 py-2">名称</th>
                  <th className="px-3 py-2">标识</th>
                  <th className="px-3 py-2">描述</th>
                  <th className="px-3 py-2">权重</th>
                  <th className="px-3 py-2">TopK</th>
                  <th className="px-3 py-2">阈值</th>
                  <th className="px-3 py-2">状态</th>
                  <th className="px-3 py-2 text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {scenes.map((s) => (
                  <tr key={s.key} className="border-b border-slate-100">
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label={`选择 ${s.label}`}
                        checked={selectedKeys.includes(s.key)}
                        onChange={(e) =>
                          setSelectedKeys((prev) =>
                            e.target.checked ? [...prev, s.key] : prev.filter((k) => k !== s.key)
                          )
                        }
                      />
                    </td>
                    <td className="px-3 py-2">{s.label}</td>
                    <td className="px-3 py-2 font-mono">{s.key}</td>
                    <td className="px-3 py-2">{s.description}</td>
                    <td className="px-3 py-2">
                      {s.weights.semanticWeight}/{s.weights.keywordWeight}
                    </td>
                    <td className="px-3 py-2">{s.topK}</td>
                    <td className="px-3 py-2">{s.threshold}</td>
                    <td className="px-3 py-2">{s.indexState}</td>
                    <td className="px-3 py-2 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() =>
                          ctx.openSubpage(`scene:${encodeURIComponent(s.key)}`, "view")
                        }
                        className="rounded border px-2 py-0.5 cursor-pointer"
                      >
                        浏览
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          ctx.openSubpage(`scene:${encodeURIComponent(s.key)}`, "edit")
                        }
                        className="rounded border px-2 py-0.5 cursor-pointer"
                      >
                        编辑
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function VectorBaseEditPage({ ctx, base }: { ctx: TabCtx; base: VectorBase }) {
  const mode = ctx.subpage?.mode ?? "view";
  const [draft, setDraft] = useState(base);
  const [error, setError] = useState<string | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  useEffect(() => {
    ctxRef.current.registerEditor({
      isDirty: () => JSON.stringify(draftRef.current) !== JSON.stringify(base),
      save: () => {
        const d = draftRef.current;
        if (!validateVectorWeights(d.semanticWeight, d.keywordWeight)) return false;
        if (!Number.isInteger(d.topK) || d.topK < 1 || d.topK > 100) return false;
        if (base.model !== d.model) {
          const changed = applyVectorModelChange(base, ctxRef.current.data.vectorScenes, d.model);
          ctxRef.current.setData({
            ...ctxRef.current.data,
            vectorBase: { ...changed.base, ...d },
            vectorScenes: changed.scenes,
          });
        } else {
          ctxRef.current.setData({ ...ctxRef.current.data, vectorBase: d });
        }
        return true;
      },
      discard: () => setDraft(base),
    });
    return () => {
      ctxRef.current.registerEditor(null);
    };
  }, [base]);
  const save = () => {
    if (!validateVectorWeights(draft.semanticWeight, draft.keywordWeight)) {
      setError("语义权重与关键词权重之和必须为 1");
      return;
    }
    if (!Number.isInteger(draft.topK) || draft.topK < 1 || draft.topK > 100) {
      setError("TopK 必须为 1-100 的整数");
      return;
    }
    if (base.model !== draft.model) {
      const changed = applyVectorModelChange(base, ctx.data.vectorScenes, draft.model);
      ctx.setData({
        ...ctx.data,
        vectorBase: { ...changed.base, ...draft },
        vectorScenes: changed.scenes,
      });
      ctx.notify("已更新模型，相关索引标记 STALE");
    } else {
      ctx.setData({ ...ctx.data, vectorBase: draft });
      ctx.notify("已保存向量基座");
    }
    ctx.closeSubpage();
  };
  return (
    <div>
      <SubpageHeader
        title="向量化基座"
        mode={mode}
        onBack={ctx.closeSubpage}
        onSave={mode === "edit" ? save : undefined}
      />
      <div className="text-xs space-y-2">
        <div className="flex gap-2 items-center">
          <span>名称</span>
          <input
            aria-label="基座名称"
            disabled={mode === "view"}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            className="rounded border border-slate-300 px-2 py-1"
          />
        </div>
        <div className="flex gap-2 items-center">
          <span>模型</span>
          <input
            aria-label="基座模型"
            disabled={mode === "view"}
            value={draft.model}
            onChange={(e) => setDraft({ ...draft, model: e.target.value })}
            className="rounded border border-slate-300 px-2 py-1"
          />
        </div>
        <div className="flex gap-2 items-center">
          <span>语义权重</span>
          <input
            aria-label="语义权重"
            type="number"
            step="0.01"
            disabled={mode === "view"}
            value={draft.semanticWeight}
            onChange={(e) => setDraft({ ...draft, semanticWeight: Number(e.target.value) })}
            className="w-20 rounded border border-slate-300 px-2 py-1"
          />
          <span>关键词权重</span>
          <input
            aria-label="关键词权重"
            type="number"
            step="0.01"
            disabled={mode === "view"}
            value={draft.keywordWeight}
            onChange={(e) => setDraft({ ...draft, keywordWeight: Number(e.target.value) })}
            className="w-20 rounded border border-slate-300 px-2 py-1"
          />
          <span>TopK</span>
          <input
            aria-label="基座TopK"
            type="number"
            disabled={mode === "view"}
            value={draft.topK}
            onChange={(e) => setDraft({ ...draft, topK: Number(e.target.value) })}
            className="w-16 rounded border border-slate-300 px-2 py-1"
          />
          <span>超时(ms)</span>
          <input
            aria-label="基座超时"
            type="number"
            disabled={mode === "view"}
            value={draft.timeoutMs}
            onChange={(e) => setDraft({ ...draft, timeoutMs: Number(e.target.value) })}
            className="w-24 rounded border border-slate-300 px-2 py-1"
          />
        </div>
        <div>索引状态：{draft.indexState}</div>
        {error && <div className="text-red-600">{error}</div>}
      </div>
    </div>
  );
}

function VectorSceneEditPage({
  ctx,
  scene,
  view,
}: {
  ctx: TabCtx;
  scene: VectorScene;
  view: "entries" | "glossary" | "review";
}) {
  const mode = ctx.subpage?.mode ?? "view";
  const [draft, setDraft] = useState(scene);
  const [error, setError] = useState<string | null>(null);
  const products = listProductNodes();
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  useEffect(() => {
    ctxRef.current.registerEditor({
      isDirty: () => JSON.stringify(draftRef.current) !== JSON.stringify(scene),
      save: () => {
        const d = draftRef.current;
        if (!validateVectorWeights(d.weights.semanticWeight, d.weights.keywordWeight)) return false;
        if (!Number.isInteger(d.topK) || d.topK < 1 || d.topK > 100) return false;
        if (d.threshold < 0 || d.threshold > 1) return false;
        ctxRef.current.setData({
          ...ctxRef.current.data,
          vectorScenes: ctxRef.current.data.vectorScenes.map((s) => (s.key === d.key ? d : s)),
        });
        return true;
      },
      discard: () => setDraft(scene),
    });
    return () => {
      ctxRef.current.registerEditor(null);
    };
  }, [scene]);
  const save = () => {
    if (!validateVectorWeights(draft.weights.semanticWeight, draft.weights.keywordWeight)) {
      setError("语义权重与关键词权重之和必须为 1");
      return;
    }
    if (!Number.isInteger(draft.topK) || draft.topK < 1 || draft.topK > 100) {
      setError("TopK 必须为 1-100 的整数");
      return;
    }
    if (draft.threshold < 0 || draft.threshold > 1) {
      setError("阈值必须在 0-1 之间");
      return;
    }
    ctx.setData({
      ...ctx.data,
      vectorScenes: ctx.data.vectorScenes.map((s) => (s.key === draft.key ? draft : s)),
    });
    ctx.notify("已保存场景");
    ctx.closeSubpage();
  };
  return (
    <div>
      <SubpageHeader
        title={`向量化场景 · ${scene.label}`}
        mode={mode}
        onBack={ctx.closeSubpage}
        onSave={mode === "edit" ? save : undefined}
      />
      <div className="text-xs space-y-2">
        <div>
          标识：{scene.key}
          {isFixedSceneKey(scene.key) ? "（固定场景，不可删除）" : ""}
        </div>
        <div className="flex gap-2 items-center">
          <span>名称</span>
          <input
            aria-label="场景名称"
            disabled={mode === "view"}
            value={draft.label}
            onChange={(e) => setDraft({ ...draft, label: e.target.value })}
            className="rounded border border-slate-300 px-2 py-1"
          />
          <label className="inline-flex items-center gap-1">
            <input
              type="checkbox"
              disabled={mode === "view"}
              checked={draft.enabled}
              onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
            />{" "}
            启用
          </label>
        </div>
        <div className="flex gap-2 items-center">
          <span>语义权重</span>
          <input
            aria-label="场景语义权重"
            type="number"
            step="0.01"
            disabled={mode === "view"}
            value={draft.weights.semanticWeight}
            onChange={(e) =>
              setDraft({
                ...draft,
                weights: { ...draft.weights, semanticWeight: Number(e.target.value) },
              })
            }
            className="w-20 rounded border border-slate-300 px-2 py-1"
          />
          <span>关键词权重</span>
          <input
            aria-label="场景关键词权重"
            type="number"
            step="0.01"
            disabled={mode === "view"}
            value={draft.weights.keywordWeight}
            onChange={(e) =>
              setDraft({
                ...draft,
                weights: { ...draft.weights, keywordWeight: Number(e.target.value) },
              })
            }
            className="w-20 rounded border border-slate-300 px-2 py-1"
          />
          <span>TopK</span>
          <input
            aria-label="场景TopK"
            type="number"
            disabled={mode === "view"}
            value={draft.topK}
            onChange={(e) => setDraft({ ...draft, topK: Number(e.target.value) })}
            className="w-16 rounded border border-slate-300 px-2 py-1"
          />
          <span>阈值</span>
          <input
            aria-label="场景阈值"
            type="number"
            step="0.01"
            disabled={mode === "view"}
            value={draft.threshold}
            onChange={(e) => setDraft({ ...draft, threshold: Number(e.target.value) })}
            className="w-20 rounded border border-slate-300 px-2 py-1"
          />
        </div>
        {view === "entries" && (
          <div className="flex gap-2 items-center">
            <span>产品</span>
            <select
              aria-label="场景产品"
              disabled={mode === "view"}
              value={draft.productId ?? ""}
              onChange={(e) => setDraft({ ...draft, productId: e.target.value || undefined })}
              className="rounded border border-slate-300 px-2 py-1"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.path}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>索引状态：{draft.indexState}</div>
        {error && <div className="text-red-600">{error}</div>}
      </div>
    </div>
  );
}

export { AutomationTab, PermissionsTab, RulesTab, TemplatesTab, VectorsTab };
