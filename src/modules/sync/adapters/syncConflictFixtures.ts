import type {
  ConflictSession,
  PullPreviewData,
  SyncOperation,
  SyncTaskItem,
} from "../domain/types";

export function createInitialTasksSeed(): SyncTaskItem[] {
  return [
    {
      id: "sync-1068",
      bindingId: "bind-develop",
      productId: "prod-develop",
      productName: "develop",
      remoteUrl: "git@10.17.196.23:platform/lang.git",
      branch: "develop",
      operation: "push",
      status: "running",
      stage: "正在推送本地提交 7d2a9b1 到 GitLab",
      progress: 65,
      hasConflicts: false,
      createdAt: "2026-12-15 08:28",
      createdBy: "admin",
    },
    {
      id: "sync-1067",
      bindingId: "bind-mon-cn",
      productId: "prod-mon-cn",
      productName: "mon-cn-1.12.0",
      remoteUrl: "git@10.17.196.23:platform/lang.git",
      branch: "mon-cn-1.12.1",
      operation: "pull",
      status: "conflict",
      stage: "存在 2 份冲突文件待合并（含 1 份自动采用）",
      progress: 50,
      hasConflicts: true,
      createdAt: "2026-12-15 08:10",
      createdBy: "admin",
    },
    {
      id: "sync-1066",
      bindingId: "bind-mapping-err",
      productId: "prod-mon-cn-195",
      productName: "mon-cn-1.9.5",
      remoteUrl: "git@10.17.196.23:platform/lang.git",
      branch: "mon-cn-1.9.5",
      operation: "pull",
      status: "conflict",
      stage: "检测到 TS 语种映射错误，只读阻断合并",
      progress: 35,
      hasConflicts: true,
      createdAt: "2026-12-15 07:50",
      createdBy: "admin",
    },
    {
      id: "sync-1065",
      bindingId: "bind-pull-fail",
      productId: "prod-cloud",
      productName: "云平台",
      remoteUrl: "git@10.17.196.23:platform/cloud-i18n.git",
      branch: "main",
      operation: "pull",
      status: "failed",
      stage: "拉取失败：GitLab 远端连接超时（504）",
      progress: 20,
      hasConflicts: false,
      errorMessage:
        "访问 http://10.17.196.23/platform/cloud-i18n.git 超时（504 Gateway Timeout），请检查网络或点击重试。",
      createdAt: "2026-12-15 07:30",
      createdBy: "admin",
    },
  ];
}

