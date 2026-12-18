import { PRODUCT_TREE_SEED } from "@/modules/entries/adapters/productTreeSeed";
import type { ProductTreeNode } from "@/modules/entries/domain/types";
import { GLOSSARY_SCOPES, TOKEN_DOMAINS } from "../domain/constants";
import type { ClusterSourceItem } from "../domain/similarityEngine";
import type {
  ClusterCandidateItem,
  EntryConflictItem,
  EntryTermRecord,
  GlossaryLanguage,
  GlossaryProductOption,
  GlossaryQaLanguage,
  OrphanTermRecord,
  TermRelationRecord,
  TokenConflictItem,
  TokenTermRecord,
} from "../domain/types";

const ENTRY_TOTAL_PLATFORM = 1001;
const ENTRY_PER_OTHER_SCOPE = 30;
const REVIEWERS = ["张工", "李工", "王工", "陈工", "刘工"] as const;

interface EntrySeedTemplate {
  term: string;
  english: string;
  russian: string;
  spanish: string;
  french: string;
  comment: string;
  source: string;
}

const ENTRY_TEMPLATES: readonly EntrySeedTemplate[] = [
  {
    term: "断路器分闸闭锁",
    english: "Breaker Opening Interlock",
    russian: "Блокировка отключения выключателя",
    spanish: "Bloqueo de apertura del interruptor",
    french: "Verrouillage d'ouverture du disjoncteur",
    comment: "开关控制闭锁逻辑",
    source: "breaker.ts",
  },
  {
    term: "母线差动保护出口",
    english: "Busbar Differential Protection Trip",
    russian: "Срабатывание дифференциальной защиты шины",
    spanish: "Disparo de protección diferencial de barras",
    french: "Déclenchement de protection différentielle de jeu de barres",
    comment: "母差保护动作出口",
    source: "bus_diff.ts",
  },
  {
    term: "定值区切换失败",
    english: "Setting Group Switch Failed",
    russian: "Ошибка переключения зоны уставок",
    spanish: "Error al cambiar el grupo de ajustes",
    french: "Échec du changement de groupe de réglages",
    comment: "定值管理区切换",
    source: "setting_zone.dic",
  },
  {
    term: "通讯中断超时告警",
    english: "Communication Timeout Alarm",
    russian: "Сигнал тайм-аута потери связи",
    spanish: "Alarma de tiempo de espera de comunicación",
    french: "Alarme de dépassement de délai de communication",
    comment: "通道通讯状态",
    source: "comm_alarm.ts",
  },
  {
    term: "备自投充电未完成",
    english: "Auto-Throw Charging Incomplete",
    russian: "Заряд АВР не завершен",
    spanish: "Carga de transferencia automática incompleta",
    french: "Charge du basculement automatique incomplète",
    comment: "备自投逻辑判断",
    source: "bzt_logic.ts",
  },
  {
    term: "主变重瓦斯跳闸",
    english: "Main Transformer Heavy Gas Trip",
    russian: "Отключение от тяжелой газовой защиты трансформатора",
    spanish: "Disparo por gas pesado del transformador principal",
    french: "Déclenchement Buchholz lourd du transformateur principal",
    comment: "主变非电量保护",
    source: "xfmr_prot.ts",
  },
  {
    term: "重合闸复归成功",
    english: "Reclosing Reset Succeeded",
    russian: "Успешный возврат АПВ",
    spanish: "Restablecimiento de recierre exitoso",
    french: "Réarmement de réenclenchement réussi",
    comment: "线路自动重合闸",
    source: "reclose.ts",
  },
  {
    term: "保护软压板投入",
    english: "Protection Soft Strap Enabled",
    russian: "Программная накладка защиты включена",
    spanish: "Placa blanda de protección habilitada",
    french: "Plaque logicielle de protection activée",
    comment: "保护压板投退",
    source: "strap_ctrl.dic",
  },
  {
    term: "间隔联闭锁解除",
    english: "Bay Interlock Released",
    russian: "Снятие оперативной блокировки ячейки",
    spanish: "Desbloqueo de enclavamiento de bahía",
    french: "Déverrouillage de tranche",
    comment: "五防联闭锁控制",
    source: "interlock.ts",
  },
  {
    term: "开关遥信变位记录",
    english: "Switch Tele-signaling Change Record",
    russian: "Запись изменения телесигнала выключателя",
    spanish: "Registro de cambio de teleseñal del interruptor",
    french: "Enregistrement de changement de télésignal",
    comment: "SOE 事件记录",
    source: "soe_event.ts",
  },
];

const LANGUAGES_CYCLE: readonly GlossaryLanguage[] = [
  "english",
  "english",
  "english",
  "russian",
  "spanish",
  "french",
];

function getTranslationByLang(tpl: EntrySeedTemplate, lang: GlossaryLanguage): string {
  switch (lang) {
    case "english":
      return tpl.english;
    case "russian":
      return tpl.russian;
    case "spanish":
      return tpl.spanish;
    case "french":
      return tpl.french;
    case "chinese":
      return tpl.term;
  }
}

