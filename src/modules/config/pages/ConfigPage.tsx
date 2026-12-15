import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock3, RotateCcw, Save } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import {
  BUILT_IN_SCENE_KEYS,
  CONFIG_PERMISSION_LABELS,
  type ConfigCenterData,
  type ConfigPermission,
  type ProductRule,
  ProductRuleSchema,
  RuleModeSchema,
  type RuleTemplate,
  type VectorScene,
} from "@/shared/contracts/configCenter";
import { useBreadcrumbStore } from "@/shared/layout/breadcrumbStore";
import { getConfigPort } from "../adapters";
import { EnvironmentConfigPanel } from "../components/EnvironmentConfigPanel";
import {
  applyProductRuleImport,
  applyRuleTemplate,
  getProductRuleImportDiff,
  getRuleMatches,
  updateDepartmentPermissionCeiling,
} from "../domain/configLogic";
import { getVisibleConfigTabs, normalizeConfigTab } from "../domain/configTabs";
import type { ConfigTabId } from "../domain/types";

const DEV_BUILD = import.meta.env.DEV;
const TEMPLATE_RULE_NUMBERS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

function TabButton({
  active,
  count,
  label,
  onClick,
}: {
  active: boolean;
  count?: number;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`shrink-0 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
        active ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
      }`}
    >
      {label}
      {count !== undefined && <span className="ml-1.5 opacity-75">{count}</span>}
    </button>
  );
}

function PanelHeader({
  title,
  description,
  children,
}: React.PropsWithChildren<{
  title: string;
  description: string;
}>) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <p className="mt-1 text-xs text-slate-500">{description}</p>
      </div>
      {children}
    </div>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
      <div className="text-sm font-medium text-slate-800">{title}</div>
      <div className="mt-1 text-xs text-slate-500">{description}</div>
    </div>
  );
}

function Card({ children, title }: React.PropsWithChildren<{ title: string }>) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="mb-3 text-xs font-semibold text-slate-800">{title}</h3>
      {children}
    </section>
  );
}

