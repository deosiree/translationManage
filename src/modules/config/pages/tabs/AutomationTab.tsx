import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AutomationTask, Cadence } from "@/shared/contracts/configCenter";
import { AutomationScripts } from "@/shared/contracts/configCenter";
import { listProductNodes } from "@/shared/product-tree";
import {
  Badge,
  Button,
  cardClass,
  Field,
  IconButton,
  inputClass,
  PageHeader,
  SectionHeader,
  SubpageHeader,
  Toggle,
  textareaClass,
} from "../../components/ConfigUi";
import { SchedulePicker } from "../../components/SchedulePicker";
import { SearchableMultiSelect } from "../../components/SearchableMultiSelect";
import { SelectMenu } from "../../components/SelectMenu";
import { makeNewTaskDraft, validateAutomationTask, weekdayLabel } from "../../domain/configLogic";
import type { EditorGuard, TabCtx } from "./context";

function repeatLabel(task: AutomationTask): string {
  if (task.cadence === "daily") return "每天";
  if (task.cadence === "weekday") return "工作日";
  if (task.cadence === "weekly") return `每${weekdayLabel(task.weekday ?? 1)}`;
  if (task.cadence === "monthly") return `每月 ${task.monthDay ?? 1} 日`;
  return task.customSchedule?.trim() || "自定义";
}