function collectProducts(nodes: readonly ProductTreeNode[], acc: GlossaryProductOption[]): void {
  for (const node of nodes) {
    if (node.kind === "product") {
      acc.push({
        id: node.id,
        name: node.name,
        path: node.path,
        entryCount: node.entryCount,
      });
    }
    if (node.children) {
      collectProducts(node.children, acc);
    }
  }
}

let cachedProductOptions: readonly GlossaryProductOption[] | null = null;
export function getGlossaryProductOptions(): readonly GlossaryProductOption[] {
  if (!cachedProductOptions) {
    const acc: GlossaryProductOption[] = [];
    collectProducts(PRODUCT_TREE_SEED, acc);
    cachedProductOptions = acc;
  }
  return cachedProductOptions;
}

const CORE_ENTRY_REF_COUNTS: readonly number[] = [27, 41, 19, 33, 15];

let cachedEntryTerms: readonly EntryTermRecord[] | null = null;
export function getGeneratedEntryTerms(): readonly EntryTermRecord[] {
  if (cachedEntryTerms) {
    return cachedEntryTerms;
  }

  const list: EntryTermRecord[] = [];
  for (let i = 0; i < ENTRY_TOTAL_PLATFORM; i += 1) {
    const seq = i + 1;
    const tpl = ENTRY_TEMPLATES[i % ENTRY_TEMPLATES.length];
    const lang: GlossaryLanguage = i < 10 ? "english" : LANGUAGES_CYCLE[i % LANGUAGES_CYCLE.length];
    const padded = String(seq).padStart(4, "0");
    const suffix = i < ENTRY_TEMPLATES.length ? "" : ` #${padded}`;
    const refCount = i < CORE_ENTRY_REF_COUNTS.length ? CORE_ENTRY_REF_COUNTS[i] : 5 + (i % 20);
    list.push({
      id: `e-${padded}`,
      term: `${tpl.term}${suffix}`,
      translate: `${getTranslationByLang(tpl, lang)}${suffix}`,
      language: lang,
      visibleScope: "通用平台部",
      reviewer: REVIEWERS[i % REVIEWERS.length],
      referenceCount: refCount,
      deptReferenceCount: refCount,
      comment: tpl.comment,
      updatedAt: `2026-12-${String((i % 14) + 1).padStart(2, "0")} 14:${String(i % 60).padStart(2, "0")}`,
    });
  }

  for (let sIdx = 1; sIdx < GLOSSARY_SCOPES.length; sIdx += 1) {
    const scope = GLOSSARY_SCOPES[sIdx];
    for (let j = 0; j < ENTRY_PER_OTHER_SCOPE; j += 1) {
      const seq = j + 1;
      const tpl = ENTRY_TEMPLATES[j % ENTRY_TEMPLATES.length];
      const lang: GlossaryLanguage =
        j < 5 ? "english" : LANGUAGES_CYCLE[j % LANGUAGES_CYCLE.length];
      const padded = String(seq).padStart(2, "0");
      list.push({
        id: `es-${sIdx}-${padded}`,
        term: `${tpl.term}（${scope} #${padded}）`,
        translate: `${getTranslationByLang(tpl, lang)} [${scope} #${padded}]`,
        language: lang,
        visibleScope: scope,
        reviewer: REVIEWERS[(sIdx + j) % REVIEWERS.length],
        referenceCount: 3 + ((j * 3) % 24),
        deptReferenceCount: 3 + ((j * 3) % 24),
        comment: `${tpl.comment} · ${scope}`,
        updatedAt: `2026-12-${String((j % 12) + 1).padStart(2, "0")} 11:20`,
      });
    }
  }

  cachedEntryTerms = list;
  return cachedEntryTerms;
}

const LARGE_CLUSTER_SIZE = 1001;
const LARGE_CLUSTER_TRANSLATIONS = [
  "ZXQ Cluster Variant Alpha",
  "ZXQ Cluster Variant Bravo",
  "ZXQ Cluster Variant Charlie",
  "ZXQ Cluster Variant Delta",
  "ZXQ Cluster Variant Noise",
] as const;

/** Dedicated review fixture: exactly 1001 clustered members without inflating the term-search table. */
export function getGeneratedLargeClusterFixture(): readonly ClusterSourceItem[] {
  return Array.from({ length: LARGE_CLUSTER_SIZE }, (_, index) => {
    const sequence = String(index + 1).padStart(4, "0");
    return {
      id: `cluster-large-${sequence}`,
      text: "超大簇工作台验收演示样例",
      translate:
        LARGE_CLUSTER_TRANSLATIONS[index % LARGE_CLUSTER_TRANSLATIONS.length] ??
        "ZXQ Cluster Variant Alpha",
      language: "english",
      visibleScope: "通用平台部",
      referenceCount: index < 14 ? 0 : 10 + (index % 31),
      comment: index === 997 ? "" : "断路器开关控制闭锁逻辑",
    };
  });
}

