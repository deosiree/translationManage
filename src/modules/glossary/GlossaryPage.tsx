export function GlossaryPage() {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">术语库管理</h2>
          <p className="text-xs text-slate-500">保留术语校验与导入导出规则，解耦表单与状态管理</p>
        </div>
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
        术语条目 CRUD、语种映射与导入导出工作区（待接入 Go 后端术语库接口）。
      </div>
    </section>
  );
}
