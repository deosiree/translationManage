import { afterEach, describe, expect, it } from "vitest";
import { MockAuthAdapter } from "@/modules/auth/adapters/mockAuthAdapter";
import { getSyncPort } from "@/modules/sync/adapters";
import { syncBindingsMockStore } from "@/modules/sync/adapters/mockSyncAdapter";
import { createConflictSessionFixture } from "@/modules/sync/adapters/syncConflictFixtures";
import {
  canCompleteConflictFile,
  canSyncConflictSession,
  decideBlockInSession,
  filterConflictEntries,
  redoConflictSession,
  undoConflictSession,
} from "@/modules/sync/domain/conflictEngine";
import { exportHistoryDiffCsv } from "@/modules/sync/domain/historyDiff";
import { evaluateSyncPermissions } from "@/modules/sync/domain/permissions";
import { evaluateTerminalCommand } from "@/modules/sync/domain/terminal";
import { buildEntriesJumpSearch, resolveEntriesJumpSearch } from "@/shared/contracts/dashboardJump";
import { resetAllMockStores } from "@/shared/mock/storage";

describe("modules/sync domain & adapter", () => {
  afterEach(() => {
    resetAllMockStores();
  });

  it("returns consistent seed bindings and resets cleanly", async () => {
    const port = getSyncPort("mock");
    const initial = await port.listBindings();
    expect(initial.length).toBeGreaterThanOrEqual(4);
    expect(initial.some((item) => item.state === "conflict")).toBe(true);

    syncBindingsMockStore.set([]);
    expect(await port.listBindings()).toEqual([]);

    resetAllMockStores();
    const restored = await port.listBindings();
    expect(restored.length).toBe(initial.length);
  });

  it("evaluates RBAC permissions for admin, reviewer, and translator across departments", async () => {
    const auth = new MockAuthAdapter();
    const admin = (await auth.quickLogin("admin")).user;
    const reviewer = (await auth.quickLogin("reviewer")).user;
    const translator = (await auth.quickLogin("translator")).user;

    const platformBinding = {
      departmentName: "通用平台部",
      productPath: "思源宏瑞 / 通用平台部 / develop",
      createdBy: "admin",
    };
    const monitorBinding = {
      departmentName: "监控系统部",
      productPath: "思源宏瑞 / 监控系统部 / 6.2.0",
      createdBy: "admin",
    };

    expect(evaluateSyncPermissions(admin, monitorBinding).canTerminate).toBe(true);
    expect(evaluateSyncPermissions(reviewer, platformBinding).canConflict).toBe(true);
    expect(evaluateSyncPermissions(reviewer, platformBinding).canSync).toBe(false);
    expect(evaluateSyncPermissions(translator, platformBinding).canSync).toBe(true);
    expect(evaluateSyncPermissions(translator, monitorBinding).canSync).toBe(false);
    expect(evaluateSyncPermissions(translator, platformBinding).canConflict).toBe(false);
  });

  it("enforces terminal whitelist and blocks git push during pull conflict", async () => {
    const auth = new MockAuthAdapter();
    const admin = (await auth.quickLogin("admin")).user;
    const perms = evaluateSyncPermissions(admin, null);
    const pullSession = createConflictSessionFixture("sync-test", "bind-mon-cn", "pull", false);

    const statusRes = evaluateTerminalCommand({
      command: "git status",
      branch: "mon-cn-1.12.1",
      remoteUrl: "git@10.17.196.23:platform/lang.git",
      session: pullSession,
      permissions: perms,
    });
    expect(statusRes.allowed).toBe(true);

    const pipeRes = evaluateTerminalCommand({
      command: "git status | grep conflict",
      branch: "mon-cn-1.12.1",
      remoteUrl: "git@10.17.196.23:platform/lang.git",
      session: pullSession,
      permissions: perms,
    });
    expect(pipeRes.allowed).toBe(false);

    const pushDuringPull = evaluateTerminalCommand({
      command: "git push origin mon-cn-1.12.1",
      branch: "mon-cn-1.12.1",
      remoteUrl: "git@10.17.196.23:platform/lang.git",
      session: pullSession,
      permissions: perms,
    });
    expect(pushDuringPull.allowed).toBe(false);
  });

  it("handles conflict undo/redo, mapping error guard, and entry filter union/intersection", () => {
    const withMappingErr = createConflictSessionFixture("t1", "b1", "pull", true);
    const brokenFile = withMappingErr.files.find((f) => f.mappingErrors.length > 0);
    expect(brokenFile).toBeDefined();
    if (brokenFile) {
      expect(canCompleteConflictFile(brokenFile)).toBe(false);
    }
    expect(canSyncConflictSession(withMappingErr)).toBe(false);

    const clean = createConflictSessionFixture("t2", "b2", "pull", false);
    const file0 = clean.files[0];
    const ignoredOne = decideBlockInSession(
      clean,
      file0.id,
      file0.blocks[0].id,
      "ignored_incoming"
    );
    expect(canCompleteConflictFile(ignoredOne.files[0])).toBe(false);

    const resolved = decideBlockInSession(ignoredOne, file0.id, file0.blocks[0].id, "incoming");
    expect(resolved.files[0].blocks[0].decision).toBe("incoming");
    const undone = undoConflictSession(resolved);
    expect(undone.files[0].blocks[0].decision).toBe("ignored_incoming");
    const redone = redoConflictSession(undone);
    expect(redone.files[0].blocks[0].decision).toBe("incoming");

    const filtered = filterConflictEntries(file0.entries, {
      keyword: "Port",
      matchMode: "fuzzy",
      caseSensitive: false,
      useRegex: false,
      diffKind: "all",
      languages: ["en-US", "ru-RU"],
      translateStatus: "all",
    });
    expect(filtered.rows.length).toBe(1);
    expect(filtered.rows[0].language).toBe("en-US");
  });

  it("queues concurrent tasks idempotently on same repo+branch, cancels waiting, and promotes on abort", async () => {
    const port = getSyncPort("mock");
    const initial = await port.getWorkspaceSnapshot();
    const seededWaiting = initial.tasks.find(
      (t) => t.bindingId === "bind-develop-shared" && t.status === "waiting"
    );
    if (seededWaiting) {
      await port.cancelWaitingTask(seededWaiting.id);
    }

    const { snapshot: queued } = await port.startSync("bind-develop-shared", "push", "admin");
    const waitingTask = queued.tasks.find(
      (t) => t.bindingId === "bind-develop-shared" && t.status === "waiting"
    );
    expect(waitingTask).toBeDefined();

    // Idempotency: clicking same binding again throws and does not create duplicate waiting tasks
    await expect(port.startSync("bind-develop-shared", "push", "admin")).rejects.toThrow(
      /请勿重复提交/
    );

    if (waitingTask) {
      const afterCancel = await port.cancelWaitingTask(waitingTask.id);
      expect(afterCancel.tasks.some((t) => t.id === waitingTask.id)).toBe(false);
    }

    const { snapshot: reQueued } = await port.startSync("bind-develop-shared", "push", "admin");
    const nextWaiting = reQueued.tasks.find(
      (t) => t.bindingId === "bind-develop-shared" && t.status === "waiting"
    );
    expect(nextWaiting).toBeDefined();

    await port.requestAbortTask("sync-1068");
    const afterRelease = await port.completeStoppingCheckpoint("sync-1068");
    const promoted = afterRelease.tasks.find((t) => t.id === nextWaiting?.id);
    expect(promoted?.status).toBe("running");
  });

  it("keeps an unwritten Pull preview locked until a safe termination checkpoint completes", async () => {
    const port = getSyncPort("mock");
    const before = await port.getWorkspaceSnapshot();
    const previewTask = before.tasks.find((task) => task.id === "sync-1062");
    expect(previewTask?.status).toBe("preview_pending");
    expect(await port.getPullPreview("sync-1062")).not.toBeNull();

    const stopping = await port.requestAbortTask("sync-1062");
    expect(stopping.tasks.find((task) => task.id === "sync-1062")?.status).toBe("stopping");
    expect(
      stopping.bindings.find((binding) => binding.id === "bind-first-pull-preview")?.locked
    ).toBe(true);

    const released = await port.completeStoppingCheckpoint("sync-1062");
    expect(released.tasks.find((task) => task.id === "sync-1062")?.status).toBe("aborted");
    expect(
      released.bindings.find((binding) => binding.id === "bind-first-pull-preview")?.locked
    ).toBe(false);
    expect(await port.getPullPreview("sync-1062")).toBeNull();
  });

  it("blocks every repair strategy while a conflict batch has mapping errors", async () => {
    const port = getSyncPort("mock");

    await expect(port.applyConflictRepairStrategy("sync-1066", "discard")).rejects.toThrow(
      /只能中止冲突合并/
    );
    await expect(port.applyConflictRepairStrategy("sync-1066", "all_current")).rejects.toThrow(
      /只能中止冲突合并/
    );
  });

  it("keeps official syncBaseCommit unchanged during history diff and exports UTF-8 BOM CSV", async () => {
    const port = getSyncPort("mock");
    const before = (await port.listBindings()).find((b) => b.id === "bind-develop");
    const diff = await port.getHistoryDiff("bind-develop", "49a1c22");
    const after = (await port.listBindings()).find((b) => b.id === "bind-develop");

    expect(diff.selectedBaseCommit).toBe("49a1c22");
    expect(after?.syncBaseCommit).toBe(before?.syncBaseCommit);

    const csv = exportHistoryDiffCsv(diff);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("49a1c22");
  });

  it("builds and resolves dual-track entriesJump search for <=50 and >50 IDs", () => {
    const small = buildEntriesJumpSearch({
      productId: "prod-develop",
      entryIds: ["e1", "e2", "e1"],
      from: "sync",
    });
    expect(small.selectedIds).toEqual(["e1", "e2"]);
    expect(resolveEntriesJumpSearch(small).entryIds).toEqual(["e1", "e2"]);

    const largeIds = Array.from({ length: 55 }, (_, i) => `prod-develop-entry-${i}`);
    const large = buildEntriesJumpSearch({
      productId: "prod-develop",
      entryIds: largeIds,
      from: "sync",
      filterSummary: "测试",
    });
    expect(large.selectedIds).toBeUndefined();
    expect(large.selectionRef).toBeTruthy();
    expect(resolveEntriesJumpSearch(large).entryIds.length).toBe(55);
  });
});