function ConfigWorkbench({
  tab,
  data,
  update,
  dirty,
  onSave,
  onRulePreviewChange,
}: {
  tab: Exclude<ConfigTabId, "environment">;
  data: ConfigCenterData;
  update: (updater: (current: ConfigCenterData) => ConfigCenterData) => void;
  dirty: boolean;
  onSave: () => void;
  onRulePreviewChange: (canSave: boolean) => void;
}) {
  const [selectedProductId, setSelectedProductId] = useState(data.products[0]?.id ?? "");
  const [saveMessage, setSaveMessage] = useState("");
  const [space, setSpace] = useState("all");
  const [contentLevel, setContentLevel] = useState("all");
  const [language, setLanguage] = useState("all");
  const [previewReady, setPreviewReady] = useState(false);
  const [sampleLimit, setSampleLimit] = useState(0);
  const [importText, setImportText] = useState("");
  const [importDiffOpen, setImportDiffOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [newTemplateTargetProductIds, setNewTemplateTargetProductIds] = useState<string[]>(
    data.products[0] ? [data.products[0].id] : []
  );
  const [newPathDepartmentId, setNewPathDepartmentId] = useState(
    data.departments.find((department) => !department.readOnly)?.id ?? ""
  );
  const [newPathRepository, setNewPathRepository] = useState("");
  const [newPathBranch, setNewPathBranch] = useState("main");
  const [newPathPattern, setNewPathPattern] = useState("");
  const [affectedUsers, setAffectedUsers] = useState<string[]>([]);
  const [importedRules, setImportedRules] = useState<ProductRule[] | null>(null);
  const [newSceneKey, setNewSceneKey] = useState("");
  const [newSceneLabel, setNewSceneLabel] = useState("");
  const [conflictPausedProductId, setConflictPausedProductId] = useState<string | null>(null);

  const selectedProduct = data.products.find((product) => product.id === selectedProductId);
  const selectedAutomation = data.automation.find((item) => item.productId === selectedProductId);
  const selectedRules = useMemo(
    () => data.rules.filter((rule) => rule.productId === selectedProductId),
    [data.rules, selectedProductId]
  );
  const previewKey = JSON.stringify([
    space,
    contentLevel,
    language,
    selectedProductId,
    selectedRules,
  ]);
  useEffect(() => {
    setPreviewReady(false);
    const timer = window.setTimeout(() => {
      if (previewKey) setPreviewReady(true);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [previewKey]);
  const selectedSamples = data.sampleEntries.filter(
    (entry) => entry.productId === selectedProductId
  );
  const dimensionOptions = {
    spaces: [...new Set(selectedSamples.map((entry) => entry.space))],
    contentLevels: [...new Set(selectedSamples.map((entry) => entry.contentLevel))],
    languages: [...new Set(selectedSamples.map((entry) => entry.language))],
  };
  const dimensionLabels = {
    spaces: "空间",
    contentLevels: "内容粒度",
    languages: "语种",
  };
  const productRuleMode = selectedRules[0]?.mode ?? "whitelist";
  const matchingSamples = useMemo(
    () =>
      data.sampleEntries.filter(
        (entry) =>
          entry.productId === selectedProductId &&
          (space === "all" || entry.space === space) &&
          (contentLevel === "all" || entry.contentLevel === contentLevel) &&
          (language === "all" || entry.language === language) &&
          selectedRules.some(
            (rule) =>
              rule.enabled &&
              rule.spaces.includes(entry.space) &&
              rule.contentLevels.includes(entry.contentLevel) &&
              rule.languages.includes(entry.language)
          )
      ),
    [data.sampleEntries, selectedProductId, selectedRules, space, contentLevel, language]
  );

  const rulePreviewCanSave =
    tab !== "rules" ||
    (previewReady &&
      matchingSamples.length > 0 &&
      selectedRules.every(
        (rule) => !rule.enabled || getRuleMatches(rule, selectedSamples).length > 0
      ));
  useEffect(() => {
    onRulePreviewChange(rulePreviewCanSave);
  }, [onRulePreviewChange, rulePreviewCanSave]);

  function updateRule(ruleId: string, patch: Partial<ProductRule>) {
    update((current) => ({
      ...current,
      rules: current.rules.map((rule) => (rule.id === ruleId ? { ...rule, ...patch } : rule)),
    }));
    setSaveMessage("");
  }

  function toggleRuleDimension(
    rule: ProductRule,
    field: "spaces" | "contentLevels" | "languages",
    value: string,
    checked: boolean
  ) {
    const values = new Set(rule[field]);
    if (checked) values.add(value);
    else values.delete(value);
    updateRule(rule.id, { [field]: [...values] });
  }

  function updateDepartment(departmentId: string, permission: ConfigPermission, allowed: boolean) {
    const result = updateDepartmentPermissionCeiling(data, departmentId, permission, allowed);
    setAffectedUsers(result.affectedUsers);
    update(() => result.data);
    setSaveMessage("");
  }

  async function handleImportPreview() {
    if (!importText.trim()) return;
    setConfirmText("");
    setImportedRules(null);
    try {
      const parsed = z.array(ProductRuleSchema).safeParse(JSON.parse(importText) as unknown);
      if (!parsed.success) {
        setSaveMessage(parsed.error.issues[0]?.message ?? "导入规则格式不正确。");
        return;
      }
      if (parsed.data.some((rule) => rule.productId !== selectedProductId)) {
        setSaveMessage("导入文件只能包含当前产品的规则。");
        return;
      }
      if (new Set(parsed.data.map((rule) => rule.id)).size !== parsed.data.length) {
        setSaveMessage("导入文件包含重复规则 ID，未应用任何变更。");
        return;
      }
      setImportedRules(parsed.data);
      setImportDiffOpen(true);
      setSaveMessage("");
    } catch {
      setSaveMessage("导入 JSON 无法解析，未应用任何变更。");
    }
  }

  function handleApplyImport() {
    if (confirmText !== "CONFIRM" || !importedRules) return;
    update((current) => ({
      ...current,
      rules: applyProductRuleImport(current.rules, importedRules, selectedProductId),
    }));
    setImportDiffOpen(false);
    setSaveMessage("导入差异已应用至本地草稿。请保存以更新 Mock 数据。");
  }

  const importDiff = importedRules
    ? getProductRuleImportDiff(data.rules, importedRules, selectedProductId)
    : null;

  function addPathMapping() {
    const repository = newPathRepository.trim();
    const branch = newPathBranch.trim();
    const path = newPathPattern.trim();
    if (!newPathDepartmentId || !repository || !branch || !path) return;
    update((current) => ({
      ...current,
      pathMappings: [
        ...current.pathMappings,
        {
          id: `path-${crypto.randomUUID()}`,
          departmentId: newPathDepartmentId,
          repository,
          branch,
          path,
        },
      ],
    }));
    setNewPathRepository("");
    setNewPathBranch("main");
    setNewPathPattern("");
  }

  function updateScene(sceneKey: string, patch: Partial<VectorScene>) {
    update((current) => ({
      ...current,
      scenes: current.scenes.map((scene) =>
        scene.key === sceneKey ? { ...scene, ...patch } : scene
      ),
    }));
  }

  function addVectorScene() {
    const key = newSceneKey.trim();
    const label = newSceneLabel.trim();
    if (!key || !label) return;
    if (data.scenes.some((scene) => scene.key === key)) {
      setSaveMessage(`scene_key「${key}」已存在。`);
      return;
    }
    update((current) => ({
      ...current,
      scenes: [
        ...current.scenes,
        {
          key,
          label,
          enabled: true,
          semanticWeight: current.vectorBase.semanticWeight,
          topK: current.vectorBase.topK,
          threshold: 0.8,
          indexState: current.vectorBase.indexState,
          schemaJson: '{"query":"string","productId":"string"}',
        },
      ],
    }));
    setNewSceneKey("");
    setNewSceneLabel("");
    setSaveMessage("");
  }

  function handleTemplateSave() {
    const name = templateName.trim();
    if (!name) return;
    update((current) => ({
      ...current,
      templates: [
        ...current.templates,
        {
          id: `template-${crypto.randomUUID()}`,
          name,
          description: "新建的本地 Mock 规则模板。",
          ruleNumbers: [0, 2, 4],
          targetProductIds: newTemplateTargetProductIds,
        },
      ],
    }));
    setTemplateName("");
    setSaveMessage(`已创建模板草稿并选择 ${newTemplateTargetProductIds.length} 个目标产品。`);
  }

  function handleTemplateDispatch(template: RuleTemplate) {
    if (template.targetProductIds.length === 0) {
      setSaveMessage("请先选择至少一个目标产品，再下发规则。");
      return;
    }

    const result = applyRuleTemplate(data.rules, template, selectedProductId, data.products);
    if (result.appliedRuleCount === 0) {
      setSaveMessage("当前产品没有模板所需的规则；未修改目标产品草稿。");
      return;
    }

    update((current) => ({
      ...current,
      rules: applyRuleTemplate(current.rules, template, selectedProductId, current.products).rules,
    }));
    const productNames = result.appliedProductIds
      .map((id) => data.products.find((product) => product.id === id)?.name)
      .filter((name): name is string => Boolean(name));
    const missingNotice = result.missingRuleNumbers.length
      ? `；源产品缺少规则 ${result.missingRuleNumbers.join("、")}`
      : "";
    setSaveMessage(
      `模板「${template.name}」已将 ${result.appliedRuleCount} 条规则应用到 ${productNames.join("、")} 的本地草稿；点击保存后写入配置 Mock${missingNotice}。`
    );
  }

  const productSelect = (
    <select
      aria-label="当前产品"
      value={selectedProductId}
      onChange={(event) => setSelectedProductId(event.target.value)}
      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
    >
      {data.products.map((product) => (
        <option key={product.id} value={product.id}>
          {product.name} · {product.branch} {product.status === "archived" ? "（已归档）" : ""}
        </option>
      ))}
    </select>
  );

  const saveButton = (
    <button
      type="button"
      onClick={onSave}
      disabled={!dirty || !rulePreviewCanSave}
      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Save className="h-3.5 w-3.5" />
      保存草稿
    </button>
  );

  if (tab === "permissions") {
    return (
      <div className="space-y-4">
        <PanelHeader
          title="权限与仓库路径"
          description="个人授权始终受部门上限约束；测试科固定为只读。"
        />
        <div className="grid gap-4 xl:grid-cols-2">
          {data.departments.map((department) => (
            <Card
              key={department.id}
              title={`${department.name} · ${department.readOnly ? "全局只读" : `${department.permissionCeiling.length} 项上限`}`}
            >
              <div className="grid gap-2 sm:grid-cols-2">
                {Object.entries(CONFIG_PERMISSION_LABELS).map(([code, label]) => {
                  const permission = code as ConfigPermission;
                  const checked = department.permissionCeiling.includes(permission);
                  return (
                    <label
                      key={permission}
                      className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={department.readOnly}
                        onChange={(event) =>
                          updateDepartment(department.id, permission, event.target.checked)
                        }
                      />
                      {label}
                      {department.readOnly && (
                        <span className="ml-auto text-[10px] text-amber-700">只读锁定</span>
                      )}
                    </label>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
        {affectedUsers.length > 0 && (
          <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            部门权限缩减后已自动裁剪：{affectedUsers.join("、")}
          </p>
        )}
        <Card title="用户权限（超出部门上限的项已裁剪）">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b text-slate-500">
                  <th className="py-2">用户</th>
                  <th>部门</th>
                  <th>角色</th>
                  <th>有效权限（个人授权不得超过部门上限）</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((user) => {
                  const department = data.departments.find((item) => item.id === user.departmentId);
                  return (
                    <tr key={user.id} className="border-b border-slate-100 align-top">
                      <td className="py-2.5 font-medium">{user.displayName}</td>
                      <td className="py-2.5">{department?.name}</td>
                      <td className="py-2.5">{user.role}</td>
                      <td className="py-2.5">
                        <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                          {Object.entries(CONFIG_PERMISSION_LABELS).map(([code, label]) => {
                            const permission = code as ConfigPermission;
                            const allowed = Boolean(
                              department?.permissionCeiling.includes(permission)
                            );
                            return (
                              <label
                                key={permission}
                                className={`flex items-center gap-1 ${allowed ? "text-slate-700" : "text-slate-400"}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={user.permissions.includes(permission)}
                                  disabled={!allowed || department?.readOnly}
                                  onChange={(event) =>
                                    update((current) => ({
                                      ...current,
                                      users: current.users.map((item) =>
                                        item.id === user.id
                                          ? {
                                              ...item,
                                              permissions: event.target.checked
                                                ? [...new Set([...item.permissions, permission])]
                                                : item.permissions.filter(
                                                    (value) => value !== permission
                                                  ),
                                            }
                                          : item
                                      ),
                                    }))
                                  }
                                />
                                {label}
                                {!allowed && <span title="部门未开放此权限">🔒</span>}
                              </label>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="部门 → GitLab 路径映射">
          <div className="space-y-2">
            {data.pathMappings.map((mapping) => (
              <div
                key={mapping.id}
                className="grid gap-2 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-[140px_1fr_120px_1fr_auto]"
              >
                <span>
                  {data.departments.find((item) => item.id === mapping.departmentId)?.name}
                </span>
                <input
                  aria-label="仓库路径仓库"
                  value={mapping.repository}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      pathMappings: current.pathMappings.map((item) =>
                        item.id === mapping.id ? { ...item, repository: event.target.value } : item
                      ),
                    }))
                  }
                  className="min-w-0 rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                />
                <input
                  aria-label="仓库路径分支"
                  value={mapping.branch}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      pathMappings: current.pathMappings.map((item) =>
                        item.id === mapping.id ? { ...item, branch: event.target.value } : item
                      ),
                    }))
                  }
                  className="min-w-0 rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                />
                <input
                  aria-label="仓库路径规则"
                  value={mapping.path}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      pathMappings: current.pathMappings.map((item) =>
                        item.id === mapping.id ? { ...item, path: event.target.value } : item
                      ),
                    }))
                  }
                  className="min-w-0 rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                />
                <button
                  type="button"
                  aria-label="删除路径映射"
                  onClick={() =>
                    update((current) => ({
                      ...current,
                      pathMappings: current.pathMappings.filter((item) => item.id !== mapping.id),
                    }))
                  }
                  className="text-red-700"
                >
                  删除
                </button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="路径映射部门"
                value={newPathDepartmentId}
                onChange={(event) => setNewPathDepartmentId(event.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
              >
                {data.departments
                  .filter((department) => !department.readOnly)
                  .map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
              </select>
              <input
                aria-label="新路径仓库"
                placeholder="组织/仓库"
                value={newPathRepository}
                onChange={(event) => setNewPathRepository(event.target.value)}
                className="rounded border border-slate-300 px-2 py-1 text-xs"
              />
              <input
                aria-label="新路径分支"
                placeholder="main"
                value={newPathBranch}
                onChange={(event) => setNewPathBranch(event.target.value)}
                className="rounded border border-slate-300 px-2 py-1 text-xs"
              />
              <input
                aria-label="新路径规则"
                placeholder="产品/语言目录"
                value={newPathPattern}
                onChange={(event) => setNewPathPattern(event.target.value)}
                className="rounded border border-slate-300 px-2 py-1 text-xs"
              />
              <button
                type="button"
                onClick={addPathMapping}
                disabled={
                  !newPathDepartmentId ||
                  !newPathRepository.trim() ||
                  !newPathBranch.trim() ||
                  !newPathPattern.trim()
                }
                className="rounded border border-blue-200 px-3 py-1 text-xs text-blue-700"
              >
                新增映射
              </button>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            未映射仓库和路径会默认拒绝；当前页面仅展示 Mock 策略，未调用 GitLab。
          </p>
        </Card>
        <div className="flex justify-end">{saveButton}</div>
        {saveMessage && (
          <p role="status" className="text-xs text-emerald-700">
            {saveMessage}
          </p>
        )}
      </div>
    );
  }

  if (tab === "rules") {
    return (
      <div className="space-y-4">
        <PanelHeader title="产品规则与三维筛选" description="0 至 7 号规则按产品和分支独立配置。">
          {productSelect}
        </PanelHeader>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
          <Card title="规则清单">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <label className="text-xs text-slate-600" htmlFor="rule-mode">
                名单模式
              </label>
              <select
                id="rule-mode"
                aria-label="当前产品名单模式"
                value={productRuleMode}
                onChange={(event) => {
                  const parsed = RuleModeSchema.safeParse(event.target.value);
                  if (!parsed.success) return;
                  const mode = parsed.data;
                  update((current) => ({
                    ...current,
                    rules: current.rules.map((rule) =>
                      rule.productId === selectedProductId ? { ...rule, mode } : rule
                    ),
                  }));
                }}
                className="rounded border border-slate-300 px-2 py-1 text-xs"
              >
                <option value="whitelist">白名单</option>
                <option value="blacklist">黑名单</option>
              </select>
              <label className="ml-auto flex items-center gap-2 text-[11px] text-amber-800">
                <input
                  type="checkbox"
                  checked={data.simulateMirrorFailure}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      simulateMirrorFailure: event.target.checked,
                    }))
                  }
                />
                模拟 Git 镜像失败
              </label>
            </div>
            <div className="space-y-2">
              {selectedRules.map((rule) => (
                <div key={rule.id} className="space-y-3 rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
                      {rule.number}
                    </span>
                    <input
                      aria-label={`规则 ${rule.number} 名称`}
                      value={rule.name}
                      onChange={(event) => updateRule(rule.id, { name: event.target.value })}
                      className="min-w-40 flex-1 border-0 p-0 text-xs font-medium focus:outline-none"
                    />
                    <span className="text-[10px] text-slate-500">
                      {rule.branch} · 产品级{productRuleMode === "whitelist" ? "白名单" : "黑名单"}
                    </span>
                    <label className="flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={(event) => updateRule(rule.id, { enabled: event.target.checked })}
                      />
                      启用
                    </label>
                  </div>
                  <div className="grid gap-2 md:grid-cols-3">
                    {(["spaces", "contentLevels", "languages"] as const).map((field) => (
                      <fieldset key={field} className="rounded-lg bg-slate-50 p-2">
                        <legend className="px-1 text-[10px] font-medium text-slate-600">
                          {dimensionLabels[field]}
                        </legend>
                        <div className="flex flex-wrap gap-x-2 gap-y-1">
                          {dimensionOptions[field].map((value) => (
                            <label key={value} className="flex items-center gap-1 text-[10px]">
                              <input
                                type="checkbox"
                                aria-label={`规则 ${rule.number} ${dimensionLabels[field]} ${value}`}
                                checked={rule[field].includes(value)}
                                onChange={(event) =>
                                  toggleRuleDimension(rule, field, value, event.target.checked)
                                }
                              />
                              {value}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-500">
                    三维 AND 命中样本：{getRuleMatches(rule, data.sampleEntries).length} 条
                  </p>
                </div>
              ))}
            </div>
          </Card>
          <Card title="三维 AND 预检">
            <div className="space-y-3 text-xs">
              <label className="block">
                空间
                <select
                  aria-label="空间"
                  value={space}
                  onChange={(event) => setSpace(event.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 p-2"
                >
                  <option value="all">全部</option>
                  {dimensionOptions.spaces.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                内容粒度
                <select
                  aria-label="内容粒度"
                  value={contentLevel}
                  onChange={(event) => setContentLevel(event.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 p-2"
                >
                  <option value="all">全部</option>
                  {dimensionOptions.contentLevels.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                语种
                <select
                  aria-label="语种"
                  value={language}
                  onChange={(event) => setLanguage(event.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 p-2"
                >
                  <option value="all">全部</option>
                  {dimensionOptions.languages.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
            </div>
            <div
              className={`mt-4 rounded-lg p-3 text-xs ${previewReady && matchingSamples.length === 0 ? "bg-amber-50 text-amber-800" : "bg-blue-50 text-blue-800"}`}
            >
              {previewReady
                ? `命中 ${matchingSamples.length} 条 / 三维 AND`
                : "等待 300ms 防抖预检…"}
            </div>
            <button
              type="button"
              className="mt-3 text-xs font-medium text-blue-700"
              onClick={() => setSampleLimit((value) => (value === 0 ? 50 : 0))}
            >
              {sampleLimit ? "收起命中样本" : "查看最多 50 条样本"}
            </button>
            {sampleLimit > 0 && (
              <div className="mt-2 max-h-40 space-y-1 overflow-auto">
                {matchingSamples.slice(0, 50).map((entry) => (
                  <div key={entry.id} className="rounded bg-slate-50 px-2 py-1 text-[10px]">
                    {entry.term} · {entry.space}/{entry.contentLevel}/{entry.language}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
        <Card title="导入规则 JSON · 先看差异，输入 CONFIRM 后应用">
          <textarea
            aria-label="导入规则 JSON"
            value={importText}
            onChange={(event) => {
              setImportText(event.target.value);
              setImportedRules(null);
              setImportDiffOpen(false);
            }}
            placeholder="粘贴规则数组 JSON"
            className="min-h-24 w-full rounded-lg border border-slate-300 p-3 font-mono text-xs"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleImportPreview()}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              预览导入差异
            </button>
            {importDiffOpen && importDiff && (
              <>
                <span className="text-xs text-amber-700">
                  新增 {importDiff.added.length} 条，修改 {importDiff.changed.length} 条， 未变化{" "}
                  {importDiff.unchanged.length} 条。
                </span>
                <input
                  aria-label="导入确认"
                  value={confirmText}
                  onChange={(event) => setConfirmText(event.target.value)}
                  placeholder="输入 CONFIRM"
                  className="rounded border border-slate-300 px-2 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={confirmText !== "CONFIRM"}
                  onClick={handleApplyImport}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs text-white disabled:opacity-50"
                >
                  确认应用
                </button>
              </>
            )}
          </div>
          {importDiff && importDiffOpen && (
            <ul className="mt-2 max-h-32 space-y-1 overflow-auto rounded bg-slate-50 p-2 text-[10px] text-slate-600">
              {[
                ...importDiff.added.map((rule) => ["新增", rule] as const),
                ...importDiff.changed.map((rule) => ["修改", rule] as const),
              ].map(([action, rule]) => (
                <li key={rule.id}>
                  {action} · 规则 {rule.number} · {rule.name} · ID {rule.id}
                </li>
              ))}
              {importDiff.added.length + importDiff.changed.length === 0 && (
                <li>导入内容与现有规则一致。</li>
              )}
            </ul>
          )}
          {saveMessage && (
            <p role="status" className="mt-2 text-xs text-slate-600">
              {saveMessage}
            </p>
          )}
        </Card>
        <div className="flex justify-end">{saveButton}</div>
      </div>
    );
  }

  if (tab === "templates") {
    return (
      <div className="space-y-4">
        <PanelHeader title="规则模板" description="复制模板后选择一个或多个目标产品。">
          {productSelect}
        </PanelHeader>
        <div className="grid gap-3 lg:grid-cols-2">
          {data.templates.map((template) => (
            <Card key={template.id} title={template.name}>
              <div className="mb-3 space-y-2">
                <input
                  aria-label={`模板名称 ${template.id}`}
                  value={template.name}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      templates: current.templates.map((item) =>
                        item.id === template.id ? { ...item, name: event.target.value } : item
                      ),
                    }))
                  }
                  className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                />
                <input
                  aria-label={`模板说明 ${template.id}`}
                  value={template.description}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      templates: current.templates.map((item) =>
                        item.id === template.id
                          ? { ...item, description: event.target.value }
                          : item
                      ),
                    }))
                  }
                  className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                />
              </div>
              <p className="text-xs text-slate-500">{template.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {template.ruleNumbers.map((number) => (
                  <span
                    key={number}
                    className="rounded bg-blue-50 px-2 py-1 text-[10px] text-blue-700"
                  >
                    规则 {number}
                  </span>
                ))}
              </div>
              <div className="mt-3 text-[10px] text-slate-500">
                目标：
                {template.targetProductIds
                  .map((id) => data.products.find((product) => product.id === id)?.name)
                  .join("、")}
              </div>
              <fieldset className="mt-3 rounded-lg bg-slate-50 p-2">
                <legend className="px-1 text-[10px] font-medium text-slate-600">包含规则</legend>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {TEMPLATE_RULE_NUMBERS.map((number) => (
                    <label
                      key={`rule-template-${number}`}
                      className="flex items-center gap-1 text-[10px]"
                    >
                      <input
                        type="checkbox"
                        aria-label={`模板 ${template.id} 规则 ${number}`}
                        checked={template.ruleNumbers.includes(number)}
                        onChange={(event) =>
                          update((current) => ({
                            ...current,
                            templates: current.templates.map((item) =>
                              item.id === template.id
                                ? {
                                    ...item,
                                    ruleNumbers: event.target.checked
                                      ? [...new Set([...item.ruleNumbers, number])].sort(
                                          (a, b) => a - b
                                        )
                                      : item.ruleNumbers.filter((value) => value !== number),
                                  }
                                : item
                            ),
                          }))
                        }
                      />
                      {number}
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="mt-2 rounded-lg bg-slate-50 p-2">
                <legend className="px-1 text-[10px] font-medium text-slate-600">下发产品</legend>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {data.products.map((product) => (
                    <label key={product.id} className="flex items-center gap-1 text-[10px]">
                      <input
                        type="checkbox"
                        aria-label={`模板 ${template.id} 下发 ${product.name}`}
                        checked={template.targetProductIds.includes(product.id)}
                        onChange={(event) =>
                          update((current) => ({
                            ...current,
                            templates: current.templates.map((item) =>
                              item.id === template.id
                                ? {
                                    ...item,
                                    targetProductIds: event.target.checked
                                      ? [...new Set([...item.targetProductIds, product.id])]
                                      : item.targetProductIds.filter((id) => id !== product.id),
                                  }
                                : item
                            ),
                          }))
                        }
                      />
                      {product.name}
                      {product.status === "archived" ? "（已归档）" : ""}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => handleTemplateDispatch(template)}
                  className="rounded border border-blue-200 px-2.5 py-1 text-xs text-blue-700"
                >
                  下发到所选产品
                </button>
                <button
                  type="button"
                  onClick={() =>
                    update((current) => ({
                      ...current,
                      templates: [
                        ...current.templates,
                        {
                          ...template,
                          id: `copy-${crypto.randomUUID()}`,
                          name: `${template.name} 副本`,
                          targetProductIds: [selectedProductId],
                        },
                      ],
                    }))
                  }
                  className="rounded border px-2.5 py-1 text-xs"
                >
                  复制到当前产品
                </button>
                <button
                  type="button"
                  onClick={() =>
                    update((current) => ({
                      ...current,
                      templates: current.templates.filter((item) => item.id !== template.id),
                    }))
                  }
                  className="rounded border border-red-200 px-2.5 py-1 text-xs text-red-700"
                >
                  删除
                </button>
              </div>
            </Card>
          ))}
        </div>
        <Card title="新建模板">
          <div className="flex flex-wrap gap-2">
            <input
              aria-label="模板名称"
              value={templateName}
              onChange={(event) => setTemplateName(event.target.value)}
              placeholder="例如：客服提示检查"
              className="min-w-60 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={handleTemplateSave}
              disabled={!templateName.trim()}
              className="rounded-lg bg-blue-600 px-3 py-2 text-xs text-white disabled:opacity-50"
            >
              新建模板
            </button>
          </div>
          <fieldset className="mt-3 rounded-lg bg-slate-50 p-2">
            <legend className="px-1 text-[10px] font-medium text-slate-600">下发至产品</legend>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {data.products.map((product) => (
                <label key={product.id} className="flex items-center gap-1 text-[10px]">
                  <input
                    type="checkbox"
                    aria-label={`新模板下发 ${product.name}`}
                    checked={newTemplateTargetProductIds.includes(product.id)}
                    onChange={(event) =>
                      setNewTemplateTargetProductIds((current) =>
                        event.target.checked
                          ? [...new Set([...current, product.id])]
                          : current.filter((id) => id !== product.id)
                      )
                    }
                  />
                  {product.name}
                  {product.status === "archived" ? "（已归档）" : ""}
                </label>
              ))}
            </div>
          </fieldset>
        </Card>
        <div className="flex justify-end">{saveButton}</div>
        {saveMessage && (
          <p role="status" className="text-xs text-emerald-700">
            {saveMessage}
          </p>
        )}
      </div>
    );
  }

  if (tab === "automation") {
    return (
      <div className="space-y-4">
        <PanelHeader
          title="夜间自动化双通道"
          description="术语检查只更新派生状态；自动同步按活跃产品运行，冲突时挂起。"
        >
          {productSelect}
        </PanelHeader>
        {selectedProduct?.status === "archived" && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
          >
            <AlertTriangle className="h-4 w-4" />
            已归档产品不参与夜间任务，配置不可启用。
          </div>
        )}
        {selectedAutomation ? (
          <div className="grid gap-4 xl:grid-cols-2">
            <div className="xl:col-span-2">
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <input
                  type="checkbox"
                  aria-label="启用夜间自动化"
                  checked={selectedAutomation.enabled}
                  disabled={selectedProduct?.status === "archived"}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      automation: current.automation.map((item) =>
                        item.productId === selectedProductId
                          ? { ...item, enabled: event.target.checked }
                          : item
                      ),
                    }))
                  }
                />
                启用此产品夜间任务
              </label>
            </div>
            <Card title="通道一 · 术语检查和索引">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={selectedAutomation.glossaryCheck.enabled}
                  disabled={selectedProduct?.status === "archived"}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      automation: current.automation.map((item) =>
                        item.productId === selectedProductId
                          ? {
                              ...item,
                              glossaryCheck: {
                                ...item.glossaryCheck,
                                enabled: event.target.checked,
                              },
                            }
                          : item
                      ),
                    }))
                  }
                />
                按计划运行
              </label>
              <label className="mt-3 block text-xs">
                运行时间
                <input
                  aria-label="术语检查运行时间"
                  type="time"
                  value={selectedAutomation.glossaryCheck.runAt}
                  disabled={selectedProduct?.status === "archived"}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      automation: current.automation.map((item) =>
                        item.productId === selectedProductId
                          ? {
                              ...item,
                              glossaryCheck: { ...item.glossaryCheck, runAt: event.target.value },
                            }
                          : item
                      ),
                    }))
                  }
                  className="ml-2 rounded border border-slate-300 p-1"
                />
              </label>
              <label className="mt-3 flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={selectedAutomation.glossaryCheck.refreshIndex}
                  disabled={selectedProduct?.status === "archived"}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      automation: current.automation.map((item) =>
                        item.productId === selectedProductId
                          ? {
                              ...item,
                              glossaryCheck: {
                                ...item.glossaryCheck,
                                refreshIndex: event.target.checked,
                              },
                            }
                          : item
                      ),
                    }))
                  }
                />
                刷新派生索引
              </label>
              <p className="mt-3 rounded bg-slate-50 p-2 text-[11px] text-slate-600">
                只写检查结果和索引状态，不改译文、不执行 Git 提交。
              </p>
            </Card>
            <Card title="通道二 · 同步和兜底提交">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={selectedAutomation.sync.enabled}
                  disabled={selectedProduct?.status === "archived"}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      automation: current.automation.map((item) =>
                        item.productId === selectedProductId
                          ? { ...item, sync: { ...item.sync, enabled: event.target.checked } }
                          : item
                      ),
                    }))
                  }
                />
                启用自动同步
              </label>
              <label className="mt-3 block text-xs">
                策略
                <select
                  aria-label="同步策略"
                  value={selectedAutomation.sync.strategy}
                  disabled={selectedProduct?.status === "archived"}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      automation: current.automation.map((item) =>
                        item.productId === selectedProductId
                          ? {
                              ...item,
                              sync: {
                                ...item.sync,
                                strategy: event.target.value === "B" ? "B" : "A",
                              },
                            }
                          : item
                      ),
                    }))
                  }
                  className="ml-2 rounded border p-1"
                >
                  <option value="A">策略 A</option>
                  <option value="B">策略 B</option>
                </select>
              </label>
              <label className="mt-3 flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={selectedAutomation.sync.runCi}
                  disabled={selectedProduct?.status === "archived"}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      automation: current.automation.map((item) =>
                        item.productId === selectedProductId
                          ? { ...item, sync: { ...item.sync, runCi: event.target.checked } }
                          : item
                      ),
                    }))
                  }
                />
                运行 CI 检查
              </label>
              <div className="mt-3 flex items-center gap-2 text-xs">
                每片{" "}
                <input
                  type="number"
                  min="1"
                  value={selectedAutomation.sync.chunkSize}
                  disabled={selectedProduct?.status === "archived"}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      automation: current.automation.map((item) =>
                        item.productId === selectedProductId
                          ? {
                              ...item,
                              sync: { ...item.sync, chunkSize: Number(event.target.value) || 1 },
                            }
                          : item
                      ),
                    }))
                  }
                  className="w-20 rounded border p-1"
                />{" "}
                条；前台繁忙时在检查点让位
              </div>
              <label className="mt-3 flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={selectedAutomation.sync.yieldAtCheckpoint}
                  disabled={selectedProduct?.status === "archived"}
                  onChange={(event) =>
                    update((current) => ({
                      ...current,
                      automation: current.automation.map((item) =>
                        item.productId === selectedProductId
                          ? {
                              ...item,
                              sync: { ...item.sync, yieldAtCheckpoint: event.target.checked },
                            }
                          : item
                      ),
                    }))
                  }
                />
                保存游标并让位续跑
              </label>
              <button
                type="button"
                className="mt-4 rounded-lg border border-amber-300 px-3 py-1.5 text-xs text-amber-800"
                onClick={() => {
                  setConflictPausedProductId(selectedProductId);
                  setSaveMessage("演示任务已挂起：检测到同步冲突，进度已保留。");
                }}
              >
                模拟冲突挂起
              </button>
              {conflictPausedProductId === selectedProductId && (
                <div
                  role="status"
                  className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
                >
                  同步任务已挂起 · 当前分片检查点已保存 · 未改译文或执行 Git 提交。
                  <button
                    type="button"
                    className="ml-2 underline"
                    onClick={() => {
                      setConflictPausedProductId(null);
                      setSaveMessage("演示冲突已解除；任务可从已保存的检查点续跑。");
                    }}
                  >
                    解除模拟冲突
                  </button>
                </div>
              )}
              {saveMessage && (
                <p role="status" className="mt-2 text-xs text-amber-800">
                  {saveMessage}
                </p>
              )}
            </Card>
          </div>
        ) : (
          <EmptyState title="找不到产品自动化设置" description="请先选择一个产品。" />
        )}
        <div className="flex justify-end">{saveButton}</div>
      </div>
    );
  }

  const baseState = data.vectorBase.indexState;
  return (
    <div className="space-y-4">
      <PanelHeader
        title="向量基座与业务场景"
        description="固定 scene_key 作为跨模块契约；模型变更会标记旧索引。"
      />
      <Card title="多语种向量基座">
        <div className="grid gap-3 md:grid-cols-3">
          <label className="text-xs">
            Embedding 模型
            <input
              aria-label="向量模型"
              value={data.vectorBase.model}
              onChange={(event) =>
                update((current) => ({
                  ...current,
                  vectorBase: {
                    ...current.vectorBase,
                    model: event.target.value,
                    indexState:
                      event.target.value === data.vectorBase.model
                        ? data.vectorBase.indexState
                        : "STALE",
                  },
                  scenes: current.scenes.map((scene) => ({
                    ...scene,
                    indexState:
                      event.target.value === data.vectorBase.model ? scene.indexState : "STALE",
                  })),
                }))
              }
              className="mt-1 w-full rounded border border-slate-300 px-2 py-2"
            />
          </label>
          <label className="text-xs">
            语义权重
            <input
              type="number"
              min="0"
              max="1"
              step="0.05"
              value={data.vectorBase.semanticWeight}
              onChange={(event) =>
                update((current) => ({
                  ...current,
                  vectorBase: {
                    ...current.vectorBase,
                    semanticWeight: Number(event.target.value),
                    keywordWeight: Math.round((1 - Number(event.target.value)) * 100) / 100,
                  },
                }))
              }
              className="mt-1 w-full rounded border border-slate-300 px-2 py-2"
            />
          </label>
          <label className="text-xs">
            TopK
            <input
              type="number"
              min="1"
              max="100"
              value={data.vectorBase.topK}
              onChange={(event) =>
                update((current) => ({
                  ...current,
                  vectorBase: { ...current.vectorBase, topK: Number(event.target.value) },
                }))
              }
              className="mt-1 w-full rounded border border-slate-300 px-2 py-2"
            />
          </label>
          <label className="text-xs">
            关键词权重
            <input
              aria-label="关键词权重"
              type="number"
              min="0"
              max="1"
              step="0.05"
              value={data.vectorBase.keywordWeight}
              onChange={(event) =>
                update((current) => ({
                  ...current,
                  vectorBase: {
                    ...current.vectorBase,
                    keywordWeight: Number(event.target.value),
                    semanticWeight: Math.round((1 - Number(event.target.value)) * 100) / 100,
                  },
                }))
              }
              className="mt-1 w-full rounded border border-slate-300 px-2 py-2"
            />
          </label>
          <label className="text-xs">
            超时阈值（毫秒）
            <input
              aria-label="向量超时阈值"
              type="number"
              min="1"
              value={data.vectorBase.timeoutMs}
              onChange={(event) =>
                update((current) => ({
                  ...current,
                  vectorBase: {
                    ...current.vectorBase,
                    timeoutMs: Number(event.target.value),
                  },
                }))
              }
              className="mt-1 w-full rounded border border-slate-300 px-2 py-2"
            />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px]">
            索引状态：{baseState}
          </span>
          <button
            type="button"
            onClick={() =>
              update((current) => ({
                ...current,
                vectorBase: { ...current.vectorBase, indexState: "DEGRADED" },
                scenes: current.scenes.map((scene) => ({ ...scene, indexState: "DEGRADED" })),
              }))
            }
            className="rounded border px-2 py-1 text-[10px]"
          >
            模拟向量超时
          </button>
          <span className="text-[10px] text-slate-500">
            超过配置阈值后退回文本编辑距离，标记 DEGRADED。
          </span>
        </div>
      </Card>
      <Card title="场景挂载点">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b text-slate-500">
                <th className="py-2">场景键</th>
                <th>用途</th>
                <th>启用</th>
                <th>权重</th>
                <th>TopK</th>
                <th>阈值</th>
                <th>索引</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {data.scenes.map((scene) => (
                <tr key={scene.key} className="border-b border-slate-100">
                  <td className="py-2.5 font-mono text-[10px]">
                    {scene.key}
                    {BUILT_IN_SCENE_KEYS.some((key) => key === scene.key) && (
                      <span className="ml-1 text-blue-700">内置</span>
                    )}
                  </td>
                  <td>
                    <input
                      aria-label={`场景用途 ${scene.key}`}
                      value={scene.label}
                      onChange={(event) => updateScene(scene.key, { label: event.target.value })}
                      className="min-w-32 rounded border border-slate-300 px-2 py-1"
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`启用场景 ${scene.key}`}
                      checked={scene.enabled}
                      onChange={(event) =>
                        updateScene(scene.key, { enabled: event.target.checked })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      max="1"
                      step="0.05"
                      aria-label={`场景权重 ${scene.key}`}
                      value={scene.semanticWeight}
                      onChange={(event) =>
                        updateScene(scene.key, { semanticWeight: Number(event.target.value) })
                      }
                      className="w-16 rounded border border-slate-300 px-1 py-1"
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      aria-label={`场景 TopK ${scene.key}`}
                      value={scene.topK}
                      onChange={(event) =>
                        updateScene(scene.key, { topK: Number(event.target.value) })
                      }
                      className="w-16 rounded border border-slate-300 px-1 py-1"
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      max="1"
                      step="0.01"
                      aria-label={`场景阈值 ${scene.key}`}
                      value={scene.threshold}
                      onChange={(event) =>
                        updateScene(scene.key, { threshold: Number(event.target.value) })
                      }
                      className="w-16 rounded border border-slate-300 px-1 py-1"
                    />
                  </td>
                  <td>{scene.indexState}</td>
                  <td>
                    {!BUILT_IN_SCENE_KEYS.some((key) => key === scene.key) && (
                      <button
                        type="button"
                        aria-label={`删除场景 ${scene.key}`}
                        onClick={() =>
                          update((current) => ({
                            ...current,
                            scenes: current.scenes.filter((item) => item.key !== scene.key),
                          }))
                        }
                        className="text-red-700"
                      >
                        删除
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {data.scenes.map((scene) => (
            <label key={`${scene.key}-schema`} className="block text-[10px] text-slate-600">
              {scene.key} · 场景输入 Schema JSON
              <textarea
                aria-label={`场景 Schema ${scene.key}`}
                value={scene.schemaJson}
                onChange={(event) => updateScene(scene.key, { schemaJson: event.target.value })}
                className="mt-1 min-h-16 w-full rounded border border-slate-300 p-2 font-mono text-[10px]"
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={() =>
            update((current) => ({
              ...current,
              scenes: current.scenes.map((scene) => ({ ...scene, indexState: "STALE" })),
            }))
          }
          className="mt-3 rounded border px-3 py-1.5 text-xs"
        >
          模拟模型更换并标记索引过期
        </button>
        <div className="mt-4 space-y-2 border-t border-slate-200 pt-4">
          <h4 className="text-xs font-medium text-slate-700">新增业务场景</h4>
          <div className="flex flex-wrap gap-2">
            <input
              aria-label="新场景键"
              value={newSceneKey}
              onChange={(event) => setNewSceneKey(event.target.value)}
              placeholder="module.feature"
              className="min-w-48 rounded border border-slate-300 px-2 py-1.5 font-mono text-xs"
            />
            <input
              aria-label="新场景名称"
              value={newSceneLabel}
              onChange={(event) => setNewSceneLabel(event.target.value)}
              placeholder="场景名称"
              className="min-w-40 rounded border border-slate-300 px-2 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={addVectorScene}
              disabled={!newSceneKey.trim() || !newSceneLabel.trim()}
              className="rounded border border-blue-200 px-3 py-1.5 text-xs text-blue-700 disabled:opacity-50"
            >
              添加场景
            </button>
          </div>
        </div>
      </Card>
      <div className="flex justify-end">{saveButton}</div>
    </div>
  );
}

export function ConfigPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<ConfigTabId>(
    normalizeConfigTab("permissions", DEV_BUILD)
  );
  const [draft, setDraft] = useState<ConfigCenterData | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saveResult, setSaveResult] = useState("");
  const [validationMessage, setValidationMessage] = useState("");
  const [rulePreviewCanSave, setRulePreviewCanSave] = useState(true);
  const setSubLabel = useBreadcrumbStore((state) => state.setSubLabel);
  const visibleTabs = getVisibleConfigTabs(DEV_BUILD);

  useEffect(() => {
    const normalized = normalizeConfigTab(activeTab, DEV_BUILD);
    if (normalized !== activeTab) setActiveTab(normalized);
  }, [activeTab]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["config", "center"],
    queryFn: () => getConfigPort().getSettings(),
  });

  useEffect(() => {
    if (data && !draft) setDraft(structuredClone(data));
  }, [data, draft]);

  const activeInfo = visibleTabs.find((tab) => tab.id === activeTab) ?? visibleTabs[0];
  useEffect(() => {
    setSubLabel(activeInfo?.label ?? null);
  }, [activeInfo?.label, setSubLabel]);
  useEffect(() => () => setSubLabel(null), [setSubLabel]);

  const saveMutation = useMutation({
    mutationFn: (next: ConfigCenterData) => getConfigPort().saveSettings(next),
    onSuccess: async (result) => {
      setSaveResult(result.message);
      setDirty(false);
      await queryClient.invalidateQueries({ queryKey: ["config", "center"] });
    },
  });

  const retryMutation = useMutation({
    mutationFn: () => getConfigPort().retryMirror(),
    onSuccess: async (result) => {
      setSaveResult(result.message);
      await queryClient.invalidateQueries({ queryKey: ["config", "center"] });
    },
  });

  function updateDraft(updater: (current: ConfigCenterData) => ConfigCenterData) {
    setDraft((current) => (current ? updater(current) : current));
    setDirty(true);
    setSaveResult("");
    setValidationMessage("");
  }

  function handleSave() {
    if (!draft) return;
    const result = getConfigPort().validateSettings(draft);
    if (!result.success) {
      setValidationMessage(result.error.issues[0]?.message ?? "配置校验失败。");
      return;
    }
    saveMutation.mutate(result.data);
  }

  function handleDiscardAndSwitch(tab: ConfigTabId) {
    if (dirty && !window.confirm("当前有未保存修改，要放弃草稿并切换吗？")) return;
    if (dirty && data) setDraft(structuredClone(data));
    setDirty(false);
    setSaveResult("");
    setActiveTab(normalizeConfigTab(tab, DEV_BUILD));
  }

  if (isError) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-200 bg-red-50 p-6 text-xs text-red-700"
      >
        配置 Mock 数据无法读取，请重试页面。
      </div>
    );
  }

  if (isLoading || !draft) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
        正在加载配置中心…
      </div>
    );
  }

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
      <header className="shrink-0 space-y-4 border-b border-slate-200 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">配置管理</h1>
            <p className="mt-1 text-xs text-slate-500">
              配置保存在浏览器本地 Mock 中；没有执行真实后端、Git 或 CI 写入。
            </p>
          </div>
          <div className="flex items-center gap-2">
            {dirty && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] text-amber-800">
                <Clock3 className="h-3 w-3" />
                未保存草稿
              </span>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={
                !dirty || saveMutation.isPending || (activeTab === "rules" && !rulePreviewCanSave)
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saveMutation.isPending ? "保存中…" : "保存全部配置"}
            </button>
            <button
              type="button"
              onClick={() => {
                if (dirty && !window.confirm("放弃全部未保存更改并恢复默认值？")) return;
                const defaults = getConfigPort().getDefaultSettings();
                setDraft(defaults);
                setDirty(true);
                setSaveResult("已载入默认 Mock；点击保存后写入本地配置 Store。");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              恢复默认草稿
            </button>
          </div>
        </div>
        <div
          role="tablist"
          aria-label="配置管理业务功能"
          className="flex gap-2 overflow-x-auto pb-1"
        >
          {visibleTabs.map((tab) => (
            <TabButton
              key={tab.id}
              active={tab.id === activeTab}
              count={tab.count}
              label={tab.label}
              onClick={() => handleDiscardAndSwitch(tab.id)}
            />
          ))}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto p-4">
        {activeTab === "environment" && DEV_BUILD ? (
          <EnvironmentConfigPanel />
        ) : activeInfo && draft ? (
          <ConfigWorkbench
            key={activeTab}
            tab={activeInfo.id as Exclude<ConfigTabId, "environment">}
            data={draft}
            update={updateDraft}
            dirty={dirty}
            onSave={handleSave}
            onRulePreviewChange={setRulePreviewCanSave}
          />
        ) : null}
        {validationMessage && (
          <p role="alert" className="mt-3 text-xs text-rose-700">
            {validationMessage}
          </p>
        )}
        {saveResult && (
          <p
            role="status"
            className={`mt-3 flex items-center gap-2 text-xs ${saveResult.includes("失败") ? "text-amber-800" : "text-emerald-700"}`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {saveResult}
            {saveResult.includes("失败") && (
              <button
                type="button"
                onClick={() => retryMutation.mutate()}
                className="rounded border border-amber-300 px-2 py-1"
              >
                重试镜像
              </button>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
