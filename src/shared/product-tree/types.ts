export type ProductTreeNodeKind = "company" | "department" | "classify" | "product" | "module";

export interface ProductTreeNode {
  id: string;
  name: string;
  kind: ProductTreeNodeKind;
  path: string;
  entryCount: number;
  moduleName?: string;
  children?: readonly ProductTreeNode[];
}
