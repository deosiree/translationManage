import type {
  CommitOption,
  ConflictEntryItem,
  ConflictFileGroup,
  ConflictResolution,
  GitSyncStatus,
  ShortLanguageCode,
} from "@/shared/contracts/workspace";
import {
  ENTRY_TO_SHORT_LANG,
  SHORT_LANG_LABELS,
  SHORT_TO_ENTRY_LANG,
} from "@/shared/contracts/workspace";
import { createMockStore } from "@/shared/mock/storage";
import { buildDefaultGitBranchUrl, parseGitBranchUrl } from "@/shared/utils/gitBranchUrl";
import type {
  EntriesHistoryDiffItem,
  EntriesHistoryDiffResult,
  GitVersionDiffItem,
  GitVersionDiffResult,
  ProductNodeMeta,
} from "../domain/port";
import type { EntryLanguageCode, EntryRecord, ProductTreeNode } from "../domain/types";

export interface CustomDirectoryRecord {
  id: string;
  parentId: string;
  name: string;
}

export interface CustomProductRecord {
  id: string;
  parentId: string;
  name: string;
  isGitBound: boolean;
  branch?: string;
  branchUrl?: string;
  repoUrl?: string;
  languages?: EntryLanguageCode[];
}

export interface TreeNodeEditPatch {
  name?: string;
  isGitBound?: boolean;
  branch?: string;
  branchUrl?: string;
  repoUrl?: string;
  languages?: EntryLanguageCode[];
}

const DEFAULT_PRODUCT_LANGUAGES: readonly EntryLanguageCode[] = [
  "english",
  "russian",
  "spanish",
  "french",
  "chinese",
];

function resolveProductMeta(
  productId: string,
  base: {
    branchUrl?: string;
    repoUrl?: string;
    branch?: string;
    languages?: readonly EntryLanguageCode[];
  },
  edit: TreeNodeEditPatch | undefined,
  isGitBound: boolean
): {
  branchUrl?: string;
  repoUrl?: string;
  branch?: string;
  languages: readonly EntryLanguageCode[];
} {
  const languages = edit?.languages ?? base.languages ?? DEFAULT_PRODUCT_LANGUAGES;
  if (!isGitBound) {
    return {
      branchUrl: undefined,
      repoUrl: undefined,
      branch: undefined,
      languages,
    };
  }
  const branch = edit?.branch ?? base.branch ?? "main";
  const branchUrl =
    edit?.branchUrl ?? base.branchUrl ?? buildDefaultGitBranchUrl(productId, branch);
  const parsed = parseGitBranchUrl(branchUrl);
  const repoUrl = edit?.repoUrl ?? base.repoUrl ?? (parsed.valid ? parsed.repoUrl : undefined);
  return {
    branchUrl,
    repoUrl,
    branch: edit?.branch ?? (parsed.valid ? parsed.branch : branch),
    languages,
  };
}

export interface GitWorkspaceState {
  createdDirectories: CustomDirectoryRecord[];
  createdProducts: CustomProductRecord[];
  nodeEdits: Record<string, TreeNodeEditPatch>;
  modifiedLangsByProduct: Record<string, Record<string, EntryLanguageCode[]>>;
  /** 本地已提交但尚未推送的语种：productId -> entryId -> languages。 */
  committedLangsByProduct: Record<string, Record<string, EntryLanguageCode[]>>;
  conflictsByProduct: Record<string, ConflictFileGroup[]>;
  commitsByProduct: Record<string, CommitOption[]>;
  pendingPushByProduct: Record<string, boolean>;
  aheadCountByProduct: Record<string, number>;
  behindCountByProduct: Record<string, number>;
}

const DEFAULT_COMMITS: readonly CommitOption[] = [
  {
    hash: "f5b90e1c9d4a72f38b1a92d10a3b4c5d6e7f8001",
    shortHash: "f5b90e1",
    message: "feat(i18n): 更新通用平台多语言状态提示",
    author: "张工",
    committedAt: "2026-12-13T16:10:00.000Z",
  },
  {
    hash: "a81d42ce3b1098c4d52f11a97c8e6d5b4a3c2002",
    shortHash: "a81d42c",
    message: "feat(i18n): 更新认证与告警面板词条",
    author: "李译",
    committedAt: "2026-12-11T10:22:00.000Z",
  },
  {
    hash: "49a1c22f8a7d6c5b4e3f2a1d0c9b8a7f6e5d4003",
    shortHash: "49a1c22",
    message: "chore(i18n): 基准版本 v2.5 语言包冻结快照",
    author: "王审",
    committedAt: "2026-12-05T18:00:00.000Z",
  },
];

