import { type FormEvent, useEffect, useId, useMemo, useState } from "react";
import { TagMultiSelect, type TagMultiSelectOption } from "@/shared/ui/TagMultiSelect";
import { parseGitBranchUrl } from "@/shared/utils/gitBranchUrl";
import { ENTRY_LANGUAGES } from "../domain/constants";
import type { ProductNodeMeta } from "../domain/port";
import type { EntryLanguageCode, ProductTreeNode } from "../domain/types";

export type TreeNodeModalState =
  | { mode: "create-directory"; parentNode: ProductTreeNode }
  | { mode: "create-product"; parentNode: ProductTreeNode }
  | { mode: "edit-node"; node: ProductTreeNode }
  | null;

interface ProductTreeNodeModalProps {
  state: TreeNodeModalState;
  submitting?: boolean;
  onClose: () => void;
  onSubmitDirectory: (parentId: string, name: string) => Promise<void>;
  onSubmitProduct: (
    parentId: string,
    name: string,
    isGitBound: boolean,
    meta?: ProductNodeMeta
  ) => Promise<void>;
  onSubmitEdit: (
    nodeId: string,
    name: string,
    isGitBound?: boolean,
    meta?: ProductNodeMeta
  ) => Promise<void>;
}

const DEFAULT_PRODUCT_LANGUAGES: readonly EntryLanguageCode[] = ENTRY_LANGUAGES.map(
  (lang) => lang.code
);

const LANGUAGE_MULTI_OPTIONS: readonly TagMultiSelectOption[] = ENTRY_LANGUAGES.map((lang) => ({
  value: lang.code,
  label: lang.label,
  keywords: `${lang.code} ${lang.shortLabel}`,
}));

