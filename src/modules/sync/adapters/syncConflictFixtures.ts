import type {
  ConflictEntryDiffRow,
  ConflictSession,
  PullPreviewData,
  SyncOperation,
  SyncTaskItem,
} from "../domain/types";

const legacyTranslationSamples = [
  {
    sourceText: "曲线标题",
    en: ["Curve title", "Title of curve", "Curve display title"],
    es: ["Título de curva", "Nombre del título de curva", "Título visible de la curva"],
    ru: ["Заголовок кривой", "Название кривой", "Отображаемый заголовок кривой"],
  },
  {
    sourceText: "光字牌",
    en: ["Pilot lamp", "Signal lamp", "Indicator lamp"],
    es: ["Piloto luminoso", "Lámpara de señal", "Indicador luminoso"],
    ru: ["Сигнальная лампа", "Световой индикатор", "Индикаторная лампа"],
  },
  {
    sourceText: "批量同步结果最大缓存",
    en: [
      "Maximum cache of batch sync results",
      "Maximum cache for batch sync results",
      "Maximum cache size for batch synchronization results",
    ],
    es: [
      "Máximo caché de resultados de sinc por lotes",
      "Caché máximo para resultados de sincronización",
      "Tamaño máximo de caché de resultados de sincronización por lotes",
    ],
    ru: [
      "Максимальный кэш результатов пакетной синхронизации",
      "Максимальный кэш пакетных результатов синхронизации",
      "Максимальный размер кэша результатов пакетной синхронизации",
    ],
  },
  {
    sourceText: "数据库连接状态",
    en: [
      "Database connection status",
      "Status of database connection",
      "Current database connection state",
    ],
    es: [
      "Estado de conexión de la base de datos",
      "Estado de la conexión a la base de datos",
      "Estado actual de conexión con la base de datos",
    ],
    ru: [
      "Состояние подключения к базе данных",
      "Статус соединения с базой данных",
      "Текущее состояние подключения к базе данных",
    ],
  },
  {
    sourceText: "最大重试次数",
    en: ["Maximum retry count", "Maximum number of retries", "Maximum retry attempts"],
    es: ["Reintentos máximos", "Número máximo de reintentos", "Cantidad máxima de intentos"],
    ru: [
      "Максимальное число повторов",
      "Максимальное количество повторных попыток",
      "Предельное число попыток",
    ],
  },
  {
    sourceText: "采样时间间隔",
    en: ["Sampling interval", "Sample time interval", "Interval between samples"],
    es: ["Intervalo de muestreo", "Intervalo de tiempo de muestreo", "Tiempo entre muestras"],
    ru: ["Интервал выборки", "Интервал между измерениями", "Период между выборками"],
  },
  {
    sourceText: "对象名称",
    en: ["Object name", "Name of object", "Display name of object"],
    es: ["Nombre del objeto", "Nombre de objeto", "Nombre visible del objeto"],
    ru: ["Имя объекта", "Название объекта", "Отображаемое имя объекта"],
  },
  {
    sourceText: "查询结果为空",
    en: ["No query results", "Query returned no results", "The query returned no matching results"],
    es: [
      "Sin resultados de consulta",
      "La consulta no devolvió resultados",
      "La consulta no encontró resultados coincidentes",
    ],
    ru: [
      "Нет результатов запроса",
      "Запрос не вернул результатов",
      "По запросу не найдено совпадений",
    ],
  },
  {
    sourceText: "报警阈值",
    en: ["Alarm threshold", "Threshold for alarm", "Alarm trigger threshold"],
    es: ["Umbral de alarma", "Límite de alarma", "Umbral de activación de alarma"],
    ru: ["Порог аварийного сигнала", "Порог тревоги", "Порог срабатывания аварии"],
  },
] as const;

const legacyConflictFiles = [
  "dic/db/calcmdl.dic",
  "dic/db/fileinfo.dic",
  "dic/db/hismdl.dic",
  "dic/db/hisparam.dic",
  "dic/db/iaspalarm.dic",
  "dic/db/mmidict.dic",
  "dic/db/resmdl.dic",
  "dic/db/secinfo.dic",
  "dic/db/sysmdl.dic",
  "dic/db/meta/hismdl.dic",
  "dic/db/meta/hisparam.dic",
  "dic/db/meta/resmdl.dic",
  "dic/db/meta/secinfo.dic",
  "dic/db/meta/sysmdl.dic",
  "en_US/ts/curve_base_widget_en_US.ts",
  "es_ES/ts/assistant_es_ES.ts",
  "ru_RU/ts/app_login_ru_RU.ts",
  "i18n.json",
] as const;

type LegacyLanguage = "en-US" | "es-ES" | "ru-RU";

function createLegacyConflictRows(fileIndex: number, fileId: string) {
  return createLegacyConflictRowsForLanguages(fileIndex, fileId, ["en-US", "es-ES", "ru-RU"]);
}

