export interface ProductTreeNode {
  id: string;
  name: string;
  kind: "department" | "product" | "module" | "common";
  path: string;
  children?: ProductTreeNode[];
}

export interface EntryItem {
  id: string;
  key: string;
  productId: string;
  moduleName: string;
  zhCN: string;
  enUS: string;
  jaJP: string;
  status: "translated" | "pending" | "review";
  updatedAt: string;
}

export interface EntriesOverview {
  tree: readonly ProductTreeNode[];
  items: EntryItem[];
}
