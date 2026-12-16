import type { ConflictSession, SyncEffectivePermissions } from "./types";

export interface TerminalCommandEvaluation {
  allowed: boolean;
  logs: { text: string; tone: "info" | "command" | "error" }[];
  action?: "abort_merge";
  toastMessage?: string;
}

const FORBIDDEN_SHELL_META = /[|&;<>`$()\\]/;

const ALLOWED_EXACT = new Set([
  "git status",
  "git diff --stat",
  "git stash list",
  "git merge --abort",
]);

export function isAllowedGitCommand(raw: string): boolean {
  const cmd = raw.trim();
  if (!cmd || FORBIDDEN_SHELL_META.test(cmd)) {
    return false;
  }
  if (ALLOWED_EXACT.has(cmd)) {
    return true;
  }
  if (/^git fetch origin [\w./-]+$/.test(cmd)) return true;
  if (/^git log --oneline --decorate -n \d+ origin\/[\w./-]+$/.test(cmd)) return true;
  if (/^git pull --no-rebase origin [\w./-]+$/.test(cmd)) return true;
  if (/^git push origin [\w./-]+$/.test(cmd)) return true;
  if (/^git merge --no-edit origin\/[\w./-]+$/.test(cmd)) return true;
  if (/^git stash( push -u)?$/.test(cmd)) return true;
  if (/^git stash push -u -m "[\w ./:-]+"$/.test(cmd)) return true;
  return false;
}

export function evaluateTerminalCommand(params: {
  command: string;
  branch: string;
  remoteUrl: string;
  session: ConflictSession;
  permissions: SyncEffectivePermissions;
}): TerminalCommandEvaluation {
  const cmd = params.command.trim();
  const cmdLog = { text: `$ ${cmd}`, tone: "command" as const };

  if (!params.permissions.canConflict) {
    return {
      allowed: false,
      logs: [
        cmdLog,
        { text: "拒绝执行：当前账号缺少冲突处理权限（sync:conflict）。", tone: "error" },
      ],
      toastMessage: "当前账号没有冲突处理权限",
    };
  }

  if (!isAllowedGitCommand(cmd)) {
    return {
      allowed: false,
      logs: [
        cmdLog,
        {
          text: "拒绝执行：仅允许白名单 Git 命令；不支持任意 Bash、管道（|）、重定向（>）或命令串联（&& / ;）。",
          tone: "error",
        },
      ],
      toastMessage: "命令不在白名单中",
    };
  }

  const requiresSyncPerm =
    cmd.startsWith("git pull") || cmd.startsWith("git push") || cmd.startsWith("git fetch");
  if (requiresSyncPerm && !params.permissions.canSync) {
    return {
      allowed: false,
      logs: [cmdLog, { text: "拒绝执行：当前账号缺少推拉权限（sync:execute）。", tone: "error" }],
      toastMessage: "缺少推拉权限",
    };
  }

  if (cmd.startsWith("git push") && params.session.operation === "pull") {
    return {
      allowed: false,
      logs: [
        cmdLog,
        {
          text: "拒绝执行：当前绑定正在执行拉取（Pull）冲突合并，禁止并行推送。",
          tone: "error",
        },
      ],
      toastMessage: "Pull 流水线期间禁止执行 git push",
    };
  }

  const unresolvedFiles = params.session.files.filter((f) => !f.completed).map((f) => f.path);

  if (cmd === "git status") {
    const output =
      unresolvedFiles.length > 0
        ? `On branch ${params.branch}\nYou have unmerged paths:\n  ${unresolvedFiles.join("\n  ")}`
        : `On branch ${params.branch}\nAll conflicts fixed but you are still merging.\n  (use "同步" to conclude merge)`;
    return { allowed: true, logs: [cmdLog, { text: output, tone: "info" }] };
  }

  if (cmd === "git diff --stat") {
    const summary = params.session.files
      .map((f) => ` ${f.path} | ${f.blocks.length} blocks, ${f.entries.length} entries`)
      .join("\n");
    return {
      allowed: true,
      logs: [
        cmdLog,
        {
          text: `${summary}\n ${params.session.files.length} files in merge session`,
          tone: "info",
        },
      ],
    };
  }

  if (cmd.startsWith("git fetch")) {
    return {
      allowed: true,
      logs: [
        cmdLog,
        {
          text: `From ${params.remoteUrl}\n * branch ${params.branch} -> FETCH_HEAD`,
          tone: "info",
        },
      ],
    };
  }

  if (cmd.startsWith("git log")) {
    return {
      allowed: true,
      logs: [
        cmdLog,
        {
          text: `9d7f031 (origin/${params.branch}) feat(i18n): 更新告警与连接提示\n75a3c18 fix(i18n): 修正俄语占位符顺序\n4ac128d chore(i18n): 同步公共词条`,
          tone: "info",
        },
      ],
    };
  }

  if (cmd === "git merge --abort") {
    return {
      allowed: true,
      action: "abort_merge",
      logs: [
        cmdLog,
        { text: "等待确认：中止合并会丢弃当前合并结果并恢复冲突前工作区。", tone: "info" },
      ],
    };
  }

  if (cmd === "git stash list") {
    return {
      allowed: true,
      logs: [cmdLog, { text: "No stash entries found.", tone: "info" }],
    };
  }

  if (cmd.startsWith("git stash")) {
    return {
      allowed: true,
      logs: [
        cmdLog,
        {
          text: `Saved working directory and index state WIP on ${params.branch} (including untracked files).`,
          tone: "info",
        },
      ],
    };
  }

  if (cmd.startsWith("git pull")) {
    return {
      allowed: true,
      logs: [
        cmdLog,
        {
          text:
            unresolvedFiles.length > 0
              ? "error: Pulling is not possible because you have unmerged files."
              : `From ${params.remoteUrl}\n * branch ${params.branch} -> FETCH_HEAD\nAlready up to date.`,
          tone: unresolvedFiles.length > 0 ? "error" : "info",
        },
      ],
    };
  }

  if (cmd.startsWith("git push")) {
    return {
      allowed: true,
      logs: [
        cmdLog,
        {
          text: `To ${params.remoteUrl}\n ! [rejected] ${params.branch} -> ${params.branch} (请先完成工作台合并后点击同步)`,
          tone: "error",
        },
      ],
    };
  }

  return {
    allowed: true,
    logs: [cmdLog, { text: "Command executed in isolated Mock worktree.", tone: "info" }],
  };
}