export function createConflictSessionFixture(
  taskId: string,
  bindingId: string,
  operation: SyncOperation,
  includeMappingErrorFile = false
): ConflictSession {
  const files: ConflictSession["files"][number][] = [
    {
      id: "file-alarm",
      path: "i18n/alarm_panel.ts",
      moduleName: "alarm_panel.ts",
      completed: false,
      mappingErrors: [],
      blocks: [
        {
          id: "blk-alarm-1",
          indexLabel: "冲突块 #1（行 42-48）",
          baseText: "<translation>Device disconnected</translation>",
          incomingText: "<translation>Device disconnected. Check gateway port.</translation>",
          currentText: "<translation>Gateway connection lost, please check</translation>",
          resultText: "<translation>Device disconnected</translation>",
          decision: "unresolved",
        },
        {
          id: "blk-alarm-2",
          indexLabel: "冲突块 #2（行 85-90）",
          baseText: "<translation>Устройство отключено</translation>",
          incomingText: "<translation>Устройство отключено. Проверьте порт шлюза.</translation>",
          currentText: "<translation>Устройство отключено</translation>",
          resultText: "<translation>Устройство отключено</translation>",
          decision: "unresolved",
          onlyOneSideChanged: "incoming",
        },
      ],
      entries: [
        {
          id: "row-alarm-1",
          entryId: "prod-mon-cn-1120-entry-0001",
          sourceText: "设备连接已断开，请检查网关状态",
          language: "en-US",
          diffKind: "both",
          translateStatus: "translated",
          baseTranslation: "Device disconnected",
          remoteTranslation: "Device disconnected. Check gateway port.",
          localTranslation: "Gateway connection lost, please check",
          resultTranslation: "Device disconnected",
          decision: "unresolved",
        },
        {
          id: "row-alarm-2",
          entryId: "prod-mon-cn-1120-entry-0002",
          sourceText: "设备连接已断开，请检查网关状态",
          language: "ru-RU",
          diffKind: "remote_only",
          translateStatus: "pending_review",
          baseTranslation: "Устройство отключено",
          remoteTranslation: "Устройство отключено. Проверьте порт шлюза.",
          localTranslation: "Устройство отключено",
          resultTranslation: "Устройство отключено",
          decision: "unresolved",
        },
      ],
    },
    {
      id: "file-sync",
      path: "i18n/sync_pipeline.ts",
      moduleName: "sync_pipeline.ts",
      completed: false,
      mappingErrors: [],
      blocks: [
        {
          id: "blk-sync-1",
          indexLabel: "冲突块 #1（行 18-24）",
          baseText: "<translation>Baseline conflict</translation>",
          incomingText: "<translation>Entry baseline conflict detected</translation>",
          currentText: "<translation>Sync baseline conflict, merge first</translation>",
          resultText: "<translation>Baseline conflict</translation>",
          decision: "unresolved",
        },
      ],
      entries: [
        {
          id: "row-sync-1",
          entryId: "prod-mon-cn-1120-entry-0003",
          sourceText: "检测到词条基线冲突，请先合并后再提交",
          language: "en-US",
          diffKind: "both",
          translateStatus: "approved",
          baseTranslation: "Baseline conflict",
          remoteTranslation: "Entry baseline conflict detected",
          localTranslation: "Sync baseline conflict, merge first",
          resultTranslation: "Baseline conflict",
          decision: "unresolved",
        },
      ],
    },
    {
      id: "file-auto-common",
      path: "i18n/auto_merged_common.ts",
      moduleName: "auto_merged_common.ts",
      noConflictAutoMerged: true,
      completed: true,
      mappingErrors: [],
      blocks: [],
      entries: [],
    },
  ];

  if (includeMappingErrorFile) {
    files.push({
      id: "file-mapping-err",
      path: "i18n/broken_es_ES.ts",
      moduleName: "broken_es_ES.ts",
      completed: false,
      mappingErrors: [
        {
          id: "merr-1",
          filePath: "i18n/broken_es_ES.ts",
          line: 14,
          message: 'TS 语种声明 language="fr_FR" 与文件名后缀 es_ES 不一致，且存在重复 <source>。',
          codeSnippet: '<TS version="2.1" language="fr_FR"> <!-- expected es_ES -->',
        },
      ],
      blocks: [],
      entries: [],
    });
  }

  return {
    taskId,
    bindingId,
    operation,
    commitMessage: `Merge remote changes for ${bindingId}`,
    activeFileId: files[0].id,
    files,
    historyPast: [],
    historyFuture: [],
    terminalLogs: [
      {
        id: "tlog-init",
        text: "隔离工作树终端已就绪（仅允许白名单 Git 命令）。",
        tone: "info",
      },
    ],
  };
}

export function createPullPreviewFixture(
  taskId: string,
  bindingId: string,
  targetPath: string
): PullPreviewData {
  return {
    taskId,
    bindingId,
    targetPath,
    availableModules: ["alarm_panel.ts", "sync_pipeline.ts", "common_toolbar.ts"],
    entries: [
      {
        id: "prev-1",
        key: "alarm.port.timeout",
        moduleName: "alarm_panel.ts",
        sourceText: "网关端口响应超时（%1 秒）",
        category: "remote_only",
        remoteTranslation: "Gateway port response timeout (%1s)",
      },
      {
        id: "prev-2",
        key: "sync.baseline.conflict",
        moduleName: "sync_pipeline.ts",
        sourceText: "检测到词条基线冲突，请先合并后再提交",
        category: "shared_diff",
        remoteTranslation: "Entry baseline conflict detected",
        localTranslation: "Sync baseline conflict, merge first",
        selectedSide: "remote",
      },
      {
        id: "prev-3",
        key: "common.legacy.tooltip",
        moduleName: "common_toolbar.ts",
        sourceText: "本地临时调试提示（B 端独有）",
        category: "local_only",
        localTranslation: "Local debug tooltip",
      },
    ],
  };
}
