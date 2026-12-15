import type { EntryLanguageCode, EntryRecord, ProductTreeNode } from "@/modules/entries";
import { getGeneratedProductEntries } from "@/modules/entries/adapters/entryGenerator";
import {
  findFirstProductNode,
  findProductById,
  PRODUCT_TREE_SEED,
} from "@/modules/entries/adapters/productTreeSeed";
import type { DashboardPort } from "../domain/port";
import type {
  DashboardBranchOption,
  DashboardCompletenessBreakdown,
  DashboardCompletenessScope,
  DashboardCredibilityBucket,
  DashboardDataSource,
  DashboardFileIssueSummary,
  DashboardIssueRow,
  DashboardIssueRuleId,
  DashboardIssueSeverity,
  DashboardJumpCapability,
  DashboardLanguagePreview,
  DashboardQualityQuery,
  DashboardQualitySnapshot,
  DashboardReviewBucket,
  DashboardReviewStatusId,
} from "../domain/types";

interface RuleCatalogItem {
  ruleId: DashboardIssueRuleId;
  label: string;
  severity: DashboardIssueSeverity;
  description: string;
}

const EVAL_RULE_CATALOG: readonly RuleCatalogItem[] = [
  {
    ruleId: "placeholder",
    label: "占位符不一致",
    severity: "blocking",
    description: "译文遗漏或篡改了 %1、%2、{} 等动态参数变量",
  },
  {
    ruleId: "abnormal_char",
    label: "显示异常字符",
    severity: "blocking",
    description: "包含中间点 · (U+00B7) 或孤立 & 等异常符号",
  },
  {
    ruleId: "consecutive_space",
    label: "连续多余空格",
    severity: "blocking",
    description: "非空译文中出现两个及以上连续半角空格",
  },
  {
    ruleId: "purity",
    label: "译文纯度异常",
    severity: "report_only",
    description: "外语译文中混入未经豁免的异种文字字符",
  },
  {
    ruleId: "entity_disambiguation",
    label: "实体消歧差异",
    severity: "report_only",
    description: "同一 Source + tag + comment 词条在不同处译法不一致",
  },
  {
    ruleId: "missing_translation",
    label: "缺译盘点",
    severity: "report_only",
    description: "必译语种存在空译文（含全未翻与部分未翻）",
  },
];

interface ReviewCatalogItem {
  statusId: DashboardReviewStatusId;
  label: string;
  description: string;
}

const DB_REVIEW_CATALOG: readonly ReviewCatalogItem[] = [
  {
    statusId: "pending_review",
    label: "待人工审核",
    description: "译文已回填 DB，等待审核员按语种确认",
  },
  {
    statusId: "mt_unreviewed",
    label: "机翻未审",
    description: "由预翻译或机翻自动补全，尚未经过人工复核",
  },
  {
    statusId: "rejected",
    label: "审核已驳回",
    description: "审校打回返修，需在词条管理修订译文",
  },
  {
    statusId: "term_conflict",
    label: "术语冲突",
    description: "与术语库标准译法不一致，需在词条或术语库对齐",
  },
];

const PRODUCT_BRANCH_PROFILES: Record<string, readonly DashboardBranchOption[]> = {
  "prod-develop": [
    {
      name: "develop",
      isBoundBranch: true,
      syncState: "download",
      aheadCount: 1,
      behindCount: 2,
      lastCommitHash: "a81d42c",
      lastSyncedAt: "2026-12-14 08:28",
      ranges: [
        { id: "latest", label: "最新扫描 (HEAD)", isLatest: true, commitRange: "a81d42c" },
        {
          id: "v2.5..HEAD",
          label: "历史断面：v2.5 → HEAD",
          isLatest: false,
          commitRange: "v2.5..a81d42c",
        },
      ],
    },
    {
      name: "release/1.13",
      isBoundBranch: false,
      syncState: "synced",
      aheadCount: 0,
      behindCount: 0,
      lastCommitHash: "d41e8a0",
      lastSyncedAt: "2026-12-14 07:50",
      ranges: [{ id: "latest", label: "最新扫描 (HEAD)", isLatest: true, commitRange: "d41e8a0" }],
    },
  ],
  "prod-mon-cn-1120": [
    {
      name: "mon-cn-1.12.1",
      isBoundBranch: true,
      syncState: "synced",
      aheadCount: 0,
      behindCount: 0,
      lastCommitHash: "f5b90e1",
      lastSyncedAt: "2026-12-14 09:15",
      ranges: [
        { id: "latest", label: "最新扫描 (HEAD)", isLatest: true, commitRange: "f5b90e1" },
        {
          id: "v1.11..HEAD",
          label: "历史断面：v1.11 → HEAD",
          isLatest: false,
          commitRange: "v1.11..f5b90e1",
        },
      ],
    },
  ],
  "prod-mon-620": [
    {
      name: "release/6.2.0",
      isBoundBranch: true,
      syncState: "conflict",
      aheadCount: 2,
      behindCount: 3,
      lastCommitHash: "9c3e112",
      lastSyncedAt: "2026-12-13 16:40",
      ranges: [
        { id: "latest", label: "最新扫描 (HEAD)", isLatest: true, commitRange: "9c3e112" },
        {
          id: "v6.1..HEAD",
          label: "历史断面：v6.1 → HEAD",
          isLatest: false,
          commitRange: "v6.1..9c3e112",
        },
      ],
    },
  ],
};