function createLegacyConflictRowsForLanguages(
  fileIndex: number,
  fileId: string,
  languages: readonly LegacyLanguage[]
) {
  const languageKeys = { "en-US": "en", "es-ES": "es", "ru-RU": "ru" } as const;
  const statuses = ["translated", "pending_review", "approved", "untranslated"] as const;

  return Array.from({ length: 80 }, (_, termIndex) => {
    const sampleIndex = termIndex % legacyTranslationSamples.length;
    const sample = legacyTranslationSamples[sampleIndex];
    const sourceText =
      termIndex < legacyTranslationSamples.length
        ? sample.sourceText
        : `${sample.sourceText} ${String(termIndex + 1).padStart(4, "0")}`;

    return languages.map((language, languageIndex) => {
      const languageSamples = sample[languageKeys[language]];
      const baseTranslation = languageSamples[0];
      const scenario = (termIndex + languageIndex + fileIndex) % 5;
      const diffKind: ConflictEntryDiffRow["diffKind"] =
        scenario === 0 ? "remote_only" : scenario === 1 ? "local_only" : "both";
      const translateStatus: ConflictEntryDiffRow["translateStatus"] =
        scenario === 4 ? "untranslated" : statuses[(termIndex + fileIndex) % 3];
      const localTranslation = diffKind === "remote_only" ? baseTranslation : languageSamples[1];
      const remoteTranslation = diffKind === "local_only" ? baseTranslation : languageSamples[2];

      return {
        id: `${fileId}-row-${String(termIndex + 1).padStart(4, "0")}-${language}`,
        entryId:
          "legacy-" +
          String(fileIndex + 1).padStart(2, "0") +
          "-" +
          String(termIndex + 1).padStart(4, "0"),
        sourceText,
        language,
        diffKind,
        translateStatus,
        baseTranslation,
        remoteTranslation: translateStatus === "untranslated" ? "" : remoteTranslation,
        localTranslation,
        resultTranslation: baseTranslation,
        decision: "unresolved" as const,
      };
    });
  }).flat();
}

function languagesForLegacyFile(path: string): readonly LegacyLanguage[] {
  if (path.startsWith("en_US/ts/")) return ["en-US"];
  if (path.startsWith("es_ES/ts/")) return ["es-ES"];
  if (path.startsWith("ru_RU/ts/")) return ["ru-RU"];
  return ["en-US", "es-ES", "ru-RU"];
}

