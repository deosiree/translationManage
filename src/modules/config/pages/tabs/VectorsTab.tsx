import {
  Activity,
  Boxes,
  Copy,
  Database,
  Layers,
  Plus,
  RotateCcw,
  TimerOff,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { VectorBase, VectorIndexState, VectorScene } from "@/shared/contracts/configCenter";
import { listProductNodes } from "@/shared/product-tree";
import {
  Badge,
  Button,
  cardClass,
  Field,
  inputClass,
  PageHeader,
  SectionHeader,
  SubpageHeader,
  Toggle,
} from "../../components/ConfigUi";
import { SelectMenu } from "../../components/SelectMenu";
import {
  applyVectorModelChange,
  applyVectorTimeout,
  canDeleteVectorScene,
  isFixedSceneKey,
  validateVectorWeights,
  vectorGroupScenes,
} from "../../domain/configLogic";
import type { EditorGuard, TabCtx } from "./context";

type VectorView = "base" | "entries" | "glossary" | "review";
type SceneView = "entries" | "glossary" | "review";

const VECTOR_VIEWS: readonly { id: VectorView; label: string; description: string }[] = [
  { id: "base", label: "向量化基座", description: "全局模型、权重与超时" },
  { id: "entries", label: "向量化词条", description: "词条相似推荐场景" },
  { id: "glossary", label: "向量化术语库", description: "术语推荐与聚类质检" },
  { id: "review", label: "向量化翻译审查", description: "首页 CI 护栏消歧" },
];

const INDEX_STATE_TONE: Record<VectorIndexState, "green" | "amber" | "red" | "blue" | "slate"> = {
  READY: "green",
  STALE: "amber",
  DEGRADED: "red",
  INDEXING: "blue",
  UNINDEXED: "slate",
};

function IndexStateBadge({ state }: { state: VectorIndexState }) {
  return (
    <Badge tone={INDEX_STATE_TONE[state]}>
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          state === "READY"
            ? "bg-emerald-500"
            : state === "STALE"
              ? "bg-amber-500"
              : state === "DEGRADED"
                ? "bg-red-500"
                : state === "INDEXING"
                  ? "bg-blue-500"
                  : "bg-slate-400"
        }`}
      />
      {state}
    </Badge>
  );
}

export function VectorsTab({ ctx }: { ctx: TabCtx }) {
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
          view={view as SceneView}
        />
      );
    }
  }
  const grouped = vectorGroupScenes(ctx.data.vectorScenes);
  const scenes = view === "base" ? [] : grouped[view];
  const viewMeta = VECTOR_VIEWS.find((item) => item.id === view);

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
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        eyebrow="运行 · 语义检索"
        title="向量化"
        description="维护全局向量基座与业务场景索引；模型变更会将启用场景标记为 STALE，超时可模拟降级与恢复。"
      />
      <div className={`${cardClass} flex min-h-0 flex-1 flex-col overflow-hidden`}>
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-4"
          role="tablist"
          aria-label="向量化二级标签"
        >
          <div className="flex flex-wrap items-center gap-1">
            {VECTOR_VIEWS.map((item) => {
              const active = view === item.id;
              const count = item.id === "base" ? 1 : (grouped[item.id as SceneView]?.length ?? 0);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={item.label}
                  onClick={() => {
                    setView(item.id);
                    setSelectedKeys([]);
                  }}
                  className={`relative flex items-center gap-1.5 px-3 py-3 text-xs font-medium transition-colors cursor-pointer ${
                    active ? "text-slate-900" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {item.id === "base" ? (
                    <Database className="h-3.5 w-3.5" />
                  ) : item.id === "entries" ? (
                    <Layers className="h-3.5 w-3.5" />
                  ) : item.id === "glossary" ? (
                    <Boxes className="h-3.5 w-3.5" />
                  ) : (
                    <Activity className="h-3.5 w-3.5" />
                  )}
                  {item.label}
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] ${
                      active ? "bg-slate-100 text-slate-600" : "bg-slate-50 text-slate-400"
                    }`}
                  >
                    {count}
                  </span>
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-slate-900" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="hidden text-[11px] text-slate-400 sm:block">{viewMeta?.description}</div>
        </div>

        <div key={view} className="config-hitstop flex min-h-0 flex-1 flex-col overflow-hidden">
          {view === "base" ? (
            <div className="min-h-0 flex-1 overflow-auto p-4">
              <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    模型
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold text-slate-900">
                    {ctx.data.vectorBase.model}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    默认权重
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-900">
                    {ctx.data.vectorBase.semanticWeight} / {ctx.data.vectorBase.keywordWeight}
                  </div>
                  <div className="text-[10px] text-slate-400">语义 / 关键词</div>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    TopK / 超时
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-900">
                    {ctx.data.vectorBase.topK} / {ctx.data.vectorBase.timeoutMs}ms
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    索引状态
                  </div>
                  <div className="mt-1.5">
                    <IndexStateBadge state={ctx.data.vectorBase.indexState} />
                  </div>
                </div>
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/95 text-slate-500">
                    <tr>
                      <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">
                        名称
                      </th>
                      <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">
                        模型
                      </th>
                      <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">
                        默认权重
                      </th>
                      <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">
                        TopK
                      </th>
                      <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">
                        超时
                      </th>
                      <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.08em]">
                        索引状态
                      </th>
                      <th className="px-4 py-2 text-right text-[10px] font-semibold uppercase tracking-[0.08em]">
                        操作
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="transition-colors hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {ctx.data.vectorBase.name}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">
                        {ctx.data.vectorBase.model}
                      </td>
                      <td className="px-4 py-3">
                        {ctx.data.vectorBase.semanticWeight} / {ctx.data.vectorBase.keywordWeight}
                      </td>
                      <td className="px-4 py-3">{ctx.data.vectorBase.topK}</td>
                      <td className="px-4 py-3">{ctx.data.vectorBase.timeoutMs}ms</td>
                      <td className="px-4 py-3">
                        <IndexStateBadge state={ctx.data.vectorBase.indexState} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-0.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => ctx.openSubpage("base", "view")}
                          >
                            浏览
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => ctx.openSubpage("base", "edit")}
                          >
                            编辑
                          </Button>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={createScene}
                >
                  新建
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Copy className="h-3.5 w-3.5" />}
                  onClick={copyScene}
                >
                  拷贝
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={deleteScene}
                >
                  删除
                </Button>
                <div className="mx-1 h-4 w-px bg-slate-200" />
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<TimerOff className="h-3.5 w-3.5" />}
                  onClick={simulateTimeout}
                >
                  模拟超时
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<RotateCcw className="h-3.5 w-3.5" />}
                  onClick={recoverTimeout}
                >
                  恢复
                </Button>
              </div>
              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50/95 text-slate-500 backdrop-blur">
                    <tr>
                      <th className="w-10 px-4 py-2.5" />
                      <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                        名称
                      </th>
                      <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                        标识
                      </th>
                      <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                        描述
                      </th>
                      <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                        权重
                      </th>
                      <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                        TopK
                      </th>
                      <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                        阈值
                      </th>
                      <th className="px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]">
                        状态
                      </th>
                      <th className="px-4 py-2.5 text-right text-[10px] font-semibold uppercase tracking-[0.08em]">
                        操作
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {scenes.map((scene) => (
                      <tr
                        key={scene.key}
                        className="border-b border-slate-100/80 transition-colors last:border-b-0 hover:bg-slate-50/70"
                      >
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label={`选择 ${scene.label}`}
                            checked={selectedKeys.includes(scene.key)}
                            onChange={(event) =>
                              setSelectedKeys((prev) =>
                                event.target.checked
                                  ? Array.from(new Set([...prev, scene.key]))
                                  : prev.filter((key) => key !== scene.key)
                              )
                            }
                            className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900 cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5 font-medium text-slate-900">
                            {scene.label}
                            {isFixedSceneKey(scene.key) && <Badge tone="slate">固定</Badge>}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                          {scene.key}
                        </td>
                        <td className="max-w-[200px] px-4 py-3 text-slate-500">
                          {scene.description || "—"}
                        </td>
                        <td className="px-4 py-3">
                          {scene.weights.semanticWeight}/{scene.weights.keywordWeight}
                        </td>
                        <td className="px-4 py-3">{scene.topK}</td>
                        <td className="px-4 py-3">{scene.threshold}</td>
                        <td className="px-4 py-3">
                          <IndexStateBadge state={scene.indexState} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-0.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                ctx.openSubpage(`scene:${encodeURIComponent(scene.key)}`, "view")
                              }
                            >
                              浏览
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                ctx.openSubpage(`scene:${encodeURIComponent(scene.key)}`, "edit")
                              }
                            >
                              编辑
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {scenes.length === 0 && (
                      <tr>
                        <td colSpan={9} className="px-4 py-12 text-center text-xs text-slate-400">
                          当前分组暂无场景，点击「新建」添加自定义场景。
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function VectorBaseEditPage({ ctx, base }: { ctx: TabCtx; base: VectorBase }) {
  const mode = ctx.subpage?.mode ?? "view";
  const readOnly = mode === "view";
  const [draft, setDraft] = useState(base);
  const [error, setError] = useState<string | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const handlersRef = useRef<EditorGuard>({
    isDirty: () => false,
    save: () => false,
    discard: () => undefined,
  });
  handlersRef.current = {
    isDirty: () => JSON.stringify(draftRef.current) !== JSON.stringify(base),
    save: () => {
      const d = draftRef.current;
      if (!validateVectorWeights(d.semanticWeight, d.keywordWeight)) {
        setError("语义权重与关键词权重之和必须为 1");
        return false;
      }
      if (!Number.isInteger(d.topK) || d.topK < 1 || d.topK > 100) {
        setError("TopK 必须为 1-100 的整数");
        return false;
      }
      if (base.model !== d.model) {
        const changed = applyVectorModelChange(base, ctxRef.current.data.vectorScenes, d.model);
        ctxRef.current.setData({
          ...ctxRef.current.data,
          vectorBase: { ...changed.base, ...d },
          vectorScenes: changed.scenes,
        });
        ctxRef.current.notify("已更新模型，相关索引标记 STALE");
      } else {
        ctxRef.current.setData({ ...ctxRef.current.data, vectorBase: d });
        ctxRef.current.notify("已保存向量基座");
      }
      setError(null);
      return true;
    },
    discard: () => {
      setDraft(base);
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
  const save = () => {
    if (!handlersRef.current.save()) return;
    ctx.closeSubpage();
  };
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pr-1">
      <SubpageHeader
        title="向量化基座"
        description="全局向量模型、默认权重与超时设置；模型变更会影响所有启用场景的索引状态。"
        mode={mode}
        onBack={ctx.closeSubpage}
        onEdit={mode === "view" ? () => ctx.openSubpage("base", "edit") : undefined}
        onSave={mode === "edit" ? save : undefined}
      />
      <div className="space-y-4">
        <section className={`${cardClass} p-4`}>
          <SectionHeader title="基础信息" />
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="名称">
              <input
                aria-label="基座名称"
                disabled={readOnly}
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="模型" hint="修改模型后，所有启用场景的索引状态会标记为 STALE。">
              <input
                aria-label="基座模型"
                disabled={readOnly}
                value={draft.model}
                onChange={(event) => setDraft({ ...draft, model: event.target.value })}
                className={`${inputClass} font-mono`}
              />
            </Field>
          </div>
        </section>
        <section className={`${cardClass} p-4`}>
          <SectionHeader title="权重与检索" description="语义权重与关键词权重之和必须为 1。" />
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Field label="语义权重">
              <input
                aria-label="语义权重"
                type="number"
                step="0.01"
                disabled={readOnly}
                value={draft.semanticWeight}
                onChange={(event) =>
                  setDraft({ ...draft, semanticWeight: Number(event.target.value) })
                }
                className={inputClass}
              />
            </Field>
            <Field label="关键词权重">
              <input
                aria-label="关键词权重"
                type="number"
                step="0.01"
                disabled={readOnly}
                value={draft.keywordWeight}
                onChange={(event) =>
                  setDraft({ ...draft, keywordWeight: Number(event.target.value) })
                }
                className={inputClass}
              />
            </Field>
            <Field label="TopK">
              <input
                aria-label="基座TopK"
                type="number"
                disabled={readOnly}
                value={draft.topK}
                onChange={(event) => setDraft({ ...draft, topK: Number(event.target.value) })}
                className={inputClass}
              />
            </Field>
            <Field label="超时 (ms)">
              <input
                aria-label="基座超时"
                type="number"
                disabled={readOnly}
                value={draft.timeoutMs}
                onChange={(event) => setDraft({ ...draft, timeoutMs: Number(event.target.value) })}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
            索引状态：
            <IndexStateBadge state={draft.indexState} />
          </div>
          {error && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
        </section>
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
  view: SceneView;
}) {
  const mode = ctx.subpage?.mode ?? "view";
  const readOnly = mode === "view";
  const [draft, setDraft] = useState(scene);
  const [error, setError] = useState<string | null>(null);
  const products = useMemo(() => listProductNodes(), []);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const handlersRef = useRef<EditorGuard>({
    isDirty: () => false,
    save: () => false,
    discard: () => undefined,
  });
  handlersRef.current = {
    isDirty: () => JSON.stringify(draftRef.current) !== JSON.stringify(scene),
    save: () => {
      const d = draftRef.current;
      if (!validateVectorWeights(d.weights.semanticWeight, d.weights.keywordWeight)) {
        setError("语义权重与关键词权重之和必须为 1");
        return false;
      }
      if (!Number.isInteger(d.topK) || d.topK < 1 || d.topK > 100) {
        setError("TopK 必须为 1-100 的整数");
        return false;
      }
      if (d.threshold < 0 || d.threshold > 1) {
        setError("阈值必须在 0-1 之间");
        return false;
      }
      ctxRef.current.setData({
        ...ctxRef.current.data,
        vectorScenes: ctxRef.current.data.vectorScenes.map((s) => (s.key === d.key ? d : s)),
      });
      ctxRef.current.notify("已保存场景");
      setError(null);
      return true;
    },
    discard: () => {
      setDraft(scene);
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
  const save = () => {
    if (!handlersRef.current.save()) return;
    ctx.closeSubpage();
  };
  const productOptions = products.map((product) => ({
    value: product.id,
    label: product.name,
    description: product.path,
  }));
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pr-1">
      <SubpageHeader
        title={`向量化场景 · ${scene.label}`}
        description={`标识：${scene.key}${isFixedSceneKey(scene.key) ? "（固定场景，不可删除）" : ""}`}
        mode={mode}
        onBack={ctx.closeSubpage}
        onEdit={
          mode === "view"
            ? () => ctx.openSubpage(`scene:${encodeURIComponent(scene.key)}`, "edit")
            : undefined
        }
        onSave={mode === "edit" ? save : undefined}
      />
      <div className="space-y-4">
        <section className={`${cardClass} p-4`}>
          <SectionHeader title="场景信息" />
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="场景名称">
              <input
                aria-label="场景名称"
                disabled={readOnly}
                value={draft.label}
                onChange={(event) => setDraft({ ...draft, label: event.target.value })}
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
                  {draft.enabled ? "已启用" : "已停用"}
                </span>
              </div>
            </Field>
            {view === "entries" && (
              <Field label="关联产品" className="md:col-span-2">
                <SelectMenu
                  ariaLabel="场景产品"
                  value={draft.productId ?? ""}
                  options={productOptions}
                  disabled={readOnly}
                  onChange={(next) => setDraft({ ...draft, productId: next || undefined })}
                  placeholder="选择产品"
                  className="max-w-md"
                  menuClassName="w-80"
                />
              </Field>
            )}
          </div>
        </section>
        <section className={`${cardClass} p-4`}>
          <SectionHeader title="检索参数" description="权重之和必须为 1；阈值范围 0–1。" />
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Field label="语义权重">
              <input
                aria-label="场景语义权重"
                type="number"
                step="0.01"
                disabled={readOnly}
                value={draft.weights.semanticWeight}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    weights: { ...draft.weights, semanticWeight: Number(event.target.value) },
                  })
                }
                className={inputClass}
              />
            </Field>
            <Field label="关键词权重">
              <input
                aria-label="场景关键词权重"
                type="number"
                step="0.01"
                disabled={readOnly}
                value={draft.weights.keywordWeight}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    weights: { ...draft.weights, keywordWeight: Number(event.target.value) },
                  })
                }
                className={inputClass}
              />
            </Field>
            <Field label="TopK">
              <input
                aria-label="场景TopK"
                type="number"
                disabled={readOnly}
                value={draft.topK}
                onChange={(event) => setDraft({ ...draft, topK: Number(event.target.value) })}
                className={inputClass}
              />
            </Field>
            <Field label="阈值">
              <input
                aria-label="场景阈值"
                type="number"
                step="0.01"
                disabled={readOnly}
                value={draft.threshold}
                onChange={(event) => setDraft({ ...draft, threshold: Number(event.target.value) })}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
            索引状态：
            <IndexStateBadge state={draft.indexState} />
          </div>
          {error && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
