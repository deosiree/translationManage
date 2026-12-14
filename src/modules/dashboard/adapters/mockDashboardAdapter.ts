import { syncBindingsMockStore } from "@/modules/sync/adapters/mockSyncAdapter";
import type { DashboardPort } from "../domain/port";
import type {
  DashboardBranchOption,
  DashboardDataSource,
  DashboardFilterQuery,
  DashboardLanguagePreview,
  DashboardPreviewSnapshot,
  DashboardProjectOption,
} from "../domain/types";

const BASE_LANGUAGE_RATES: readonly { language: string; rate: number }[] = [
  { language: "zh-CN", rate: 100 },
  { language: "en-US", rate: 96 },
  { language: "ja-JP", rate: 89 },
  { language: "de-DE", rate: 84 },
];

const PROJECT_TOTAL_ENTRIES: Record<string, number> = {
  "prod-develop": 420,
  "prod-mon-cn": 360,
  "prod-edge": 280,
  "common-lib": 190,
};

function buildProjectOptions(): DashboardProjectOption[] {
  const bindings = syncBindingsMockStore.get();
  const projectMap = new Map<
    string,
    { id: string; name: string; path: string; branches: DashboardBranchOption[] }
  >();

  for (const item of bindings) {
    const branchInfo: DashboardBranchOption = {
      name: item.branch,
      syncState: item.state,
      aheadCount: item.aheadCount,
      behindCount: item.behindCount,
      lastCommitHash: item.lastCommitHash,
      lastSyncedAt: item.lastSyncedAt,
    };

    const existing = projectMap.get(item.productId);
    if (existing) {
      existing.branches.push(branchInfo);
    } else {
      projectMap.set(item.productId, {
        id: item.productId,
        name: item.productName,
        path: item.productPath,
        branches: [branchInfo],
      });
    }
  }

  // Add an extra demo branch to prod-develop so single-project branch switching can be previewed
  const developProj = projectMap.get("prod-develop");
  if (developProj && !developProj.branches.some((b) => b.name === "release/1.13")) {
    developProj.branches.push({
      name: "release/1.13",
      syncState: "synced",
      aheadCount: 0,
      behindCount: 0,
      lastCommitHash: "d41e8a0",
      lastSyncedAt: "2026-12-14 07:50",
    });
  }

  return Array.from(projectMap.values());
}

function buildLanguageRows(
  totalEntries: number,
  source: DashboardDataSource,
  branch: DashboardBranchOption
): DashboardLanguagePreview[] {
  const offset =
    branch.syncState === "synced"
      ? 0
      : source === "db"
        ? Math.min(4, branch.aheadCount)
        : -Math.min(5, branch.behindCount || 2);

  return BASE_LANGUAGE_RATES.map((item) => {
    const rate = item.language === "zh-CN" ? 100 : Math.max(0, Math.min(100, item.rate + offset));
    const translatedCount = Math.round((totalEntries * rate) / 100);
    return {
      language: item.language,
      translatedCount,
      totalCount: totalEntries,
      completionRate: rate,
    };
  });
}

function buildSnapshotNote(source: DashboardDataSource, branch: DashboardBranchOption): string {
  if (branch.syncState === "synced") {
    return `${source === "git" ? "Git 交付态" : "DB 编辑态"}与对端已同步（状态 synced），两侧统计口径保持一致。`;
  }
  return source === "git"
    ? `当前为 Git 远端 HEAD 快照预览（状态 ${branch.syncState}，领先 +${branch.aheadCount} / 落后 -${branch.behindCount}），具体词条来源文件与漏抽告警待后续 Spec 细化。`
    : `当前为 DB 编辑过程态预览（状态 ${branch.syncState}，领先 +${branch.aheadCount} / 落后 -${branch.behindCount}），审核分布与译文来源口径待后续 Spec 细化。`;
}

export class MockDashboardAdapter implements DashboardPort {
  async listProjectOptions(): Promise<DashboardProjectOption[]> {
    return buildProjectOptions();
  }

  async getPreviewSnapshot(query: DashboardFilterQuery): Promise<DashboardPreviewSnapshot> {
    const projects = buildProjectOptions();
    const project = projects.find((p) => p.id === query.projectId) ?? projects[0];
    const branch = project.branches.find((b) => b.name === query.branch) ?? project.branches[0];
    const totalEntries = PROJECT_TOTAL_ENTRIES[project.id] ?? 240;
    const languages = buildLanguageRows(totalEntries, query.source, branch);
    const overallRate = Math.round(
      languages.reduce((sum, row) => sum + row.completionRate, 0) / languages.length
    );

    return {
      project: {
        id: project.id,
        name: project.name,
        path: project.path,
      },
      source: query.source,
      branch,
      totalEntries,
      overallRate,
      languages,
      note: buildSnapshotNote(query.source, branch),
    };
  }
}