export function ProductTreeNodeModal({
  state,
  submitting = false,
  onClose,
  onSubmitDirectory,
  onSubmitProduct,
  onSubmitEdit,
}: ProductTreeNodeModalProps) {
  const [name, setName] = useState("");
  const [isGitBound, setIsGitBound] = useState(true);
  const [branchUrl, setBranchUrl] = useState("");
  const [languages, setLanguages] = useState<EntryLanguageCode[]>([...DEFAULT_PRODUCT_LANGUAGES]);
  const [error, setError] = useState<string | null>(null);

  const idPrefix = useId();
  const branchUrlId = `${idPrefix}-branch-url`;
  const repoUrlId = `${idPrefix}-repo-url`;
  const branchId = `${idPrefix}-branch`;

  useEffect(() => {
    if (!state) return;
    setError(null);
    if (state.mode === "edit-node") {
      setName(state.node.name);
      setIsGitBound(state.node.isGitBound ?? true);
      setBranchUrl(state.node.branchUrl ?? "");
      setLanguages(
        state.node.languages && state.node.languages.length > 0
          ? [...state.node.languages]
          : [...DEFAULT_PRODUCT_LANGUAGES]
      );
    } else {
      setName("");
      setIsGitBound(true);
      setBranchUrl("");
      setLanguages([...DEFAULT_PRODUCT_LANGUAGES]);
    }
  }, [state]);

  const parsedGit = useMemo(() => parseGitBranchUrl(branchUrl), [branchUrl]);

  if (!state) return null;

  const isProductForm =
    state.mode === "create-product" ||
    (state.mode === "edit-node" &&
      (state.node.type === "product" || state.node.kind === "product"));

  const title =
    state.mode === "create-directory"
      ? "创建目录"
      : state.mode === "create-product"
        ? "创建产品"
        : isProductForm
          ? "编辑产品"
          : "编辑节点";

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!state) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError("名称不能为空");
      return;
    }
    if (isProductForm) {
      if (languages.length === 0) {
        setError("请至少选择一个语种");
        return;
      }
      if (isGitBound && !parsedGit.valid) {
        setError(parsedGit.error ?? "请输入合法的分支绝对路径");
        return;
      }
    }
    const productMeta: ProductNodeMeta | undefined = isProductForm
      ? isGitBound
        ? {
            branchUrl: parsedGit.branchUrl,
            repoUrl: parsedGit.repoUrl,
            branch: parsedGit.branch,
            languages,
          }
        : { languages }
      : undefined;

    try {
      if (state.mode === "create-directory") {
        await onSubmitDirectory(state.parentNode.id, trimmed);
      } else if (state.mode === "create-product") {
        await onSubmitProduct(state.parentNode.id, trimmed, isGitBound, productMeta);
      } else {
        await onSubmitEdit(
          state.node.id,
          trimmed,
          isProductForm ? isGitBound : undefined,
          productMeta
        );
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between rounded-t-xl bg-white">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            关闭
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {state.mode !== "edit-node" && (
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-slate-600">
              所属父级：<strong className="text-slate-900">{state.parentNode.path}</strong>
            </div>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="font-medium text-slate-700">
              {isProductForm ? "产品名称" : "目录名称"}
            </span>
            <input
              type="text"
              aria-label={isProductForm ? "产品名称" : "目录名称"}
              placeholder={isProductForm ? "请输入产品名称" : "请输入目录名称"}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
          </label>

          {isProductForm && (
            <>
              <div className="flex flex-col gap-1.5">
                <span className="font-medium text-slate-700">
                  语种 <span className="text-red-500">*</span>
                </span>
                <TagMultiSelect
                  ariaLabel="语种"
                  options={LANGUAGE_MULTI_OPTIONS}
                  value={languages}
                  onChange={(next) => {
                    setLanguages(next as EntryLanguageCode[]);
                    setError(null);
                  }}
                  placeholder="请选择产品支持的语种"
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    aria-label="是否需要绑定 Git"
                    checked={isGitBound}
                    onChange={(event) => {
                      setIsGitBound(event.target.checked);
                      setError(null);
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-blue-600 cursor-pointer"
                  />
                  <span className="space-y-0.5">
                    <span className="block font-medium text-slate-800">是否需要绑定 Git</span>
                    <span className="block text-[11px] text-slate-500">
                      开启后产品将关联 Git 仓库并启用拉取、推送、提交、冲突解决与历史版本比对。
                    </span>
                  </span>
                </label>

                {isGitBound && (
                  <div className="border-t border-slate-200/80 pt-3 space-y-2.5">
                    <div className="flex flex-col gap-1">
                      <label htmlFor={branchUrlId} className="font-medium text-slate-700">
                        分支绝对路径 <span className="text-red-500">*</span>
                      </label>
                      <input
                        id={branchUrlId}
                        type="url"
                        aria-label="分支绝对路径"
                        aria-invalid={
                          branchUrl.trim().length > 0 && !parsedGit.valid ? true : undefined
                        }
                        placeholder="例如：https://gitlab.example.com/group/repo/-/tree/develop"
                        value={branchUrl}
                        onChange={(event) => {
                          setBranchUrl(event.target.value);
                          setError(null);
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs focus:border-blue-600 focus:outline-none"
                      />
                      {branchUrl.trim().length > 0 && !parsedGit.valid && parsedGit.error && (
                        <p className="text-[11px] text-amber-700">{parsedGit.error}</p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-1">
                        <label htmlFor={repoUrlId} className="font-medium text-slate-600">
                          仓库地址
                        </label>
                        <input
                          id={repoUrlId}
                          type="text"
                          readOnly
                          aria-label="仓库地址"
                          value={parsedGit.repoUrl}
                          placeholder="输入分支绝对路径后自动拆解"
                          className="w-full rounded-lg border border-slate-200 bg-slate-100/80 px-2.5 py-1.5 font-mono text-xs text-slate-700 focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-col gap-1">
                        <label htmlFor={branchId} className="font-medium text-slate-600">
                          远端分支
                        </label>
                        <input
                          id={branchId}
                          type="text"
                          readOnly
                          aria-label="远端分支"
                          value={parsedGit.branch}
                          placeholder="自动拆解"
                          className="w-full rounded-lg border border-slate-200 bg-slate-100/80 px-2.5 py-1.5 font-mono text-xs text-slate-700 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {error && (
            <div role="alert" className="text-red-600 font-medium">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "保存中..." : "确认"}
          </button>
        </div>
      </form>
    </div>
  );
}
