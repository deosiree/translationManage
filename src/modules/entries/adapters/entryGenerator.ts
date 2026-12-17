import type {
  EntryLanguageCode,
  EntryRecord,
  EntryStatus,
  ReviewStatus,
  TranslateStatus,
} from "../domain/types";
import { LARGE_MOCK_PRODUCT_IDS } from "./productTreeSeed";

const TOTAL_PER_LARGE_PRODUCT = 1001;

interface SampleTemplate {
  keyPrefix: string;
  zh: string;
  en: string;
  ru: string;
  es: string;
  fr: string;
  tag: string;
  source: string;
  diFileName: string;
  comment: string;
}

const SAMPLE_TEMPLATES: readonly SampleTemplate[] = [
  {
    keyPrefix: "alarm.device.offline",
    zh: "设备连接已断开，请检查网关状态",
    en: "Device disconnected. Please check gateway status.",
    ru: "Устройство отключено. Проверьте состояние шлюза.",
    es: "Dispositivo desconectado. Compruebe el estado de la pasarela.",
    fr: "Appareil déconnecté. Veuillez vérifier l'état de la passerelle.",
    tag: "alarm",
    source: "alarm_panel.ts",
    diFileName: "alarm_dict",
    comment: "告警弹窗主提示",
  },
  {
    keyPrefix: "sync.baseline.conflict",
    zh: "检测到词条基线冲突，请先合并后再提交",
    en: "Entry baseline conflict detected. Merge before committing.",
    ru: "Обнаружен конфликт базовой линии. Объедините перед отправкой.",
    es: "Conflicto de línea base detectado. Combine antes de confirmar.",
    fr: "Conflit de référence détecté. Fusionnez avant de valider.",
    tag: "sync",
    source: "sync_pipeline.ts",
    diFileName: "sync_dict",
    comment: "Git 同步校验",
  },
  {
    keyPrefix: "auth.session.expired",
    zh: "登录凭证已失效，请重新登录系统",
    en: "Session expired. Please sign in again.",
    ru: "Сессия истекла. Войдите снова.",
    es: "La sesión ha caducado. Vuelva a iniciar sesión.",
    fr: "Session expirée. Veuillez vous reconnecter.",
    tag: "auth",
    source: "auth_guard.ts",
    diFileName: "common_dict",
    comment: "鉴权拦截提示",
  },
  {
    keyPrefix: "device.telemetry.voltage",
    zh: "母线实时电压采样越限",
    en: "Busbar real-time voltage sampling exceeded upper limit threshold configuration",
    ru: "Превышен порог выборки напряжения шины в реальном времени",
    es: "Muestreo de tensión en tiempo real superó el umbral",
    fr: "Échantillonnage de tension hors limite",
    tag: "telemetry",
    source: "scada_view.ts",
    diFileName: "scada_dict",
    comment: "遥测越限说明（含长译文示例）",
  },
  {
    keyPrefix: "common.action.confirm",
    zh: "确认保存当前修改",
    en: "Confirm and save changes",
    ru: "Подтвердить и сохранить изменения",
    es: "Confirmar y guardar cambios",
    fr: "Confirmer et enregistrer",
    tag: "ui",
    source: "common_toolbar.ts",
    diFileName: "common_dict",
    comment: "通用按钮文案",
  },
];

const STATUS_CYCLE: readonly TranslateStatus[] = [
  "translated",
  "approved",
  "pending_review",
  "untranslated",
  "rejected",
  "translated",
  "approved",
];

const REVIEW_CYCLE: readonly ReviewStatus[] = [
  "pending_review",
  "approved",
  "pending_review",
  "pending_review",
  "rejected",
  "approved",
  "pending_review",
];

function buildReviewMap(
  index: number,
  translations: Record<EntryLanguageCode, string>
): Record<EntryLanguageCode, ReviewStatus> {
  const legacy = STATUS_CYCLE[index % STATUS_CYCLE.length] ?? "pending_review";
  const english: ReviewStatus =
    legacy === "approved" ? "approved" : legacy === "rejected" ? "rejected" : "pending_review";
  const derived = (offset: number, lang: EntryLanguageCode): ReviewStatus => {
    if (translations[lang].trim().length === 0) return "pending_review";
    const value = REVIEW_CYCLE[(index + offset) % REVIEW_CYCLE.length];
    return value ?? "pending_review";
  };
  return {
    english,
    russian: derived(2, "russian"),
    spanish: derived(4, "spanish"),
    french: derived(6, "french"),
    chinese: "approved",
  };
}

const UPDATERS: readonly string[] = ["张工", "李译", "王审", "刘工", "陈工"];

const cache = new Map<string, readonly EntryRecord[]>();

function buildProductRecords(productId: string): readonly EntryRecord[] {
  const records: EntryRecord[] = [];
  for (let i = 0; i < TOTAL_PER_LARGE_PRODUCT; i += 1) {
    const seq = i + 1;
    const tpl = SAMPLE_TEMPLATES[i % SAMPLE_TEMPLATES.length];
    const translateStatus: TranslateStatus = STATUS_CYCLE[i % STATUS_CYCLE.length];
    const entryStatus: EntryStatus = i % 29 === 0 ? "disabled" : "active";
    const padded = String(seq).padStart(4, "0");
    // 仪表盘问题行按 7 的步长取词条：保留这一组唯一文本（回归稳定），其余词条保持模板原文以便聚合演示。
    const prefix = i % 7 === 0 ? `[#${padded}] ` : "";
    const isUntranslated = translateStatus === "untranslated";

    const translations: Record<EntryLanguageCode, string> = {
      chinese: `${prefix}${tpl.zh}`,
      english: isUntranslated ? "" : `${prefix}${tpl.en}`,
      russian: isUntranslated || i % 7 === 0 ? "" : `${prefix}${tpl.ru}`,
      spanish: isUntranslated ? "" : `${prefix}${tpl.es}`,
      french: isUntranslated || i % 11 === 0 ? "" : `${prefix}${tpl.fr}`,
    };
    const reviewByLanguage = buildReviewMap(i, translations);

    records.push({
      id: `${productId}-entry-${padded}`,
      productId,
      key: `${tpl.keyPrefix}.${padded}`,
      entry: `${prefix}${tpl.zh}`,
      entryStatus,
      translateStatus,
      reviewByLanguage,
      tag: tpl.tag,
      entrySource: tpl.source,
      diFileName: tpl.diFileName,
      comment: `${prefix}${tpl.comment}`,
      maxByte: 120,
      updater: UPDATERS[i % UPDATERS.length],
      updatedAt: `2026-12-${String((i % 14) + 1).padStart(2, "0")} 10:${String(i % 60).padStart(2, "0")}`,
      translations,
      sourceProductPath: productId,
    });
  }
  return records;
}

/** Deterministically generate and cache 1001 entry records for large mock products. */
export function getGeneratedProductEntries(productId: string): readonly EntryRecord[] {
  if (!LARGE_MOCK_PRODUCT_IDS.has(productId)) {
    return [];
  }
  const existing = cache.get(productId);
  if (existing) {
    return existing;
  }
  const generated = buildProductRecords(productId);
  cache.set(productId, generated);
  return generated;
}