interface IssueTemplateSpec {
  entryIndex: number;
  format: "ts" | "dic";
  completenessScope: DashboardCompletenessScope;
  moduleName: string;
  fileName: string;
  relativePath: string;
  locations: readonly string[];
  language: EntryLanguageCode;
  languageLabel: string;
  translationOverride?: string;
  issueCategory: "eval" | "review";
  ruleId?: DashboardIssueRuleId;
  reviewStatusId?: DashboardReviewStatusId;
  severity: DashboardIssueSeverity;
  ruleLabel: string;
  reason: string;
  pendingSync?: boolean;
  sourceOverride?: string;
  tagOverride?: string;
  commentOverride?: string;
  /** 仅出现在 DB 视角、Git 历史断面或特定分支的控制标记 */
  visibility: "always" | "git_latest_only" | "db_only" | "history_subset" | "alt_branch_only";
}

const BASE_ISSUE_SPECS: readonly IssueTemplateSpec[] = [
  {
    entryIndex: 0,
    format: "ts",
    completenessScope: "internal_zh",
    moduleName: "主控告警",
    fileName: "alarm_panel",
    relativePath: "en_US/ts/alarm_panel_en_US.ts",
    locations: ["alarm_panel.ui:49", "alarm_panel.cpp:112"],
    language: "english",
    languageLabel: "英文 (en_US)",
    translationOverride: "Device disconnected (%1). Please check.",
    issueCategory: "eval",
    ruleId: "placeholder",
    severity: "blocking",
    ruleLabel: "占位符不一致",
    reason: "原文含变量 %1 与 %2，英文译文遗漏 %2",
    visibility: "history_subset",
  },
  {
    entryIndex: 1,
    format: "ts",
    completenessScope: "internal_zh",
    moduleName: "同步管道",
    fileName: "sync_pipeline",
    relativePath: "en_US/ts/sync_pipeline_en_US.ts",
    locations: ["sync_pipeline.cpp:84"],
    language: "english",
    languageLabel: "英文 (en_US)",
    translationOverride: "Entry baseline·conflict detected & merge.",
    issueCategory: "eval",
    ruleId: "abnormal_char",
    severity: "blocking",
    ruleLabel: "显示异常字符",
    reason: "含中间点 · (U+00B7) 与孤立字符 &（非合法 &&）",
    visibility: "history_subset",
  },
  {
    entryIndex: 4,
    format: "ts",
    completenessScope: "internal_zh",
    moduleName: "通用工具栏",
    fileName: "common_toolbar",
    relativePath: "en_US/ts/common_toolbar_en_US.ts",
    locations: ["common_toolbar.ui:27"],
    language: "english",
    languageLabel: "英文 (en_US)",
    translationOverride: "Confirm  and save changes",
    issueCategory: "eval",
    ruleId: "consecutive_space",
    severity: "blocking",
    ruleLabel: "连续多余空格",
    reason: "译文中存在连续 2 个半角空格 (U+0020)",
    visibility: "always",
  },
  {
    entryIndex: 5,
    format: "ts",
    completenessScope: "internal_zh",
    moduleName: "主控告警",
    fileName: "alarm_panel",
    relativePath: "en_US/ts/alarm_panel_en_US.ts",
    locations: ["alarm_panel.ui:103"],
    language: "english",
    languageLabel: "英文 (en_US)",
    translationOverride: "Device disconnected确认",
    issueCategory: "eval",
    ruleId: "purity",
    severity: "report_only",
    ruleLabel: "译文纯度异常",
    reason: "英文译文混入未豁免中文字符“确认”",
    visibility: "always",
  },
  {
    entryIndex: 9,
    format: "ts",
    completenessScope: "internal_zh",
    moduleName: "通用工具栏",
    fileName: "common_toolbar",
    relativePath: "en_US/ts/common_toolbar_en_US.ts",
    locations: ["common_toolbar.ui:64", "legacy_dialog.ui:18"],
    language: "english",
    languageLabel: "英文 (en_US)",
    translationOverride: "OK / Confirm and save",
    issueCategory: "eval",
    ruleId: "entity_disambiguation",
    severity: "report_only",
    ruleLabel: "实体消歧差异",
    reason: "同 Source + tag + comment 在不同 UI 文件出现 Confirm 与 OK 两种译法",
    visibility: "always",
  },
  {
    entryIndex: 6,
    format: "dic",
    completenessScope: "third_party",
    moduleName: "诊断插件(.dic)",
    fileName: "tr/diag_plugin",
    relativePath: "dic/tr/diag_plugin.dic",
    locations: ["diag/portCheck/timeout"],
    language: "russian",
    languageLabel: "俄文 (ru_RU)",
    translationOverride: "",
    issueCategory: "eval",
    ruleId: "missing_translation",
    severity: "report_only",
    ruleLabel: "缺译盘点",
    reason: "第三方诊断插件词条俄文译文为空（未在文件白名单内）",
    visibility: "history_subset",
  },
  {
    entryIndex: 10,
    format: "ts",
    completenessScope: "third_party",
    moduleName: "第三方 Qt 组件",
    fileName: "qt_base_ui",
    relativePath: "zh_CN/ts/qt_base_ui_zh_CN.ts",
    locations: ["qfiledialog.cpp:312"],
    language: "chinese",
    languageLabel: "中文 (zh_CN)",
    translationOverride: "",
    issueCategory: "eval",
    ruleId: "missing_translation",
    severity: "report_only",
    ruleLabel: "缺译盘点",
    reason: "Qt 英文原词条需译中文，当前 zh_CN 译文缺失",
    visibility: "always",
  },
  {
    entryIndex: 12,
    format: "dic",
    completenessScope: "third_party",
    moduleName: "诊断插件(.dic)",
    fileName: "tr/diag_plugin",
    relativePath: "dic/tr/diag_plugin.dic",
    locations: ["diag/link/retryCount"],
    language: "spanish",
    languageLabel: "西文 (es_ES)",
    translationOverride: "Reintentar (%1)",
    issueCategory: "eval",
    ruleId: "placeholder",
    severity: "blocking",
    ruleLabel: "占位符不一致",
    reason: "DIC 词条原文含 {} 占位符，西文误写为 %1",
    visibility: "alt_branch_only",
  },
  {
    entryIndex: -1,
    format: "ts",
    completenessScope: "internal_zh",
    moduleName: "主控告警",
    fileName: "alarm_panel",
    relativePath: "en_US/ts/alarm_panel_en_US.ts",
    locations: ["alarm_panel_new.cpp:19"],
    language: "english",
    languageLabel: "英文 (en_US)",
    translationOverride: "Busbar·sync pending",
    issueCategory: "eval",
    ruleId: "abnormal_char",
    severity: "blocking",
    ruleLabel: "显示异常字符",
    reason: "开发刚推入 Git 分支但尚未同步到 DB，译文含异常中间点 ·",
    pendingSync: true,
    sourceOverride: "母线新告警待同步提示",
    tagOverride: "alarm",
    commentOverride: "Git 新增词条（尚未拉入 DB）",
    visibility: "git_latest_only",
  },
  {
    entryIndex: -2,
    format: "dic",
    completenessScope: "third_party",
    moduleName: "诊断插件(.dic)",
    fileName: "tr/diag_plugin",
    relativePath: "dic/tr/diag_plugin.dic",
    locations: ["diag/packet/checksum"],
    language: "russian",
    languageLabel: "俄文 (ru_RU)",
    translationOverride: "",
    issueCategory: "eval",
    ruleId: "missing_translation",
    severity: "report_only",
    ruleLabel: "缺译盘点",
    reason: "开发在 Git 新增的 DIC 词条尚未同步进 DB，俄文译文待补充",
    pendingSync: true,
    sourceOverride: "报文校验和失败",
    tagOverride: "diag/packet/checksum",
    commentOverride: "Git 新增字典项（待同步）",
    visibility: "git_latest_only",
  },
  {
    entryIndex: 2,
    format: "ts",
    completenessScope: "internal_zh",
    moduleName: "鉴权守卫",
    fileName: "auth_guard",
    relativePath: "es_ES/ts/auth_guard_es_ES.ts",
    locations: ["auth_guard.cpp:66"],
    language: "spanish",
    languageLabel: "西文 (es_ES)",
    issueCategory: "review",
    reviewStatusId: "pending_review",
    severity: "report_only",
    ruleLabel: "待人工审核",
    reason: "译文已回填 DB，等待西语审核员确认",
    visibility: "db_only",
  },
  {
    entryIndex: 3,
    format: "ts",
    completenessScope: "internal_zh",
    moduleName: "遥测视图",
    fileName: "scada_view",
    relativePath: "ru_RU/ts/scada_view_ru_RU.ts",
    locations: ["scada_view.ui:145"],
    language: "russian",
    languageLabel: "俄文 (ru_RU)",
    issueCategory: "review",
    reviewStatusId: "mt_unreviewed",
    severity: "report_only",
    ruleLabel: "机翻未审",
    reason: "来源于批量机翻补全，尚未通过人工复核",
    visibility: "db_only",
  },
  {
    entryIndex: 4,
    format: "ts",
    completenessScope: "internal_zh",
    moduleName: "通用工具栏",
    fileName: "common_toolbar",
    relativePath: "fr_FR/ts/common_toolbar_fr_FR.ts",
    locations: ["common_toolbar.ui:88"],
    language: "french",
    languageLabel: "法文 (fr_FR)",
    issueCategory: "review",
    reviewStatusId: "rejected",
    severity: "report_only",
    ruleLabel: "审核已驳回",
    reason: "审核员驳回：译文语气与按钮长度规范不符",
    visibility: "db_only",
  },
  {
    entryIndex: 7,
    format: "ts",
    completenessScope: "internal_zh",
    moduleName: "鉴权守卫",
    fileName: "auth_guard",
    relativePath: "en_US/ts/auth_guard_en_US.ts",
    locations: ["auth_guard.cpp:95"],
    language: "english",
    languageLabel: "英文 (en_US)",
    issueCategory: "review",
    reviewStatusId: "term_conflict",
    severity: "report_only",
    ruleLabel: "术语冲突",
    reason: "译文使用 Sign in，与公共术语库推荐译法 Log in 冲突",
    visibility: "db_only",
  },
];

