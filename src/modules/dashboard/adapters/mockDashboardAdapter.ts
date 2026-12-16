import { getGeneratedProductEntries } from "@/modules/entries/adapters/entryGenerator";
import type { EntryRecord } from "@/modules/entries/domain/types";
import type { DashboardPort } from "../domain/port";
import type {
  DashboardBranchOption,
  DashboardCompletenessScope,
  DashboardIssueRow,
  DashboardIssueRuleId,
  DashboardQualityQuery,
  DashboardQualitySnapshot,
  DashboardReviewStatusId,
} from "../domain/types";

const RULES: readonly {
  id: DashboardIssueRuleId;
  label: string;
  severity: "blocking" | "report_only";
}[] = [
  { id: "placeholder", label: "占位符不一致", severity: "blocking" },
  { id: "abnormal_char", label: "显示异常字符", severity: "blocking" },
  { id: "consecutive_space", label: "连续普通空格", severity: "blocking" },
  { id: "purity", label: "翻译纯度", severity: "report_only" },
  { id: "entity_disambiguation", label: "实体消歧", severity: "report_only" },
];
const STATUS: readonly { id: DashboardReviewStatusId; label: string }[] = [
  { id: "pending_review", label: "待审核" },
  { id: "approved", label: "审核通过" },
  { id: "rejected", label: "审核不通过" },
];
const MODULES = [
  "主控告警",
  "同步管道",
  "通用工具栏",
  "认证中心",
  "设备管理",
  "诊断插件",
  "用户权限",
] as const;
const MODULE_FILES = [
  "alarm_panel",
  "sync_pipeline",
  "common_toolbar",
  "authentication_center",
  "device_management",
  "diagnostics_plugin",
  "user_permissions",
] as const;
const PRODUCT_INFO: Record<string, { name: string; path: string; branch: string }> = {
  "prod-develop": {
    name: "develop",
    path: "思源宏瑞 / 通用平台部 / develop",
    branch: "develop",
  },
  "prod-mon-cn-1120": {
    name: "mon-cn-1.12.0",
    path: "思源宏瑞 / 通用平台部 / mon-cn-1.12.0",
    branch: "mon-cn-1.12.1",
  },
  "prod-mon-620": {
    name: "6.2.0",
    path: "思源宏瑞 / 监控系统部 / 6.2.0",
    branch: "release/6.2.0",
  },
  "prod-cloud": {
    name: "云平台",
    path: "思源宏瑞 / 通用平台部 / 云平台",
    branch: "main",
  },
};
const HISTORY = [
  {
    id: "git-latest",
    label: "最新提交 · a94f2c1（领先 DB 8 条待同步）",
    isLatest: true,
    commitRange: "a94f2c1",
  },
  {
    id: "sync-base",
    label: "同步基线 · e318b04（与 DB 同步基线一致）",
    isLatest: false,
    commitRange: "e318b04",
  },
  {
    id: "hist-v25",
    label: "历史提交 · 9b7c210（v2.5 发包里程碑）",
    isLatest: false,
    commitRange: "9b7c210",
  },
  {
    id: "hist-v24",
    label: "历史提交 · 4d12f08（v2.4 迭代快照）",
    isLatest: false,
    commitRange: "4d12f08",
  },
] as const;
const DB_HISTORY = [
  {
    id: "db-unpushed",
    label: "未推送提交 · DB 最新工作区",
    isLatest: true,
    commitRange: "db-workspace",
  },
  ...HISTORY.slice(1),
];
const BRANCH_SYNC: Readonly<Record<string, string>> = {
  "prod-develop": "download",
  "prod-mon-cn-1120": "synced",
  "prod-mon-620": "conflict",
  "prod-cloud": "synced",
};

function reviewStatusOf(entry: { translateStatus: string }): DashboardReviewStatusId {
  if (entry.translateStatus === "approved") return "approved";
  if (entry.translateStatus === "rejected") return "rejected";
  return "pending_review";
}

function reviewStatusLabel(statusId: DashboardReviewStatusId): string {
  return STATUS.find((item) => item.id === statusId)?.label ?? "待审核";
}

/**
 * 审核状态是词条级属性：DB 端每个词条都必须落在一个审核桶里，
 * 所以 reviewSummary 按全部词条统计（三桶合计恒等于总词条数）；
 * 问题表只列出需要处理的词条（待审核 / 审核不通过），审核通过的不算问题。
 */
