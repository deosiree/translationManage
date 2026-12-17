import type { ConfigCenterData } from "@/shared/contracts/configCenter";
import type { ConfigSubpage } from "../../domain/configTabs";

export interface EditorGuard {
  isDirty: () => boolean;
  save: () => boolean;
  discard: () => void;
}

export interface TabCtx {
  data: ConfigCenterData;
  setData: (next: ConfigCenterData) => void;
  subpage: ConfigSubpage | null;
  openSubpage: (id: string, mode: "view" | "edit") => void;
  closeSubpage: () => void;
  notify: (message: string) => void;
  registerEditor: (editor: EditorGuard | null) => void;
}
