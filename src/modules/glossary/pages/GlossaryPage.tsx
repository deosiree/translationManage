import { useQuery } from "@tanstack/react-query";
import { getGlossaryPort } from "../adapters";

export function GlossaryPage() {
  const { data: terms = [], isLoading } = useQuery({
    queryKey: ["glossary", "terms"],
    queryFn: () => getGlossaryPort().listTerms(),
  });

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">术语库管理（Wave 1 底座预览）</h2>
        <p className="text-xs text-slate-500">
          已接入 GlossaryPort + 持久化 Mock 种子；Wave 2
          将交付查重自检/空挂术语/格式校验视角、行内编辑、关联详情与批量操作。
        </p>
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
          正在加载术语库数据...
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-2.5 px-3">中文术语</th>
                <th className="py-2.5 px-3">英文译文</th>
                <th className="py-2.5 px-3">日文译文</th>
                <th className="py-2.5 px-3">分类</th>
                <th className="py-2.5 px-3">引用数</th>
                <th className="py-2.5 px-3">校验说明</th>
              </tr>
            </thead>
            <tbody>
              {terms.map((item) => (
                <tr key={item.id} className="border-b border-slate-100">
                  <td className="py-2.5 px-3 font-medium text-slate-800">{item.term}</td>
                  <td className="py-2.5 px-3">{item.enUS}</td>
                  <td className="py-2.5 px-3 text-slate-600">{item.jaJP || "-"}</td>
                  <td className="py-2.5 px-3">{item.category}</td>
                  <td className="py-2.5 px-3">{item.referenceCount}</td>
                  <td className="py-2.5 px-3 text-amber-700">{item.formatIssue || "正常"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