function createReviewRows(
  productId: string,
  source: "git" | "db",
  version: string,
  entries: readonly EntryRecord[]
): DashboardIssueRow[] {
  const rows: DashboardIssueRow[] = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (!entry) continue;
    const statusId = reviewStatusOf(entry);
    const language = (["english", "russian", "spanish"] as const)[i % 3];
    const languageLabel =
      language === "english" ? "英文" : language === "russian" ? "俄文" : "西文";
    // 审核行可对应多个缺项语种：每 5 行多带一个语种，单元格显示「英文、俄文」，筛选任一语种都能命中。
    const secondLanguage = (["english", "russian", "spanish"] as const)[(i + 1) % 3];
    const missingLanguages =
      i % 5 === 0 ? ([language, secondLanguage] as const) : ([language] as const);
    const missingLabels = missingLanguages.map((item) =>
      item === "english" ? "英文" : item === "russian" ? "俄文" : "西文"
    );
    const locale = language === "english" ? "en_US" : language === "russian" ? "ru_RU" : "es_ES";
    const format = i % 4 === 0 ? "dic" : "ts";
    const moduleName = MODULES[i % MODULES.length] ?? MODULES[0];
    const moduleFile = MODULE_FILES[i % MODULE_FILES.length] ?? MODULE_FILES[0];
    const fileName = format === "ts" ? `${moduleFile}_${locale}.ts` : `${moduleFile}.dic`;
    rows.push({
      issueId: `${productId}-${source}-${version}-review-${i}`,
      entryId: entry.id,
      productId,
      format,
      completenessScope: i % 2 === 0 ? "internal_zh" : "third_party",
      moduleName,
      fileName,
      relativePath: format === "ts" ? `${locale}/ts/${fileName}` : `dic/tr/${fileName}`,
      sourceText: entry.entry,
      tag: entry.tag,
      comment: entry.comment,
      locations: [`${moduleName}.cpp:${40 + i}`, `${moduleName}.ui:${10 + i}`],
      language,
      languageLabel,
      missingLanguages,
      translation: entry.translations[language] ?? "",
      translations: entry.translations,
      attributes:
        format === "ts"
          ? `language=${locale}; version=2.1; message/@type=finished`
          : `format=dic; tag=${entry.tag}; required=true`,
      issueCategory: "review",
      dimension: "review",
      reviewStatusId: statusId,
      severity: "report_only",
      ruleLabel: reviewStatusLabel(statusId),
      reason: `${reviewStatusLabel(statusId)}：需要确认${missingLabels.map((label) => `${label}翻译`).join("、")}`,
      syncState: "synced",
    });
  }
  return rows;
}

