import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { queryClient } from "@/app/queryClient";
import { createAppRouter } from "@/app/router";
import { useAuthStore } from "@/modules/auth";
import {
  listProductEntriesMerged,
  MockEntriesAdapter,
} from "@/modules/entries/adapters/mockEntriesAdapter";
import {
  computeDiffStatusByLanguage,
  expandDiffStatusFilter,
  resolveEntryDiffStatus,
} from "@/modules/entries/domain/diffStatus";
import type { EntryQueryFilter } from "@/modules/entries/domain/types";
import { resetAllMockStores } from "@/shared/mock/storage";

function renderEntries() {
  const router = createAppRouter(createMemoryHistory({ initialEntries: ["/entries"] }));
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}

function diffStatusOf(
  productId: string,
  entryId: string,
  lang: "english" | "russian" | "spanish" | "french" | "chinese"
) {
  const entry = listProductEntriesMerged(productId).find((item) => item.id === entryId);
  return entry?.diffStatusByLanguage?.[lang];
}

describe("entries diff status domain", () => {
  it("resolves single language status with conflict > modified > committed > synced priority", () => {
    const base = {
      isGitBound: true,
      conflictLangs: ["english"] as const,
      modifiedLangs: ["english", "russian"] as const,
      committedLangs: ["english", "russian", "spanish"] as const,
    };
    expect(resolveEntryDiffStatus(base, "english")).toBe("conflict");
    expect(resolveEntryDiffStatus(base, "russian")).toBe("modified");
    expect(resolveEntryDiffStatus(base, "spanish")).toBe("committed");
    expect(resolveEntryDiffStatus(base, "french")).toBe("synced");
  });

  it("treats unbound products as synced for every language", () => {
    const statuses = computeDiffStatusByLanguage({
      isGitBound: false,
      conflictLangs: ["english"],
      modifiedLangs: ["english", "russian"],
      committedLangs: ["spanish"],
    });
    expect(Object.values(statuses)).toEqual(["synced", "synced", "synced", "synced", "synced"]);
    expect(statuses.chinese).toBe("synced");
  });

  it("computes all five languages and expands filter values", () => {
    const statuses = computeDiffStatusByLanguage({
      isGitBound: true,
      conflictLangs: ["english"],
      modifiedLangs: ["russian"],
      committedLangs: ["spanish"],
    });
    expect(statuses).toEqual({
      english: "conflict",
      russian: "modified",
      spanish: "committed",
      french: "synced",
      chinese: "synced",
    });

    expect(expandDiffStatusFilter([])).toBeNull();
    expect(expandDiffStatusFilter(["all"])).toBeNull();
    expect(expandDiffStatusFilter(["all", "synced"])).toBeNull();
    expect([...(expandDiffStatusFilter(["unsynced"]) ?? [])].sort()).toEqual([
      "committed",
      "conflict",
      "modified",
    ]);
    expect([...(expandDiffStatusFilter(["conflict", "modified"]) ?? [])].sort()).toEqual([
      "conflict",
      "modified",
    ]);
  });
});

