import { FileSpreadsheet, Layers, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { ENTRY_LANGUAGES } from "../domain/constants";
import type {
  ActionScope,
  EntryLanguageCode,
  PreTranslateTabId,
  TranslateStatus,
} from "../domain/types";

interface PreTranslateModalProps {
  open: boolean;
  scope: ActionScope;
  submitting: boolean;
  canReview: boolean;
  onClose: () => void;
  onSubmit: (
    tab: PreTranslateTabId,
    summary: string,
    languages: readonly EntryLanguageCode[],
    status: TranslateStatus
  ) => Promise<unknown>;
}

const TABS: readonly { id: PreTranslateTabId; label: string; icon: typeof Sparkles }[] = [
  { id: "glossary", label: "基于术语库", icon: Sparkles },
  { id: "file_update", label: "基于文件（更新翻译）", icon: FileSpreadsheet },
  { id: "aggregate_backfill", label: "基于聚合文件（聚合回填）", icon: Layers },
];

function formatScopeLabel(scope: ActionScope): string {
  if (scope.kind === "single") {
    return `单条词条：${scope.entryText}`;
  }
  if (scope.kind === "selection") {
    return `已勾选 ${scope.count} 条词条`;
  }
  return `当前筛选全部 ${scope.count} 条词条`;
}

export function PreTranslateModal({
  open,
  scope,
  submitting,
  canReview,
  onClose,
  onSubmit,
}: PreTranslateModalProps) {
  const [activeTab, setActiveTab] = useState<PreTranslateTabId>("glossary");
  const [targetLangs, setTargetLangs] = useState<EntryLanguageCode[]>(["english", "russian"]);
  const [priority, setPriority] = useState("glossary_first");
  const [overwriteStrategy, setOverwriteStrategy] = useState("empty_only");
  const [updateFileName, setUpdateFileName] = useState("translation_update.csv");
  const [originFileName, setOriginFileName] = useState("aggregate_origin.csv");
  const [backfillFileName, setBackfillFileName] = useState("aggregate_translated.csv");
  const [mappingFileName, setMappingFileName] = useState("aggregate_id_mapping.json");
  const [reviewStatus, setReviewStatus] = useState<TranslateStatus>("pending_review");

  if (!open) {
    return null;
  }

  function toggleLang(code: EntryLanguageCode) {
    setTargetLangs((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]
    );
  }

  async function handleConfirm() {
    const activeTabLabel = TABS.find((t) => t.id === activeTab)?.label ?? "预翻译";
    await onSubmit(
      activeTab,
      activeTabLabel,
      targetLangs,
      canReview ? reviewStatus : "pending_review"
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="预翻译"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <h3 className="text-sm font-semibold text-slate-900">预翻译</h3>
            <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] text-blue-700 max-w-xs truncate">
              {formatScopeLabel(scope)}
            </span>
          </div>
          <button
            type="button"
            aria-label="关闭预翻译弹窗"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 pt-3 border-b border-slate-200 flex gap-2" role="tablist">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5 space-y-4 text-xs">
          {activeTab === "glossary" && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="font-medium text-slate-700">目标语种</div>
                <div className="flex flex-wrap gap-3">
                  {ENTRY_LANGUAGES.map((lang) => (
                    <label
                      key={lang.code}
                      className="inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={targetLangs.includes(lang.code)}
                        onChange={() => toggleLang(lang.code)}
                      />
                      <span>{lang.label}</span>
                    </label>
                  ))}
                </div>
                {targetLangs.length === 0 && (
                  <span role="alert" className="text-[11px] text-red-600">
                    请至少选择一个目标语种
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-slate-700">匹配优先级</span>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="glossary_first">术语库优先</option>
                    <option value="entry_history">历史词条优先</option>
                    <option value="combined">综合匹配</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-slate-700">覆盖策略</span>
                  <select
                    value={overwriteStrategy}
                    onChange={(e) => setOverwriteStrategy(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="empty_only">仅填充未翻译项</option>
                    <option value="overwrite_all">覆盖已有译文</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {activeTab === "file_update" && (
            <div className="space-y-3">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-700">更新文件（CSV / Excel）</span>
                <input
                  type="text"
                  value={updateFileName}
                  onChange={(e) => setUpdateFileName(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-700">译文覆盖策略</span>
                <select
                  value={overwriteStrategy}
                  onChange={(e) => setOverwriteStrategy(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                >
                  <option value="empty_only">仅补全空白译文</option>
                  <option value="overwrite_all">按文件强制更新</option>
                </select>
              </label>
            </div>
          )}

          {activeTab === "aggregate_backfill" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-700">聚合原始文件（送翻前）</span>
                <input
                  type="text"
                  value={originFileName}
                  onChange={(e) => setOriginFileName(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-700">回填文件（送翻后）</span>
                <input
                  type="text"
                  value={backfillFileName}
                  onChange={(e) => setBackfillFileName(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-700">ID 映射文件</span>
                <input
                  type="text"
                  value={mappingFileName}
                  onChange={(e) => setMappingFileName(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
              </label>
            </div>
          )}

          <div className="flex flex-col gap-1.5 border-t border-slate-100 pt-3">
            <span className="font-medium text-slate-700">翻译后审核状态</span>
            {canReview ? (
              <select
                aria-label="翻译后审核状态"
                value={reviewStatus}
                onChange={(event) => setReviewStatus(event.target.value as TranslateStatus)}
                className="max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                <option value="pending_review">待审核</option>
                <option value="rejected">审核不通过</option>
                <option value="approved">审核通过</option>
              </select>
            ) : (
              <span>待审核</span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            disabled={submitting || targetLangs.length === 0}
            onClick={handleConfirm}
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "执行中..." : "执行预翻译"}
          </button>
        </div>
      </div>
    </div>
  );
}
