export interface CascadeTreeNode {
  id: string;
  children?: readonly CascadeTreeNode[];
}

export type CascadeCheckState = "checked" | "unchecked" | "indeterminate";

function findNode(
  nodes: readonly CascadeTreeNode[],
  targetId: string
): CascadeTreeNode | undefined {
  for (const node of nodes) {
    if (node.id === targetId) {
      return node;
    }
    const found = findNode(node.children ?? [], targetId);
    if (found) {
      return found;
    }
  }
  return undefined;
}

function findAncestors(
  nodes: readonly CascadeTreeNode[],
  targetId: string,
  parents: CascadeTreeNode[] = []
): CascadeTreeNode[] | undefined {
  for (const node of nodes) {
    if (node.id === targetId) {
      return parents;
    }
    const found = findAncestors(node.children ?? [], targetId, [...parents, node]);
    if (found) {
      return found;
    }
  }
  return undefined;
}

function collectDescendantIds(node: CascadeTreeNode): string[] {
  return [node.id, ...(node.children ?? []).flatMap((child) => collectDescendantIds(child))];
}

function isFullySelected(node: CascadeTreeNode, selectedIds: ReadonlySet<string>): boolean {
  return collectDescendantIds(node).every((id) => selectedIds.has(id));
}

function isPartiallySelected(node: CascadeTreeNode, selectedIds: ReadonlySet<string>): boolean {
  return collectDescendantIds(node).some((id) => selectedIds.has(id));
}

export function getCascadeCheckState(
  nodes: readonly CascadeTreeNode[],
  selectedIds: ReadonlySet<string>,
  nodeId: string
): CascadeCheckState {
  const node = findNode(nodes, nodeId);
  if (!node || !isPartiallySelected(node, selectedIds)) {
    return "unchecked";
  }
  return isFullySelected(node, selectedIds) ? "checked" : "indeterminate";
}

export function setCascadeSelection(
  nodes: readonly CascadeTreeNode[],
  selectedIds: ReadonlySet<string>,
  nodeId: string,
  checked: boolean
): Set<string> {
  const node = findNode(nodes, nodeId);
  if (!node) {
    return new Set(selectedIds);
  }

  const next = new Set(selectedIds);
  for (const descendantId of collectDescendantIds(node)) {
    if (checked) {
      next.add(descendantId);
    } else {
      next.delete(descendantId);
    }
  }

  const ancestors = findAncestors(nodes, nodeId) ?? [];
  for (const ancestor of ancestors.reverse()) {
    if ((ancestor.children ?? []).every((child) => isFullySelected(child, next))) {
      next.add(ancestor.id);
    } else {
      next.delete(ancestor.id);
    }
  }
  return next;
}