describe("entries diff status adapter filtering", () => {
  beforeEach(() => {
    resetAllMockStores();
  });

  afterEach(() => {
    resetAllMockStores();
  });

  async function queryTotal(filter: EntryQueryFilter, productIds: string[] = ["prod-develop"]) {
    const adapter = new MockEntriesAdapter();
    const result = await adapter.queryMergedEntries(productIds, filter, 1, 100);
    return result.total;
  }

  it("injects seeded diff statuses into merged entries", () => {
    expect(diffStatusOf("prod-develop", "prod-develop-entry-0001", "english")).toBe("conflict");
    expect(diffStatusOf("prod-develop", "prod-develop-entry-0002", "english")).toBe("modified");
    expect(diffStatusOf("prod-develop", "prod-develop-entry-0003", "english")).toBe("committed");
    expect(diffStatusOf("prod-develop", "prod-develop-entry-0008", "english")).toBe("synced");
    expect(diffStatusOf("prod-develop", "prod-develop-entry-0010", "french")).toBe("conflict");
  });

  it("supports all, unsynced, single-state, multi-state and language-linked filters", async () => {
    expect(await queryTotal({})).toBe(1001);
    expect(await queryTotal({ diffStatuses: ["all"] })).toBe(1001);
    expect(await queryTotal({ diffStatuses: ["unsynced"] })).toBe(10);
    expect(await queryTotal({ diffStatuses: ["conflict"] })).toBe(6);
    expect(await queryTotal({ diffStatuses: ["modified"] })).toBe(3);
    expect(await queryTotal({ diffStatuses: ["committed"] })).toBe(1);
    // 未选语种时任一语种命中即可：已同步几乎覆盖全部词条
    expect(await queryTotal({ diffStatuses: ["synced"] })).toBe(1001);
    expect(await queryTotal({ diffStatuses: ["synced"], languages: ["english"] })).toBe(996);
    expect(await queryTotal({ diffStatus: "modified" })).toBe(3);
    expect(await queryTotal({ diffStatuses: ["committed", "conflict"] })).toBe(7);

    expect(await queryTotal({ diffStatuses: ["conflict"], languages: ["english"] })).toBe(2);
    expect(await queryTotal({ diffStatuses: ["conflict"], languages: ["russian"] })).toBe(1);
    expect(await queryTotal({ diffStatuses: ["modified"], languages: ["spanish"] })).toBe(1);
    expect(await queryTotal({ diffStatuses: ["unsynced"], languages: ["chinese"] })).toBe(1);
  });
});

describe("entries diff status state machine", () => {
  beforeEach(() => {
    resetAllMockStores();
  });

  afterEach(() => {
    resetAllMockStores();
  });

  it("flows edit → modified → commit → committed → push → synced", async () => {
    const adapter = new MockEntriesAdapter();
    const productId = "prod-mon-620";
    const entryId = "prod-mon-620-entry-0001";
    expect(diffStatusOf(productId, entryId, "english")).toBe("synced");

    await adapter.updateEntryPatch(productId, entryId, {
      translations: { english: "Updated diff status text" },
    });
    expect(diffStatusOf(productId, entryId, "english")).toBe("modified");
    expect(diffStatusOf(productId, entryId, "russian")).toBe("synced");

    await adapter.commitToGit(productId, "test commit", "tester");
    expect(diffStatusOf(productId, entryId, "english")).toBe("committed");

    await adapter.pushToGit(productId);
    expect(diffStatusOf(productId, entryId, "english")).toBe("synced");
  });

  it("flows sync conflict → conflict → resolve → committed → push → synced", async () => {
    const adapter = new MockEntriesAdapter();
    const productId = "prod-mon-cn-1120";
    const outcome = await adapter.syncWithGit(productId);
    expect(outcome.hasConflicts).toBe(true);

    // 本地修改先提交为 committed，冲突触发后冲突语种优先显示 conflict，其余保留 committed
    expect(diffStatusOf(productId, "prod-mon-cn-1120-entry-0002", "english")).toBe("conflict");
    expect(diffStatusOf(productId, "prod-mon-cn-1120-entry-0007", "russian")).toBe("conflict");
    expect(diffStatusOf(productId, "prod-mon-cn-1120-entry-0001", "english")).toBe("committed");
    expect(diffStatusOf(productId, "prod-mon-cn-1120-entry-0005", "chinese")).toBe("committed");

    await adapter.resolveConflictItem(
      productId,
      "file-sync-pipeline",
      "prod-mon-cn-1120-entry-0002",
      "en",
      "db"
    );
    expect(diffStatusOf(productId, "prod-mon-cn-1120-entry-0002", "english")).toBe("committed");
    expect(diffStatusOf(productId, "prod-mon-cn-1120-entry-0007", "russian")).toBe("conflict");

    await adapter.resolveConflictItem(
      productId,
      "file-sync-pipeline",
      "prod-mon-cn-1120-entry-0007",
      "ru",
      "git"
    );
    expect(diffStatusOf(productId, "prod-mon-cn-1120-entry-0007", "russian")).toBe("committed");

    await adapter.pushToGit(productId);
    expect(diffStatusOf(productId, "prod-mon-cn-1120-entry-0001", "english")).toBe("synced");
    expect(diffStatusOf(productId, "prod-mon-cn-1120-entry-0002", "english")).toBe("synced");
    expect(diffStatusOf(productId, "prod-mon-cn-1120-entry-0007", "russian")).toBe("synced");
  });

  it("marks resolved conflict languages as committed even without prior local edits", async () => {
    const adapter = new MockEntriesAdapter();
    const productId = "prod-develop";
    expect(diffStatusOf(productId, "prod-develop-entry-0001", "english")).toBe("conflict");

    await adapter.resolveConflictItem(
      productId,
      "file-alarm-panel",
      "prod-develop-entry-0001",
      "en",
      "git"
    );
    expect(diffStatusOf(productId, "prod-develop-entry-0001", "english")).toBe("committed");
    expect(diffStatusOf(productId, "prod-develop-entry-0006", "russian")).toBe("conflict");
  });

  it("treats products with Git unbound as synced", async () => {
    const adapter = new MockEntriesAdapter();
    await adapter.editTreeNode("prod-develop", { name: "develop", isGitBound: false });
    const entries = listProductEntriesMerged("prod-develop");
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      expect(Object.values(entry.diffStatusByLanguage ?? {})).toEqual([
        "synced",
        "synced",
        "synced",
        "synced",
        "synced",
      ]);
    }
    expect(
      await adapter.queryMergedEntries(["prod-develop"], { diffStatuses: ["unsynced"] }, 1, 10)
    ).toMatchObject({
      total: 0,
    });
  });
});

