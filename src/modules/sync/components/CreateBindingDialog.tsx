import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { PRODUCT_TREE_SEED } from "@/modules/entries/adapters/productTreeSeed";
import type { ProductTreeNode } from "@/modules/entries/domain/types";
import type { CreateBindingInput } from "../domain/types";

interface CreateBindingDialogProps {
  open: boolean;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSubmit: (input: CreateBindingInput) => Promise<void>;
}

function flattenProductNodes(nodes: readonly ProductTreeNode[]): ProductTreeNode[] {
  const result: ProductTreeNode[] = [];
  for (const node of nodes) {
    if (node.kind === "product" || node.kind === "department") {
      result.push(node);
    }
    if (node.children) {
      result.push(...flattenProductNodes(node.children));
    }
  }
  return result;
}

export function CreateBindingDialog({
  open,
  submitting,
  errorMessage,
  onClose,
  onSubmit,
}: CreateBindingDialogProps) {
  const targetOptions = useMemo(() => flattenProductNodes(PRODUCT_TREE_SEED), []);
  const [remoteUrl, setRemoteUrl] = useState("git@10.17.196.23:platform/lang.git");
  const [branch, setBranch] = useState("release/2.6");
  const [branchUrl, setBranchUrl] = useState(
    "http://10.17.196.23/platform/lang/-/tree/release/2.6"
  );
  const [selectedNodeId, setSelectedNodeId] = useState(
    () => targetOptions.find((n) => n.id === "prod-mon-cn-195")?.id ?? targetOptions[0]?.id ?? ""
  );
  const [createNewCategory, setCreateNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  if (!open) return null;

  const selectedNode = targetOptions.find((n) => n.id === selectedNodeId);

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!selectedNode) {
      setLocalError("请选择目标产品分类");
      return;
    }
    if (!remoteUrl.trim() || !branch.trim() || !branchUrl.trim()) {
      setLocalError("仓库地址、远端分支和分支绝对路径均为必填项");
      return;
    }
    if (createNewCategory && !newCategoryName.trim()) {
      setLocalError("请填写新分类名称");
      return;
    }
    await onSubmit({
      remoteUrl,
      branch,
      branchUrl,
      parentProductId: selectedNode.id,
      parentPath: selectedNode.path,
      parentName: selectedNode.name,
      createNewCategory,
      newCategoryName,
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="新建绑定关系"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">新建绑定关系</h2>
            <p className="text-[11px] text-slate-500">保存后立即可查看详情，并自动启动首次 Pull</p>
          </div>
          <button
            type="button"
            aria-label="关闭新建绑定弹窗"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="p-5 space-y-3.5 text-xs">
          {(localError || errorMessage) && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700"
            >
              {localError || errorMessage}
            </div>
          )}

          <label className="block space-y-1">
            <span className="font-medium text-slate-700">GitLab 仓库地址</span>
            <input
              type="text"
              value={remoteUrl}
              onChange={(e) => setRemoteUrl(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-600 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">远端分支</span>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-600 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">目标分类路径</span>
              <select
                value={selectedNodeId}
                onChange={(e) => setSelectedNodeId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              >
                {targetOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.path}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="font-medium text-slate-700">分支绝对路径</span>
            <input
              type="url"
              value={branchUrl}
              onChange={(e) => setBranchUrl(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-600 focus:outline-none"
            />
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={createNewCategory}
              onChange={(e) => setCreateNewCategory(e.target.checked)}
            />
            <span className="text-slate-700">为远端分支在所选父路径下新建分类</span>
          </label>

          {createNewCategory && (
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">新分类名称</span>
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="例如：release-2.6"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              />
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              保存绑定并拉取
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
