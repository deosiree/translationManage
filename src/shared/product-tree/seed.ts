import type { ProductTreeNode } from "./types";

export const LARGE_MOCK_PRODUCT_IDS = new Set<string>([
  "prod-develop",
  "prod-mon-cn-1120",
  "prod-mon-620",
]);

export const PRODUCT_TREE_SEED: readonly ProductTreeNode[] = [
  {
    id: "comp-syhr",
    name: "思源宏瑞",
    type: "company",
    kind: "company",
    path: "思源宏瑞",
    entryCount: 3003,
    children: [
      {
        id: "dept-platform",
        name: "通用平台部",
        type: "directory",
        kind: "department",
        path: "思源宏瑞 / 通用平台部",
        entryCount: 2002,
        children: [
          {
            id: "prod-develop",
            name: "develop",
            type: "product",
            kind: "product",
            path: "思源宏瑞 / 通用平台部 / develop",
            entryCount: 1001,
            isGitBound: true,
            gitStatus: "conflict",
            conflictCount: 6,
            branch: "develop",
          },
          {
            id: "prod-mon-cn-1120",
            name: "mon-cn-1.12.0",
            type: "product",
            kind: "product",
            path: "思源宏瑞 / 通用平台部 / mon-cn-1.12.0",
            entryCount: 1001,
            isGitBound: true,
            gitStatus: "modified",
            conflictCount: 0,
            branch: "mon-cn-1.12.1",
          },
          {
            id: "prod-mon-cn-195",
            name: "mon-cn-1.9.5",
            type: "product",
            kind: "product",
            path: "思源宏瑞 / 通用平台部 / mon-cn-1.9.5",
            entryCount: 0,
            isGitBound: true,
            gitStatus: "synced",
            conflictCount: 0,
            branch: "release/1.9.5",
          },
          {
            id: "prod-cloud",
            name: "云平台",
            type: "product",
            kind: "product",
            path: "思源宏瑞 / 通用平台部 / 云平台",
            entryCount: 0,
            isGitBound: false,
            gitStatus: "unbound",
            conflictCount: 0,
          },
          {
            id: "prod-overseas-all",
            name: "监控海外版（全语言）",
            type: "product",
            kind: "product",
            path: "思源宏瑞 / 通用平台部 / 监控海外版（全语言）",
            entryCount: 0,
            isGitBound: false,
            gitStatus: "unbound",
            conflictCount: 0,
          },
          {
            id: "prod-gateway",
            name: "网关机版（英俄法西）",
            type: "product",
            kind: "product",
            path: "思源宏瑞 / 通用平台部 / 网关机版（英俄法西）",
            entryCount: 0,
            isGitBound: true,
            gitStatus: "synced",
            conflictCount: 0,
            branch: "main",
          },
          {
            id: "prod-toolbox",
            name: "toolBox_develop版本",
            type: "product",
            kind: "product",
            path: "思源宏瑞 / 通用平台部 / toolBox_develop版本",
            entryCount: 0,
            isGitBound: true,
            gitStatus: "synced",
            conflictCount: 0,
            branch: "develop",
          },
        ],
      },
      {
        id: "dept-translation",
        name: "翻译科",
        type: "directory",
        kind: "department",
        path: "思源宏瑞 / 翻译科",
        entryCount: 0,
        children: [],
      },
      {
        id: "dept-testing",
        name: "测试科",
        type: "directory",
        kind: "department",
        path: "思源宏瑞 / 测试科",
        entryCount: 0,
        children: [],
      },
      {
        id: "dept-monitor",
        name: "监控系统部",
        type: "directory",
        kind: "department",
        path: "思源宏瑞 / 监控系统部",
        entryCount: 1001,
        children: [
          {
            id: "prod-mon-620",
            name: "6.2.0",
            type: "product",
            kind: "product",
            path: "思源宏瑞 / 监控系统部 / 6.2.0",
            entryCount: 1001,
            isGitBound: true,
            gitStatus: "synced",
            conflictCount: 0,
            branch: "release/6.2.0",
          },
          {
            id: "prod-ems-overseas",
            name: "储能EMS海外版",
            type: "product",
            kind: "product",
            path: "思源宏瑞 / 监控系统部 / 储能EMS海外版",
            entryCount: 0,
            isGitBound: true,
            gitStatus: "synced",
            conflictCount: 0,
            branch: "main",
          },
        ],
      },
      {
        id: "dept-device",
        name: "装置开发部",
        type: "directory",
        kind: "department",
        path: "思源宏瑞 / 装置开发部",
        entryCount: 0,
        children: [
          {
            id: "prod-bzt",
            name: "可视化备自投装置",
            type: "product",
            kind: "product",
            path: "思源宏瑞 / 装置开发部 / 可视化备自投装置",
            entryCount: 0,
            isGitBound: false,
            gitStatus: "unbound",
            conflictCount: 0,
          },
          {
            id: "prod-device-platform",
            name: "平台词条",
            type: "product",
            kind: "product",
            path: "思源宏瑞 / 装置开发部 / 平台词条",
            entryCount: 0,
            isGitBound: true,
            gitStatus: "synced",
            conflictCount: 0,
            branch: "main",
          },
          {
            id: "prod-6u",
            name: "过程层6U重构平台",
            type: "product",
            kind: "product",
            path: "思源宏瑞 / 装置开发部 / 过程层6U重构平台",
            entryCount: 0,
            isGitBound: true,
            gitStatus: "synced",
            conflictCount: 0,
            branch: "main",
          },
        ],
      },
      {
        id: "dept-ai",
        name: "人工智能部",
        type: "directory",
        kind: "department",
        path: "思源宏瑞 / 人工智能部",
        entryCount: 0,
        children: [
          {
            id: "prod-ai-vision",
            name: "视觉平台词条",
            type: "product",
            kind: "product",
            path: "思源宏瑞 / 人工智能部 / 视觉平台词条",
            entryCount: 0,
            isGitBound: false,
            gitStatus: "unbound",
            conflictCount: 0,
          },
        ],
      },
    ],
  },
  {
    id: "comp-qingneng",
    name: "清能",
    type: "company",
    kind: "company",
    path: "清能",
    entryCount: 0,
    children: [
      {
        id: "dept-flex-trans",
        name: "柔性输电系统部",
        type: "directory",
        kind: "department",
        path: "清能 / 柔性输电系统部",
        entryCount: 0,
        children: [
          {
            id: "prod-svg-master",
            name: "SVG / 可视化1.0主控",
            type: "product",
            kind: "product",
            path: "清能 / 柔性输电系统部 / SVG / 可视化1.0主控",
            entryCount: 0,
            isGitBound: true,
            gitStatus: "synced",
            conflictCount: 0,
            branch: "main",
          },
          {
            id: "prod-xizang-ssc",
            name: "西藏SSC",
            type: "product",
            kind: "product",
            path: "清能 / 柔性输电系统部 / 西藏SSC",
            entryCount: 0,
            isGitBound: true,
            gitStatus: "synced",
            conflictCount: 0,
            branch: "main",
          },
        ],
      },
    ],
  },
  {
    id: "comp-yanjiuyuan",
    name: "中研院",
    type: "company",
    kind: "company",
    path: "中研院",
    entryCount: 0,
    children: [
      {
        id: "dept-frontier",
        name: "前沿研发部",
        type: "directory",
        kind: "department",
        path: "中研院 / 前沿研发部",
        entryCount: 0,
        children: [
          {
            id: "prod-base-entries",
            name: "基础平台词条",
            type: "product",
            kind: "product",
            path: "中研院 / 前沿研发部 / 基础平台词条",
            entryCount: 0,
            isGitBound: false,
            gitStatus: "unbound",
            conflictCount: 0,
          },
        ],
      },
    ],
  },
];

