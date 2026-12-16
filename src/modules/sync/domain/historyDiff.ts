import { getGeneratedProductEntries } from "@/modules/entries/adapters/entryGenerator";
import type {
  HistoryDiffEntryItem,
  HistoryDiffFileItem,
  HistoryDiffResult,
  SyncBindingItem,
  SyncCommitSummary,
} from "./types";

const DEFAULT_HISTORY_COMMITS: readonly SyncCommitSummary[] = [
  {
    hash: "f5b90e1",
    message: "feat(i18n): 更新通用平台多语言状态提示",
    author: "张工",
    committedAt: "2026-12-13 16:10",
    summary: "变更 4 个文件，+28 / -6 条词条",
  },
  {
    hash: "a81d42c",
    message: "feat(i18n): 更新认证与告警面板词条",
    author: "李译",
    committedAt: "2026-12-11 10:22",
    summary: "变更 3 个文件，+16 / -2 条词条",
  },
  {
    hash: "49a1c22",
    message: "chore(i18n): 基准版本 v2.5 语言包冻结快照",
    author: "王审",
    committedAt: "2026-12-05 18:00",
    summary: "发版基准快照（v2.5）",
  },
];

export function buildHistoryDiffForBinding(
  binding: SyncBindingItem,
  requestedBaseCommit?: string
): HistoryDiffResult {
  const commits =
    binding.commitHistory && binding.commitHistory.length > 0
      ? binding.commitHistory
      : DEFAULT_HISTORY_COMMITS;
  const remoteHeadCommit = binding.remoteHeadCommit || binding.lastCommitHash;
  const officialSyncBaseCommit = binding.syncBaseCommit || binding.lastCommitHash;
  const selectedBaseCommit =
    requestedBaseCommit?.trim() || commits[1]?.hash || officialSyncBaseCommit;

  const commitIndex = Math.max(
    0,
    commits.findIndex((c) => c.hash.toLowerCase() === selectedBaseCommit.toLowerCase())
  );
  const scopeMultiplier = commitIndex + 1;

  const productEntries =
    getGeneratedProductEntries(binding.productId).length > 0
      ? getGeneratedProductEntries(binding.productId)
      : binding.productId === "prod-mon-cn"
        ? getGeneratedProductEntries("prod-mon-cn-1120")
        : [];
  const seedSlice = productEntries.slice(
    0,
    Math.min(productEntries.length, 4 + scopeMultiplier * 2)
  );

  const entries: HistoryDiffEntryItem[] =
    seedSlice.length > 0
      ? seedSlice.map((entry, idx) => {
          const isPendingSync = idx % 3 === 2;
          const changeType: HistoryDiffEntryItem["changeType"] =
            idx % 4 === 0 ? "added" : idx % 5 === 4 ? "deleted" : "modified";
          return {
            id: `hdiff-${selectedBaseCommit}-${entry.id}`,
            entryId: entry.id,
            key: entry.key,
            moduleName: entry.entrySource,
            sourceText: entry.entry,
            language: idx % 2 === 0 ? "en-US" : "ru-RU",
            changeType,
            baseTranslation:
              changeType === "added"
                ? ""
                : `${entry.translations.english} (base:${selectedBaseCommit})`,
            headTranslation: changeType === "deleted" ? "" : entry.translations.english,
            syncState: isPendingSync ? "pending_sync" : "synced",
          };
        })
      : [
          {
            id: `hdiff-${selectedBaseCommit}-fallback-1`,
            entryId: `${binding.productId}-entry-0001`,
            key: "common.action.confirm.0001",
            moduleName: "common_toolbar.ts",
            sourceText: "确认保存当前修改",
            language: "en-US",
            changeType: "added",
            baseTranslation: "",
            headTranslation: "Confirm and save changes",
            syncState: "pending_sync",
          },
          {
            id: `hdiff-${selectedBaseCommit}-fallback-2`,
            entryId: `${binding.productId}-entry-0002`,
            key: "alarm.device.offline.0002",
            moduleName: "alarm_panel.ts",
            sourceText: "设备连接已断开，请检查网关状态",
            language: "ru-RU",
            changeType: "modified",
            baseTranslation: "Устройство отключено",
            headTranslation: "Устройство отключено. Проверьте состояние шлюза.",
            syncState: "pending_sync",
          },
        ];

  const fileMap = new Map<string, HistoryDiffFileItem>();
  for (const item of entries) {
    const existing = fileMap.get(item.moduleName);
    if (existing) {
      existing.changedEntryCount += 1;
    } else {
      fileMap.set(item.moduleName, {
        path: `i18n/${item.moduleName}`,
        changeType: item.changeType,
        changedEntryCount: 1,
      });
    }
  }

  return {
    bindingId: binding.id,
    productId: binding.productId,
    branch: binding.branch,
    selectedBaseCommit,
    remoteHeadCommit,
    officialSyncBaseCommit,
    commits,
    files: Array.from(fileMap.values()),
    entries,
  };
}

function escapeCsvCell(value: string): string {
  const needsQuote = /[",\r\n]/.test(value);
  const escaped = value.replace(/"/g, '""');
  return needsQuote ? `"${escaped}"` : escaped;
}

export function exportHistoryDiffCsv(diff: HistoryDiffResult): string {
  const header = [
    "词条ID",
    "词条Key",
    "模块文件",
    "原文",
    "语种",
    "变更类型",
    `基线译文(${diff.selectedBaseCommit})`,
    `远端最新译文(${diff.remoteHeadCommit})`,
    "DB同步状态",
  ];
  const lines = [header.map(escapeCsvCell).join(",")];
  for (const row of diff.entries) {
    lines.push(
      [
        row.entryId,
        row.key,
        row.moduleName,
        row.sourceText,
        row.language,
        row.changeType === "added" ? "新增" : row.changeType === "modified" ? "修改" : "删除",
        row.baseTranslation,
        row.headTranslation,
        row.syncState === "synced" ? "已同步" : "待同步",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  return `\uFEFF${lines.join("\r\n")}`;
}
