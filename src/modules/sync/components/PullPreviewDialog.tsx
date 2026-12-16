import { X } from "lucide-react";
import { useEffect, useState } from "react";
import type { PullPreviewData, PullSyncMode } from "../domain/types";

interface PullPreviewDialogProps {
  preview: PullPreviewData | null;
  submitting: boolean;
  canRequestAbort: boolean;
  abortReason?: string;
  onClose: () => void;
  onRequestAbort: (taskId: string) => void;
  onConfirm: (options: {
    mode: PullSyncMode;
    selectedModules: readonly string[];
    sharedSelections: Readonly<Record<string, "remote" | "local">>;
    confirmDeleteRedundant: boolean;
  }) => Promise<void>;
}

export function PullPreviewDialog({
  preview,
  submitting,
  canRequestAbort,
  abortReason,
  onClose,
  onRequestAbort,
  onConfirm,
}: PullPreviewDialogProps) {
  const [mode, setMode] = useState<PullSyncMode>("incremental");
  const [selectedModules, setSelectedModules] = useState<string[]>([]);
  const [sharedSelections, setSharedSelections] = useState<Record<string, "remote" | "local">>({});
  const [confirmDeleteRedundant, setConfirmDeleteRedundant] = useState(false);

  useEffect(() => {
    if (!preview) return;
    setMode("incremental");
    setSelectedModules([...preview.availableModules]);
    const defaults: Record<string, "remote" | "local"> = {};
    for (const item of preview.entries) {
      if (item.category === "shared_diff") {
        defaults[item.id] = item.selectedSide ?? "remote";
      }
    }
    setSharedSelections(defaults);
    setConfirmDeleteRedundant(false);
  }, [preview]);

  if (!preview) return null;

  const scopedEntries = preview.entries.filter((e) => selectedModules.includes(e.moduleName));
  const remoteOnlyCount = scopedEntries.filter((e) => e.category === "remote_only").length;
  const sharedDiffs = scopedEntries.filter((e) => e.category === "shared_diff");
  const localOnly = scopedEntries.filter((e) => e.category === "local_only");

  const blockedByFullConfirm = mode === "full" && localOnly.length > 0 && !confirmDeleteRedundant;

  function toggleModule(mod: string) {
    setSelectedModules((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="确认写库"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
    >
      <div className="w-full max-w-3xl max-h-[88vh] rounded-xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-slate-50">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">确认写库</h2>
            <p className="text-[11px] text-slate-500">
              拉取/合并已完成，尚未写入 DB；关闭本窗口不会修改 B 端词条或同步基线
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭确认页"
            onClick={onClose}
            className="rounded p-1 text-slate-500 hover:bg-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div>
              写入分类：<strong className="text-slate-900">{preview.targetPath}</strong>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-medium text-slate-700">同步策略：</span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="pull-sync-mode"
                  checked={mode === "incremental"}
                  onChange={() => {
                    setMode("incremental");
                    setConfirmDeleteRedundant(false);
                  }}
                />
                <span>增量同步（默认，保留 B 端独有词条）</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="pull-sync-mode"
                  checked={mode === "full"}
                  onChange={() => setMode("full")}
                />
                <span>全量同步（可删除 B 端独有冗余项）</span>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="font-medium text-slate-700">模块范围：</span>
              {preview.availableModules.map((mod) => (
                <label
                  key={mod}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedModules.includes(mod)}
                    onChange={() => toggleModule(mod)}
                  />
                  <span className="font-mono text-[11px]">{mod}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5">
              <div className="text-[11px] text-emerald-700">GitLab 新增（标记待审核）</div>
              <div className="text-base font-bold text-emerald-900">{remoteOnlyCount}</div>
            </div>
            <div className="rounded-lg border border-sky-200 bg-sky-50 p-2.5">
              <div className="text-[11px] text-sky-700">共有词条差异（须明确选择）</div>
              <div className="text-base font-bold text-sky-900">{sharedDiffs.length}</div>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5">
              <div className="text-[11px] text-amber-700">
                B 端独有（{mode === "incremental" ? "保留" : "待删冗余"}）
              </div>
              <div className="text-base font-bold text-amber-900">{localOnly.length}</div>
            </div>
          </div>

          {sharedDiffs.length > 0 && (
            <div className="space-y-2">
              <div className="font-semibold text-slate-800">共有差异词条选择</div>
              {sharedDiffs.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="font-medium text-slate-900">{item.sourceText}</div>
                    <div className="text-[11px] text-sky-700">远端：{item.remoteTranslation}</div>
                    <div className="text-[11px] text-amber-700">本地：{item.localTranslation}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="radio"
                        name={`shared-${item.id}`}
                        checked={(sharedSelections[item.id] ?? "remote") === "remote"}
                        onChange={() =>
                          setSharedSelections((prev) => ({ ...prev, [item.id]: "remote" }))
                        }
                      />
                      <span>采用远端</span>
                    </label>
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="radio"
                        name={`shared-${item.id}`}
                        checked={sharedSelections[item.id] === "local"}
                        onChange={() =>
                          setSharedSelections((prev) => ({ ...prev, [item.id]: "local" }))
                        }
                      />
                      <span>保留本地</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}

          {mode === "full" && localOnly.length > 0 && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 space-y-2 text-rose-900">
              <div className="font-semibold">
                全量同步将删除以下 {localOnly.length} 条 B 端独有冗余词条：
              </div>
              <ul className="list-disc pl-5 text-[11px]">
                {localOnly.map((item) => (
                  <li key={item.id}>
                    {item.sourceText}（{item.moduleName}）
                  </li>
                ))}
              </ul>
              <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmDeleteRedundant}
                  onChange={(e) => setConfirmDeleteRedundant(e.target.checked)}
                />
                <span>我确认删除上述 B 端独有冗余词条</span>
              </label>
            </div>
          )}
        </div>

        <div className="flex justify-between gap-2 border-t border-slate-200 px-5 py-3 bg-slate-50">
          <button
            type="button"
            disabled={submitting || !canRequestAbort}
            title={abortReason}
            onClick={() => onRequestAbort(preview.taskId)}
            className="rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-1.5 text-xs text-orange-800 hover:bg-orange-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            请求安全终止
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              关闭
            </button>
            <button
              type="button"
              disabled={submitting || selectedModules.length === 0 || blockedByFullConfirm}
              onClick={() =>
                void onConfirm({
                  mode,
                  selectedModules,
                  sharedSelections,
                  confirmDeleteRedundant,
                })
              }
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              确认写库
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