const CONFLICT_COUNTS_BY_PRODUCT: Record<string, number> = {
  "prod-develop": 1008,
  "prod-mon-cn-1120": 120,
  "prod-mon-620": 86,
  "prod-mon-cn-195": 12,
};

interface ConflictSeedTemplate {
  term: string;
  comment: string;
  source: string;
  standardTermId: string;
  standardEnglish: string;
  badEnglishList: readonly string[];
  standardRussian: string;
  badRussian: string;
  standardSpanish: string;
  badSpanish: string;
  standardFrench: string;
  badFrench: string;
  refCount: number;
}

const CONFLICT_TEMPLATES: readonly ConflictSeedTemplate[] = [
  {
    term: "断路器分闸闭锁",
    comment: "开关控制闭锁逻辑",
    source: "breaker.ts · release/v2.6",
    standardTermId: "e-0001",
    standardEnglish: "Breaker Opening Interlock",
    badEnglishList: ["Breaker Open Interlock", "Breaker Opening Blocked"],
    standardRussian: "Блокировка отключения выключателя",
    badRussian: "Блокировка размыкания выключателя",
    standardSpanish: "Bloqueo de apertura del interruptor",
    badSpanish: "Cierre de apertura del interruptor",
    standardFrench: "Verrouillage d'ouverture du disjoncteur",
    badFrench: "Blocage ouverture disjoncteur",
    refCount: 27,
  },
  {
    term: "母线差动保护出口",
    comment: "母差保护动作出口",
    source: "bus_diff.ts · develop",
    standardTermId: "e-0002",
    standardEnglish: "Busbar Differential Protection Trip",
    badEnglishList: ["Busbar Diff Trip", "Bus Differential Action Trip"],
    standardRussian: "Срабатывание дифференциальной защиты шины",
    badRussian: "Дифференциальное отключение шины",
    standardSpanish: "Disparo de protección diferencial de barras",
    badSpanish: "Salida diferencial de barra",
    standardFrench: "Déclenchement de protection différentielle de jeu de barres",
    badFrench: "Sortie protection différentielle barre",
    refCount: 41,
  },
  {
    term: "定值区切换失败",
    comment: "定值管理区切换",
    source: "setting_zone.dic · develop",
    standardTermId: "e-0003",
    standardEnglish: "Setting Group Switch Failed",
    badEnglishList: ["Value Group Switch Failed", "Setting Zone Change Error"],
    standardRussian: "Ошибка переключения зоны уставок",
    badRussian: "Сбой переключения группы значений",
    standardSpanish: "Error al cambiar el grupo de ajustes",
    badSpanish: "Fallo de cambio de zona de valor",
    standardFrench: "Échec du changement de groupe de réglages",
    badFrench: "Erreur changement zone valeur",
    refCount: 19,
  },
  {
    term: "备自投充电未完成",
    comment: "备自投逻辑判断",
    source: "bzt_logic.ts · develop",
    standardTermId: "e-0005",
    standardEnglish: "Auto-Throw Charging Incomplete",
    badEnglishList: ["BZT Charge Not Ready"],
    standardRussian: "Заряд АВР не завершен",
    badRussian: "Зарядка АВР не окончена",
    standardSpanish: "Carga de transferencia automática incompleta",
    badSpanish: "Carga BZT incompleta",
    standardFrench: "Charge du basculement automatique incomplète",
    badFrench: "Chargement BZT non terminé",
    refCount: 15,
  },
  {
    term: "保护软压板投入",
    comment: "保护压板投退",
    source: "strap_ctrl.dic · develop",
    standardTermId: "e-0008",
    standardEnglish: "Protection Soft Strap Enabled",
    badEnglishList: ["Protection Soft Plate On", "Soft Strap Switch Enabled"],
    standardRussian: "Программная накладка защиты включена",
    badRussian: "Мягкая плата защиты включена",
    standardSpanish: "Placa blanda de protección habilitada",
    badSpanish: "Tablero blando activado",
    standardFrench: "Plaque logicielle de protection activée",
    badFrench: "Carte logicielle activée",
    refCount: 22,
  },
];

const entryConflictCache = new Map<string, readonly EntryConflictItem[]>();