function createIssues(
  productId: string,
  source: "git" | "db",
  version: string
): DashboardIssueRow[] {
  const entries = getGeneratedProductEntries(productId);
  const rows: DashboardIssueRow[] = [];
  const versionSeed = ["git-latest", "db-unpushed"].includes(version)
    ? 0
    : HISTORY.findIndex((item) => item.id === version);
  const count =
    version === "git-latest"
      ? 108
      : version === "db-unpushed"
        ? 100
        : 68 - Math.max(versionSeed, 1) * 11;
  for (let i = 0; i < count; i += 1) {
    const entry = entries[(i * 7 + Math.max(versionSeed, 0) * 13) % Math.max(entries.length, 1)];
    if (!entry) continue;
    // 完整性问题共 17 条（i % 6 === 0），全部落在「中文词条」范围，与卡片 1001-984=17 对齐。
    const dimension = i % 6 === 0 ? "completeness" : "credibility";
    const rule = RULES[i % RULES.length];
    // 完整性问题按语种均匀分布；可信度问题覆盖英文/俄文/西文/中文。
    const language =
      dimension === "completeness"
        ? (["english", "russian", "spanish"] as const)[Math.floor(i / 3) % 3]
        : i % 4 === 3
          ? "chinese"
          : (["english", "russian", "spanish"] as const)[i % 3];
    const isPending = source === "git" && version === "git-latest" && i < 8;
    const format = i % 4 === 0 ? "dic" : "ts";
    const moduleName = MODULES[i % MODULES.length] ?? MODULES[0];
    const moduleFile = MODULE_FILES[i % MODULE_FILES.length] ?? MODULE_FILES[0];
    const locale =
      language === "english"
        ? "en_US"
        : language === "russian"
          ? "ru_RU"
          : language === "spanish"
            ? "es_ES"
            : "zh_CN";
    const fileName = format === "ts" ? `${moduleFile}_${locale}.ts` : `${moduleFile}.dic`;
    const ruleId = dimension === "credibility" ? rule.id : undefined;
    rows.push({
      issueId: `${productId}-${source}-${version}-${i}`,
      entryId: isPending ? null : entry.id,
      productId,
      format,
      completenessScope: i % 2 === 0 ? "internal_zh" : "third_party",
      moduleName,
      fileName,
      relativePath: format === "ts" ? `${locale}/ts/${fileName}` : `dic/tr/${fileName}`,
      sourceText: entry.entry,
      tag: entry.tag,
      comment: entry.comment,
      locations: [`${moduleName}.cpp:${40 + i}`, `${moduleName}.ui:${10 + i}`],
      language,
      languageLabel:
        language === "english"
          ? "英文"
          : language === "russian"
            ? "俄文"
            : language === "spanish"
              ? "西文"
              : "中文",
      missingLanguages: dimension === "completeness" ? ([language] as const) : undefined,
      translation: dimension === "completeness" ? "" : (entry.translations[language] ?? ""),
      translations:
        dimension === "completeness"
          ? { ...entry.translations, [language]: "" }
          : entry.translations,
      attributes:
        format === "ts"
          ? `language=${language === "english" ? "en_US" : language === "russian" ? "ru_RU" : language === "spanish" ? "es_ES" : "zh_CN"}; version=2.1; message/@type=unfinished`
          : `format=dic; tag=${entry.tag}; required=true`,
      issueCategory: "eval",
      dimension,
      ...(ruleId ? { ruleId } : {}),
      severity: dimension === "credibility" ? rule.severity : "report_only",
      ruleLabel: dimension === "completeness" ? "缺项语言" : rule.label,
      reason: dimension === "completeness" ? "目标语种翻译缺失" : `${rule.label}，请核对词条与翻译`,
      syncState: isPending ? "pending_sync" : "synced",
    });
  }
  // 让多个已有问题词条再命中不同规则，验证跨行选择按 entryId 去重；只复制可信度行，避免与完整性问题词条交叉。
  const duplicateRows = rows
    .filter(
      (row) => row.dimension === "credibility" && row.entryId !== null && row.syncState === "synced"
    )
    .slice(0, 8);
  for (let i = 0; i < duplicateRows.length; i += 1) {
    const original = duplicateRows[i];
    if (!original) continue;
    const rule = RULES[(i + 1) % RULES.length];
    rows.push({
      issueId: `${productId}-${source}-${version}-duplicate-${i}`,
      entryId: original.entryId,
      productId,
      format: "ts",
      completenessScope: "internal_zh",
      moduleName: original.moduleName,
      fileName: original.fileName,
      relativePath: original.relativePath,
      sourceText: original.sourceText,
      tag: original.tag,
      comment: original.comment,
      locations: [`extra_${i}.cpp:${i + 1}`],
      language: "english",
      languageLabel: "英文",
      translation: original.translations.english ?? "",
      translations: original.translations,
      attributes: original.attributes,
      issueCategory: "eval",
      dimension: "credibility",
      ruleId: rule.id,
      severity: rule.severity,
      ruleLabel: rule.label,
      reason: `${rule.label}复核`,
      syncState: "synced",
    });
  }
  // 完整性问题词条与可信度问题词条互斥：没翻译 + 不可信 = 问题词条总数（无重叠、无遗漏）。
  const completenessKeys = new Set(
    rows.filter((row) => row.dimension === "completeness").map(entryKeyOfRow)
  );
  return rows.filter(
    (row) => row.dimension !== "credibility" || !completenessKeys.has(entryKeyOfRow(row))
  );
}

function entryKeyOfRow(row: DashboardIssueRow): string {
  return row.entryId ?? `${row.productId}::${row.fileName}::${row.sourceText}`;
}

