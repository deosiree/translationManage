export type ProductTreeNodeKind = "company" | "department" | "classify" | "product" | "module";

export interface ProductTreeNode {
  id: string;
  name: string;
  kind: ProductTreeNodeKind;
  path: string;
  entryCount: number;
  moduleName?: string;
  /** 归档/冻结产品：词条页不可编辑（AT-35）。 */
  frozen?: boolean;
  /** Git 分支/来源展示（合并表格每行展示产品/分支来源）。 */
  branch?: string;
  children?: readonly ProductTreeNode[];
}
