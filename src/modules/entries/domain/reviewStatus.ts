import type { EntryLanguageCode, EntryRecord, ReviewStatus, TranslateStatus } from "./types";

export const REVIEW_STATUSES: readonly ReviewStatus[] = ["pending_review", "approved", "rejected"];

export function isReviewStatus(value: unknown): value is ReviewStatus {
  return value === "pending_review" || value === "approved" || value === "rejected";
}

export function emptyReviewMap(): Record<EntryLanguageCode, ReviewStatus> {
  return {
    english: "pending_review",
    russian: "pending_review",
    spanish: "pending_review",
    french: "pending_review",
    chinese: "pending_review",
  };
}

/** 旧单状态 → 每语种审核态（种子/历史数据迁移用）。 */
export function reviewFromLegacyStatus(status: TranslateStatus, translated: boolean): ReviewStatus {
  if (status === "approved") return "approved";
  if (status === "rejected") return "rejected";
  return translated ? "pending_review" : "pending_review";
}

/**
 * 写内容后的审核态迁移（INV-01）：
 * approved / rejected 再编辑 → pending_review；未审核（pending）保持不变。
 */
export function afterContentEdit(status: ReviewStatus): ReviewStatus {
  return status === "approved" || status === "rejected" ? "pending_review" : status;
}

/** 历史兼容视图：由每语种审核态与英文内容推导 translateStatus。 */
export function deriveLegacyStatus(
  recordBase: Pick<EntryRecord, "translations">,
  reviewByLanguage: Record<EntryLanguageCode, ReviewStatus>
): TranslateStatus {
  const english = reviewByLanguage.english;
  const hasEnglish = recordBase.translations.english.trim().length > 0;
  if (english === "approved") return "approved";
  if (english === "rejected") return "rejected";
  return hasEnglish ? "pending_review" : "untranslated";
}
