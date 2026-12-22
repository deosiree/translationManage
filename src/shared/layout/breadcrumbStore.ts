import { create } from "zustand";

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface BreadcrumbState {
  subLabel: string | null;
  items: readonly BreadcrumbItem[];
  hidden: boolean;
  setSubLabel: (label: string | null) => void;
  setItems: (items: readonly BreadcrumbItem[]) => void;
  setHidden: (hidden: boolean) => void;
}

export const useBreadcrumbStore = create<BreadcrumbState>((set) => ({
  subLabel: null,
  items: [],
  hidden: false,
  setSubLabel(label) {
    set({ subLabel: label });
  },
  setItems(items) {
    set({ items });
  },
  setHidden(hidden) {
    set({ hidden });
  },
}));
