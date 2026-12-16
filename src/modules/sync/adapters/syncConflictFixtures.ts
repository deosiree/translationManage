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
    zh: ["曲线标题", "曲线名称", "曲线显示标题"],
    en: ["Curve title", "Title of curve", "Curve display title"],
    es: ["Título de curva", "Nombre del título de curva", "Título visible de la curva"],
    ru: ["Заголовок кривой", "Название кривой", "Отображаемый заголовок кривой"],
  },
  {
    sourceText: "光字牌",
    zh: ["光字牌", "指示灯", "信号灯"],
    en: ["Pilot lamp", "Signal lamp", "Indicator lamp"],
    es: ["Piloto luminoso", "Lámpara de señal", "Indicador luminoso"],
    ru: ["Сигнальная лампа", "Световой индикатор", "Индикаторная лампа"],
  },
  {
    sourceText: "批量同步结果最大缓存",
    zh: ["批量同步结果最大缓存", "批量同步结果缓存上限", "批量同步结果最大缓存容量"],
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
    zh: ["数据库连接状态", "数据库连接情况", "当前数据库连接状态"],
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
    zh: ["最大重试次数", "重试次数上限", "允许的最大重试次数"],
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
    zh: ["采样时间间隔", "采样间隔", "两次采样之间的时间"],
    en: ["Sampling interval", "Sample time interval", "Interval between samples"],
    es: ["Intervalo de muestreo", "Intervalo de tiempo de muestreo", "Tiempo entre muestras"],
    ru: ["Интервал выборки", "Интервал между измерениями", "Период между выборками"],
  },
  {
    sourceText: "对象名称",
    zh: ["对象名称", "对象名", "显示名称"],
    en: ["Object name", "Name of object", "Display name of object"],
    es: ["Nombre del objeto", "Nombre de objeto", "Nombre visible del objeto"],
    ru: ["Имя объекта", "Название объекта", "Отображаемое имя объекта"],
  },
  {
    sourceText: "查询结果为空",
    zh: ["查询结果为空", "没有查询结果", "未找到匹配的查询结果"],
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
    zh: ["报警阈值", "告警限值", "报警触发阈值"],
    en: ["Alarm threshold", "Threshold for alarm", "Alarm trigger threshold"],
    es: ["Umbral de alarma", "Límite de alarma", "Umbral de activación de alarma"],
    ru: ["Порог аварийного сигнала", "Порог тревоги", "Порог срабатывания аварии"],
  },
] as const;

const legacyDictionaryFiles = [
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
] as const;

type LegacyLanguage = "en-US" | "es-ES" | "ru-RU" | "zh-CN";
type LegacySampleLanguage = "en" | "es" | "ru" | "zh";

interface LegacyConflictModule {
  path: string;
  moduleName: string;
  languages: readonly LegacyLanguage[];
  physicalPaths: readonly string[];
}

const dictionaryLanguages: readonly LegacyLanguage[] = ["en-US", "es-ES", "ru-RU"];
const localeDirectory: Record<LegacyLanguage, string> = {
  "en-US": "en_US",
  "es-ES": "es_ES",
  "ru-RU": "ru_RU",
  "zh-CN": "zh_CN",
};
const tsLanguages: readonly LegacyLanguage[] = ["en-US", "es-ES", "ru-RU", "zh-CN"];
const legacyConflictSampleTermCount = 2;
const featuredConflictSampleTermCount = 220;
const legacyTsModules = [
  "apitesttool",
  "app_login",
  "app_runing_status",
  "assistant",
  "base_common_plug",
  "base_config_common_check_plug",
  "calc_editor_base",
  "calc_editor_calcmdl",
  "calc_template_editor",
  "calc_template_generator",
  "cfgtool_widget",
  "cmd_graph_import",
  "curve_base_api",
  "curve_base_widget",
  "curve_his_widget",
  "database_connect",
  "device_status_panel",
  "gateway_connection",
  "monitor_overview",
  "network_status",
  "system_common",
  "common_toolbar",
  "locale_fallbacks",
] as const;

