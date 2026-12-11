export function EntriesPage() {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">词条管理</h2>
          <p className="text-xs text-slate-500">
            保留词条业务模型与状态流转，接入 TanStack Query 与筛选状态
          </p>
        </div>
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
        词条列表、多条件检索与批量编辑工作区（待接入 Go 后端词条接口）。
      </div>
    </section>
  );
}