function createInitialConflicts(): Record<string, ConflictFileGroup[]> {
  return {
    "prod-develop": [
      {
        fileId: "file-alarm-panel",
        fileName: "alarm_panel.ts",
        moduleName: "alarm_panel.ts",
        unresolvedCount: 3,
        items: [
          {
            entryId: "prod-develop-entry-0001",
            key: "alarm.device.offline.0001",
            entry: "设备连接已断开，请检查网关状态",
            tag: "alarm",
            comment: "告警弹窗主提示",
            entrySource: "alarm_panel.ts",
            lang: "en",
            gitValue: "Device connection lost. Please check gateway immediately.",
            dbValue: "Device disconnected. Please check gateway status.",
            resolution: "unresolved",
          },
          {
            entryId: "prod-develop-entry-0006",
            key: "alarm.device.offline.0006",
            entry: "[#6] 设备连接已断开，请检查网关状态",
            tag: "alarm",
            comment: "告警弹窗主提示 #6",
            entrySource: "alarm_panel.ts",
            lang: "ru",
            gitValue: "Соединение потеряно. Проверьте шлюз.",
            dbValue: "Устройство отключено. Проверьте состояние шлюза.",
            resolution: "unresolved",
          },
          {
            entryId: "prod-develop-entry-0011",
            key: "alarm.device.offline.0011",
            entry: "[#11] 设备连接已断开，请检查网关状态",
            tag: "alarm",
            comment: "告警弹窗主提示 #11",
            entrySource: "alarm_panel.ts",
            lang: "es",
            gitValue: "Conexión perdida. Verifique la pasarela.",
            dbValue: "Dispositivo desconectado. Compruebe el estado de la pasarela.",
            resolution: "unresolved",
          },
        ],
      },
      {
        fileId: "file-common-toolbar",
        fileName: "common_toolbar.ts",
        moduleName: "common_toolbar.ts",
        unresolvedCount: 3,
        items: [
          {
            entryId: "prod-develop-entry-0005",
            key: "common.action.confirm.0005",
            entry: "确认保存当前修改",
            tag: "ui",
            comment: "通用按钮文案",
            entrySource: "common_toolbar.ts",
            lang: "en",
            gitValue: "Confirm & save all modifications",
            dbValue: "Confirm and save changes",
            resolution: "unresolved",
          },
          {
            entryId: "prod-develop-entry-0010",
            key: "common.action.confirm.0010",
            entry: "[#10] 确认保存当前修改",
            tag: "ui",
            comment: "通用按钮文案 #10",
            entrySource: "common_toolbar.ts",
            lang: "fr",
            gitValue: "Confirmer et sauvegarder les modifications",
            dbValue: "Confirmer et enregistrer",
            resolution: "unresolved",
          },
          {
            entryId: "prod-develop-entry-0015",
            key: "common.action.confirm.0015",
            entry: "[#15] 确认保存当前修改",
            tag: "ui",
            comment: "通用按钮文案 #15",
            entrySource: "common_toolbar.ts",
            lang: "zh",
            gitValue: "确认并保存全部更改",
            dbValue: "确认保存当前修改",
            resolution: "unresolved",
          },
        ],
      },
    ],
  };
}

function createInitialModifiedLangs(): Record<string, Record<string, EntryLanguageCode[]>> {
  return {
    "prod-develop": {
      "prod-develop-entry-0002": ["english"],
      "prod-develop-entry-0004": ["english", "spanish"],
      "prod-develop-entry-0007": ["russian"],
      "prod-develop-entry-0010": ["french"],
    },
    "prod-mon-cn-1120": {
      "prod-mon-cn-1120-entry-0002": ["english"],
      "prod-mon-cn-1120-entry-0005": ["chinese", "english"],
      "prod-mon-cn-1120-entry-0008": ["russian"],
    },
  };
}

function createInitialCommittedLangs(): Record<string, Record<string, EntryLanguageCode[]>> {
  return {
    "prod-develop": {
      "prod-develop-entry-0003": ["english"],
    },
    "prod-mon-cn-1120": {
      "prod-mon-cn-1120-entry-0001": ["english"],
    },
    "prod-gateway": {
      "prod-gateway-entry-0001": ["english"],
    },
    "prod-toolbox": {
      "prod-toolbox-entry-0001": ["english", "russian"],
    },
  };
}

export const entriesGitWorkspaceStore = createMockStore<GitWorkspaceState>({
  key: "tm_entries_git_workspace_v1",
  version: 3,
  label: "词条 Git 同步与树扩展数据",
  module: "entries",
  createSeed: () => ({
    createdDirectories: [],
    createdProducts: [],
    nodeEdits: {},
    modifiedLangsByProduct: createInitialModifiedLangs(),
    committedLangsByProduct: createInitialCommittedLangs(),
    conflictsByProduct: createInitialConflicts(),
    commitsByProduct: {
      "prod-develop": DEFAULT_COMMITS.map((c) => ({ ...c })),
      "prod-mon-cn-1120": DEFAULT_COMMITS.map((c) => ({ ...c })),
      "prod-mon-620": DEFAULT_COMMITS.map((c) => ({ ...c })),
      "prod-mon-cn-195": DEFAULT_COMMITS.slice(0, 2).map((c) => ({ ...c })),
      "prod-gateway": DEFAULT_COMMITS.slice(0, 2).map((c) => ({ ...c })),
      "prod-toolbox": DEFAULT_COMMITS.slice(0, 2).map((c) => ({ ...c })),
    },
    pendingPushByProduct: {},
    aheadCountByProduct: {
      "prod-gateway": 1,
      "prod-toolbox": 2,
    },
    behindCountByProduct: {
      "prod-mon-cn-1120": 2,
      "prod-mon-cn-195": 2,
      "prod-toolbox": 1,
    },
  }),
});

export function getProductGitSnapshot(
  productId: string,
  baseNode?: Pick<ProductTreeNode, "id" | "isGitBound"> | null
): {
  modifiedLangsByEntry: Readonly<Record<string, readonly EntryLanguageCode[]>>;
  committedLangsByEntry: Readonly<Record<string, readonly EntryLanguageCode[]>>;
  conflictLangsByEntry: Readonly<Record<string, readonly EntryLanguageCode[]>>;
  conflictEntryIds: ReadonlySet<string>;
  isGitBound: boolean;
} {
  const state = entriesGitWorkspaceStore.get();
  const isGitBound = resolveProductGitBound(
    { id: productId, isGitBound: baseNode?.isGitBound ?? true },
    state
  );
  const modifiedLangsByEntry = state.modifiedLangsByProduct[productId] ?? {};
  const committedLangsByEntry = state.committedLangsByProduct?.[productId] ?? {};
  const groups = state.conflictsByProduct[productId] ?? [];
  const conflictEntryIds = new Set<string>();
  const conflictLangsByEntry: Record<string, EntryLanguageCode[]> = {};
  for (const group of groups) {
    for (const item of group.items) {
      if (item.resolution !== "unresolved") continue;
      conflictEntryIds.add(item.entryId);
      const lang = shortLangToEntryLang(item.lang);
      if (!lang) continue;
      const existing = conflictLangsByEntry[item.entryId] ?? [];
      if (!existing.includes(lang)) {
        conflictLangsByEntry[item.entryId] = [...existing, lang];
      }
    }
  }
  return {
    modifiedLangsByEntry,
    committedLangsByEntry,
    conflictLangsByEntry,
    conflictEntryIds,
    isGitBound,
  };
}

