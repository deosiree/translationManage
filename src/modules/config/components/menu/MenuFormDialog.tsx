import { X } from "lucide-react";
import { useEffect, useState } from "react";
import type { ConfigMenuNode } from "@/shared/contracts/configCenter";
import {
  getValidParentOptions,
  isHiddenByAncestor,
  validateMenuNodeDraft,
} from "../../domain/menuLogic";
import { Button, Field, inputClass, selectClass, Toggle } from "../ConfigUi";

const ICON_OPTIONS = [
  { value: "", label: "无图标" },
  { value: "layout-dashboard", label: "仪表盘" },
  { value: "file-text", label: "文档" },
  { value: "book-marked", label: "书签" },
  { value: "book-open", label: "词典" },
  { value: "settings", label: "设置" },
  { value: "users", label: "用户" },
  { value: "list-tree", label: "菜单树" },
  { value: "list-checks", label: "规则" },
  { value: "folder", label: "目录" },
] as const;

export interface MenuFormDialogProps {
  open: boolean;
  mode: "create" | "edit";
  allMenus: readonly ConfigMenuNode[];
  initialNode?: ConfigMenuNode | null;
  defaultParentId?: string | null;
  onClose: () => void;
  onSubmit: (node: ConfigMenuNode) => void;
}

function makeInitialDraft(
  mode: "create" | "edit",
  initialNode: ConfigMenuNode | null | undefined,
  defaultParentId: string | null | undefined,
  allMenus: readonly ConfigMenuNode[]
): ConfigMenuNode {
  if (mode === "edit" && initialNode) {
    return { ...initialNode };
  }
  const parentId = defaultParentId ?? null;
  const hiddenByParent = isHiddenByAncestor(allMenus, parentId);
  const siblings = allMenus.filter((m) => m.parentId === parentId && m.type !== "function");
  const maxSort = siblings.reduce((max, item) => Math.max(max, item.sort), 0);
  return {
    id: `menu-${Date.now()}`,
    parentId,
    name: "",
    type: "page",
    routePath: "",
    perm: "",
    icon: "",
    sort: maxSort + 10,
    isVisible: !hiddenByParent,
    systemFixed: false,
  };
}

export function MenuFormDialog({
  open,
  mode,
  allMenus,
  initialNode,
  defaultParentId,
  onClose,
  onSubmit,
}: MenuFormDialogProps) {
  const [draft, setDraft] = useState<ConfigMenuNode>(() =>
    makeInitialDraft(mode, initialNode, defaultParentId, allMenus)
  );
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setDraft(makeInitialDraft(mode, initialNode, defaultParentId, allMenus));
      setErrors([]);
    }
  }, [allMenus, defaultParentId, initialNode, mode, open]);

  if (!open) return null;

  const parentOptions = getValidParentOptions(allMenus, mode === "edit" ? draft.id : undefined);
  const hideLock = isHiddenByAncestor(allMenus, draft.parentId);
  const fixedLock = mode === "edit" && Boolean(initialNode?.systemFixed);
  const title = mode === "create" ? "新建菜单" : `编辑菜单 · ${initialNode?.name ?? ""}`;

  const handleParentChange = (nextParentId: string) => {
    const parentId = nextParentId || null;
    const lockedHidden = isHiddenByAncestor(allMenus, parentId);
    setDraft((prev) => ({
      ...prev,
      parentId,
      isVisible: lockedHidden ? false : prev.isVisible,
    }));
    setErrors([]);
  };

  const handleSave = () => {
    const normalized: ConfigMenuNode = {
      ...draft,
      name: draft.name.trim(),
      routePath: draft.routePath.trim(),
      isVisible: hideLock ? false : draft.isVisible,
      sort: Number.isFinite(draft.sort) && draft.sort >= 0 ? Math.floor(draft.sort) : 0,
    };
    const result = validateMenuNodeDraft(allMenus, normalized, mode);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    onSubmit(normalized);
  };

  return (
    <div
      role="dialog"
      aria-label={mode === "create" ? "新建菜单" : "编辑菜单"}
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[1px]"
    >
      <div className="config-modal-enter w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-[0_24px_64px_rgba(15,23,42,0.18)]">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            aria-label="关闭菜单表单"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {errors.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {errors.join("；")}
            </div>
          )}

          <Field label="父级菜单">
            <select
              aria-label="父级菜单"
              value={draft.parentId ?? ""}
              disabled={fixedLock}
              onChange={(event) => handleParentChange(event.target.value)}
              className={`${selectClass} w-full`}
            >
              <option value="">无（顶级菜单）</option>
              {parentOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.routePath})
                </option>
              ))}
            </select>
          </Field>

          <Field label="菜单名称" required>
            <input
              aria-label="菜单名称"
              value={draft.name}
              onChange={(event) => {
                setDraft((prev) => ({ ...prev, name: event.target.value }));
                setErrors([]);
              }}
              placeholder="例如：报表中心"
              className={inputClass}
            />
          </Field>

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-slate-600">节点类型</span>
            <div className="flex items-center gap-4 text-xs text-slate-700">
              {(
                [
                  ["directory", "目录"],
                  ["page", "页面"],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="menu-node-type"
                    aria-label={label}
                    value={value}
                    checked={draft.type === value}
                    disabled={mode === "edit"}
                    onChange={() => setDraft((prev) => ({ ...prev, type: value }))}
                    className="accent-slate-900"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <Field label="路由路径" required hint="全局唯一，必须以 / 开头，例如 /reports">
            <input
              aria-label="路由路径"
              value={draft.routePath}
              onChange={(event) => {
                setDraft((prev) => ({ ...prev, routePath: event.target.value }));
                setErrors([]);
              }}
              placeholder="/reports"
              className={`${inputClass} font-mono`}
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="排序" hint="数值越小越靠前">
              <input
                aria-label="排序"
                type="number"
                min={0}
                value={draft.sort}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, sort: Number(event.target.value) }))
                }
                className={inputClass}
              />
            </Field>
            <Field label="图标">
              <select
                aria-label="图标"
                value={draft.icon}
                onChange={(event) => setDraft((prev) => ({ ...prev, icon: event.target.value }))}
                className={`${selectClass} w-full`}
              >
                {ICON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
            <div>
              <div className="text-xs font-medium text-slate-800">显示状态</div>
              {hideLock && (
                <div className="text-[11px] text-amber-700">父节点已隐藏，子节点锁定为隐藏</div>
              )}
              {fixedLock && !hideLock && (
                <div className="text-[11px] text-slate-500">系统固定菜单不可隐藏</div>
              )}
            </div>
            <Toggle
              label="显示状态"
              checked={hideLock ? false : draft.isVisible}
              disabled={hideLock || fixedLock}
              onChange={(next) => setDraft((prev) => ({ ...prev, isVisible: next }))}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" size="sm" onClick={handleSave}>
            保存
          </Button>
        </div>
      </div>
    </div>
  );
}