function physicalTsPaths(moduleName: string, languages: readonly LegacyLanguage[]) {
  return languages.map((language) => {
    const locale = localeDirectory[language];
    return `${locale}/ts/${moduleName}_${locale}.ts`;
  });
}

const legacyConflictModules: LegacyConflictModule[] = [
  ...legacyDictionaryFiles.map(
    (path): LegacyConflictModule => ({
      path,
      moduleName: path.split("/").at(-1) ?? path,
      languages: dictionaryLanguages,
      physicalPaths: [path],
    })
  ),
  ...legacyTsModules.map(
    (name): LegacyConflictModule => ({
      path: `ts/${name}.ts`,
      moduleName: `${name}.ts`,
      languages: tsLanguages,
      physicalPaths: physicalTsPaths(name, tsLanguages),
    })
  ),
  {
    path: "i18n.json",
    moduleName: "i18n.json",
    languages: dictionaryLanguages,
    physicalPaths: ["i18n.json"],
  },
];

const autoMergedTsModules = [
  "alarm_summary",
  "auto_labels",
  "batch_sync_help",
  "cache_status",
  "common_dialog",
  "curve_title",
  "database_health",
  "device_connection",
  "gateway_status",
  "import_result",
  "login_assistance",
  "monitor_filter",
  "navigation_menu",
  "notification_center",
  "permission_hint",
  "query_empty_state",
  "retry_policy",
  "sampling_settings",
] as const;

function createLegacyConflictRowsForLanguages(
  fileIndex: number,
  fileId: string,
  languages: readonly LegacyLanguage[],
  termCount = 80
) {
  const languageKeys: Record<LegacyLanguage, LegacySampleLanguage> = {
    "en-US": "en",
    "es-ES": "es",
    "ru-RU": "ru",
    "zh-CN": "zh",
  };
  const statuses = ["translated", "pending_review", "approved", "untranslated"] as const;

  return Array.from({ length: termCount }, (_, termIndex) => {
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
        entryId: `${fileId}-entry-${String(termIndex + 1).padStart(4, "0")}`,
        sourceText,
        language,
        diffKind,
        translateStatus,
        baseTranslation,
        remoteTranslation: translateStatus === "untranslated" ? "" : remoteTranslation,
        localTranslation: translateStatus === "untranslated" ? "" : localTranslation,
        resultTranslation: baseTranslation,
        decision: "unresolved" as const,
      };
    });
  }).flat();
}