export function getModifiedLangsForEntry(
  productId: string,
  entryId: string
): readonly EntryLanguageCode[] {
  return entriesGitWorkspaceStore.get().modifiedLangsByProduct[productId]?.[entryId] ?? [];
}

export function getConflictEntryIdsForProduct(productId: string): ReadonlySet<string> {
  const groups = entriesGitWorkspaceStore.get().conflictsByProduct[productId] ?? [];
  const ids = new Set<string>();
  for (const group of groups) {
    for (const item of group.items) {
      if (item.resolution === "unresolved") {
        ids.add(item.entryId);
      }
    }
  }
  return ids;
}

export function recordModifiedLanguages(
  productId: string,
  entryId: string,
  languages: readonly EntryLanguageCode[]
): void {
  if (languages.length === 0) return;
  entriesGitWorkspaceStore.update((current) => {
    const productMap = { ...(current.modifiedLangsByProduct[productId] ?? {}) };
    const existing = new Set(productMap[entryId] ?? []);
    for (const lang of languages) {
      existing.add(lang);
    }
    productMap[entryId] = [...existing];
    return {
      ...current,
      modifiedLangsByProduct: {
        ...current.modifiedLangsByProduct,
        [productId]: productMap,
      },
    };
  });
}

function resolveProductGitBound(
  node: Pick<ProductTreeNode, "id" | "isGitBound">,
  state: GitWorkspaceState
): boolean {
  const edit = state.nodeEdits[node.id];
  if (edit && edit.isGitBound !== undefined) {
    return edit.isGitBound;
  }
  const created = state.createdProducts.find((item) => item.id === node.id);
  if (created) {
    return created.isGitBound;
  }
  return node.isGitBound ?? true;
}

function computeModuleStatus(
  productId: string,
  moduleName: string,
  isGitBound: boolean,
  hasModified: boolean,
  state: GitWorkspaceState
): { gitStatus: GitSyncStatus; conflictCount: number } {
  if (!isGitBound) {
    return { gitStatus: "unbound", conflictCount: 0 };
  }
  const groups = state.conflictsByProduct[productId] ?? [];
  let conflictCount = 0;
  for (const group of groups) {
    if (group.moduleName === moduleName) {
      conflictCount += group.items.filter((item) => item.resolution === "unresolved").length;
    }
  }
  if (conflictCount > 0) {
    return { gitStatus: "conflict", conflictCount };
  }
  if (hasModified) {
    return { gitStatus: "modified", conflictCount: 0 };
  }
  return { gitStatus: "synced", conflictCount: 0 };
}

export function buildProductNameMap(baseTree: readonly ProductTreeNode[]): Map<string, string> {
  const state = entriesGitWorkspaceStore.get();
  const map = new Map<string, string>();
  const walk = (nodes: readonly ProductTreeNode[]) => {
    for (const node of nodes) {
      if (node.type === "product" || node.kind === "product") {
        const edited = state.nodeEdits[node.id]?.name?.trim();
        map.set(node.id, edited || node.name);
      }
      if (node.children) walk(node.children);
    }
  };
  walk(baseTree);
  for (const prod of state.createdProducts) {
    const edited = state.nodeEdits[prod.id]?.name?.trim();
    map.set(prod.id, edited || prod.name);
  }
  return map;
}

function computeProductStatus(
  productId: string,
  isGitBound: boolean,
  state: GitWorkspaceState
): { gitStatus: GitSyncStatus; conflictCount: number } {
  if (!isGitBound) {
    return { gitStatus: "unbound", conflictCount: 0 };
  }
  const groups = state.conflictsByProduct[productId] ?? [];
  let conflictCount = 0;
  for (const group of groups) {
    conflictCount += group.items.filter((item) => item.resolution === "unresolved").length;
  }
  if (conflictCount > 0) {
    return { gitStatus: "conflict", conflictCount };
  }
  const modifiedCount = Object.keys(state.modifiedLangsByProduct[productId] ?? {}).length;
  const committedCount = Object.keys(state.committedLangsByProduct?.[productId] ?? {}).length;
  const aheadCount = state.aheadCountByProduct?.[productId] ?? 0;
  const behindCount = state.behindCountByProduct?.[productId] ?? 0;
  if (
    modifiedCount > 0 ||
    committedCount > 0 ||
    aheadCount > 0 ||
    behindCount > 0 ||
    state.pendingPushByProduct[productId]
  ) {
    return { gitStatus: "modified", conflictCount: 0 };
  }
  return { gitStatus: "synced", conflictCount: 0 };
}

export function getProductGitSyncCounts(productId: string): {
  aheadCount: number;
  behindCount: number;
  conflictCount: number;
  modifiedCount: number;
} {
  const state = entriesGitWorkspaceStore.get();
  const groups = state.conflictsByProduct[productId] ?? [];
  let conflictCount = 0;
  for (const group of groups) {
    conflictCount += group.items.filter((item) => item.resolution === "unresolved").length;
  }
  const modifiedCount = Object.keys(state.modifiedLangsByProduct[productId] ?? {}).length;
  const aheadCount = state.aheadCountByProduct?.[productId] ?? 0;
  const behindCount = state.behindCountByProduct?.[productId] ?? 0;
  return { aheadCount, behindCount, conflictCount, modifiedCount };
}

