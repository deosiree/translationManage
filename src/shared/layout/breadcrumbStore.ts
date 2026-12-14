import { create } from "zustand";

interface BreadcrumbState {
  subLabel: string | null;
  setSubLabel: (label: string | null) => void;
}

export const useBreadcrumbStore = create<BreadcrumbState>((set) => ({
  subLabel: null,
  setSubLabel(label) {
    set({ subLabel: label });
  },
}));
