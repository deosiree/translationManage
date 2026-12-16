import { createSyncSeed } from "@/shared/mock/seed";
import { createMockStore } from "@/shared/mock/storage";
import {
  applyAllToFileInSession,
  completeFileInSession,
  decideBlockInSession,
  decideEntryRowsInSession,
  hasMappingErrorsInSession,
  redoConflictSession,
  resetFileInSession,
  undoConflictSession,
} from "../domain/conflictEngine";
import { buildHistoryDiffForBinding } from "../domain/historyDiff";
import type { SyncPort } from "../domain/port";
import type {
  ConflictBlockDecision,
  ConflictRepairStrategy,
  ConflictSession,
  CreateBindingInput,
  HistoryDiffResult,
  PullPreviewData,
  PullSyncMode,
  SyncBindingItem,
  SyncOperation,
  SyncTaskItem,
  SyncWorkspaceSnapshot,
} from "../domain/types";
import {
  createConflictSessionFixture,
  createInitialTasksSeed,
  createPullPreviewFixture,
} from "./syncConflictFixtures";

export const syncBindingsMockStore = createMockStore<SyncBindingItem[]>({
  key: "tm_sync_bindings_v1",
  version: 2,
  label: "同步绑定数据",
  module: "sync",
  createSeed: createSyncSeed,
});

interface SyncRuntimeState {
  tasks: SyncTaskItem[];
  conflictSessions: Record<string, ConflictSession>;
  pullPreviews: Record<string, PullPreviewData>;
  lastCheckedAt: string;
}

export const syncRuntimeMockStore = createMockStore<SyncRuntimeState>({
  key: "tm_sync_runtime_v1",
  version: 7,
  label: "同步队列与冲突会话状态",
  module: "sync",
  createSeed: () => ({
    tasks: createInitialTasksSeed(),
    conflictSessions: {
      "sync-1067": createConflictSessionFixture("sync-1067", "bind-mon-cn", "pull", false),
      "sync-1066": createConflictSessionFixture("sync-1066", "bind-mapping-err", "pull", true),
    },
    pullPreviews: {
      "sync-1062": createPullPreviewFixture(
        "sync-1062",
        "bind-first-pull-preview",
        "思源宏瑞 / 通用平台部 / 云平台首次接入预览"
      ),
    },
    lastCheckedAt: "2026-12-15 03:00",
  }),
});

export function normalizeRepoKey(remoteUrl: string, branch: string): string {
  return `${remoteUrl.trim().toLowerCase()}::${branch.trim()}`;
}

