import { ProductTree, type ProductTreeProps } from "@/shared/product-tree";

export type EntryProductTreeProps = ProductTreeProps;

export function EntryProductTree(props: EntryProductTreeProps) {
  return <ProductTree {...props} />;
}