export class MockDashboardAdapter implements DashboardPort {
  async getQualitySnapshot(query: DashboardQualityQuery): Promise<DashboardQualitySnapshot> {
    const info = PRODUCT_INFO[query.productId] ?? {
      name: query.productId,
      path: query.productId,
      branch: "main",
    };
    const rangeOptions = query.source === "git" ? HISTORY : DB_HISTORY;
    const requested = query.rangeId;
    const range = rangeOptions.find((item) => item.id === requested) ?? rangeOptions[0];
    if (!range) throw new Error("dashboard history options are empty");
    const product = {
      id: query.productId,
      name: info.name,
      path: info.path,
      entryCount: getGeneratedProductEntries(query.productId).length,
    };
    const branches: DashboardBranchOption[] = [
      {
        name: info.branch,
        isBoundBranch: true,
        syncState: BRANCH_SYNC[query.productId] ?? "synced",
        aheadCount: query.source === "git" && range.id === "git-latest" ? 8 : 0,
        behindCount: 0,
        lastCommitHash: range.commitRange,
        lastSyncedAt: "2026-12-14 08:28",
        ranges: rangeOptions,
      },
    ];
    const empty = query.productId === "prod-cloud" || product.entryCount === 0;
    const entries = empty ? [] : getGeneratedProductEntries(query.productId);
    const reviewRows =
      empty || query.source !== "db"
        ? []
        : createReviewRows(query.productId, query.source, range.id, entries);
    // 问题详情只包含「完整性 + 可信度」两类问题；审核状态独立成表，不计入问题词条。
    const all = empty ? [] : createIssues(query.productId, query.source, range.id);
    const credibilityRows = all.filter((row) => row.dimension === "credibility");
    const entryKeyOf = (row: DashboardIssueRow) =>
      row.entryId ?? `${row.productId}::${row.fileName}::${row.sourceText}`;
    const uniqueCredibilityEntries = new Set(credibilityRows.map(entryKeyOf));
    const uniqueBlockingEntries = new Set(
      credibilityRows.filter((row) => row.severity === "blocking").map(entryKeyOf)
    );
    const uniqueReportEntries = new Set(
      credibilityRows.filter((row) => row.severity === "report_only").map(entryKeyOf)
    );
    const buckets = RULES.map((rule) => ({
      ruleId: rule.id,
      label: rule.label,
      severity: rule.severity,
      count: new Set(credibilityRows.filter((row) => row.ruleId === rule.id).map(entryKeyOf)).size,
      description: rule.label,
    }));
    // 审核桶覆盖全部词条（含审核通过），合计恒等于总词条数。
    const reviewBuckets = STATUS.map((status) => ({
      statusId: status.id,
      label: status.label,
      count: entries.filter((entry) => reviewStatusOf(entry) === status.id).length,
      description: status.label,
    }));
    const makeCompleteness = (scope: DashboardCompletenessScope) => {
      const languages: ("english" | "russian" | "spanish" | "chinese")[] =
        scope === "internal_zh"
          ? ["english", "russian", "spanish"]
          : ["english", "russian", "spanish", "chinese"];
      const scopeIssues = all.filter(
        (row) => row.dimension === "completeness" && row.completenessScope === scope
      );
      const missingEntryIds = new Set(
        scopeIssues.flatMap((row) => (row.entryId ? [row.entryId] : []))
      );
      const totalEntries = product.entryCount;
      const missingEntries = missingEntryIds.size;
      return {
        scope,
        label: scope === "internal_zh" ? "中文词条" : "其他词条",
        subtitle: "",
        overallRate: totalEntries
          ? Number((((totalEntries - missingEntries) / totalEntries) * 100).toFixed(1))
          : 100,
        totalEntries,
        missingEntries,
        coveredModules: 7,
        totalModules: 7,
        translatedModules: [],
        untranslatedModules: [],
        languages: languages.map((language) => ({
          language,
          label:
            language === "english"
              ? "英文"
              : language === "russian"
                ? "俄文"
                : language === "spanish"
                  ? "西文"
                  : "中文",
          translatedCount:
            totalEntries -
            new Set(
              scopeIssues
                .filter((row) => row.language === language)
                .flatMap((row) => (row.entryId ? [row.entryId] : []))
            ).size,
          totalCount: totalEntries,
          completionRate: totalEntries
            ? Number(
                (
                  ((totalEntries -
                    new Set(
                      scopeIssues
                        .filter((row) => row.language === language)
                        .flatMap((row) => (row.entryId ? [row.entryId] : []))
                    ).size) /
                    totalEntries) *
                  100
                ).toFixed(1)
              )
            : 100,
        })),
      };
    };
    const completeness = {
      internal_zh: makeCompleteness("internal_zh"),
      third_party: makeCompleteness("third_party"),
    };
    // 卡片顶部「翻译 X / Y」用全产品去重口径：17 条缺翻译词条，与问题详情里 17 条完整性词条一致。
    const missingTranslationEntries = new Set(
      all
        .filter((row) => row.dimension === "completeness")
        .map((row) => row.entryId ?? `${row.fileName}::${row.sourceText}`)
    ).size;
    return {
      product,
      source: query.source,
      branches,
      branch: branches[0],
      range,
      isEmptyProduct: empty,
      jumpCapability: {
        canJumpToEntries: range.isLatest,
        ...(range.isLatest ? {} : { disabledReason: "历史版本仅支持导出" }),
      },
      completeness,
      missingTranslationEntries,
      credibility: {
        blockingTotal: uniqueBlockingEntries.size,
        reportOnlyTotal: uniqueReportEntries.size,
        flaggedTotal: uniqueCredibilityEntries.size,
        buckets,
      },
      ...(query.source === "db"
        ? { reviewSummary: { total: entries.length, buckets: reviewBuckets } }
        : {}),
      files: [],
      issues: all,
      reviewDetails: reviewRows,
      note: "",
    };
  }
}
