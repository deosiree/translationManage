import type { EntryReviewLanguage } from "@/shared/contracts/entryReview";
import type { GitSyncStatus, ProductTreeNodeType } from "@/shared/contracts/workspace";

export type ProductTreeNodeKind = "company" | "department" | "classify" | "product" | "module";

export type { GitSyncStatus, ProductTreeNodeType };

export interface ProductTreeNode {
  id: string;
  name: string;
  type: ProductTreeNodeType;
  kind: ProductTreeNodeKind;
  path: string;
  entryCount: number;
  isGitBound?: boolean;
  gitStatus?: GitSyncStatus;
  conflictCount?: number;
  moduleName?: string;
  /** 归档/冻结产品：词条页不可编辑（AT-35）。 */
  frozen?: boolean;
  /** Git 分支/来源展示（合并表格每行展示产品/分支来源）。 */
  branch?: string;
  /** Git 分支绝对路径。 */
  branchUrl?: string;
  /** 由分支绝对路径自动拆解的仓库地址。 */
  repoUrl?: string;
  /** 产品支持的目标语种列表。 */
  languages?: readonly EntryReviewLanguage[];
  children?: readonly ProductTreeNode[];
}