function injectCustomNodes(
  nodes: readonly ProductTreeNode[],
  parentPath: string,
  state: GitWorkspaceState
): ProductTreeNode[] {
  return nodes.map((node) => {
    const edit = state.nodeEdits[node.id];
    const nextName = edit?.name?.trim() ? edit.name.trim() : node.name;
    const nextPath = parentPath ? `${parentPath} / ${nextName}` : nextName;

    const existingChildren = node.children ? injectCustomNodes(node.children, nextPath, state) : [];

    // 仅目录/公司节点下可挂载自定义目录或自定义产品
    const extraDirs: ProductTreeNode[] =
      node.type === "company" || node.type === "directory"
        ? state.createdDirectories
            .filter((dir) => dir.parentId === node.id)
            .map((dir) => {
              const dirEdit = state.nodeEdits[dir.id];
              const dirName = dirEdit?.name?.trim() ? dirEdit.name.trim() : dir.name;
              const dirPath = `${nextPath} / ${dirName}`;
              return {
                id: dir.id,
                name: dirName,
                type: "directory" as const,
                kind: "department" as const,
                path: dirPath,
                entryCount: 0,
                children: injectCustomNodes([], dirPath, state).concat(
                  buildCreatedChildrenForParent(dir.id, dirPath, state)
                ),
              };
            })
        : [];

    const extraProds: ProductTreeNode[] =
      node.type === "company" || node.type === "directory"
        ? buildCreatedProductsForParent(node.id, nextPath, state)
        : [];

    const mergedChildren = [...existingChildren, ...extraDirs, ...extraProds];

    if (node.type === "product") {
      const isGitBound = resolveProductGitBound(node, state);
      const meta = resolveProductMeta(node.id, node, edit, isGitBound);
      return {
        ...node,
        name: nextName,
        path: nextPath,
        isGitBound,
        ...meta,
        children: mergedChildren,
      };
    }

    return {
      ...node,
      name: nextName,
      path: nextPath,
      children: mergedChildren,
    };
  });
}

function buildCreatedProductsForParent(
  parentId: string,
  parentPath: string,
  state: GitWorkspaceState
): ProductTreeNode[] {
  return state.createdProducts
    .filter((prod) => prod.parentId === parentId)
    .map((prod) => {
      const edit = state.nodeEdits[prod.id];
      const prodName = edit?.name?.trim() ? edit.name.trim() : prod.name;
      const isGitBound = edit?.isGitBound ?? prod.isGitBound;
      const status = computeProductStatus(prod.id, isGitBound, state);
      const meta = resolveProductMeta(prod.id, prod, edit, isGitBound);
      return {
        id: prod.id,
        name: prodName,
        type: "product",
        kind: "product",
        path: `${parentPath} / ${prodName}`,
        entryCount: 0,
        isGitBound,
        gitStatus: status.gitStatus,
        conflictCount: status.conflictCount,
        ...meta,
        children: [],
      };
    });
}

function buildCreatedChildrenForParent(
  parentId: string,
  parentPath: string,
  state: GitWorkspaceState
): ProductTreeNode[] {
  const dirs: ProductTreeNode[] = state.createdDirectories
    .filter((dir) => dir.parentId === parentId)
    .map((dir) => {
      const dirEdit = state.nodeEdits[dir.id];
      const dirName = dirEdit?.name?.trim() ? dirEdit.name.trim() : dir.name;
      const dirPath = `${parentPath} / ${dirName}`;
      return {
        id: dir.id,
        name: dirName,
        type: "directory",
        kind: "department",
        path: dirPath,
        entryCount: 0,
        children: buildCreatedChildrenForParent(dir.id, dirPath, state),
      };
    });
  return [...dirs, ...buildCreatedProductsForParent(parentId, parentPath, state)];
}

export function buildEffectiveProductTree(
  baseTree: readonly ProductTreeNode[],
  listEntriesForProduct: (productId: string) => readonly EntryRecord[]
): ProductTreeNode[] {
  const state = entriesGitWorkspaceStore.get();
  const withCustom = injectCustomNodes(baseTree, "", state);

  const enrichModulesAndStatuses = (nodes: readonly ProductTreeNode[]): ProductTreeNode[] =>
    nodes.map((node) => {
      if (node.type === "product") {
        const isGitBound = resolveProductGitBound(node, state);
        const entries = listEntriesForProduct(node.id);
        const modifiedMap = state.modifiedLangsByProduct[node.id] ?? {};
        const counts = new Map<string, number>();
        const modifiedModules = new Set<string>();
        for (const entry of entries) {
          const moduleName = entry.entrySource || entry.diFileName || "default";
          counts.set(moduleName, (counts.get(moduleName) ?? 0) + 1);
          if ((modifiedMap[entry.id]?.length ?? 0) > 0) {
            modifiedModules.add(moduleName);
          }
        }
        const modules: ProductTreeNode[] = [...counts]
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([moduleName, entryCount]) => {
            const modStatus = computeModuleStatus(
              node.id,
              moduleName,
              isGitBound,
              modifiedModules.has(moduleName),
              state
            );
            return {
              id: `${node.id}:module:${moduleName}`,
              name: moduleName,
              type: "module" as const,
              kind: "module" as const,
              moduleName,
              path: `${node.path} / ${moduleName}`,
              entryCount,
              isGitBound,
              gitStatus: modStatus.gitStatus,
              conflictCount: modStatus.conflictCount,
            };
          });
        const prodStatus = computeProductStatus(node.id, isGitBound, state);
        return {
          ...node,
          isGitBound,
          gitStatus: prodStatus.gitStatus,
          conflictCount: prodStatus.conflictCount,
          children: modules,
        };
      }
      return {
        ...node,
        children: node.children ? enrichModulesAndStatuses(node.children) : [],
      };
    });

  return enrichModulesAndStatuses(withCustom);
}