export function getGeneratedEntryConflicts(productId: string): readonly EntryConflictItem[] {
  const cached = entryConflictCache.get(productId);
  if (cached) {
    return cached;
  }

  const targetCount = CONFLICT_COUNTS_BY_PRODUCT[productId] ?? 0;
  if (targetCount === 0) {
    entryConflictCache.set(productId, []);
    return [];
  }

  const productName =
    getGlossaryProductOptions().find((p) => p.id === productId)?.name ?? productId;
  const records: EntryConflictItem[] = [];

  // Handcrafted adjacent multi-variant groups (including lexically first 保护软压板投入)
  const pairConfigs = [
    { tpl: CONFLICT_TEMPLATES[4], variant: CONFLICT_TEMPLATES[4].badEnglishList[0], seq: 1 },
    { tpl: CONFLICT_TEMPLATES[4], variant: CONFLICT_TEMPLATES[4].badEnglishList[1], seq: 2 },
    { tpl: CONFLICT_TEMPLATES[0], variant: CONFLICT_TEMPLATES[0].badEnglishList[0], seq: 3 },
    { tpl: CONFLICT_TEMPLATES[0], variant: CONFLICT_TEMPLATES[0].badEnglishList[1], seq: 4 },
    { tpl: CONFLICT_TEMPLATES[1], variant: CONFLICT_TEMPLATES[1].badEnglishList[0], seq: 5 },
    { tpl: CONFLICT_TEMPLATES[1], variant: CONFLICT_TEMPLATES[1].badEnglishList[1], seq: 6 },
    { tpl: CONFLICT_TEMPLATES[2], variant: CONFLICT_TEMPLATES[2].badEnglishList[0], seq: 7 },
    { tpl: CONFLICT_TEMPLATES[2], variant: CONFLICT_TEMPLATES[2].badEnglishList[1], seq: 8 },
  ];

  for (const cfg of pairConfigs) {
    if (records.length >= targetCount) break;
    const entryPad = String(((cfg.seq - 1) % 1001) + 1).padStart(4, "0");
    records.push({
      id: `ec-${productId}-en-${String(cfg.seq).padStart(4, "0")}`,
      productId,
      productName,
      entryId: `${productId}-entry-${entryPad}`,
      term: cfg.tpl.term,
      comment: cfg.tpl.comment,
      source: cfg.tpl.source,
      language: "english",
      productTranslate: cfg.variant,
      standardTermId: cfg.tpl.standardTermId,
      standardTranslate: cfg.tpl.standardEnglish,
      referenceCount: cfg.tpl.refCount,
      translateStatus: "pending_review",
      exempt: false,
    });
  }

  for (let idx = records.length; idx < targetCount; idx += 1) {
    const seq = idx + 1;
    const tpl = CONFLICT_TEMPLATES[idx % CONFLICT_TEMPLATES.length];
    const entryPad = String((idx % 1001) + 1).padStart(4, "0");
    const pad = String(seq).padStart(4, "0");
    const badVariant = tpl.badEnglishList[idx % tpl.badEnglishList.length];
    records.push({
      id: `ec-${productId}-en-${pad}`,
      productId,
      productName,
      entryId: `${productId}-entry-${entryPad}`,
      term: `${tpl.term} #${pad}`,
      comment: tpl.comment,
      source: tpl.source,
      language: "english",
      productTranslate: `${badVariant} #${pad}`,
      standardTermId: tpl.standardTermId,
      standardTranslate: `${tpl.standardEnglish} #${pad}`,
      referenceCount: tpl.refCount,
      translateStatus: seq % 11 === 0 ? "rejected" : "pending_review",
      exempt: false,
    });
  }

  // Also seed small realistic conflict sets for russian / spanish / french
  const extraLangs: readonly GlossaryQaLanguage[] = ["russian", "spanish", "french"];
  for (const lang of extraLangs) {
    const extraCount = productId === "prod-develop" ? 18 : 8;
    for (let j = 0; j < extraCount; j += 1) {
      const tpl = CONFLICT_TEMPLATES[j % CONFLICT_TEMPLATES.length];
      const pad = String(j + 1).padStart(2, "0");
      const entryPad = String(((j + 20) % 1001) + 1).padStart(4, "0");
      const prodTrans =
        lang === "russian" ? tpl.badRussian : lang === "spanish" ? tpl.badSpanish : tpl.badFrench;
      const stdTrans =
        lang === "russian"
          ? tpl.standardRussian
          : lang === "spanish"
            ? tpl.standardSpanish
            : tpl.standardFrench;
      records.push({
        id: `ec-${productId}-${lang}-${pad}`,
        productId,
        productName,
        entryId: `${productId}-entry-${entryPad}`,
        term: j < 2 ? tpl.term : `${tpl.term} #${pad}`,
        comment: tpl.comment,
        source: tpl.source,
        language: lang,
        productTranslate: j < 2 ? prodTrans : `${prodTrans} #${pad}`,
        standardTermId: tpl.standardTermId,
        standardTranslate: j < 2 ? stdTrans : `${stdTrans} #${pad}`,
        referenceCount: tpl.refCount,
        translateStatus: "pending_review",
        exempt: false,
      });
    }
  }

  entryConflictCache.set(productId, records);
  return records;
}

interface TokenSeedSpec {
  id: string;
  token: string;
  standardTranslate: string;
  forbidden: string[];
  domain: string;
  refCount: number;
}