export function AutomationTab({ ctx }: { ctx: TabCtx }) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const subId = ctx.subpage?.id;
  if (subId?.startsWith("task:")) {
    const taskId = subId.slice(5);
    const isNew = taskId === "new";
    const task = isNew ? undefined : ctx.data.tasks.find((item) => item.id === taskId);
    if (isNew || task) {
      return (
        <TaskEditPage
          key={`${taskId}:${isNew ? "edit" : ctx.subpage?.mode}`}
          ctx={ctx}
          task={task}
        />
      );
    }
  }
  const createTask = () => {
    ctx.openSubpage("task:new", "edit");
  };
  const deleteTask = (id: string) => {
    ctx.setData({ ...ctx.data, tasks: ctx.data.tasks.filter((t) => t.id !== id) });
    setSelectedIds((prev) => prev.filter((s) => s !== id));
    setConfirmDelete(null);
    ctx.notify("已删除任务");
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        eyebrow="运行 · 定时任务"
        title="自动化"
        actions={
          <>
            <Button variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={createTask}>
              新建
            </Button>
            <Button
              variant="danger"
              icon={<Trash2 className="h-3.5 w-3.5" />}
              disabled={selectedIds.length === 0}
              onClick={() => setConfirmDelete(selectedIds[0])}
            >
              删除
            </Button>
          </>
        }
      />
      {confirmDelete && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
          <span>确认删除任务「{ctx.data.tasks.find((t) => t.id === confirmDelete)?.name}」？</span>
          <div className="flex items-center gap-2">
            <Button variant="dangerSolid" size="sm" onClick={() => deleteTask(confirmDelete)}>
              确认删除
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(null)}>
              取消
            </Button>
          </div>
        </div>
      )}
      <div className={`${cardClass} flex min-h-0 flex-1 flex-col overflow-hidden`}>
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50/95 text-slate-500 backdrop-blur">
              <tr>
                <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                  名称
                </th>
                <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                  启用
                </th>
                <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                  重复
                </th>
                <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                  时间
                </th>
                <th className="px-4 py-2.5 text-right text-[10px] font-semibold uppercase tracking-[0.08em]">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {ctx.data.tasks.map((task) => {
                return (
                  <tr
                    key={task.id}
                    className="border-b border-slate-100/80 align-middle transition-colors last:border-b-0 hover:bg-slate-50/70"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          aria-label={`选择 ${task.name}`}
                          checked={selectedIds.includes(task.id)}
                          onChange={(event) =>
                            setSelectedIds((prev) =>
                              event.target.checked
                                ? Array.from(new Set([...prev, task.id]))
                                : prev.filter((id) => id !== task.id)
                            )
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900 cursor-pointer"
                        />
                        <span className="font-medium text-slate-900">{task.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {task.enabled ? (
                        <Badge tone="green">启用</Badge>
                      ) : (
                        <Badge tone="slate">停用</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{repeatLabel(task)}</td>
                    <td className="px-4 py-3 font-mono text-slate-700" title={task.timezone}>
                      {task.time}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-0.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => ctx.openSubpage(`task:${task.id}`, "view")}
                        >
                          浏览
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => ctx.openSubpage(`task:${task.id}`, "edit")}
                        >
                          编辑
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {ctx.data.tasks.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-xs text-slate-400">
                    暂无自动化任务
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function TaskEditPage({ ctx, task }: { ctx: TabCtx; task: AutomationTask | undefined }) {
  const isNew = !task;
  const mode = isNew ? "edit" : (ctx.subpage?.mode ?? "view");
  const readOnly = mode === "view";
  const [draft, setDraft] = useState<AutomationTask>(() =>
    task ? structuredClone(task) : makeNewTaskDraft()
  );
  const [error, setError] = useState<string | null>(null);
  const [paramRowIds, setParamRowIds] = useState<string[]>(() =>
    (task ? task.params : []).map((_, index) => `param-init-${index}`)
  );
  const paramIdCounterRef = useRef(0);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const initialRef = useRef(draft);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const handlersRef = useRef<EditorGuard>({
    isDirty: () => false,
    save: () => false,
    discard: () => undefined,
  });

  const script = AutomationScripts.find((item) => item.id === draft.scriptId);
  const products = useMemo(() => listProductNodes(), []);
  const archivedIds = ctx.data.archivedProductIds;

  const persistDraft = (): boolean => {
    const current = draftRef.current;
    const check = validateAutomationTask(current, archivedIds);
    if (!check.ok) {
      setError(check.errors.join("；"));
      return false;
    }
    const normalized = script?.needsProduct ? current : { ...current, productIds: [] };
    if (task) {
      ctxRef.current.setData({
        ...ctxRef.current.data,
        tasks: ctxRef.current.data.tasks.map((item) => (item.id === task.id ? normalized : item)),
      });
      ctxRef.current.notify("已保存任务");
    } else {
      ctxRef.current.setData({
        ...ctxRef.current.data,
        tasks: [...ctxRef.current.data.tasks, { ...normalized, id: `task-${Date.now()}` }],
      });
      ctxRef.current.notify("已创建任务");
    }
    draftRef.current = normalized;
    initialRef.current = structuredClone(normalized);
    setDraft(normalized);
    setError(null);
    return true;
  };
  handlersRef.current = {
    isDirty: () => JSON.stringify(draftRef.current) !== JSON.stringify(initialRef.current),
    save: () => (readOnly ? false : persistDraft()),
    discard: () => {
      setDraft(initialRef.current);
      setParamRowIds(initialRef.current.params.map((_, index) => `param-init-${index}`));
      setError(null);
    },
  };

  useEffect(() => {
    if (readOnly) return;
    ctxRef.current.registerEditor({
      isDirty: () => handlersRef.current.isDirty(),
      save: () => handlersRef.current.save(),
      discard: () => handlersRef.current.discard(),
    });
    return () => {
      ctxRef.current.registerEditor(null);
    };
  }, [readOnly]);

  const handleSave = () => {
    if (mode !== "edit") return;
    if (!handlersRef.current.save()) return;
    ctx.closeSubpage();
  };

  const scheduleValue = {
    cadence: draft.cadence,
    weekday: draft.weekday ?? 1,
    monthDay: draft.monthDay ?? 1,
    customSchedule: draft.customSchedule ?? "",
    time: draft.time,
    timezone: draft.timezone,
  };
  const scriptOptions = AutomationScripts.map((item) => ({
    value: item.id,
    label: item.label,
    description:
      item.channel === "glossary-check"
        ? "通道一：仅写术语检查与索引派生状态，不改译文、不提交"
        : "通道二：仅活跃产品；冲突挂起；前台在安全点让位",
  }));
  const productOptions = products.map((product) => {
    const archived = archivedIds.includes(product.id);
    return {
      value: product.id,
      label: product.name,
      description: product.path,
      badge: archived ? "归档" : undefined,
      disabled: script?.channel === "sync" && archived,
    };
  });
  const paramRows = paramRowIds.flatMap((rowId, index) => {
    const param = draft.params[index];
    return param ? [{ rowId, param, index }] : [];
  });

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pr-1">
      <SubpageHeader
        title={isNew ? "自动化任务 · 新建任务" : `自动化任务 · ${task.name}`}
        mode={mode}
        onBack={ctx.closeSubpage}
        onEdit={
          mode === "view" && task ? () => ctx.openSubpage(`task:${task.id}`, "edit") : undefined
        }
        onSave={mode === "edit" ? handleSave : undefined}
        saveLabel={isNew ? "创建任务" : "保存"}
      />

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <section className={`${cardClass} p-4`}>
            <SectionHeader title="基本信息" />
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              <Field label="任务名称" required>
                <input
                  aria-label="任务名称"
                  disabled={readOnly}
                  value={draft.name}
                  onChange={(event) => {
                    setError(null);
                    setDraft({ ...draft, name: event.target.value });
                  }}
                  placeholder="例如：夜间术语检查"
                  className={inputClass}
                />
              </Field>
              <Field label="启用状态">
                <div className="flex h-8 items-center gap-2">
                  <Toggle
                    label="启用"
                    checked={draft.enabled}
                    disabled={readOnly}
                    onChange={(next) => setDraft({ ...draft, enabled: next })}
                  />
                  <span className="text-xs text-slate-600">
                    {draft.enabled ? "已启用，按计划执行" : "已停用，不会触发"}
                  </span>
                </div>
              </Field>
              <Field label="任务说明" className="md:col-span-2">
                <textarea
                  aria-label="任务说明"
                  disabled={readOnly}
                  rows={2}
                  value={draft.description}
                  onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                  placeholder="描述任务用途与注意事项"
                  className={textareaClass}
                />
              </Field>
              <Field label="执行脚本" required className="md:col-span-2">
                <SelectMenu
                  ariaLabel="任务脚本"
                  value={draft.scriptId}
                  options={scriptOptions}
                  disabled={readOnly}
                  onChange={(nextScriptId) => {
                    const nextScript = AutomationScripts.find((s) => s.id === nextScriptId);
                    setError(null);
                    setDraft({
                      ...draft,
                      scriptId: nextScriptId,
                      productIds: nextScript?.needsProduct ? draft.productIds : [],
                    });
                  }}
                  className="max-w-md"
                  menuClassName="w-[420px]"
                />
              </Field>
            </div>
          </section>

          <section className={`${cardClass} p-4`}>
            <SectionHeader title="执行范围" />
            <div className="mt-3">
              {script?.needsProduct ? (
                <SearchableMultiSelect
                  ariaLabel="目标产品"
                  options={productOptions}
                  value={draft.productIds}
                  onChange={(next) => {
                    setError(null);
                    setDraft({ ...draft, productIds: next });
                  }}
                  disabled={readOnly}
                  placeholder="搜索或选择产品"
                  emptyText="没有匹配的产品"
                />
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-5 text-center text-[11px] text-slate-400">
                  当前脚本不需要产品范围
                </div>
              )}
            </div>
          </section>

          <section className={`${cardClass} p-4`}>
            <SectionHeader title="KV 参数" />
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
              {draft.params.length === 0 ? (
                <div className="px-3 py-5 text-center text-[11px] text-slate-400">
                  {readOnly ? "暂无参数" : "暂无参数，点击下方「添加参数」新增一行。"}
                </div>
              ) : readOnly ? (
                <div className="divide-y divide-slate-100">
                  {paramRows.map(({ rowId, param }) => (
                    <div
                      key={rowId}
                      className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 px-3 py-2 text-xs"
                    >
                      <span className="truncate font-mono text-slate-700">{param.key}</span>
                      <span className="truncate font-mono text-slate-500">{param.value}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {paramRows.map(({ rowId, param, index }) => (
                    <div
                      key={rowId}
                      className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 px-2 py-1.5"
                    >
                      <input
                        aria-label={`参数 key ${index}`}
                        value={param.key}
                        placeholder="key"
                        onChange={(event) => {
                          setError(null);
                          setDraft({
                            ...draft,
                            params: draft.params.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, key: event.target.value } : item
                            ),
                          });
                        }}
                        className={`${inputClass} font-mono`}
                      />
                      <input
                        aria-label={`参数 value ${index}`}
                        value={param.value}
                        placeholder="value"
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            params: draft.params.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, value: event.target.value } : item
                            ),
                          })
                        }
                        className={`${inputClass} font-mono`}
                      />
                      <IconButton
                        label={`删除参数 ${index + 1}`}
                        tone="danger"
                        onClick={() => {
                          setParamRowIds((previous) =>
                            previous.filter((_, itemIndex) => itemIndex !== index)
                          );
                          setDraft((previous) => ({
                            ...previous,
                            params: previous.params.filter((_, itemIndex) => itemIndex !== index),
                          }));
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {mode === "edit" && (
              <div className="mt-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => {
                    const rowId = `param-row-${paramIdCounterRef.current++}`;
                    setParamRowIds((previous) => [...previous, rowId]);
                    setDraft((previous) => ({
                      ...previous,
                      params: [...previous.params, { key: "", value: "" }],
                    }));
                  }}
                >
                  添加参数
                </Button>
              </div>
            )}
          </section>
        </div>

        <div className="space-y-4">
          <section className={`${cardClass} p-4`}>
            <SectionHeader title="调度计划" />
            <div className="mt-3">
              <SchedulePicker
                value={scheduleValue}
                disabled={readOnly}
                onChange={(patch) =>
                  setDraft({
                    ...draft,
                    ...(patch.cadence !== undefined ? { cadence: patch.cadence as Cadence } : {}),
                    ...(patch.weekday !== undefined ? { weekday: patch.weekday } : {}),
                    ...(patch.monthDay !== undefined ? { monthDay: patch.monthDay } : {}),
                    ...(patch.customSchedule !== undefined
                      ? { customSchedule: patch.customSchedule }
                      : {}),
                    ...(patch.time !== undefined ? { time: patch.time } : {}),
                    ...(patch.timezone !== undefined ? { timezone: patch.timezone } : {}),
                  })
                }
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