function createLegacyConflictBlocks(
  fileIndex: number,
  fileId: string,
  language: LegacyLanguage = "en-US"
) {
  const languageKeys = { "en-US": "en", "es-ES": "es", "ru-RU": "ru" } as const;
  return Array.from({ length: 80 }, (_, termIndex) => {
    const sampleIndex = termIndex % legacyTranslationSamples.length;
    const sample = legacyTranslationSamples[sampleIndex];
    const sourceText =
      termIndex < legacyTranslationSamples.length
        ? sample.sourceText
        : `${sample.sourceText} ${String(termIndex + 1).padStart(4, "0")}`;
    const scenario = (termIndex + fileIndex) % 5;
    const translations = sample[languageKeys[language]];
    const baseText = `<source>${sourceText}</source>\n<translation>${translations[0]}</translation>`;
    const incomingText = `<source>${sourceText}</source>\n<translation>${translations[2]}</translation>`;
    const currentText = `<source>${sourceText}</source>\n<translation>${translations[1]}</translation>`;

    return {
      id: `${fileId}-block-${String(termIndex + 1).padStart(4, "0")}`,
      indexLabel: `冲突块 #${termIndex + 1}（${sourceText}）`,
      baseText,
      incomingText: scenario === 1 ? baseText : incomingText,
      currentText: scenario === 0 ? baseText : currentText,
      resultText: baseText,
      decision: "unresolved" as const,
    };
  });
}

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
      stage: "存在 20 份冲突文件待合并（另有 2 份自动采用）",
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

  legacyConflictFiles.forEach((path, index) => {
    const id = `file-legacy-${String(index + 1).padStart(2, "0")}`;
    const parts = path.split("/");
    const moduleName = parts[parts.length - 1] ?? path;
    files.push({
      id,
      path,
      moduleName,
      completed: false,
      mappingErrors: [],
      blocks: createLegacyConflictBlocks(index, id, languagesForLegacyFile(path)[0]),
      entries: createLegacyConflictRowsForLanguages(index, id, languagesForLegacyFile(path)),
    });
  });

  const defaultFile = files[0];
  files[0] = {
    ...defaultFile,
    blocks: [
      ...defaultFile.blocks,
      ...createLegacyConflictBlocks(legacyConflictFiles.length, "file-alarm-legacy"),
    ],
    entries: [
      ...defaultFile.entries,
      ...createLegacyConflictRows(legacyConflictFiles.length, "file-alarm-legacy"),
    ],
  };

  files.push({
    id: "file-auto-remote-terms",
    path: "dic/db/new_remote_terms.dic",
    moduleName: "new_remote_terms.dic",
    noConflictAutoMerged: true,
    completed: true,
    mappingErrors: [],
    blocks: [],
    entries: [
      {
        id: "row-new-term-alarm-en",
        entryId: "legacy-new-alarm-threshold",
        sourceText: "新增告警确认窗口",
        language: "en-US",
        diffKind: "remote_only",
        translateStatus: "approved",
        baseTranslation: "",
        remoteTranslation: "New alarm acknowledgement window",
        localTranslation: "",
        resultTranslation: "New alarm acknowledgement window",
        decision: "incoming",
      },
      {
        id: "row-new-term-alarm-es",
        entryId: "legacy-new-alarm-threshold",
        sourceText: "新增告警确认窗口",
        language: "es-ES",
        diffKind: "remote_only",
        translateStatus: "untranslated",
        baseTranslation: "",
        remoteTranslation: "",
        localTranslation: "",
        resultTranslation: "",
        decision: "incoming",
      },
      {
        id: "row-new-term-alarm-ru",
        entryId: "legacy-new-alarm-threshold",
        sourceText: "新增告警确认窗口",
        language: "ru-RU",
        diffKind: "remote_only",
        translateStatus: "approved",
        baseTranslation: "",
        remoteTranslation: "Окно подтверждения новой тревоги",
        localTranslation: "",
        resultTranslation: "Окно подтверждения новой тревоги",
        decision: "incoming",
      },
      {
        id: "row-new-term-cache-en",
        entryId: "legacy-new-cache-limit",
        sourceText: "批量导入缓存上限",
        language: "en-US",
        diffKind: "remote_only",
        translateStatus: "pending_review",
        baseTranslation: "",
        remoteTranslation: "Batch import cache limit",
        localTranslation: "",
        resultTranslation: "Batch import cache limit",
        decision: "incoming",
      },
      {
        id: "row-new-term-cache-es",
        entryId: "legacy-new-cache-limit",
        sourceText: "批量导入缓存上限",
        language: "es-ES",
        diffKind: "remote_only",
        translateStatus: "approved",
        baseTranslation: "",
        remoteTranslation: "Límite de caché de importación por lotes",
        localTranslation: "",
        resultTranslation: "Límite de caché de importación por lotes",
        decision: "incoming",
      },
      {
        id: "row-new-term-cache-ru",
        entryId: "legacy-new-cache-limit",
        sourceText: "批量导入缓存上限",
        language: "ru-RU",
        diffKind: "remote_only",
        translateStatus: "approved",
        baseTranslation: "",
        remoteTranslation: "Лимит кэша пакетного импорта",
        localTranslation: "",
        resultTranslation: "Лимит кэша пакетного импорта",
        decision: "incoming",
      },
    ],
  });

  if (includeMappingErrorFile) {
    files.push({
      id: "file-mapping-err",
      path: "es_ES/ts/curve_base_widget_es_ES.ts",
      moduleName: "curve_base_widget_es_ES.ts",
      completed: false,
      mappingErrors: [
        {
          id: "merr-1",
          filePath: "es_ES/ts/curve_base_widget_es_ES.ts",
          line: 14,
          message: 'TS 语种声明 language="fr_FR" 与文件名中的 es_ES 不一致。',
          codeSnippet: '<TS version="2.1" language="fr_FR"> <!-- expected es_ES -->',
        },
        {
          id: "merr-2",
          filePath: "es_ES/ts/curve_base_widget_es_ES.ts",
          line: 92,
          message: "第 92 行的 <message> 包含重复 <source> 和 <translation> 子元素。",
          codeSnippet:
            "<message>\n  <source>报警阈值</source>\n  <source>最大重试次数</source>\n  <translation>Umbral de alarma</translation>\n  <translation>Reintentos máximos</translation>\n</message>",
        },
      ],
      blocks: [
        {
          id: "blk-mapping-malformed",
          indexLabel: "映射错误行（行 92-97）",
          baseText: '<TS version="2.1" language="es_ES">',
          incomingText: "<message><source>报警阈值</source><source>最大重试次数</source></message>",
          currentText: "<message><source>报警阈值</source></message>",
          resultText: "<message><source>报警阈值</source></message>",
          decision: "unresolved",
        },
        ...createLegacyConflictBlocks(legacyConflictFiles.length, "file-mapping-err", "es-ES"),
      ],
      entries: createLegacyConflictRowsForLanguages(
        legacyConflictFiles.length,
        "file-mapping-err",
        ["es-ES"]
      ),
    });
  }

  return {
    taskId,
    bindingId,
    operation,
    commitMessage: `Merge remote changes for ${bindingId}`,
    activeFileId: includeMappingErrorFile ? "file-mapping-err" : files[0].id,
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
