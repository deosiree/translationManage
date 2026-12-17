import { Download, FileText, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import type { ProductRule, RuleTemplate } from "@/shared/contracts/configCenter";
import { qualityRuleDefinition } from "@/shared/contracts/configCenter";
import { listDepartments, listProductNodes } from "@/shared/product-tree";
import { Badge, Button, cardClass, inputClass, PageHeader } from "../../components/ConfigUi";
import { RuleEditPanel, RuleListTable } from "../../components/RuleEditor";
import { SelectMenu } from "../../components/SelectMenu";
import {
  applyRuleImportPlan,
  applyTemplateToProductRules,
  buildRuleImportPlan,
  type ImportMode,
  type ImportPlan,
  saveRuleWithProductMode,
} from "../../domain/configLogic";
import type { TabCtx } from "./context";

export function RulesTab({ ctx }: { ctx: TabCtx }) {
  const products = useMemo(() => listProductNodes(), []);
  const departments = useMemo(() => listDepartments(), []);
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const product = products.find((p) => p.id === productId);
  const archived = ctx.data.archivedProductIds.includes(productId);
  const branch = product?.name ?? "";
  const rules = ctx.data.rules.filter((r) => r.productId === productId && r.branch === branch);
  const enabledCount = rules.filter((rule) => rule.enabled).length;
  const blockCount = rules.filter((rule) => rule.enabled && rule.severity === "block").length;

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
          archived={ctx.data.archivedProductIds.includes(rule.productId)}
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

  const applyTemplate = (template: RuleTemplate) => {
    ctx.setData({
      ...ctx.data,
      rules: applyTemplateToProductRules(ctx.data.rules, template, productId, branch),
    });
    ctx.notify(`已应用模板「${template.name}」`);
  };

  const templateOptions = ctx.data.templates.map((template) => ({
    value: template.id,
    label: template.name,
    description: `${template.rules.length} 条规则`,
  }));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader eyebrow="治理 · 质量门禁" title="可信度规则" />
      <div className="flex min-h-0 flex-1 gap-4 overflow-hidden">
        <aside className={`${cardClass} w-60 shrink-0 overflow-y-auto p-3`}>
          <div className="mb-2 flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            <FileText className="h-3 w-3" />
            产品列表
          </div>
          {departments.map((department) => {
            const departmentProducts = products.filter(
              (p) =>
                p.path.includes(`/ ${department.name} /`) || p.path.endsWith(`/ ${department.name}`)
            );
            if (departmentProducts.length === 0) return null;
            return (
              <div key={department.id} className="mb-3">
                <div className="mb-1 px-1 text-[11px] font-semibold text-slate-500">
                  {department.name}
                </div>
                <div className="space-y-0.5">
                  {departmentProducts.map((item) => {
                    const isArchived = ctx.data.archivedProductIds.includes(item.id);
                    const active = productId === item.id;
                    const count = ctx.data.rules.filter(
                      (rule) => rule.productId === item.id && rule.branch === item.name
                    ).length;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setProductId(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-all duration-150 cursor-pointer ${
                          active
                            ? "bg-slate-900 text-white shadow-sm"
                            : isArchived
                              ? "text-slate-400 hover:bg-slate-100"
                              : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <span className="min-w-0 truncate">
                          {item.name}
                          {isArchived ? "（归档）" : ""}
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
            );
          })}
        </aside>
        <div className={`${cardClass} flex min-w-0 flex-1 flex-col overflow-hidden`}>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">{product?.name}</h3>
                <Badge tone="slate">分支 {branch}</Badge>
                {archived && <Badge tone="amber">归档只读</Badge>}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                <span>共 {rules.length} 条规则</span>
                <span>启用 {enabledCount}</span>
                <span>阻断 {blockCount}</span>
                <span>名单类型 {rules[0]?.mode === "blacklist" ? "黑名单" : "白名单"}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SelectMenu
                ariaLabel="选用模板"
                value=""
                placeholder="从模板应用…"
                options={templateOptions}
                onChange={(templateId) => {
                  const template = ctx.data.templates.find((t) => t.id === templateId);
                  if (template) applyTemplate(template);
                }}
                disabled={archived}
                className="w-44"
                menuClassName="w-72"
              />
              <Button
                variant="secondary"
                size="sm"
                icon={<Upload className="h-3.5 w-3.5" />}
                disabled={archived}
                onClick={startImport}
              >
                导入
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={<Download className="h-3.5 w-3.5" />}
                onClick={() => ctx.notify(`已导出 ${product?.name} 规则（Mock）`)}
              >
                导出
              </Button>
            </div>
          </div>

          {showImport && importPlan && (
            <div className="mx-4 mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium text-slate-700">导入模式</span>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                  {(
                    [
                      ["merge", "合并"],
                      ["overwrite", "覆盖"],
                    ] as [ImportMode, string][]
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setImportMode(mode)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        importMode === mode
                          ? "bg-slate-900 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <ul className="max-h-32 space-y-1 overflow-auto rounded-lg border border-slate-200 bg-white p-2">
                {importPlan.rows.length === 0 ? (
                  <li className="text-slate-400">与当前规则一致，无差异项</li>
                ) : (
                  importPlan.rows.map((row) => (
                    <li key={`${row.kind}-${row.id}`} className="flex items-center gap-2">
                      <Badge
                        tone={
                          row.kind === "added" ? "green" : row.kind === "changed" ? "amber" : "red"
                        }
                      >
                        {row.kind === "added" ? "新增" : row.kind === "changed" ? "变更" : "删除"}
                      </Badge>
                      <span className="text-slate-700">{row.label}</span>
                    </li>
                  ))
                )}
              </ul>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  aria-label="导入确认输入"
                  value={confirmText}
                  onChange={(event) => setConfirmText(event.target.value)}
                  placeholder="输入 CONFIRM"
                  className={`${inputClass} max-w-48`}
                />
                <Button variant="primary" size="sm" onClick={applyImport}>
                  应用导入
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setShowImport(false)}>
                  取消
                </Button>
              </div>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-auto">
            <RuleListTable
              rules={rules}
              onView={(row) => ctx.openSubpage(`rule:${row.id}`, "view")}
              onEdit={archived ? undefined : (row) => ctx.openSubpage(`rule:${row.id}`, "edit")}
              emptyText="该产品暂无规则"
            />
          </div>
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
  if (existing.length === 0) {
    return [
      {
        id: `rule-${productId}-import-placeholder`,
        productId,
        branch,
        number: 2,
        name: "占位符一致性",
        description: qualityRuleDefinition(2)?.description ?? "",
        enabled: true,
        severity: "block",
        mode: "whitelist",
        spaces: ["界面", "告警"],
        contentLevels: ["按钮", "提示语"],
        languages: ["en-US"],
        parameters: {},
      },
    ];
  }
  return existing.map((rule, index) => {
    if (index === 0) {
      return { ...rule, description: `${rule.description}（已按最新规范同步）` };
    }
    if (rule.number === 7) {
      return {
        ...rule,
        severity: "block",
        parameters: { ...rule.parameters, maxBytes: 80 },
      };
    }
    return {
      ...rule,
      spaces: [...rule.spaces],
      contentLevels: [...rule.contentLevels],
      languages: [...rule.languages],
      parameters: { ...rule.parameters },
    };
  });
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
  return (
    <RuleEditPanel
      title={`规则 · ${rule.name}`}
      mode={mode}
      rule={rule}
      locked={archived}
      lockMessage={archived ? "归档产品规则只读，不可修改或保存。" : undefined}
      onBack={ctx.closeSubpage}
      onEdit={
        mode === "view" && !archived ? () => ctx.openSubpage(`rule:${rule.id}`, "edit") : undefined
      }
      onSave={(next) => {
        if (archived) return false;
        ctx.setData({
          ...ctx.data,
          rules: saveRuleWithProductMode(ctx.data.rules, {
            ...rule,
            ...next,
            productId: rule.productId,
            branch: rule.branch,
          }),
        });
        ctx.notify("已保存规则");
        return true;
      }}
      registerEditor={ctx.registerEditor}
    />
  );
}