describe("entries diff status UI", () => {
  afterEach(() => {
    useAuthStore.getState().clearSession();
    queryClient.clear();
    resetAllMockStores();
  });

  it("shows diff status columns via column settings and renders four atomic states", async () => {
    await useAuthStore.getState().quickLogin("admin");
    renderEntries();
    expect(await screen.findByText(/共 1001 条/, {}, { timeout: 4000 })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "列设置" }));
    for (const label of [
      "英文差异状态",
      "俄文差异状态",
      "西文差异状态",
      "法文差异状态",
      "中文差异状态",
    ]) {
      fireEvent.click(screen.getByLabelText(label));
    }
    fireEvent.click(screen.getByRole("button", { name: "列设置" }));
    for (const label of [
      "英文差异状态",
      "俄文差异状态",
      "西文差异状态",
      "法文差异状态",
      "中文差异状态",
    ]) {
      expect(await screen.findByRole("columnheader", { name: label })).toBeInTheDocument();
    }

    // 冲突条目：英文有冲突，中文已同步，冲突 tag 为红色高亮
    fireEvent.change(screen.getByPlaceholderText("输入词条或 Key"), {
      target: { value: "alarm.device.offline.0001" },
    });
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    expect(await screen.findByText(/共 1 条/)).toBeInTheDocument();
    const conflictRow = document.querySelector("tbody tr");
    expect(conflictRow).not.toBeNull();
    if (conflictRow) {
      expect(conflictRow.querySelector('td[data-diff-status="conflict"]')).toHaveTextContent(
        "有冲突"
      );
      expect(conflictRow.querySelector('td[data-diff-status="synced"]')).toHaveTextContent(
        "已同步"
      );
      expect(within(conflictRow as HTMLElement).getByText("冲突")).toHaveClass(
        "bg-red-100/80",
        "text-red-950"
      );
    }

    // 已提交条目
    fireEvent.click(screen.getByRole("button", { name: "重置" }));
    fireEvent.change(screen.getByPlaceholderText("输入词条或 Key"), {
      target: { value: "auth.session.expired.0003" },
    });
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    expect(await screen.findByText(/共 1 条/)).toBeInTheDocument();
    const committedRow = document.querySelector("tbody tr");
    expect(committedRow?.querySelector('td[data-diff-status="committed"]')).toHaveTextContent(
      "已提交"
    );
  });
});