const CORE_TOKEN_SPECS: readonly TokenSeedSpec[] = [
  {
    id: "tok-0001",
    token: "分闸",
    standardTranslate: "Opening",
    forbidden: ["Open", "Trip"],
    domain: "开关控制",
    refCount: 82,
  },
  {
    id: "tok-0002",
    token: "闭锁",
    standardTranslate: "Interlock",
    forbidden: ["Lock", "Block"],
    domain: "保护逻辑",
    refCount: 54,
  },
  {
    id: "tok-0003",
    token: "定值区",
    standardTranslate: "Setting Group",
    forbidden: ["Value Zone", "Set Area"],
    domain: "定值管理",
    refCount: 38,
  },
  {
    id: "tok-0004",
    token: "重合闸",
    standardTranslate: "Reclosing",
    forbidden: ["Re-close", "Auto Reclose"],
    domain: "自动控制",
    refCount: 29,
  },
  {
    id: "tok-0005",
    token: "信号光字牌",
    standardTranslate: "Annunciator",
    forbidden: ["Signal Lamp Box"],
    domain: "告警信号",
    refCount: 16,
  },
  {
    id: "tok-0006",
    token: "合闸",
    standardTranslate: "Closing",
    forbidden: ["Close", "Switch On"],
    domain: "开关控制",
    refCount: 47,
  },
];

let cachedTokenTerms: readonly TokenTermRecord[] | null = null;
export function getGeneratedTokenTerms(): readonly TokenTermRecord[] {
  if (cachedTokenTerms) {
    return cachedTokenTerms;
  }

  const records: TokenTermRecord[] = [];
  for (const spec of CORE_TOKEN_SPECS) {
    records.push({
      id: spec.id,
      token: spec.token,
      standardTranslate: spec.standardTranslate,
      forbiddenTranslates: [...spec.forbidden],
      allowedVariants: [],
      language: "english",
      domain: spec.domain,
      comment: `${spec.domain}术语说明：${spec.token}`,
      visibleScope: "通用平台部",
      referenceCount: spec.refCount,
      deptReferenceCount: spec.refCount,
      updatedAt: "2026-12-14 09:30",
    });
  }

  const extraWords = [
    ["母线", "Busbar", "Bus Line"],
    ["差动", "Differential", "Diff"],
    ["遥信", "Tele-signaling", "Remote Signal"],
    ["遥控", "Tele-control", "Remote Ctrl"],
    ["压板", "Strap", "Soft Plate"],
    ["备自投", "Auto-Throw", "BZT"],
    ["接地", "Grounding", "Earth"],
    ["采样", "Sampling", "Sample"],
    ["复归", "Reset", "Clear"],
    ["告警", "Alarm", "Warning"],
  ] as const;

  for (let i = records.length; i < 60; i += 1) {
    const seq = i + 1;
    const pad = String(seq).padStart(4, "0");
    const [zh, std, bad] = extraWords[i % extraWords.length];
    records.push({
      id: `tok-${pad}`,
      token: `${zh}${seq > 15 ? `-${seq}` : ""}`,
      standardTranslate: `${std}${seq > 15 ? ` ${seq}` : ""}`,
      forbiddenTranslates: [bad],
      allowedVariants: [],
      language: i % 4 === 3 ? "russian" : "english",
      domain: TOKEN_DOMAINS[i % TOKEN_DOMAINS.length],
      comment: `${TOKEN_DOMAINS[i % TOKEN_DOMAINS.length]}相关术语说明`,
      visibleScope: "通用平台部",
      referenceCount: 6 + (i % 20),
      deptReferenceCount: 6 + (i % 20),
      updatedAt: `2026-12-${String((i % 14) + 1).padStart(2, "0")} 10:15`,
    });
  }

  for (let sIdx = 1; sIdx < GLOSSARY_SCOPES.length; sIdx += 1) {
    const scope = GLOSSARY_SCOPES[sIdx];
    const perScope = scope === "公共库" ? 30 : 6;
    for (let j = 0; j < perScope; j += 1) {
      const [zh, std, bad] = extraWords[j % extraWords.length];
      const pad = String(j + 1).padStart(2, "0");
      records.push({
        id: `toks-${sIdx}-${pad}`,
        token: `${zh}（${scope} #${pad}）`,
        standardTranslate: `${std} (${scope} #${pad})`,
        forbiddenTranslates: [bad],
        allowedVariants: [],
        language: "english",
        domain: TOKEN_DOMAINS[(sIdx + j) % TOKEN_DOMAINS.length],
        comment: `${TOKEN_DOMAINS[(sIdx + j) % TOKEN_DOMAINS.length]} · ${scope}术语说明`,
        visibleScope: scope,
        referenceCount: 4 + j,
        deptReferenceCount: 4 + j,
        updatedAt: "2026-12-12 15:00",
      });
    }
  }

  cachedTokenTerms = records;
  return cachedTokenTerms;
}