function createLegacyConflictBlocks(
  fileIndex: number,
  fileId: string,
  language: LegacyLanguage = "en-US",
  termCount = 80
) {
  const languageKeys: Record<LegacyLanguage, LegacySampleLanguage> = {
    "en-US": "en",
    "es-ES": "es",
    "ru-RU": "ru",
    "zh-CN": "zh",
  };
  return Array.from({ length: termCount }, (_, termIndex) => {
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
      id: "sync-1063",
      bindingId: "bind-develop-shared",
      productId: "prod-mon-620",
      productName: "6.2.0",
      remoteUrl: "git@10.17.196.23:platform/lang.git",
      branch: "develop",
      operation: "push",
      status: "waiting",
      stage: "等待 develop 分支当前任务完成（可取消排队）",
      progress: 0,
      hasConflicts: false,
      createdAt: "2026-12-16 08:35",
      createdBy: "admin",
    },
    {
      id: "sync-1062",
      bindingId: "bind-first-pull-preview",
      productId: "prod-cloud",
      productName: "云平台首次接入预览",
      remoteUrl: "git@10.17.196.23:platform/cloud-i18n.git",
      branch: "preview/first-pull",
      operation: "pull",
      status: "preview_pending",
      stage: "首次 Pull 已完成 · 等待确认写库",
      progress: 90,
      hasConflicts: false,
      isFirstPull: true,
      createdAt: "2026-12-16 08:40",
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
      stage: "存在 40 个待合并逻辑模块（另有 20 个模块已自动采用）",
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
    {
      id: "sync-1064",
      bindingId: "bind-gateway",
      productId: "prod-gateway",
      productName: "网关机版（英俄法西）",
      remoteUrl: "git@10.17.196.23:platform/gateway-i18n.git",
      branch: "release/3.1",
      operation: "push",
      status: "failed",
      stage: "推送失败：远端分支已有本地未包含的提交（non-fast-forward）",
      progress: 72,
      hasConflicts: false,
      errorMessage:
        "GitLab 拒绝推送 release/3.1：远端分支已前进，本地提交不是远端 HEAD 的快进后代。请先拉取并合并远端提交，再重试推送。",
      createdAt: "2026-12-16 08:20",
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
      path: "ts/alarm_panel.ts",
      moduleName: "alarm_panel.ts",
      physicalPaths: physicalTsPaths("alarm_panel", tsLanguages),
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
      path: "ts/sync_pipeline.ts",
      moduleName: "sync_pipeline.ts",
      physicalPaths: physicalTsPaths("sync_pipeline", tsLanguages),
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
        ...createLegacyConflictRowsForLanguages(
          legacyConflictModules.length + 1,
          "file-sync-legacy",
          tsLanguages,
          2
        ),
      ],
    },
    {
      id: "file-auto-common",
      path: "ts/auto_merged_common.ts",
      moduleName: "auto_merged_common.ts",
      physicalPaths: physicalTsPaths("auto_merged_common", tsLanguages),
      noConflictAutoMerged: true,
      completed: true,
      mappingErrors: [],
      blocks: [],
      entries: [],
    },
  ];

  const conflictModules = includeMappingErrorFile
    ? legacyConflictModules.filter((module) => module.moduleName !== "curve_base_widget.ts")
    : legacyConflictModules;
  conflictModules.forEach((module, index) => {
    const id = `file-legacy-${String(index + 1).padStart(2, "0")}`;
    files.push({
      id,
      path: module.path,
      moduleName: module.moduleName,
      physicalPaths: module.physicalPaths,
      completed: false,
      mappingErrors: [],
      blocks: createLegacyConflictBlocks(
        index,
        id,
        module.languages[0],
        legacyConflictSampleTermCount
      ),
      entries: createLegacyConflictRowsForLanguages(
        index,
        id,
        module.languages,
        legacyConflictSampleTermCount
      ),
    });
  });

  const defaultFile = files[0];
  files[0] = {
    ...defaultFile,
    blocks: [
      ...defaultFile.blocks,
      ...createLegacyConflictBlocks(
        legacyConflictModules.length,
        "file-alarm-legacy",
        "en-US",
        featuredConflictSampleTermCount
      ),
    ],
    entries: [
      ...defaultFile.entries,
      ...createLegacyConflictRowsForLanguages(
        legacyConflictModules.length,
        "file-alarm-legacy",
        tsLanguages,
        featuredConflictSampleTermCount
      ),
    ],
  };

  files.push({
    id: "file-auto-remote-terms",
    path: "dic/db/new_remote_terms.dic",
    moduleName: "new_remote_terms.dic",
    physicalPaths: ["dic/db/new_remote_terms.dic"],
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

  autoMergedTsModules.forEach((name, index) => {
    files.push({
      id: `file-auto-module-${String(index + 1).padStart(2, "0")}`,
      path: `ts/${name}.ts`,
      moduleName: `${name}.ts`,
      physicalPaths: physicalTsPaths(name, tsLanguages),
      noConflictAutoMerged: true,
      completed: true,
      mappingErrors: [],
      blocks: [],
      entries: [],
    });
  });

  if (includeMappingErrorFile) {
    files.push({
      id: "file-mapping-err",
      path: "ts/curve_base_widget.ts",
      moduleName: "curve_base_widget.ts",
      physicalPaths: physicalTsPaths("curve_base_widget", tsLanguages),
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
        ...createLegacyConflictBlocks(
          legacyConflictModules.length,
          "file-mapping-err",
          "es-ES",
          legacyConflictSampleTermCount
        ),
      ],
      entries: createLegacyConflictRowsForLanguages(
        legacyConflictModules.length,
        "file-mapping-err",
        tsLanguages,
        legacyConflictSampleTermCount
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