export function createDirectoryNodeInStore(parentId: string, name: string): void {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error("目录名称不能为空");
  }
  const id = `dir-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  entriesGitWorkspaceStore.update((current) => ({
    ...current,
    createdDirectories: [...current.createdDirectories, { id, parentId, name: trimmed }],
  }));
}

export function createProductNodeInStore(
  parentId: string,
  name: string,
  isGitBound: boolean,
  meta?: ProductNodeMeta
): string {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error("产品名称不能为空");
  }
  const id = `prod-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const parsed = isGitBound && meta?.branchUrl ? parseGitBranchUrl(meta.branchUrl) : null;
  const branch = isGitBound
    ? (meta?.branch ?? (parsed?.valid ? parsed.branch : "main"))
    : undefined;
  const branchUrl = isGitBound
    ? (meta?.branchUrl ?? buildDefaultGitBranchUrl(id, branch ?? "main"))
    : undefined;
  const repoUrl = isGitBound
    ? (meta?.repoUrl ?? (branchUrl ? parseGitBranchUrl(branchUrl).repoUrl : undefined))
    : undefined;

  entriesGitWorkspaceStore.update((current) => ({
    ...current,
    createdProducts: [
      ...current.createdProducts,
      {
        id,
        parentId,
        name: trimmed,
        isGitBound,
        branch,
        branchUrl,
        repoUrl,
        languages: meta?.languages ? [...meta.languages] : [...DEFAULT_PRODUCT_LANGUAGES],
      },
    ],
    commitsByProduct: isGitBound
      ? {
          ...current.commitsByProduct,
          [id]: DEFAULT_COMMITS.slice(0, 1).map((c) => ({ ...c })),
        }
      : current.commitsByProduct,
  }));
  return id;
}

export function editTreeNodeInStore(
  nodeId: string,
  patch: { name: string; isGitBound?: boolean } & ProductNodeMeta
): void {
  const trimmed = patch.name.trim();
  if (!trimmed) {
    throw new Error("名称不能为空");
  }
  entriesGitWorkspaceStore.update((current) => {
    const prev = current.nodeEdits[nodeId] ?? {};
    const nextEdit: TreeNodeEditPatch = {
      ...prev,
      name: trimmed,
      ...(patch.isGitBound !== undefined ? { isGitBound: patch.isGitBound } : {}),
      ...(patch.languages !== undefined ? { languages: [...patch.languages] } : {}),
    };
    if (patch.isGitBound === false) {
      nextEdit.branchUrl = undefined;
      nextEdit.repoUrl = undefined;
      nextEdit.branch = undefined;
    } else {
      if (patch.branchUrl !== undefined) {
        nextEdit.branchUrl = patch.branchUrl;
        const parsed = parseGitBranchUrl(patch.branchUrl);
        if (parsed.valid) {
          nextEdit.repoUrl = patch.repoUrl ?? parsed.repoUrl;
          nextEdit.branch = patch.branch ?? parsed.branch;
        }
      }
      if (patch.repoUrl !== undefined) nextEdit.repoUrl = patch.repoUrl;
      if (patch.branch !== undefined) nextEdit.branch = patch.branch;
    }
    const nextCommits = { ...current.commitsByProduct };
    if (patch.isGitBound === true && !nextCommits[nodeId]) {
      nextCommits[nodeId] = DEFAULT_COMMITS.slice(0, 2).map((c) => ({ ...c }));
    }
    return {
      ...current,
      nodeEdits: {
        ...current.nodeEdits,
        [nodeId]: nextEdit,
      },
      commitsByProduct: nextCommits,
    };
  });
}

export function getConflictGroupsForProduct(
  productId: string,
  moduleName?: string
): ConflictFileGroup[] {
  const groups = entriesGitWorkspaceStore.get().conflictsByProduct[productId] ?? [];
  const filtered = moduleName ? groups.filter((g) => g.moduleName === moduleName) : groups;
  return structuredClone(filtered);
}

function applyConflictGroupsTransition(
  current: GitWorkspaceState,
  productId: string,
  nextGroups: ConflictFileGroup[]
): GitWorkspaceState {
  const prevGroups = current.conflictsByProduct[productId] ?? [];
  const prevUnresolved = prevGroups.reduce(
    (sum, g) => sum + g.items.filter((i) => i.resolution === "unresolved").length,
    0
  );
  const nextUnresolved = nextGroups.reduce(
    (sum, g) => sum + g.items.filter((i) => i.resolution === "unresolved").length,
    0
  );
  const nextAhead = { ...(current.aheadCountByProduct ?? {}) };
  if (prevUnresolved > 0 && nextUnresolved === 0) {
    nextAhead[productId] = Math.max(nextAhead[productId] ?? 0, 1);
  }

  // 仅将「本次由 unresolved 变为 resolved」的条目语种并入已提交集合（待推送）。
  const nextByKey = new Map<string, ConflictEntryItem>();
  for (const group of nextGroups) {
    for (const item of group.items) {
      nextByKey.set(`${group.fileId}::${item.entryId}::${item.lang}`, item);
    }
  }
  const additions = new Map<string, EntryLanguageCode[]>();
  for (const group of prevGroups) {
    for (const item of group.items) {
      if (item.resolution !== "unresolved") continue;
      const next = nextByKey.get(`${group.fileId}::${item.entryId}::${item.lang}`);
      if (!next || next.resolution === "unresolved") continue;
      const lang = shortLangToEntryLang(item.lang);
      if (!lang) continue;
      const langs = additions.get(item.entryId) ?? [];
      if (!langs.includes(lang)) langs.push(lang);
      additions.set(item.entryId, langs);
    }
  }
  let nextCommitted = current.committedLangsByProduct ?? {};
  if (additions.size > 0) {
    const productCommitted = { ...(nextCommitted[productId] ?? {}) };
    for (const [entryId, langs] of additions) {
      const existing = new Set(productCommitted[entryId] ?? []);
      for (const lang of langs) existing.add(lang);
      productCommitted[entryId] = [...existing];
    }
    nextCommitted = {
      ...nextCommitted,
      [productId]: productCommitted,
    };
  }
  return {
    ...current,
    committedLangsByProduct: nextCommitted,
    conflictsByProduct: {
      ...current.conflictsByProduct,
      [productId]: nextGroups,
    },
    aheadCountByProduct: nextAhead,
  };
}