export function getInitialClusterCandidates(): ClusterCandidateItem[] {
  return [
    {
      id: "cl-01",
      token: "光字牌",
      productCount: 4,
      occurrenceCount: 63,
      examples: ["光字牌告警复归", "保护动作光字牌", "主变本体光字牌信号"],
      similarExistingToken: {
        id: "tok-0005",
        token: "信号光字牌",
        standardTranslate: "Annunciator",
      },
      languageOptions: {
        english: [
          { translate: "Annunciator", count: 48 },
          { translate: "Light Signal Board", count: 15 },
        ],
        russian: [
          { translate: "Табло сигнализации", count: 41 },
          { translate: "Световое табло", count: 22 },
        ],
        spanish: [{ translate: "Anunciador", count: 63 }],
        french: [{ translate: "Voyant d'alarme", count: 63 }],
      },
      status: "pending",
    },
    {
      id: "cl-02",
      token: "压板",
      productCount: 3,
      occurrenceCount: 51,
      examples: ["保护软压板投入", "出口压板状态异常"],
      languageOptions: {
        english: [{ translate: "Strap", count: 51 }],
        russian: [{ translate: "Накладка", count: 51 }],
        spanish: [{ translate: "Placa de conexión", count: 51 }],
        french: [{ translate: "Plaque de verrouillage", count: 51 }],
      },
      status: "pending",
    },
    {
      id: "cl-03",
      token: "遥信变位",
      productCount: 2,
      occurrenceCount: 34,
      examples: ["遥信变位上送", "双点遥信变位"],
      languageOptions: {
        english: [
          { translate: "Tele-signaling Change", count: 22 },
          { translate: "SOE State Change", count: 12 },
        ],
        russian: [{ translate: "Изменение ТС", count: 34 }],
        spanish: [{ translate: "Cambio de teleseñal", count: 34 }],
        french: [{ translate: "Changement de télésignal", count: 34 }],
      },
      status: "pending",
    },
    {
      id: "cl-04",
      token: "手车位置",
      productCount: 3,
      occurrenceCount: 27,
      examples: ["手车位置异常", "试验位置与工作位置冲突"],
      languageOptions: {
        english: [
          { translate: "Trolley Position", count: 19 },
          { translate: "Drawer Position", count: 8 },
        ],
        russian: [{ translate: "Положение тележки", count: 27 }],
        spanish: [{ translate: "Posición del carro", count: 27 }],
        french: [{ translate: "Position du chariot", count: 27 }],
      },
      status: "pending",
    },
    {
      id: "cl-05",
      token: "防跳回路",
      productCount: 2,
      occurrenceCount: 19,
      examples: ["断路器防跳回路动作", "操作箱防跳监视"],
      languageOptions: {
        english: [{ translate: "Anti-Pumping Circuit", count: 19 }],
        russian: [{ translate: "Цепь блокировки от многократных включений", count: 19 }],
        spanish: [{ translate: "Circuito antibombeo", count: 19 }],
        french: [{ translate: "Circuit anti-pompage", count: 19 }],
      },
      status: "pending",
    },
    {
      id: "cl-06",
      token: "越限复归",
      productCount: 2,
      occurrenceCount: 14,
      examples: ["母线电压越限复归", "越限复归延迟"],
      languageOptions: {
        english: [{ translate: "Limit Exceeded Reset", count: 14 }],
        russian: [{ translate: "Возврат превышения уставки", count: 14 }],
        spanish: [{ translate: "Restablecimiento de límite excedido", count: 14 }],
        french: [{ translate: "Réarmement de dépassement de seuil", count: 14 }],
      },
      status: "pending",
    },
  ];
}

export function getManualDiscoveryExtraCandidates(): ClusterCandidateItem[] {
  return [
    {
      id: "cl-07",
      token: "重瓦斯",
      productCount: 3,
      occurrenceCount: 28,
      examples: ["主变重瓦斯跳闸", "重瓦斯保护出口"],
      languageOptions: {
        english: [
          { translate: "Heavy Gas", count: 20 },
          { translate: "Heavy Buchholz", count: 8 },
        ],
        russian: [{ translate: "Тяжелая газовая защита", count: 28 }],
        spanish: [{ translate: "Gas pesado", count: 28 }],
        french: [{ translate: "Gaz lourd", count: 28 }],
      },
      status: "pending",
    },
    {
      id: "cl-08",
      token: "失灵保护",
      productCount: 3,
      occurrenceCount: 24,
      examples: ["断路器失灵保护启动", "母联失灵动作"],
      languageOptions: {
        english: [
          { translate: "Breaker Failure Protection", count: 18 },
          { translate: "CB Failure", count: 6 },
        ],
        russian: [{ translate: "УРОВ", count: 24 }],
        spanish: [{ translate: "Protección de fallo de interruptor", count: 24 }],
        french: [{ translate: "Protection de défaillance disjoncteur", count: 24 }],
      },
      status: "pending",
    },
  ];
}

const tokenConflictCache = new Map<string, readonly TokenConflictItem[]>();

