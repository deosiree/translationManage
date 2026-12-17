import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import { useBreadcrumbStore } from "@/shared/layout/breadcrumbStore";
import { EntryQaView } from "../components/EntryQaView";
import { EntrySedimentView } from "../components/EntrySedimentView";
import { GlossaryOverview } from "../components/GlossaryOverview";
import { GlossarySubNav } from "../components/GlossarySubNav";
import { TokenQaView } from "../components/TokenQaView";
import { TokenSedimentView } from "../components/TokenSedimentView";
import type { GlossaryViewMode } from "../domain/types";
import { useGlossaryWorkspace, VIEW_BREADCRUMB_MAP } from "../hooks/useGlossaryWorkspace";

export function GlossaryPage() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as {
    view?: GlossaryViewMode;
    selectedIds?: string[];
    productIds?: string[];
    onlySelected?: boolean;
  };
  const activeView: GlossaryViewMode = search.view ?? "overview";
  const setSubLabel = useBreadcrumbStore((s) => s.setSubLabel);
  const ws = useGlossaryWorkspace();

  useEffect(() => {
    setSubLabel(VIEW_BREADCRUMB_MAP[activeView]);
  }, [activeView, setSubLabel]);

  useEffect(() => {
    return () => {
      setSubLabel(null);
    };
  }, [setSubLabel]);

  function handleChangeView(nextView: GlossaryViewMode) {
    void navigate({
      to: "/glossary",
      search: (nextView === "overview" ? {} : { view: nextView }) as never,
    });
  }

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      {activeView === "overview" ? (
        <GlossaryOverview
          stats={ws.overviewStats}
          loading={ws.loadingOverview}
          canSwitchScope={ws.canSwitchScope}
          canDelete={ws.canDelete}
          userDepartment={ws.userDepartment}
          onSelectView={handleChangeView}
        />
      ) : (
        <>
          <GlossarySubNav activeView={activeView} onChangeView={handleChangeView} />
          {activeView === "entry-sediment" && (
            <EntrySedimentView
              userDepartment={ws.userDepartment}
              canSwitchScope={ws.canSwitchScope}
              canDelete={ws.canDelete}
              onMutated={ws.invalidateGlossaryAndEntries}
            />
          )}
          {activeView === "entry-qa" && (
            <EntryQaView
              productOptions={ws.productOptions}
              userDepartment={ws.userDepartment}
              canSwitchScope={ws.canSwitchScope}
              initialSelectedIds={search.selectedIds ?? []}
              initialProductIds={search.productIds ?? []}
              initialOnlySelected={search.onlySelected ?? false}
              onMutated={ws.invalidateGlossaryAndEntries}
            />
          )}
          {activeView === "token-sediment" && (
            <TokenSedimentView
              userDepartment={ws.userDepartment}
              canSwitchScope={ws.canSwitchScope}
              canDelete={ws.canDelete}
              onMutated={ws.invalidateGlossaryAndEntries}
            />
          )}
          {activeView === "token-qa" && (
            <TokenQaView
              productOptions={ws.productOptions}
              userDepartment={ws.userDepartment}
              canSwitchScope={ws.canSwitchScope}
              onMutated={ws.invalidateGlossaryAndEntries}
            />
          )}
        </>
      )}
    </section>
  );
}