export function resolveConflictEntryInStore(
  productId: string,
  fileId: string,
  entryId: string,
  lang: string,
  resolution: Exclude<ConflictResolution, "unresolved">
): { groups: ConflictFileGroup[]; resolvedItems: ConflictEntryItem[] } {
  const resolvedItems: ConflictEntryItem[] = [];
  entriesGitWorkspaceStore.update((current) => {
    const groups = current.conflictsByProduct[productId] ?? [];
    const nextGroups = groups.map((group) => {
      if (group.fileId !== fileId) return group;
      const nextItems = group.items.map((item) => {
        if (item.entryId === entryId && item.lang === lang) {
          const updated: ConflictEntryItem = { ...item, resolution };
          if (item.resolution === "unresolved") resolvedItems.push(updated);
          return updated;
        }
        return item;
      });
      return {
        ...group,
        items: nextItems,
        unresolvedCount: nextItems.filter((i) => i.resolution === "unresolved").length,
      };
    });
    return applyConflictGroupsTransition(current, productId, nextGroups);
  });
  return {
    groups: getConflictGroupsForProduct(productId),
    resolvedItems,
  };
}

export function resolveConflictFileInStore(
  productId: string,
  fileId: string,
  resolution: Exclude<ConflictResolution, "unresolved">
): { groups: ConflictFileGroup[]; resolvedItems: ConflictEntryItem[] } {
  const resolvedItems: ConflictEntryItem[] = [];
  entriesGitWorkspaceStore.update((current) => {
    const groups = current.conflictsByProduct[productId] ?? [];
    const nextGroups = groups.map((group) => {
      if (group.fileId !== fileId) return group;
      const nextItems = group.items.map((item) => {
        const updated: ConflictEntryItem = { ...item, resolution };
        if (item.resolution === "unresolved") resolvedItems.push(updated);
        return updated;
      });
      return {
        ...group,
        items: nextItems,
        unresolvedCount: 0,
      };
    });
    return applyConflictGroupsTransition(current, productId, nextGroups);
  });
  return {
    groups: getConflictGroupsForProduct(productId),
    resolvedItems,
  };
}

export function resolveConflictItemsInStore(
  productId: string,
  targets: readonly { fileId: string; entryId: string; lang: string }[],
  resolution: Exclude<ConflictResolution, "unresolved">
): { groups: ConflictFileGroup[]; resolvedItems: ConflictEntryItem[] } {
  const targetKeys = new Set(targets.map((t) => `${t.fileId}::${t.entryId}::${t.lang}`));
  const resolvedItems: ConflictEntryItem[] = [];
  if (targetKeys.size === 0) {
    return {
      groups: getConflictGroupsForProduct(productId),
      resolvedItems,
    };
  }
  entriesGitWorkspaceStore.update((current) => {
    const groups = current.conflictsByProduct[productId] ?? [];
    const nextGroups = groups.map((group) => {
      const nextItems = group.items.map((item) => {
        if (targetKeys.has(`${group.fileId}::${item.entryId}::${item.lang}`)) {
          const updated: ConflictEntryItem = { ...item, resolution };
          if (item.resolution === "unresolved") resolvedItems.push(updated);
          return updated;
        }
        return item;
      });
      return {
        ...group,
        items: nextItems,
        unresolvedCount: nextItems.filter((i) => i.resolution === "unresolved").length,
      };
    });
    return applyConflictGroupsTransition(current, productId, nextGroups);
  });
  return {
    groups: getConflictGroupsForProduct(productId),
    resolvedItems,
  };
}

export function shortLangToEntryLang(shortLang: string): EntryLanguageCode | null {
  return SHORT_TO_ENTRY_LANG[shortLang as ShortLanguageCode] ?? null;
}

export function commitProductChangesInStore(
  productId: string,
  message: string,
  author: string
): CommitOption {
  const trimmed = message.trim();
  if (!trimmed) {
    throw new Error("提交说明不能为空");
  }
  const randomHex = Math.random().toString(16).slice(2, 9).padEnd(7, "0");
  const commit: CommitOption = {
    hash: `${randomHex}${Date.now().toString(16).padEnd(33, "0")}`.slice(0, 40),
    shortHash: randomHex,
    message: trimmed,
    author: author || "当前用户",
    committedAt: new Date().toISOString(),
  };
  entriesGitWorkspaceStore.update((current) => {
    const nextModified = { ...current.modifiedLangsByProduct };
    const productModified = nextModified[productId] ?? {};
    delete nextModified[productId];
    const productCommitted: Record<string, EntryLanguageCode[]> = {
      ...(current.committedLangsByProduct?.[productId] ?? {}),
    };
    for (const [entryId, langs] of Object.entries(productModified)) {
      const existing = new Set(productCommitted[entryId] ?? []);
      for (const lang of langs) existing.add(lang);
      if (existing.size > 0) productCommitted[entryId] = [...existing];
    }
    const nextCommitted = { ...(current.committedLangsByProduct ?? {}) };
    if (Object.keys(productCommitted).length > 0) {
      nextCommitted[productId] = productCommitted;
    } else {
      delete nextCommitted[productId];
    }
    const existingCommits = current.commitsByProduct[productId] ?? [...DEFAULT_COMMITS];
    const nextAhead = { ...(current.aheadCountByProduct ?? {}) };
    nextAhead[productId] = (nextAhead[productId] ?? 0) + 1;
    return {
      ...current,
      modifiedLangsByProduct: nextModified,
      committedLangsByProduct: nextCommitted,
      commitsByProduct: {
        ...current.commitsByProduct,
        [productId]: [commit, ...existingCommits],
      },
      pendingPushByProduct: {
        ...current.pendingPushByProduct,
        [productId]: true,
      },
      aheadCountByProduct: nextAhead,
    };
  });
  return commit;
}

