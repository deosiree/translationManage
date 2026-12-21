import { create } from "zustand";

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface BreadcrumbState {
  subLabel: string | null;
  items: readonly BreadcrumbItem[];
  setSubLabel: (label: string | null) => void;
  setItems: (items: readonly BreadcrumbItem[]) => void;
}

export const useBreadcrumbStore = create<BreadcrumbState>((set) => ({
  subLabel: null,
  items: [],
  setSubLabel(label) {
    set({ subLabel: label });
  },
  setItems(items) {
    set({ items });
  },
}));