function nowTimeLabel(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}-${month}-${day} ${hh}:${mm}`;
}

function isLockOccupyingStatus(status: SyncTaskItem["status"]): boolean {
  return (
    status === "running" ||
    status === "conflict" ||
    status === "preview_pending" ||
    status === "stopping"
  );
}

function isActiveOrQueuedStatus(status: SyncTaskItem["status"]): boolean {
  return status === "waiting" || isLockOccupyingStatus(status);
}

function findActiveLockOwner(
  tasks: readonly SyncTaskItem[],
  remoteUrl: string,
  branch: string,
  excludeTaskId?: string
): SyncTaskItem | undefined {
  const key = normalizeRepoKey(remoteUrl, branch);
  return tasks.find(
    (t) =>
      t.id !== excludeTaskId &&
      normalizeRepoKey(t.remoteUrl, t.branch) === key &&
      isLockOccupyingStatus(t.status)
  );
}

function promoteNextWaitingTask(
  tasks: SyncTaskItem[],
  bindings: SyncBindingItem[],
  remoteUrl: string,
  branch: string
): { tasks: SyncTaskItem[]; bindings: SyncBindingItem[] } {
  const key = normalizeRepoKey(remoteUrl, branch);
  if (findActiveLockOwner(tasks, remoteUrl, branch)) {
    return { tasks, bindings };
  }
  const nextTask = tasks.find(
    (t) => normalizeRepoKey(t.remoteUrl, t.branch) === key && t.status === "waiting"
  );
  if (!nextTask) {
    return { tasks, bindings };
  }

  const nextTasks = tasks.map((t) =>
    t.id === nextTask.id
      ? { ...t, status: "running" as const, stage: "前序释放锁，开始执行同步", progress: 40 }
      : t
  );
  const nextBindings = bindings.map((b) =>
    b.id === nextTask.bindingId
      ? {
          ...b,
          state: "running" as const,
          taskId: nextTask.id,
          locked: true,
          errorMessage: "前序任务已释放锁，当前任务正在执行。",
        }
      : b
  );
  return { tasks: nextTasks, bindings: nextBindings };
}

export class MockSyncAdapter implements SyncPort {
  async listBindings(): Promise<SyncBindingItem[]> {
    return syncBindingsMockStore.get();
  }

  async getWorkspaceSnapshot(): Promise<SyncWorkspaceSnapshot> {
    const bindings = syncBindingsMockStore.get();
    const runtime = syncRuntimeMockStore.get();
    return {
      bindings,
      tasks: runtime.tasks,
      lastCheckedAt: runtime.lastCheckedAt,
    };
  }

  async refreshBindings(trigger: "manual" | "scheduled"): Promise<SyncWorkspaceSnapshot> {
    const checkedAt = nowTimeLabel();
    const bindings = syncBindingsMockStore.update((list) =>
      list.map((item) => ({
        ...item,
        lastCheckedAt: checkedAt,
        errorMessage:
          item.state === "synced"
            ? `${trigger === "scheduled" ? "每日 03:00 自动检查" : "手动刷新"}：本地、远端与基线一致`
            : item.errorMessage,
      }))
    );
    const runtime = syncRuntimeMockStore.update((state) => ({
      ...state,
      lastCheckedAt: checkedAt,
    }));
    return { bindings, tasks: runtime.tasks, lastCheckedAt: checkedAt };
  }

  async createBinding(
    input: CreateBindingInput,
    actorName: string
  ): Promise<SyncWorkspaceSnapshot> {
    const remoteUrl = input.remoteUrl.trim();
    const branch = input.branch.trim();
    const branchUrl = input.branchUrl.trim();
    if (!remoteUrl || !branch || !branchUrl || !input.parentProductId) {
      throw new Error("仓库地址、远端分支、分支链接和目标分类均为必填项");
    }
    let parsedBranchUrl: URL;
    try {
      parsedBranchUrl = new URL(branchUrl);
    } catch {
      throw new Error("分支绝对路径必须是完整的 HTTP(S) 链接，并包含主机名");
    }
    if (
      (parsedBranchUrl.protocol !== "http:" && parsedBranchUrl.protocol !== "https:") ||
      !parsedBranchUrl.hostname ||
      parsedBranchUrl.username ||
      parsedBranchUrl.password
    ) {
      throw new Error("分支绝对路径必须是无账号密码的 HTTP(S) 链接，并包含主机名");
    }
    const newCategoryName = input.newCategoryName?.trim() ?? "";
    if (input.createNewCategory && !newCategoryName) {
      throw new Error("勾选为远端分支新建分类时，请填写新分类名称");
    }
    if (
      input.createNewCategory &&
      (newCategoryName === "." ||
        newCategoryName === ".." ||
        newCategoryName.includes("/") ||
        newCategoryName.includes("\\"))
    ) {
      throw new Error("新分类名称只能包含一个路径段，不能使用 .、.. 或斜线");
    }

    const targetPath = input.createNewCategory
      ? `${input.parentPath} / ${newCategoryName}`
      : input.parentPath;
    const targetName = input.createNewCategory ? newCategoryName : input.parentName;

    const currentBindings = syncBindingsMockStore.get();
    if (currentBindings.some((b) => b.productPath === targetPath)) {
      throw new Error(`目标分类路径「${targetPath}」已存在绑定，不能重复创建`);
    }

    const runtime = syncRuntimeMockStore.get();
    if (findActiveLockOwner(runtime.tasks, remoteUrl, branch)) {
      throw new Error(`同仓库分支（${branch}）当前有活动任务运行中，请稍后再试`);
    }

    const bindingId = `bind-${Date.now().toString(36)}`;
    const taskId = `sync-${Date.now().toString(36)}`;
    const firstPullFailed = /\.invalid(?=[:/]|$)/i.test(remoteUrl);
    const newBinding: SyncBindingItem = {
      id: bindingId,
      productId: input.parentProductId,
      productName: targetName,
      productPath: targetPath,
      departmentName: targetPath.split("/")[1]?.trim() || "通用平台部",
      remoteUrl,
      branch,
      branchUrl,
      state: firstPullFailed ? "download" : "running",
      stableState: "download",
      operation: "pull",
      taskId: firstPullFailed ? undefined : taskId,
      aheadCount: 0,
      behindCount: 3,
      syncBaseCommit: "0000000",
      localHeadCommit: "0000000",
      remoteHeadCommit: "a81d42c",
      workingTreeDirtyCount: 0,
      lastCommitHash: "a81d42c",
      lastCommitMessage: `chore(i18n): 初始化绑定 ${targetName} 首次拉取`,
      lastSyncedAt: "尚未完成首次写库",
      lastCheckedAt: nowTimeLabel(),
      errorMessage: firstPullFailed
        ? "首次 Pull 失败；绑定与分类已保留，可在执行队列查看报错并重试。"
        : "首次 Pull 已生成预览，请在确认写库后写入 B 端分类。",
      locked: !firstPullFailed,
      createdBy: actorName,
    };

    const firstTask: SyncTaskItem = {
      id: taskId,
      bindingId,
      productId: input.parentProductId,
      productName: targetName,
      remoteUrl,
      branch,
      operation: "pull",
      status: firstPullFailed ? "failed" : "preview_pending",
      stage: firstPullFailed
        ? "首次 Pull 失败：远端主机名 .invalid 无法解析"
        : "首次 Pull 已就绪 · 待确认写库",
      progress: firstPullFailed ? 54 : 90,
      hasConflicts: false,
      isFirstPull: true,
      errorMessage: firstPullFailed
        ? `无法连接远端仓库 ${remoteUrl}：域名 .invalid 无法解析。绑定和目标分类已保留，可修正远端地址后重试。`
        : undefined,
      createdAt: nowTimeLabel(),
      createdBy: actorName,
    };

    const nextBindings = syncBindingsMockStore.set([newBinding, ...currentBindings]);
    const nextRuntime = syncRuntimeMockStore.update((state) => ({
      ...state,
      tasks: [firstTask, ...state.tasks],
      pullPreviews: firstPullFailed
        ? state.pullPreviews
        : {
            ...state.pullPreviews,
            [taskId]: createPullPreviewFixture(taskId, bindingId, targetPath),
          },
    }));

    return {
      bindings: nextBindings,
      tasks: nextRuntime.tasks,
      lastCheckedAt: nextRuntime.lastCheckedAt,
    };
  }

  async startSync(
    bindingId: string,
    operation: SyncOperation,
    actorName: string
  ): Promise<{ snapshot: SyncWorkspaceSnapshot; openedTaskId?: string }> {
    const bindings = syncBindingsMockStore.get();
    const target = bindings.find((b) => b.id === bindingId);
    if (!target) {
      throw new Error("未找到对应绑定关系");
    }

    const runtime = syncRuntimeMockStore.get();
    const existingTask = runtime.tasks.find(
      (t) => t.bindingId === bindingId && isActiveOrQueuedStatus(t.status)
    );
    if (existingTask) {
      throw new Error("该绑定已有进行中或排队中的任务，请勿重复提交");
    }

    const activeLock = findActiveLockOwner(runtime.tasks, target.remoteUrl, target.branch);
    const taskId = `sync-${Date.now().toString(36)}`;

    if (activeLock) {
      const waitingTask: SyncTaskItem = {
        id: taskId,
        bindingId: target.id,
        productId: target.productId,
        productName: target.productName,
        remoteUrl: target.remoteUrl,
        branch: target.branch,
        operation,
        status: "waiting",
        stage: `等待同分支任务 ${activeLock.id} 释放锁`,
        progress: 0,
        hasConflicts: false,
        createdAt: nowTimeLabel(),
        createdBy: actorName,
      };
      const nextRuntime = syncRuntimeMockStore.update((s) => ({
        ...s,
        tasks: [waitingTask, ...s.tasks],
      }));
      return {
        snapshot: {
          bindings,
          tasks: nextRuntime.tasks,
          lastCheckedAt: nextRuntime.lastCheckedAt,
        },
      };
    }

    if (operation === "pull") {
      if (/\.invalid(?=[:/]|$)/i.test(target.remoteUrl)) {
        const failedAt = nowTimeLabel();
        const failedTask: SyncTaskItem = {
          id: taskId,
          bindingId: target.id,
          productId: target.productId,
          productName: target.productName,
          remoteUrl: target.remoteUrl,
          branch: target.branch,
          operation: "pull",
          status: "failed",
          stage: "拉取失败：远端主机名 .invalid 无法解析",
          progress: 54,
          hasConflicts: false,
          isFirstPull: target.syncBaseCommit === "0000000",
          errorMessage: `无法连接远端仓库 ${target.remoteUrl}：域名 .invalid 无法解析。请修正仓库地址后重试。`,
          createdAt: failedAt,
          createdBy: actorName,
        };
        const nextBindings = syncBindingsMockStore.update((list) =>
          list.map((b) =>
            b.id === bindingId
              ? {
                  ...b,
                  state: b.stableState ?? "download",
                  operation: undefined,
                  taskId: undefined,
                  locked: false,
                  errorMessage: failedTask.errorMessage,
                }
              : b
          )
        );
        const nextRuntime = syncRuntimeMockStore.update((s) => ({
          ...s,
          tasks: [failedTask, ...s.tasks],
        }));
        return {
          snapshot: {
            bindings: nextBindings,
            tasks: nextRuntime.tasks,
            lastCheckedAt: nextRuntime.lastCheckedAt,
          },
        };
      }

      const previewTask: SyncTaskItem = {
        id: taskId,
        bindingId: target.id,
        productId: target.productId,
        productName: target.productName,
        remoteUrl: target.remoteUrl,
        branch: target.branch,
        operation: "pull",
        status: "preview_pending",
        stage: "待确认写库",
        progress: 90,
        hasConflicts: false,
        createdAt: nowTimeLabel(),
        createdBy: actorName,
      };
      const nextBindings = syncBindingsMockStore.update((list) =>
        list.map((b) =>
          b.id === bindingId
            ? {
                ...b,
                state: "running",
                operation: "pull",
                taskId,
                locked: true,
                errorMessage: "拉取预览已生成，待确认写入 B 端分类。",
              }
            : b
        )
      );
      const nextRuntime = syncRuntimeMockStore.update((s) => ({
        ...s,
        tasks: [previewTask, ...s.tasks],
        pullPreviews: {
          ...s.pullPreviews,
          [taskId]: createPullPreviewFixture(taskId, target.id, target.productPath),
        },
      }));
      return {
        snapshot: {
          bindings: nextBindings,
          tasks: nextRuntime.tasks,
          lastCheckedAt: nextRuntime.lastCheckedAt,
        },
        openedTaskId: taskId,
      };
    }

    const completedAt = nowTimeLabel();
    const pushTask: SyncTaskItem = {
      id: taskId,
      bindingId: target.id,
      productId: target.productId,
      productName: target.productName,
      remoteUrl: target.remoteUrl,
      branch: target.branch,
      operation: "push",
      status: "succeeded",
      stage: "已推送至 GitLab",
      progress: 100,
      hasConflicts: false,
      createdAt: completedAt,
      createdBy: actorName,
    };
    const nextHead = target.localHeadCommit || target.lastCommitHash;
    const nextBindings = syncBindingsMockStore.update((list) =>
      list.map((b) =>
        b.id === bindingId
          ? {
              ...b,
              state: "synced",
              stableState: "synced",
              operation: undefined,
              taskId: undefined,
              aheadCount: 0,
              behindCount: 0,
              syncBaseCommit: nextHead,
              remoteHeadCommit: nextHead,
              lastCommitHash: nextHead,
              lastSyncedAt: completedAt,
              locked: false,
              errorMessage: undefined,
              recentOperations: [
                {
                  id: `op-${Date.now().toString(36)}`,
                  operation: "push",
                  status: "succeeded",
                  actor: actorName,
                  startedAt: completedAt,
                  finishedAt: completedAt,
                  summary: `推送提交 ${nextHead} 到 ${b.branch}`,
                },
                ...(b.recentOperations ?? []),
              ],
            }
          : b
      )
    );
    const nextRuntime = syncRuntimeMockStore.update((s) => ({
      ...s,
      tasks: [pushTask, ...s.tasks],
    }));
    return {
      snapshot: {
        bindings: nextBindings,
        tasks: nextRuntime.tasks,
        lastCheckedAt: nextRuntime.lastCheckedAt,
      },
    };
  }

  async submitPendingAndPush(
    bindingId: string,
    commitMessage: string,
    actorName: string
  ): Promise<SyncWorkspaceSnapshot> {
    const msg = commitMessage.trim();
    if (!msg) {
      throw new Error("提交说明不能为空");
    }
    const runtime = syncRuntimeMockStore.get();
    const existingTask = runtime.tasks.find(
      (t) => t.bindingId === bindingId && isActiveOrQueuedStatus(t.status)
    );
    if (existingTask) {
      throw new Error("该绑定已有进行中或排队中的任务，请勿重复提交");
    }
    syncBindingsMockStore.update((list) =>
      list.map((b) =>
        b.id === bindingId
          ? {
              ...b,
              workingTreeDirtyCount: 0,
              aheadCount: Math.max(1, b.aheadCount),
              localHeadCommit: "e8c31a0",
              lastCommitMessage: msg,
              state: "upload",
              stableState: "upload",
            }
          : b
      )
    );
    const { snapshot } = await this.startSync(bindingId, "push", actorName);
    return snapshot;
  }

  async cancelWaitingTask(taskId: string): Promise<SyncWorkspaceSnapshot> {
    const runtime = syncRuntimeMockStore.update((s) => ({
      ...s,
      tasks: s.tasks.filter((t) => !(t.id === taskId && t.status === "waiting")),
    }));
    return {
      bindings: syncBindingsMockStore.get(),
      tasks: runtime.tasks,
      lastCheckedAt: runtime.lastCheckedAt,
    };
  }

  async requestAbortTask(taskId: string): Promise<SyncWorkspaceSnapshot> {
    const targetTask = syncRuntimeMockStore.get().tasks.find((t) => t.id === taskId);
    if (
      !targetTask ||
      (targetTask.status !== "running" && targetTask.status !== "preview_pending")
    ) {
      throw new Error("只有运行中或待确认写库的任务可以请求安全终止");
    }

    const runtime = syncRuntimeMockStore.update((s) => ({
      ...s,
      tasks: s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: "stopping",
              stage: "终止检查点：正在确认远端状态后释放分支锁",
            }
          : t
      ),
    }));
    const bindings = syncBindingsMockStore.update((list) =>
      list.map((b) =>
        b.id === targetTask?.bindingId
          ? {
              ...b,
              state: "stopping",
              errorMessage: "正在安全检查点收尾，远端状态确认前不会释放分支锁。",
            }
          : b
      )
    );
    return { bindings, tasks: runtime.tasks, lastCheckedAt: runtime.lastCheckedAt };
  }

  async completeStoppingCheckpoint(taskId: string): Promise<SyncWorkspaceSnapshot> {
    const runtimeBefore = syncRuntimeMockStore.get();
    const targetTask = runtimeBefore.tasks.find((t) => t.id === taskId);
    if (!targetTask) {
      return this.getWorkspaceSnapshot();
    }

    const updatedTasks = runtimeBefore.tasks.map((t) =>
      t.id === taskId
        ? { ...t, status: "aborted" as const, stage: "已安全终止并释放锁", progress: 100 }
        : t
    );
    const updatedBindings = syncBindingsMockStore.get().map((b) =>
      b.id === targetTask.bindingId
        ? {
            ...b,
            state: b.stableState ?? "upload",
            taskId: undefined,
            locked: false,
            errorMessage: "任务已在安全检查点终止，分支锁已释放。",
          }
        : b
    );

    const promoted = promoteNextWaitingTask(
      updatedTasks,
      updatedBindings,
      targetTask.remoteUrl,
      targetTask.branch
    );
    const finalBindings = syncBindingsMockStore.set(promoted.bindings);
    const finalRuntime = syncRuntimeMockStore.update((s) => ({
      ...s,
      tasks: promoted.tasks,
      pullPreviews:
        targetTask.operation === "pull"
          ? Object.fromEntries(Object.entries(s.pullPreviews).filter(([id]) => id !== taskId))
          : s.pullPreviews,
    }));
    return {
      bindings: finalBindings,
      tasks: finalRuntime.tasks,
      lastCheckedAt: finalRuntime.lastCheckedAt,
    };
  }

  async retryTask(taskId: string, actorName: string): Promise<SyncWorkspaceSnapshot> {
    const runtime = syncRuntimeMockStore.get();
    const task = runtime.tasks.find((t) => t.id === taskId);
    if (!task) {
      throw new Error("未找到需要重试的任务");
    }
    syncRuntimeMockStore.update((s) => ({
      ...s,
      tasks: s.tasks.filter((t) => t.id !== taskId),
    }));
    const { snapshot } = await this.startSync(task.bindingId, task.operation, actorName);
    return snapshot;
  }

  async getConflictSession(taskId: string): Promise<ConflictSession | null> {
    const runtime = syncRuntimeMockStore.get();
    return runtime.conflictSessions[taskId] ?? null;
  }

  private updateSession(
    taskId: string,
    updater: (session: ConflictSession) => ConflictSession
  ): ConflictSession {
    let nextSession: ConflictSession | null = null;
    syncRuntimeMockStore.update((s) => {
      const current = s.conflictSessions[taskId];
      if (!current) {
        throw new Error(`冲突会话 ${taskId} 不存在`);
      }
      const task = s.tasks.find((item) => item.id === taskId);
      if (task?.status !== "conflict") {
        throw new Error("冲突任务已结束，不能继续修改或撤销合并结果");
      }
      nextSession = updater(current);
      return {
        ...s,
        conflictSessions: {
          ...s.conflictSessions,
          [taskId]: nextSession,
        },
      };
    });
    if (!nextSession) {
      throw new Error(`冲突会话 ${taskId} 更新失败`);
    }
    return nextSession;
  }

  async decideConflictBlock(
    taskId: string,
    fileId: string,
    blockId: string,
    decision: ConflictBlockDecision
  ): Promise<ConflictSession> {
    return this.updateSession(taskId, (s) => decideBlockInSession(s, fileId, blockId, decision));
  }

  async decideConflictEntry(
    taskId: string,
    fileId: string,
    rowId: string,
    side: "incoming" | "current"
  ): Promise<ConflictSession> {
    return this.updateSession(taskId, (s) => decideEntryRowsInSession(s, fileId, [rowId], side));
  }

  async batchDecideConflictEntries(
    taskId: string,
    fileId: string,
    rowIds: readonly string[],
    side: "incoming" | "current"
  ): Promise<ConflictSession> {
    return this.updateSession(taskId, (s) => decideEntryRowsInSession(s, fileId, rowIds, side));
  }

  async applyAllConflictFile(
    taskId: string,
    fileId: string,
    side: "incoming" | "current"
  ): Promise<ConflictSession> {
    return this.updateSession(taskId, (s) => applyAllToFileInSession(s, fileId, side));
  }

  async resetConflictFile(taskId: string, fileId: string): Promise<ConflictSession> {
    return this.updateSession(taskId, (s) => resetFileInSession(s, fileId));
  }

  async undoConflict(taskId: string): Promise<ConflictSession> {
    return this.updateSession(taskId, (s) => undoConflictSession(s));
  }

  async redoConflict(taskId: string): Promise<ConflictSession> {
    return this.updateSession(taskId, (s) => redoConflictSession(s));
  }

  async completeConflictFile(taskId: string, fileId: string): Promise<ConflictSession> {
    return this.updateSession(taskId, (s) => completeFileInSession(s, fileId));
  }

  async setActiveConflictFile(taskId: string, fileId: string): Promise<ConflictSession> {
    return this.updateSession(taskId, (s) => ({ ...s, activeFileId: fileId }));
  }

  async updateConflictCommitMessage(
    taskId: string,
    commitMessage: string
  ): Promise<ConflictSession> {
    return this.updateSession(taskId, (s) => ({ ...s, commitMessage }));
  }

  async applyConflictRepairStrategy(
    taskId: string,
    strategy: ConflictRepairStrategy
  ): Promise<{ session: ConflictSession | null; snapshot: SyncWorkspaceSnapshot }> {
    const currentSession = await this.getConflictSession(taskId);
    if (!currentSession) {
      throw new Error(`冲突会话 ${taskId} 不存在`);
    }
    if (hasMappingErrorsInSession(currentSession)) {
      throw new Error("存在映射错误，只能中止冲突合并；请先修正 GitLab 源文件后重新打开冲突");
    }
    if (strategy === "discard") {
      const snapshot = await this.abortConflictMerge(taskId);
      return { session: null, snapshot };
    }
    if (strategy === "retry_merge") {
      const session = this.updateSession(taskId, (s) =>
        createConflictSessionFixture(s.taskId, s.bindingId, s.operation, false)
      );
      return { session, snapshot: await this.getWorkspaceSnapshot() };
    }
    const side = strategy === "all_incoming" ? "incoming" : "current";
    const session = this.updateSession(taskId, (s) => {
      let next = s;
      for (const f of s.files) {
        if (f.mappingErrors.length === 0) {
          next = applyAllToFileInSession(next, f.id, side);
          next = completeFileInSession(next, f.id);
        }
      }
      return next;
    });
    return { session, snapshot: await this.getWorkspaceSnapshot() };
  }

  async appendTerminalOutput(
    taskId: string,
    logs: readonly { text: string; tone: "info" | "command" | "error" }[]
  ): Promise<ConflictSession> {
    return this.updateSession(taskId, (s) => ({
      ...s,
      terminalLogs: [
        ...s.terminalLogs,
        ...logs.map((l, idx) => ({
          id: `tlog-${Date.now()}-${idx}`,
          text: l.text,
          tone: l.tone,
        })),
      ],
    }));
  }

  async abortConflictMerge(taskId: string): Promise<SyncWorkspaceSnapshot> {
    const runtime = syncRuntimeMockStore.get();
    const task = runtime.tasks.find((t) => t.id === taskId);
    if (!task) return this.getWorkspaceSnapshot();

    const nextTasks = runtime.tasks.map((t) =>
      t.id === taskId
        ? { ...t, status: "aborted" as const, stage: "冲突合并已中止", progress: 100 }
        : t
    );
    const nextBindings = syncBindingsMockStore.get().map((b) =>
      b.id === task.bindingId
        ? {
            ...b,
            state: b.stableState ?? "conflict",
            taskId: undefined,
            locked: false,
            errorMessage: "已中止当前冲突合并，恢复冲突前状态。",
          }
        : b
    );
    const promoted = promoteNextWaitingTask(nextTasks, nextBindings, task.remoteUrl, task.branch);
    const finalBindings = syncBindingsMockStore.set(promoted.bindings);
    const finalRuntime = syncRuntimeMockStore.update((s) => ({
      ...s,
      tasks: promoted.tasks,
    }));
    return {
      bindings: finalBindings,
      tasks: finalRuntime.tasks,
      lastCheckedAt: finalRuntime.lastCheckedAt,
    };
  }

  async executeConflictSync(
    taskId: string
  ): Promise<{ snapshot: SyncWorkspaceSnapshot; previewTaskId?: string }> {
    const runtime = syncRuntimeMockStore.get();
    const session = runtime.conflictSessions[taskId];
    const task = runtime.tasks.find((t) => t.id === taskId);
    const binding = syncBindingsMockStore.get().find((b) => b.id === task?.bindingId);
    if (!session || !task || !binding) {
      throw new Error("冲突会话或绑定不存在");
    }

    if (session.operation === "pull") {
      const nextRuntime = syncRuntimeMockStore.update((s) => ({
        ...s,
        tasks: s.tasks.map((t) =>
          t.id === taskId
            ? { ...t, status: "preview_pending", stage: "合并完成 · 待确认写库", progress: 92 }
            : t
        ),
        pullPreviews: {
          ...s.pullPreviews,
          [taskId]: createPullPreviewFixture(taskId, binding.id, binding.productPath),
        },
      }));
      return {
        snapshot: {
          bindings: syncBindingsMockStore.get(),
          tasks: nextRuntime.tasks,
          lastCheckedAt: nextRuntime.lastCheckedAt,
        },
        previewTaskId: taskId,
      };
    }

    const doneAt = nowTimeLabel();
    const nextTasks = runtime.tasks.map((t) =>
      t.id === taskId
        ? { ...t, status: "succeeded" as const, stage: "冲突已解决并推送 GitLab", progress: 100 }
        : t
    );
    const nextBindings = syncBindingsMockStore.get().map((b) =>
      b.id === binding.id
        ? {
            ...b,
            state: "synced" as const,
            stableState: "synced" as const,
            taskId: undefined,
            operation: undefined,
            aheadCount: 0,
            behindCount: 0,
            syncBaseCommit: b.remoteHeadCommit || b.lastCommitHash,
            localHeadCommit: b.remoteHeadCommit || b.lastCommitHash,
            lastSyncedAt: doneAt,
            locked: false,
            errorMessage: undefined,
          }
        : b
    );
    const promoted = promoteNextWaitingTask(nextTasks, nextBindings, task.remoteUrl, task.branch);
    const finalBindings = syncBindingsMockStore.set(promoted.bindings);
    const finalRuntime = syncRuntimeMockStore.update((s) => ({
      ...s,
      tasks: promoted.tasks,
    }));
    return {
      snapshot: {
        bindings: finalBindings,
        tasks: finalRuntime.tasks,
        lastCheckedAt: finalRuntime.lastCheckedAt,
      },
    };
  }

  async getPullPreview(taskId: string): Promise<PullPreviewData | null> {
    const runtime = syncRuntimeMockStore.get();
    return runtime.pullPreviews[taskId] ?? null;
  }

  async confirmPullWriteback(
    taskId: string,
    options: {
      mode: PullSyncMode;
      selectedModules: readonly string[];
      sharedSelections: Readonly<Record<string, "remote" | "local">>;
      confirmDeleteRedundant: boolean;
    }
  ): Promise<SyncWorkspaceSnapshot> {
    if (options.mode === "full" && !options.confirmDeleteRedundant) {
      throw new Error("全量同步模式下必须显式勾选确认删除 B 端独有冗余词条");
    }
    const runtime = syncRuntimeMockStore.get();
    const task = runtime.tasks.find((t) => t.id === taskId);
    if (!task) {
      throw new Error("待写库任务不存在");
    }
    const doneAt = nowTimeLabel();
    const nextTasks = runtime.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            status: "succeeded" as const,
            stage: `已确认写入（${options.mode === "incremental" ? "增量保留" : "全量覆盖"}）`,
            progress: 100,
          }
        : t
    );
    const nextBindings = syncBindingsMockStore.get().map((b) => {
      if (b.id !== task.bindingId) return b;
      const syncedCommit = b.remoteHeadCommit || b.lastCommitHash;
      return {
        ...b,
        state: "synced" as const,
        stableState: "synced" as const,
        taskId: undefined,
        operation: undefined,
        aheadCount: 0,
        behindCount: 0,
        syncBaseCommit: syncedCommit,
        localHeadCommit: syncedCommit,
        lastSyncedAt: doneAt,
        locked: false,
        errorMessage: undefined,
        recentOperations: [
          {
            id: `op-${Date.now().toString(36)}`,
            operation: "pull" as const,
            status: "succeeded" as const,
            actor: task.createdBy,
            startedAt: task.createdAt,
            finishedAt: doneAt,
            summary: `写入 ${options.selectedModules.length} 个模块（${options.mode === "incremental" ? "增量" : "全量"}）`,
          },
          ...(b.recentOperations ?? []),
        ],
      };
    });
    const promoted = promoteNextWaitingTask(nextTasks, nextBindings, task.remoteUrl, task.branch);
    const finalBindings = syncBindingsMockStore.set(promoted.bindings);
    const finalRuntime = syncRuntimeMockStore.update((s) => ({
      ...s,
      tasks: promoted.tasks,
    }));
    return {
      bindings: finalBindings,
      tasks: finalRuntime.tasks,
      lastCheckedAt: finalRuntime.lastCheckedAt,
    };
  }

  async getHistoryDiff(bindingId: string, baseCommitId?: string): Promise<HistoryDiffResult> {
    const binding = syncBindingsMockStore.get().find((b) => b.id === bindingId);
    if (!binding) {
      throw new Error("未找到对应绑定关系");
    }
    return buildHistoryDiffForBinding(binding, baseCommitId);
  }
}