export function pullProductFromGitInStore(productId: string): void {
  entriesGitWorkspaceStore.update((current) => {
    const nextBehind = { ...(current.behindCountByProduct ?? {}) };
    delete nextBehind[productId];
    return {
      ...current,
      behindCountByProduct: nextBehind,
    };
  });
}

export function pushProductToGitInStore(productId: string): void {
  entriesGitWorkspaceStore.update((current) => {
    const nextPending = { ...current.pendingPushByProduct };
    delete nextPending[productId];
    const nextAhead = { ...(current.aheadCountByProduct ?? {}) };
    delete nextAhead[productId];
    const nextCommitted = { ...(current.committedLangsByProduct ?? {}) };
    delete nextCommitted[productId];
    return {
      ...current,
      pendingPushByProduct: nextPending,
      aheadCountByProduct: nextAhead,
      committedLangsByProduct: nextCommitted,
    };
  });
}

export function syncProductWithGitInStore(productId: string): {
  hasConflicts: boolean;
  conflictCount: number;
} {
  let result = { hasConflicts: false, conflictCount: 0 };
  entriesGitWorkspaceStore.update((current) => {
    const existingUnresolved = (current.conflictsByProduct[productId] ?? []).reduce(
      (sum, g) => sum + g.items.filter((i) => i.resolution === "unresolved").length,
      0
    );
    if (existingUnresolved > 0) {
      result = { hasConflicts: true, conflictCount: existingUnresolved };
      return current;
    }

    const nextAhead = { ...(current.aheadCountByProduct ?? {}) };
    const nextBehind = { ...(current.behindCountByProduct ?? {}) };
    const nextPending = { ...current.pendingPushByProduct };

    // mon-cn-1.12.0 模拟：携带本地提交与远端变更同步时触发远端冲突
    if (
      productId === "prod-mon-cn-1120" &&
      (nextAhead[productId] ?? 0) > 0 &&
      (nextBehind[productId] ?? 0) > 0
    ) {
      delete nextBehind[productId];
      nextAhead[productId] = Math.max(nextAhead[productId] ?? 0, 1);
      const conflictGroups: ConflictFileGroup[] = [
        {
          fileId: "file-sync-pipeline",
          fileName: "sync_pipeline.ts",
          moduleName: "sync_pipeline.ts",
          unresolvedCount: 2,
          items: [
            {
              entryId: "prod-mon-cn-1120-entry-0002",
              key: "sync.baseline.conflict.0002",
              entry: "检测到词条基线冲突，请先合并后再提交",
              tag: "sync",
              comment: "Git 同步校验",
              entrySource: "sync_pipeline.ts",
              lang: "en",
              gitValue: "Baseline conflict found on remote branch. Resolve before pushing.",
              dbValue: "Entry baseline conflict detected. Merge before committing.",
              resolution: "unresolved",
            },
            {
              entryId: "prod-mon-cn-1120-entry-0007",
              key: "sync.baseline.conflict.0007",
              entry: "[#7] 检测到词条基线冲突，请先合并后再提交",
              tag: "sync",
              comment: "Git 同步校验 #7",
              entrySource: "sync_pipeline.ts",
              lang: "ru",
              gitValue: "Обнаружен конфликт с удалённой веткой. Сначала выполните слияние.",
              dbValue: "Обнаружен конфликт базовой линии. Объедините перед отправкой.",
              resolution: "unresolved",
            },
          ],
        },
      ];
      result = { hasConflicts: true, conflictCount: 2 };
      return {
        ...current,
        aheadCountByProduct: nextAhead,
        behindCountByProduct: nextBehind,
        conflictsByProduct: {
          ...current.conflictsByProduct,
          [productId]: conflictGroups,
        },
      };
    }

    delete nextAhead[productId];
    delete nextBehind[productId];
    delete nextPending[productId];
    const nextCommitted = { ...(current.committedLangsByProduct ?? {}) };
    delete nextCommitted[productId];
    const nextModified = { ...current.modifiedLangsByProduct };
    delete nextModified[productId];
    return {
      ...current,
      modifiedLangsByProduct: nextModified,
      committedLangsByProduct: nextCommitted,
      pendingPushByProduct: nextPending,
      aheadCountByProduct: nextAhead,
      behindCountByProduct: nextBehind,
    };
  });
  return result;
}

