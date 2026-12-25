import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { ENTRY_LANGUAGES } from "../domain/constants";
import type { PendingCommitValidationResult } from "../domain/port";

const LANG_LABEL = new Map(ENTRY_LANGUAGES.map((l) => [l.code, l.label]));

export interface GitCommitModalProps {
  open: boolean;
  productName: string;
  validation: PendingCommitValidationResult | null;
  loading?: boolean;
  submitting?: boolean;
  onClose: () => void;
  onConfirm: (message: string) => Promise<void>;
}

/**
 * 提交弹窗（DP-05 彻底重写）：
 * - 校验待提交变更数据，仅展示发生真实变更的词条明细（变更前 / 变更后 / 校验状态）
 * - 有无变更均给出明确提示；无变更或未绑定 Git 时禁止提交
 */
export function GitCommitModal({
  open,
  productName,
  validation,
  loading = false,
  submitting = false,
  onClose,
  onConfirm,
}: GitCommitModalProps) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMessage(`feat(i18n): 更新 ${productName} 词条翻译`);
      setError(null);
    }
  }, [open, productName]);

  if (!open) return null;

  const hasChanges = Boolean(validation?.isGitBound && validation.hasChanges);
  const canSubmit = !loading && !submitting && hasChanges;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!hasChanges) {
      setError("当前无待提交的词条变更");
      return;
    }
    if (!message.trim()) {
      setError("提交说明不能为空");
      return;
    }
    try {
      await onConfirm(message.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "提交失败");
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="提交词条变更"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="w-full max-w-3xl max-h-[85vh] rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden flex flex-col"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">提交词条变更</h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-slate-700">
              {productName}
            </span>
          </div>
          <button
            type="button"
            aria-label="关闭提交弹窗"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1 min-h-0">
          {loading ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-slate-500">
              正在校验本地变更数据...
            </div>
          ) : !validation?.isGitBound ? (
            <div
              role="status"
              data-testid="commit-validation-status"
              className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-amber-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>当前产品未绑定 Git 仓库，无法执行提交。</span>
            </div>
          ) : !validation.hasChanges ? (
            <div
              role="status"
              data-testid="commit-validation-status"
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-slate-700"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{validation.summaryMessage || "当前产品无待提交的词条变更。"}</span>
            </div>
          ) : (
            <>
              <div
                role="status"
                data-testid="commit-validation-status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-blue-900"
              >
                <span>{validation.summaryMessage}</span>
                <span className="text-[11px] text-blue-700">
                  仅展示发生变更的词条（共 {validation.changes.length} 处）
                </span>
              </div>

              <div className="max-h-60 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2">词条</th>
                      <th className="px-2.5 py-2 w-16">语种</th>
                      <th className="px-2.5 py-2">变更前</th>
                      <th className="px-2.5 py-2">变更后</th>
                      <th className="px-2.5 py-2 w-28">校验</th>
                    </tr>
                  </thead>
                  <tbody>
                    {validation.changes.map((item) => (
                      <tr
                        key={`${item.entryId}::${item.language}`}
                        className="border-t border-slate-100 align-top"
                      >
                        <td className="px-3 py-2 font-medium text-slate-800">{item.entry}</td>
                        <td className="px-2.5 py-2 text-slate-600">
                          {LANG_LABEL.get(item.language) ?? item.language}
                        </td>
                        <td className="px-2.5 py-2 text-slate-500 break-words">
                          {item.beforeValue || "-"}
                        </td>
                        <td className="px-2.5 py-2 text-amber-900 bg-amber-50/70 font-medium break-words">
                          {item.afterValue || "-"}
                        </td>
                        <td className="px-2.5 py-2">
                          {item.issueLabels.length > 0 ? (
                            <span className="inline-flex rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">
                              {item.issueLabels.join("、")}
                            </span>
                          ) : (
                            <span className="inline-flex rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700">
                              通过
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-slate-700">提交说明（Commit Message）</span>
                <textarea
                  rows={2}
                  aria-label="提交说明"
                  placeholder="请输入本次翻译提交说明..."
                  value={message}
                  onChange={(event) => {
                    setMessage(event.target.value);
                    setError(null);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                />
              </label>
            </>
          )}

          {error && (
            <div role="alert" className="text-red-600 font-medium">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            关闭
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
          >
            {submitting ? "提交中..." : "确认提交"}
          </button>
        </div>
      </form>
    </div>
  );
}
