import type { EntryReviewLanguage } from "./entryReview";

// ==========================================
// 1. 词条管理（Issue #26）
// ==========================================
export type GitSyncStatus = "synced" | "modified" | "conflict" | "unbound";

export type ProductTreeNodeType = "company" | "directory" | "product" | "module";

export interface ProductTreeNode {
  id: string;
  name: string;
  type: ProductTreeNodeType;
  isGitBound?: boolean; // 仅 product 有效
  gitStatus?: GitSyncStatus; // product 显示 Git 状态，module 显示模块状态
  conflictCount?: number;
  children?: ProductTreeNode[];
}

export interface TranslationEntry {
  id: string;
  key: string;
  moduleId: string;
  fileName: string;
  /** 各语种译文，如 { en: 'Save', zh: '保存', es: 'Guardar' } */
  translations: Record<string, string>;
  /** 标记哪些语种在本地发生了修改，用于单元格高亮 */
  modifiedLangs: string[];
  isModified: boolean; // 用于“是否修改”筛选
  hasConflict: boolean;
}

export type ConflictResolution = "git" | "db" | "unresolved";
export type ConflictChangeType = "added" | "modified" | "deleted";

export interface ConflictEntryItem {
  entryId: string;
  key: string;
  /** 词条原文（用于单表冲突视图展示「词条」列）。 */
  entry?: string;
  tag?: string;
  comment?: string;
  /** 词条来源（模块名，如 alarm_panel.ts）。 */
  entrySource?: string;
  lang: string;
  gitValue: string;
  dbValue: string;
  resolution: ConflictResolution;
  /** 历史版本比对复用同一表格时携带的差异类型。 */
  changeType?: ConflictChangeType;
  /** 历史版本比对中该行对应的冲突记录（未解决冲突显示「冲突」）。 */
  isConflict?: boolean;
}

/** 按文件分组的冲突结构，支持文件级（文件名右侧）与行级二元决策 */
export interface ConflictFileGroup {
  fileId: string;
  fileName: string;
  moduleName: string;
  unresolvedCount: number;
  items: ConflictEntryItem[];
}

// ==========================================
// 2. 首页仪表盘（Issue #27）
// ==========================================
export interface CommitOption {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  committedAt: string; // ISO 时间戳
}

export interface DashboardMetrics {
  totalEntries: number;
  translatedCount: number;
  untranslatedCount: number;
  completionRate: number; // 0 - 100
  byLanguage: Array<{
    lang: string;
    translated: number;
    total: number;
  }>;
}

export interface DashboardCompareData {
  selectedCommit: CommitOption;
  gitSnapshot: DashboardMetrics; // 上方：所选历史 Commit 快照
  dbRealtime: DashboardMetrics; // 下方：当前实时 DB 状态（独立数据源）
  diff: {
    entryDelta: number; // 所选 Commit vs 当前 DB 的词条数差异
    translatedDelta: number; // 所选 Commit vs 当前 DB 的已翻译数差异
  };
}

// ==========================================
// 3. 公共词条库（Issue #29）
// ==========================================
export interface PublicGlossaryItem {
  id: string;
  key: string;
  translations: Record<string, string>;
  sourceProduct?: string;
  updatedAt: string;
}

export interface ClusterAnalysisResult {
  taskId: string;
  productIds: string[];
  totalScannedEntries: number;
  clusterCount: number;
  candidateCount: number;
  exportFileUrl: string; // Mock 阶段可指向本地示例 Excel 或 Blob
}

export interface ExcelImportPreview {
  totalRows: number;
  validCount: number;
  invalidCount: number;
  items: Array<{
    rowNumber: number;
    key: string;
    translations: Record<string, string>;
    isValid: boolean;
    errorMessage?: string;
  }>;
}

// ==========================================
// 4. 语种码映射（短码 <-> EntryReviewLanguage）
// ==========================================
export type ShortLanguageCode = "en" | "ru" | "es" | "fr" | "zh";

export const ENTRY_TO_SHORT_LANG: Record<EntryReviewLanguage, ShortLanguageCode> = {
  english: "en",
  russian: "ru",
  spanish: "es",
  french: "fr",
  chinese: "zh",
};

export const SHORT_TO_ENTRY_LANG: Record<ShortLanguageCode, EntryReviewLanguage> = {
  en: "english",
  ru: "russian",
  es: "spanish",
  fr: "french",
  zh: "chinese",
};

export const SHORT_LANG_LABELS: Record<ShortLanguageCode, string> = {
  en: "英文",
  ru: "俄文",
  es: "西文",
  fr: "法文",
  zh: "中文",
};