export function buildHistoryDiffInStore(
  productNode: ProductTreeNode,
  entries: readonly EntryRecord[],
  commitHash?: string,
  moduleName?: string
): EntriesHistoryDiffResult {
  const state = entriesGitWorkspaceStore.get();
  const isGitBound = resolveProductGitBound(productNode, state);
  const branch = productNode.branch ?? "develop";
  if (!isGitBound) {
    return {
      productId: productNode.id,
      productName: productNode.name,
      isGitBound: false,
      branch: "-",
      commits: [],
      selectedCommit: null,
      items: [],
      unresolvedConflictCount: 0,
      aheadCount: 0,
    };
  }
  const commits = state.commitsByProduct[productNode.id] ?? [...DEFAULT_COMMITS];
  const selectedCommit =
    (commitHash
      ? commits.find((c) => c.hash === commitHash || c.shortHash === commitHash)
      : undefined) ??
    commits[0] ??
    null;

  const commitIndex = selectedCommit
    ? Math.max(
        0,
        commits.findIndex((c) => c.hash === selectedCommit.hash)
      )
    : 0;
  const scopedEntries = moduleName
    ? entries.filter((e) => (e.entrySource || e.diFileName) === moduleName)
    : entries;

  const allConflictGroups = state.conflictsByProduct[productNode.id] ?? [];
  const scopedConflictGroups = moduleName
    ? allConflictGroups.filter((group) => group.moduleName === moduleName)
    : allConflictGroups;
  const conflictByEntryLang = new Map<string, ConflictEntryItem>();
  let unresolvedConflictCount = 0;
  for (const group of scopedConflictGroups) {
    for (const item of group.items) {
      conflictByEntryLang.set(`${item.entryId}::${item.lang}`, item);
      if (item.resolution === "unresolved") {
        unresolvedConflictCount += 1;
      }
    }
  }

  const sliceCount = Math.min(scopedEntries.length, 6 + commitIndex * 3);
  const items: EntriesHistoryDiffItem[] = scopedEntries
    .slice(0, sliceCount)
    .flatMap((entry, idx) => {
      const changeType: EntriesHistoryDiffItem["changeType"] =
        idx % 5 === 0 ? "added" : idx % 7 === 6 ? "deleted" : "modified";
      const langKey: EntryLanguageCode = idx % 2 === 0 ? "english" : "russian";
      const shortLang = ENTRY_TO_SHORT_LANG[langKey];
      const conflict = conflictByEntryLang.get(`${entry.id}::${shortLang}`);
      // 冲突已解决为 Git：采用 Git 端内容后不再存在历史 diff，直接不显示该行。
      if (conflict?.resolution === "git") {
        return [];
      }
      const currentText = entry.translations[langKey] || "-";
      const baseText =
        changeType === "added" ? "" : `${currentText} (${selectedCommit?.shortHash ?? "base"})`;
      const itemId = `hist-${selectedCommit?.shortHash ?? "head"}-${entry.id}`;
      const entrySource = entry.entrySource || entry.diFileName;
      return [
        {
          id: itemId,
          entryId: entry.id,
          key: entry.key,
          moduleName: entrySource,
          sourceText: entry.entry,
          language: SHORT_LANG_LABELS[shortLang],
          lang: shortLang,
          tag: entry.tag,
          comment: entry.comment,
          entrySource,
          changeType,
          baseTranslation: baseText,
          currentTranslation: changeType === "deleted" ? "" : currentText,
          isConflict: Boolean(conflict),
          resolution: conflict?.resolution,
        },
      ];
    });

  return {
    productId: productNode.id,
    productName: productNode.name,
    isGitBound: true,
    branch,
    commits,
    selectedCommit,
    items,
    unresolvedConflictCount,
    aheadCount: state.aheadCountByProduct?.[productNode.id] ?? 0,
  };
}

/**
 * 纯 Git 端双版本差异比对（DP-06 / INV-06）：
 * - 仅基于 Git 提交历史与确定性基线词条生成两 Git 版本间差异
 * - 彻底隔离本地 DB 未提交补丁与未解决冲突状态
 */
export function buildGitVersionDiffInStore(
  productNode: ProductTreeNode,
  gitBaseEntries: readonly EntryRecord[],
  baseCommitHash?: string,
  targetCommitHash?: string,
  moduleName?: string
): GitVersionDiffResult {
  const state = entriesGitWorkspaceStore.get();
  const isGitBound = resolveProductGitBound(productNode, state);
  const branch = productNode.branch ?? "develop";
  if (!isGitBound) {
    return {
      productId: productNode.id,
      productName: productNode.name,
      isGitBound: false,
      branch: "-",
      commits: [],
      baseCommit: null,
      targetCommit: null,
      items: [],
    };
  }

  const commits = state.commitsByProduct[productNode.id] ?? [...DEFAULT_COMMITS];
  const targetCommit =
    (targetCommitHash
      ? commits.find((c) => c.hash === targetCommitHash || c.shortHash === targetCommitHash)
      : undefined) ??
    commits[0] ??
    null;
  const fallbackBase = commits[1] ?? commits[0] ?? null;
  const baseCommit =
    (baseCommitHash
      ? commits.find((c) => c.hash === baseCommitHash || c.shortHash === baseCommitHash)
      : undefined) ?? fallbackBase;

  if (!baseCommit || !targetCommit || baseCommit.hash === targetCommit.hash) {
    return {
      productId: productNode.id,
      productName: productNode.name,
      isGitBound: true,
      branch,
      commits,
      baseCommit,
      targetCommit,
      items: [],
    };
  }

  const scopedEntries = moduleName
    ? gitBaseEntries.filter((e) => (e.entrySource || e.diFileName) === moduleName)
    : gitBaseEntries;

  const baseIdx = Math.max(
    0,
    commits.findIndex((c) => c.hash === baseCommit.hash)
  );
  const targetIdx = Math.max(
    0,
    commits.findIndex((c) => c.hash === targetCommit.hash)
  );
  const distance = Math.max(1, Math.abs(baseIdx - targetIdx));
  const sliceCount = Math.min(scopedEntries.length, 5 + distance * 3);

  const items: GitVersionDiffItem[] = scopedEntries.slice(0, sliceCount).map((entry, idx) => {
    const changeType: GitVersionDiffItem["changeType"] =
      idx % 5 === 0 ? "added" : idx % 7 === 6 ? "deleted" : "modified";
    const language: EntryLanguageCode = idx % 2 === 0 ? "english" : "russian";
    const shortLang = ENTRY_TO_SHORT_LANG[language];
    const seedText = entry.translations[language] || entry.entry;
    const baseVersionTranslation =
      changeType === "added" ? "" : `${seedText} [${baseCommit.shortHash}]`;
    const targetVersionTranslation =
      changeType === "deleted" ? "" : `${seedText} [${targetCommit.shortHash}]`;
    const entrySource = entry.entrySource || entry.diFileName;
    return {
      id: `gitdiff-${baseCommit.shortHash}-${targetCommit.shortHash}-${entry.id}-${language}`,
      entryId: entry.id,
      key: entry.key,
      entry: entry.entry,
      tag: entry.tag,
      comment: entry.comment,
      entrySource,
      language,
      lang: shortLang,
      changeType,
      baseVersionTranslation,
      targetVersionTranslation,
    };
  });

  return {
    productId: productNode.id,
    productName: productNode.name,
    isGitBound: true,
    branch,
    commits,
    baseCommit,
    targetCommit,
    items,
  };
}