export function findFirstProductNode(nodes: readonly ProductTreeNode[]): ProductTreeNode | null {
  for (const node of nodes) {
    if (node.kind === "product" || node.type === "product") {
      return node;
    }
    if (node.children) {
      const found = findFirstProductNode(node.children);
      if (found) return found;
    }
  }
  return null;
}

export function findProductById(
  nodes: readonly ProductTreeNode[],
  id: string
): ProductTreeNode | null {
  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }
    if (node.children) {
      const found = findProductById(node.children, id);
      if (found) return found;
    }
  }
  return null;
}

export function findNodeByName(
  nodes: readonly ProductTreeNode[],
  name: string
): ProductTreeNode | null {
  for (const node of nodes) {
    if (node.name === name) {
      return node;
    }
    if (node.children) {
      const found = findNodeByName(node.children, name);
      if (found) return found;
    }
  }
  return null;
}

export interface DepartmentTreeNode {
  id: string;
  name: string;
  path: string;
  companyName: string;
}

export function listDepartments(
  nodes: readonly ProductTreeNode[] = PRODUCT_TREE_SEED
): DepartmentTreeNode[] {
  const result: DepartmentTreeNode[] = [];
  for (const company of nodes) {
    for (const child of company.children ?? []) {
      if (child.type !== "directory" && child.kind !== "department") continue;
      result.push({
        id: child.id,
        name: child.name,
        path: child.path,
        companyName: company.name,
      });
    }
  }
  return result;
}

export function listProductNodes(
  nodes: readonly ProductTreeNode[] = PRODUCT_TREE_SEED
): ProductTreeNode[] {
  const result: ProductTreeNode[] = [];
  for (const node of nodes) {
    if (node.kind === "product" || node.type === "product") {
      result.push(node);
    }
    if (node.children) {
      result.push(...listProductNodes(node.children));
    }
  }
  return result;
}