function shouldIncludeSpec(
  spec: IssueTemplateSpec,
  source: DashboardDataSource,
  branch: DashboardBranchOption | undefined,
  isLatest: boolean
): boolean {
  if (source === "db") {
    return spec.visibility !== "git_latest_only" && spec.visibility !== "alt_branch_only";
  }
  if (!branch?.isBoundBranch) {
    return (
      spec.visibility === "always" ||
      spec.visibility === "alt_branch_only" ||
      spec.visibility === "history_subset"
    );
  }
  if (!isLatest) {
    return spec.visibility === "history_subset" || spec.visibility === "always";
  }
  return spec.visibility !== "db_only" && spec.visibility !== "alt_branch_only";
}

function buildIssueRows(
  productId: string,
  entries: readonly EntryRecord[],
  source: DashboardDataSource,
  branch: DashboardBranchOption | undefined,
  isLatest: boolean
): DashboardIssueRow[] {
  const productBias = productId === "prod-mon-620" ? 1 : 0;
  const rows: DashboardIssueRow[] = [];

  for (let i = 0; i < BASE_ISSUE_SPECS.length; i += 1) {
    const spec = BASE_ISSUE_SPECS[i];
    if (!shouldIncludeSpec(spec, source, branch, isLatest)) {
      continue;
    }
    if (productId === "prod-mon-cn-1120" && spec.ruleId === "consecutive_space") {
      continue;
    }

    const isPendingSync = Boolean(spec.pendingSync && source === "git");
    const entry =
      !isPendingSync && spec.entryIndex >= 0
        ? entries[(spec.entryIndex + productBias) % entries.length]
        : undefined;

    const translation =
      spec.translationOverride !== undefined
        ? spec.translationOverride
        : (entry?.translations[spec.language] ?? "");

    rows.push({
      issueId: `${productId}-${source}-${branch?.name ?? "db"}-${isLatest ? "latest" : "hist"}-${i}`,
      entryId: entry?.id ?? null,
      productId,
      format: spec.format,
      completenessScope: spec.completenessScope,
      moduleName: spec.moduleName,
      fileName: spec.fileName,
      relativePath: spec.relativePath,
      sourceText: spec.sourceOverride ?? entry?.entry ?? "",
      tag: spec.tagOverride ?? entry?.tag ?? "",
      comment: spec.commentOverride ?? entry?.comment ?? "",
      locations: spec.locations,
      language: spec.language,
      languageLabel: spec.languageLabel,
      translation,
      issueCategory: spec.issueCategory,
      ruleId: spec.ruleId,
      reviewStatusId: spec.reviewStatusId,
      severity: spec.severity,
      ruleLabel: spec.ruleLabel,
      reason: spec.reason,
      syncState: isPendingSync ? "pending_sync" : "synced",
    });
  }

  return rows;
}