interface TokenConflictBlueprint {
  tokenId: string;
  token: string;
  standardTranslate: string;
  forbiddenWord: string;
  termPrefix: string;
  comment: string;
  source: string;
  beforeTpl: (bad: string) => string;
  afterTpl: (std: string) => string;
  developCount: number;
}

const TOKEN_BLUEPRINTS: readonly TokenConflictBlueprint[] = [
  {
    tokenId: "tok-0001",
    token: "分闸",
    standardTranslate: "Opening",
    forbiddenWord: "Open",
    termPrefix: "断路器分闸闭锁",
    comment: "开关分合操作",
    source: "breaker.ts",
    beforeTpl: (bad) => `Breaker ${bad} Interlock`,
    afterTpl: (std) => `Breaker ${std} Interlock`,
    developCount: 82,
  },
  {
    tokenId: "tok-0002",
    token: "闭锁",
    standardTranslate: "Interlock",
    forbiddenWord: "Lock",
    termPrefix: "间隔联闭锁条件",
    comment: "五防闭锁规则",
    source: "interlock.ts",
    beforeTpl: (bad) => `Bay Operational ${bad}`,
    afterTpl: (std) => `Bay Operational ${std}`,
    developCount: 54,
  },
  {
    tokenId: "tok-0003",
    token: "定值区",
    standardTranslate: "Setting Group",
    forbiddenWord: "Value Zone",
    termPrefix: "定值区切换告警",
    comment: "定值区管理",
    source: "setting.dic",
    beforeTpl: (bad) => `${bad} Switch Alarm`,
    afterTpl: (std) => `${std} Switch Alarm`,
    developCount: 38,
  },
  {
    tokenId: "tok-0004",
    token: "重合闸",
    standardTranslate: "Reclosing",
    forbiddenWord: "Re-close",
    termPrefix: "线路重合闸充电",
    comment: "重合闸逻辑",
    source: "reclose.ts",
    beforeTpl: (bad) => `Line ${bad} Charging`,
    afterTpl: (std) => `Line ${std} Charging`,
    developCount: 29,
  },
  {
    tokenId: "tok-0006",
    token: "合闸",
    standardTranslate: "Closing",
    forbiddenWord: "Close",
    termPrefix: "遥控合闸允许",
    comment: "遥控合闸检测",
    source: "ctrl.ts",
    beforeTpl: (bad) => `Remote ${bad} Permitted`,
    afterTpl: (std) => `Remote ${std} Permitted`,
    developCount: 47,
  },
  {
    tokenId: "tok-0005",
    token: "信号光字牌",
    standardTranslate: "Annunciator",
    forbiddenWord: "Signal Lamp Box",
    termPrefix: "信号光字牌复归",
    comment: "光字牌告警复归",
    source: "alarm_ui.ts",
    beforeTpl: (bad) => `Alarm ${bad} Reset`,
    afterTpl: (std) => `Alarm ${std} Reset`,
    developCount: 36,
  },
];

export function getGeneratedTokenConflicts(productId: string): readonly TokenConflictItem[] {
  const cached = tokenConflictCache.get(productId);
  if (cached) {
    return cached;
  }
  if (!CONFLICT_COUNTS_BY_PRODUCT[productId]) {
    tokenConflictCache.set(productId, []);
    return [];
  }

  const productName =
    getGlossaryProductOptions().find((p) => p.id === productId)?.name ?? productId;
  const records: TokenConflictItem[] = [];
  let seq = 0;

  for (const bp of TOKEN_BLUEPRINTS) {
    const count =
      productId === "prod-develop" ? bp.developCount : Math.max(4, Math.round(bp.developCount / 5));

    for (let i = 0; i < count; i += 1) {
      seq += 1;
      const pad = String(seq).padStart(4, "0");
      const entryPad = String(((seq - 1) % 1001) + 1).padStart(4, "0");
      const suffix = i < 2 ? "" : ` #${String(i + 1).padStart(2, "0")}`;
      records.push({
        id: `tc-${productId}-${pad}`,
        productId,
        productName,
        entryId: `${productId}-entry-${entryPad}`,
        tokenId: bp.tokenId,
        token: bp.token,
        standardTranslate: bp.standardTranslate,
        forbiddenWord: bp.forbiddenWord,
        term: `${bp.termPrefix}${suffix}`,
        comment: bp.comment,
        source: bp.source,
        language: "english",
        productTranslate: `${bp.beforeTpl(bp.forbiddenWord)}${suffix}`,
        previewTranslate: `${bp.afterTpl(bp.standardTranslate)}${suffix}`,
        translateStatus: seq % 13 === 0 ? "rejected" : "pending_review",
        exempt: false,
      });
    }
  }

  tokenConflictCache.set(productId, records);
  return records;
}

