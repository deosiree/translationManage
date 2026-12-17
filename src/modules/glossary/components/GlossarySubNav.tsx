import { ArrowLeft } from "lucide-react";
import type { GlossaryViewMode } from "../domain/types";

interface GlossarySubNavProps {
  activeView: Exclude<GlossaryViewMode, "overview">;
  onChangeView: (view: GlossaryViewMode) => void;
}

/** 顶栏固定 2×2：完整词条 / 原子词元 × 术语沉淀 / 术语质检；相似检查与空挂清理在术语质检内。 */
export function GlossarySubNav({ activeView, onChangeView }: GlossarySubNavProps) {
  const objectKind = activeView.startsWith("token") ? "token" : "entry";
  const actionKind = activeView.endsWith("sediment") ? "sediment" : "qa";

  function switchPair(nextObject: "entry" | "token", nextAction: "sediment" | "qa") {
    onChangeView(`${nextObject}-${nextAction}`);
  }

  return (
    <div className="shrink-0 rounded-xl border border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
      <button
        type="button"
        onClick={() => onChangeView("overview")}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>返回总览</span>
      </button>

      <div className="flex flex-wrap items-center gap-2">
        <fieldset className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
          <legend className="sr-only">术语对象切换</legend>
          <button
            type="button"
            onClick={() => switchPair("entry", actionKind)}
            className={`rounded-md px-3 py-1 font-medium cursor-pointer transition-colors ${
              objectKind === "entry"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            完整词条
          </button>
          <button
            type="button"
            onClick={() => switchPair("token", actionKind)}
            className={`rounded-md px-3 py-1 font-medium cursor-pointer transition-colors ${
              objectKind === "token"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            原子词元
          </button>
        </fieldset>

        <fieldset className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
          <legend className="sr-only">治理模式切换</legend>
          <button
            type="button"
            onClick={() => switchPair(objectKind, "sediment")}
            className={`rounded-md px-3 py-1 font-medium cursor-pointer transition-colors ${
              actionKind === "sediment"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            术语沉淀
          </button>
          <button
            type="button"
            onClick={() => switchPair(objectKind, "qa")}
            className={`rounded-md px-3 py-1 font-medium cursor-pointer transition-colors ${
              actionKind === "qa" ? "bg-blue-600 text-white" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            术语质检
          </button>
        </fieldset>
      </div>
    </div>
  );
}