function summarizeFiles(issues: readonly DashboardIssueRow[]): DashboardFileIssueSummary[] {
  const map = new Map<string, DashboardFileIssueSummary>();
  for (const row of issues) {
    const existing = map.get(row.relativePath);
    const isBlocking = row.severity === "blocking" ? 1 : 0;
    const isReportOnly = row.issueCategory === "eval" && row.severity === "report_only" ? 1 : 0;
    const isReview = row.issueCategory === "review" ? 1 : 0;
    const isPendingSync = row.syncState === "pending_sync" ? 1 : 0;

    if (existing) {
      map.set(row.relativePath, {
        ...existing,
        totalIssues: existing.totalIssues + 1,
        blockingCount: existing.blockingCount + isBlocking,
        reportOnlyCount: existing.reportOnlyCount + isReportOnly,
        reviewIssueCount: existing.reviewIssueCount + isReview,
        pendingSyncCount: existing.pendingSyncCount + isPendingSync,
      });
    } else {
      map.set(row.relativePath, {
        fileId: row.relativePath,
        format: row.format,
        fileName: row.fileName,
        relativePath: row.relativePath,
        completenessScope: row.completenessScope,
        moduleName: row.moduleName,
        totalIssues: 1,
        blockingCount: isBlocking,
        reportOnlyCount: isReportOnly,
        reviewIssueCount: isReview,
        pendingSyncCount: isPendingSync,
      });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => b.blockingCount - a.blockingCount || b.totalIssues - a.totalIssues
  );
}

function buildCompleteness(
  productId: string,
  source: DashboardDataSource,
  branch: DashboardBranchOption | undefined,
  isLatest: boolean
): Record<DashboardCompletenessScope, DashboardCompletenessBreakdown> {
  const rateShift =
    productId === "prod-mon-cn-1120"
      ? 2
      : productId === "prod-mon-620"
        ? -3
        : source === "db"
          ? 1
          : branch && !branch.isBoundBranch
            ? -2
            : isLatest
              ? 0
              : -4;

  const clamp = (n: number) => Math.max(0, Math.min(100, n));

  const internalEnRate = clamp(99 + rateShift);
  const internalEsRate = clamp(96 + rateShift);
  const internalRuRate = clamp(90 + rateShift);
  const internalOverall = Number(
    ((internalEnRate + internalEsRate + internalRuRate) / 3).toFixed(1)
  );
  const internalTotal = 780;
  const internalMissing = Math.round(((100 - internalOverall) / 100) * internalTotal);

  const internalLanguages: DashboardLanguagePreview[] = [
    {
      language: "en_US",
      label: "英文 (en_US)",
      translatedCount: Math.round((internalTotal * internalEnRate) / 100),
      totalCount: internalTotal,
      completionRate: internalEnRate,
    },
    {
      language: "es_ES",
      label: "西文 (es_ES)",
      translatedCount: Math.round((internalTotal * internalEsRate) / 100),
      totalCount: internalTotal,
      completionRate: internalEsRate,
    },
    {
      language: "ru_RU",
      label: "俄文 (ru_RU)",
      translatedCount: Math.round((internalTotal * internalRuRate) / 100),
      totalCount: internalTotal,
      completionRate: internalRuRate,
    },
  ];

  const thirdEnRate = clamp(97 + rateShift);
  const thirdZhRate = clamp(88 + rateShift);
  const thirdRuRate = clamp(82 + rateShift);
  const thirdOverall = Number(((thirdEnRate + thirdZhRate + thirdRuRate) / 3).toFixed(1));
  const thirdTotal = 221;
  const thirdMissing = Math.round(((100 - thirdOverall) / 100) * thirdTotal);

  const thirdLanguages: DashboardLanguagePreview[] = [
    {
      language: "en_US",
      label: "英文 (en_US)",
      translatedCount: Math.round((thirdTotal * thirdEnRate) / 100),
      totalCount: thirdTotal,
      completionRate: thirdEnRate,
    },
    {
      language: "zh_CN",
      label: "中文 (zh_CN)",
      translatedCount: Math.round((thirdTotal * thirdZhRate) / 100),
      totalCount: thirdTotal,
      completionRate: thirdZhRate,
    },
    {
      language: "ru_RU",
      label: "俄文 (ru_RU)",
      translatedCount: Math.round((thirdTotal * thirdRuRate) / 100),
      totalCount: thirdTotal,
      completionRate: thirdRuRate,
    },
  ];

  return {
    internal_zh: {
      scope: "internal_zh",
      label: "中文词条（内部实现 · 过滤中文）",
      subtitle: "统计自研模块界面文案与内部词典，自动过滤 zh_CN 源语种",
      overallRate: internalOverall,
      totalEntries: internalTotal,
      missingEntries: internalMissing,
      coveredModules: 14,
      totalModules: 16,
      languages: internalLanguages,
      translatedModules: ["主控台", "同步管道", "鉴权守卫", "遥测视图", "通用工具栏"],
      untranslatedModules: ["主控告警", "同步管道"],
    },
    third_party: {
      scope: "third_party",
      label: "其他词条（第三方库 · Qt英文译中文）",
      subtitle: "统计第三方库与 Qt 英文源词条在中文及交付语种中的补齐度",
      overallRate: thirdOverall,
      totalEntries: thirdTotal,
      missingEntries: thirdMissing,
      coveredModules: 2,
      totalModules: 4,
      languages: thirdLanguages,
      translatedModules: ["标准协议库", "基础图形组件"],
      untranslatedModules: ["诊断插件(.dic)", "第三方 Qt 组件"],
    },
  };
}

function buildEmptyCompleteness(): Record<
  DashboardCompletenessScope,
  DashboardCompletenessBreakdown
> {
  return {
    internal_zh: {
      scope: "internal_zh",
      label: "中文词条（内部实现 · 过滤中文）",
      subtitle: "当前产品暂无内部词条数据",
      overallRate: 0,
      totalEntries: 0,
      missingEntries: 0,
      coveredModules: 0,
      totalModules: 0,
      languages: [],
      translatedModules: [],
      untranslatedModules: [],
    },
    third_party: {
      scope: "third_party",
      label: "其他词条（第三方库 · Qt英文译中文）",
      subtitle: "当前产品暂无第三方库词条数据",
      overallRate: 0,
      totalEntries: 0,
      missingEntries: 0,
      coveredModules: 0,
      totalModules: 0,
      languages: [],
      translatedModules: [],
      untranslatedModules: [],
    },
  };
}

function buildJumpCapability(
  source: DashboardDataSource,
  isEmptyProduct: boolean,
  branch: DashboardBranchOption | undefined,
  isLatest: boolean
): DashboardJumpCapability {
  if (isEmptyProduct) {
    return {
      canJumpToEntries: false,
      disabledReason: "当前产品暂无词条，请先在同步管理绑定仓库或词条管理初始化词条。",
    };
  }
  if (source === "db") {
    return { canJumpToEntries: true };
  }
  if (!branch?.isBoundBranch) {
    return {
      canJumpToEntries: false,
      disabledReason:
        "当前查看的是非产品绑定分支，与 DB 工作区非同一分支；请导出问题清单或前往同步管理核对分支绑定。",
    };
  }
  if (!isLatest) {
    return {
      canJumpToEntries: false,
      disabledReason:
        "当前查看的是 Git 历史断面，词条管理仅编辑 DB 最新工作区；请导出问题清单或切回最新扫描 (HEAD)。",
    };
  }
  return { canJumpToEntries: true };
}

function buildCredibilitySummary(issues: readonly DashboardIssueRow[]) {
  const evalIssues = issues.filter((item) => item.issueCategory === "eval");
  const buckets: DashboardCredibilityBucket[] = EVAL_RULE_CATALOG.map((catalog) => ({
    ruleId: catalog.ruleId,
    label: catalog.label,
    severity: catalog.severity,
    description: catalog.description,
    count: evalIssues.filter((item) => item.ruleId === catalog.ruleId).length,
  }));
  const blockingTotal = buckets
    .filter((b) => b.severity === "blocking")
    .reduce((sum, b) => sum + b.count, 0);
  const reportOnlyTotal = buckets
    .filter((b) => b.severity === "report_only")
    .reduce((sum, b) => sum + b.count, 0);

  return {
    blockingTotal,
    reportOnlyTotal,
    buckets,
  };
}

function buildReviewSummary(issues: readonly DashboardIssueRow[]) {
  const reviewIssues = issues.filter((item) => item.issueCategory === "review");
  const buckets: DashboardReviewBucket[] = DB_REVIEW_CATALOG.map((catalog) => ({
    statusId: catalog.statusId,
    label: catalog.label,
    description: catalog.description,
    count: reviewIssues.filter((item) => item.reviewStatusId === catalog.statusId).length,
  }));
  return {
    total: reviewIssues.length,
    buckets,
  };
}

export class MockDashboardAdapter implements DashboardPort {
  async getProductTree(): Promise<ProductTreeNode[]> {
    return structuredClone([...PRODUCT_TREE_SEED]);
  }

  async getQualitySnapshot(query: DashboardQualityQuery): Promise<DashboardQualitySnapshot> {
    const productNode =
      findProductById(PRODUCT_TREE_SEED, query.productId) ??
      findFirstProductNode(PRODUCT_TREE_SEED);
    if (!productNode) {
      throw new Error("Product tree seed has no product nodes");
    }

    const entries = getGeneratedProductEntries(productNode.id);
    const isEmptyProduct = entries.length === 0 || productNode.entryCount === 0;
    const branches = PRODUCT_BRANCH_PROFILES[productNode.id] ?? [];
    const branch = branches.find((item) => item.name === query.branch) ?? branches[0];
    const range = branch?.ranges.find((item) => item.id === query.rangeId) ?? branch?.ranges[0];
    const isLatest = range ? range.isLatest : true;

    const jumpCapability = buildJumpCapability(query.source, isEmptyProduct, branch, isLatest);

    if (isEmptyProduct) {
      const emptyIssues: DashboardIssueRow[] = [];
      return {
        product: {
          id: productNode.id,
          name: productNode.name,
          path: productNode.path,
          entryCount: productNode.entryCount,
        },
        source: query.source,
        branches,
        branch,
        range,
        isEmptyProduct: true,
        jumpCapability,
        completeness: buildEmptyCompleteness(),
        credibility: buildCredibilitySummary(emptyIssues),
        reviewSummary: query.source === "db" ? buildReviewSummary(emptyIssues) : undefined,
        files: [],
        issues: emptyIssues,
        note: "该产品尚未同步或创建词条，暂无翻译质量扫描报告。",
      };
    }

    const issues = buildIssueRows(productNode.id, entries, query.source, branch, isLatest);
    const files = summarizeFiles(issues);
    const credibility = buildCredibilitySummary(issues);
    const reviewSummary = query.source === "db" ? buildReviewSummary(issues) : undefined;

    const note =
      query.source === "git"
        ? `当前查看 Git 发包基准（分支 ${branch?.name ?? "-"} · ${range?.label ?? "最新扫描"}），Git 仓库不存放审核状态。`
        : "当前查看 DB 日常治理工作区，包含 Eval #1 格式质量体检与 DB 审核状态检查。";

    return {
      product: {
        id: productNode.id,
        name: productNode.name,
        path: productNode.path,
        entryCount: productNode.entryCount,
      },
      source: query.source,
      branches,
      branch,
      range,
      isEmptyProduct: false,
      jumpCapability,
      completeness: buildCompleteness(productNode.id, query.source, branch, isLatest),
      credibility,
      reviewSummary,
      files,
      issues,
      note,
    };
  }
}
