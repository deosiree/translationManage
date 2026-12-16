export type EntryReviewLanguage = "english" | "russian" | "spanish" | "french" | "chinese";

export interface EntryReviewCandidate {
  productId: string;
  entryId: string;
  term: string;
  language: EntryReviewLanguage;
  translation: string;
  comment: string;
  source: string;
  updater: string;
  updatedAt: string;
}

export interface EntryReviewApprovalResult {
  approvedCount: number;
  conflicts: Array<{
    productId: string;
    entryId: string;
    conflictId: string;
  }>;
}