export function buildMockRelations(
  termId: string,
  termText: string,
  translateText: string,
  referenceCount: number
): TermRelationRecord[] {
  const count = Math.min(Math.max(referenceCount, 3), 24);
  const products = [
    { name: "develop", cat: "开关控制", src: "PCS-9000 词条库", dict: "电网保护" },
    { name: "mon-cn-1.12.0", cat: "保护告警", src: "监控后台配置", dict: "变电站监控" },
    { name: "6.2.0", cat: "装置人机", src: "装置面板辞典", dict: "继电保护" },
  ] as const;

  const list: TermRelationRecord[] = [];
  for (let i = 0; i < count; i += 1) {
    const p = products[i % products.length];
    list.push({
      id: `rel-${termId}-${i + 1}`,
      productName: p.name,
      category: p.cat,
      entry: i === 0 ? termText : `${termText}（上下文 ${i + 1}）`,
      entryStatus: i % 9 === 0 ? "停用" : "启用",
      translate: translateText,
      source: p.src,
      dictionaryName: p.dict,
      version: `v2.${6 - (i % 4)}.0`,
      tag: `rel-2026Q4-${String((i % 5) + 1)}`,
      creator: REVIEWERS[i % REVIEWERS.length],
      createdAt: `2026-12-${String(14 - (i % 10)).padStart(2, "0")} 14:${String((12 + i) % 60).padStart(2, "0")}`,
    });
  }
  return list;
}

interface OrphanSeedSpec {
  id: string;
  term: string;
  translate: string;
  language: GlossaryLanguage;
  comment: string;
}

const ORPHAN_SEED_SPECS: readonly OrphanSeedSpec[] = [
  {
    id: "orphan-01",
    term: "断路器分闸闭锁（旧）",
    translate: "Breaker Open Interlock",
    language: "english",
    comment: "旧译法，已无产品引用",
  },
  {
    id: "orphan-02",
    term: "母线差动保护出口（旧）",
    translate: "Busbar Diff Trip",
    language: "english",
    comment: "旧译法，已无产品引用",
  },
  {
    id: "orphan-03",
    term: "定值区切换失败（旧）",
    translate: "Value Group Switch Failed",
    language: "english",
    comment: "旧译法，已无产品引用",
  },
  {
    id: "orphan-04",
    term: "备自投充电未完成（旧）",
    translate: "BZT Charge Not Ready",
    language: "english",
    comment: "旧译法，已无产品引用",
  },
  {
    id: "orphan-05",
    term: "保护软压板投入（旧）",
    translate: "Protection Soft Plate On",
    language: "english",
    comment: "旧译法，已无产品引用",
  },
  {
    id: "orphan-06",
    term: "重合闸复归成功（旧）",
    translate: "Reclosing Reset Succeeded",
    language: "english",
    comment: "旧译法，已无产品引用",
  },
  {
    id: "orphan-07",
    term: "间隔联闭锁解除（旧）",
    translate: "Bay Interlock Released",
    language: "english",
    comment: "旧译法，已无产品引用",
  },
  {
    id: "orphan-08",
    term: "开关遥信变位记录（旧）",
    translate: "Switch Tele-signaling Change Record",
    language: "english",
    comment: "旧译法，已无产品引用",
  },
  {
    id: "orphan-09",
    term: "孤词条（无相似）",
    translate: "Isolated Legacy Term",
    language: "english",
    comment: "无相似术语的孤立旧词条",
  },
  {
    id: "orphan-10",
    term: "孤词条（无相似·俄文）",
    translate: "Изолированный термин",
    language: "russian",
    comment: "无相似术语的孤立旧词条",
  },
  {
    id: "orphan-11",
    term: "断路器分闸闭锁 0011",
    translate: "Breaker Opening Interlock 0011",
    language: "english",
    comment: "与多条活跃术语同簇，空挂占比低于 50%",
  },
  {
    id: "orphan-12",
    term: "母线差动保护出口 0012",
    translate: "Busbar Differential Protection Trip 0012",
    language: "english",
    comment: "同簇 2 条空挂 + 1 条活跃，空挂占比 67%",
  },
  {
    id: "orphan-13",
    term: "母线差动保护出口 0012（旧）",
    translate: "Busbar Differential Protection Trip 0012 Old",
    language: "english",
    comment: "同簇 2 条空挂 + 1 条活跃，空挂占比 67%",
  },
];

/** Orphan seed: referenceCount === 0 for every entry; ids are stable across runs. */
export function getGeneratedOrphanTerms(): readonly OrphanTermRecord[] {
  return ORPHAN_SEED_SPECS.map((spec) => ({
    id: spec.id,
    term: spec.term,
    translate: spec.translate,
    comment: spec.comment,
    language: spec.language,
    visibleScope: "通用平台部" as const,
    referenceCount: 0,
    clusterId: `orphan-seed:${spec.id}`,
    clusterTotal: 1,
    orphanCount: 1,
    orphanRatio: 1,
    suggestion: "keep_suggested" as const,
    status: "pending" as const,
    similarTerms: [],
  }));
}
