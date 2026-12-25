import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ConfigMenuNode } from "@/shared/contracts/configCenter";
import {
  getPageFunctions,
  isHiddenByAncestor,
  validateMenuNodeDraft,
} from "../../domain/menuLogic";
import {
  Badge,
  Button,
  Field,
  inputClass,
  Toggle,
  tableCellClass,
  tableHeadClass,
  tableRowClass,
} from "../ConfigUi";

export interface FunctionConfigDialogProps {
  open: boolean;
  page: ConfigMenuNode | null;
  allMenus: readonly ConfigMenuNode[];
  onClose: () => void;
  onSaveFunction: (node: ConfigMenuNode) => void;
  onDeleteFunctions: (functionIds: string[]) => void;
}

export function FunctionConfigDialog({
  open,
  page,
  allMenus,
  onClose,
  onSaveFunction,
  onDeleteFunctions,
}: FunctionConfigDialogProps) {
  const [keyword, setKeyword] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editing, setEditing] = useState<{ mode: "create" | "edit"; draft: ConfigMenuNode } | null>(
    null
  );
  const [formErrors, setFormErrors] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setKeyword("");
      setSelectedIds([]);
      setEditing(null);
      setFormErrors([]);
    }
  }, [open]);

  const functions = useMemo(
    () => (page ? getPageFunctions(allMenus, page.id) : []),
    [allMenus, page]
  );

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return functions;
    return functions.filter(
      (item) => item.name.toLowerCase().includes(q) || item.perm.toLowerCase().includes(q)
    );
  }, [functions, keyword]);

  if (!open || !page) return null;

  const hideLock = !page.isVisible || isHiddenByAncestor(allMenus, page.parentId);

  const openCreate = () => {
    const maxSort = functions.reduce((max, item) => Math.max(max, item.sort), 0);
    setFormErrors([]);
    setEditing({
      mode: "create",
      draft: {
        id: `fn-${page.id}-${Date.now()}`,
        parentId: page.id,
        name: "",
        type: "function",
        routePath: "",
        perm: "",
        icon: "",
        sort: maxSort + 10,
        isVisible: !hideLock,
        systemFixed: false,
      },
    });
  };

  const openEdit = (item: ConfigMenuNode) => {
    setFormErrors([]);
    setEditing({ mode: "edit", draft: { ...item } });
  };

  const submitForm = () => {
    if (!editing) return;
    const normalized: ConfigMenuNode = {
      ...editing.draft,
      name: editing.draft.name.trim(),
      perm: editing.draft.perm.trim(),
      isVisible: hideLock ? false : editing.draft.isVisible,
      sort:
        Number.isFinite(editing.draft.sort) && editing.draft.sort >= 0
          ? Math.floor(editing.draft.sort)
          : 0,
    };
    const result = validateMenuNodeDraft(allMenus, normalized, editing.mode);
    if (!result.ok) {
      setFormErrors(result.errors);
      return;
    }
    onSaveFunction(normalized);
    setEditing(null);
    setFormErrors([]);
  };

  const toggleSelect = (id: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? Array.from(new Set([...prev, id])) : prev.filter((item) => item !== id)
    );
  };

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((item) => selectedIds.includes(item.id));

  const toggleSelectAll = (checked: boolean) => {
    const ids = filtered.map((item) => item.id);
    if (checked) {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
    } else {
      const idSet = new Set(ids);
      setSelectedIds((prev) => prev.filter((item) => !idSet.has(item)));
    }
  };

  const handleBatchDelete = () => {
    if (selectedIds.length === 0) return;
    onDeleteFunctions(selectedIds);
    setSelectedIds([]);
  };

  return (
    <div
      role="dialog"
      aria-label={`功能项配置 · ${page.name}`}
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[1px]"
    >
      <div className="config-modal-enter flex max-h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_24px_64px_rgba(15,23,42,0.18)]">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">功能项配置 · {page.name}</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              维护页面级操作权限点（已按本系统简化，不再绑定后端接口路径）
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭功能项配置"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/50 px-5 py-2.5">
          <div className="relative w-60">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="搜索功能项"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索名称或权限标识"
              className={`${inputClass} pl-8`}
            />
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={openCreate}
            >
              新建功能项
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={selectedIds.length === 0}
              icon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={handleBatchDelete}
            >
              批量删除
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr>
                <th className={`${tableHeadClass} w-10 text-center`}>
                  <input
                    type="checkbox"
                    aria-label="全选功能项"
                    checked={allFilteredSelected}
                    onChange={(event) => toggleSelectAll(event.target.checked)}
                    className="accent-slate-900 cursor-pointer"
                  />
                </th>
                <th className={`${tableHeadClass} w-14 text-center`}>序号</th>
                <th className={`${tableHeadClass} min-w-[140px]`}>名称</th>
                <th className={`${tableHeadClass} min-w-[180px]`}>权限标识</th>
                <th className={`${tableHeadClass} w-20 text-center`}>排序</th>
                <th className={`${tableHeadClass} w-24 text-center`}>显示状态</th>
                <th className={`${tableHeadClass} w-32 text-right`}>操作</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item, idx) => (
                <tr key={item.id} className={tableRowClass}>
                  <td className={`${tableCellClass} text-center`}>
                    <input
                      type="checkbox"
                      aria-label={`选择功能项 ${item.name}`}
                      checked={selectedIds.includes(item.id)}
                      onChange={(event) => toggleSelect(item.id, event.target.checked)}
                      className="accent-slate-900 cursor-pointer"
                    />
                  </td>
                  <td className={`${tableCellClass} text-center tabular-nums text-slate-400`}>
                    {idx + 1}
                  </td>
                  <td className={`${tableCellClass} font-medium text-slate-900`}>{item.name}</td>
                  <td className={`${tableCellClass} font-mono text-[11px] text-slate-600`}>
                    {item.perm}
                  </td>
                  <td className={`${tableCellClass} text-center tabular-nums text-slate-600`}>
                    {item.sort}
                  </td>
                  <td className={`${tableCellClass} text-center`}>
                    <Badge tone={item.isVisible ? "green" : "slate"}>
                      {item.isVisible ? "显示" : "隐藏"}
                    </Badge>
                  </td>
                  <td className={`${tableCellClass} text-right`}>
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<Pencil className="h-3 w-3" />}
                        onClick={() => openEdit(item)}
                      >
                        编辑
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<Trash2 className="h-3 w-3" />}
                        onClick={() => onDeleteFunctions([item.id])}
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        删除
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-400">
                    {keyword.trim() ? "无匹配功能项" : "当前页面尚未配置功能项"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-end border-t border-slate-100 px-5 py-3">
          <Button variant="primary" size="sm" onClick={onClose}>
            关闭
          </Button>
        </div>
      </div>

      {editing && (
        <div
          role="dialog"
          aria-label={editing.mode === "create" ? "新建功能项" : "编辑功能项"}
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="config-modal-enter w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-[0_24px_64px_rgba(15,23,42,0.22)]">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <h4 className="text-sm font-semibold text-slate-900">
                {editing.mode === "create" ? "新建功能项" : `编辑功能项 · ${editing.draft.name}`}
              </h4>
              <button
                type="button"
                aria-label="关闭功能项表单"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              {formErrors.length > 0 && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {formErrors.join("；")}
                </div>
              )}
              <Field label="功能名称" required>
                <input
                  aria-label="功能名称"
                  value={editing.draft.name}
                  onChange={(event) => {
                    setEditing((prev) =>
                      prev ? { ...prev, draft: { ...prev.draft, name: event.target.value } } : prev
                    );
                    setFormErrors([]);
                  }}
                  placeholder="例如：批量导出"
                  className={inputClass}
                />
              </Field>
              <Field label="权限标识" required hint="全局唯一，例如 entries:export">
                <input
                  aria-label="权限标识"
                  value={editing.draft.perm}
                  onChange={(event) => {
                    setEditing((prev) =>
                      prev ? { ...prev, draft: { ...prev.draft, perm: event.target.value } } : prev
                    );
                    setFormErrors([]);
                  }}
                  placeholder="entries:export"
                  className={`${inputClass} font-mono`}
                />
              </Field>
              <Field label="排序">
                <input
                  aria-label="排序"
                  type="number"
                  min={0}
                  value={editing.draft.sort}
                  onChange={(event) =>
                    setEditing((prev) =>
                      prev
                        ? { ...prev, draft: { ...prev.draft, sort: Number(event.target.value) } }
                        : prev
                    )
                  }
                  className={inputClass}
                />
              </Field>
              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
                <div>
                  <div className="text-xs font-medium text-slate-800">显示状态</div>
                  {hideLock && (
                    <div className="text-[11px] text-amber-700">父页面已隐藏，功能项锁定隐藏</div>
                  )}
                </div>
                <Toggle
                  label="显示状态"
                  checked={hideLock ? false : editing.draft.isVisible}
                  disabled={hideLock}
                  onChange={(next) =>
                    setEditing((prev) =>
                      prev ? { ...prev, draft: { ...prev.draft, isVisible: next } } : prev
                    )
                  }
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
              <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
                取消
              </Button>
              <Button variant="primary" size="sm" onClick={submitForm}>
                保存
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
