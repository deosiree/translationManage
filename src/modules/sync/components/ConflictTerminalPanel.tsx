import { ChevronDown, ChevronUp, Terminal } from "lucide-react";
import { useState } from "react";
import { evaluateTerminalCommand } from "../domain/terminal";
import type { ConflictSession, SyncEffectivePermissions } from "../domain/types";

interface ConflictTerminalPanelProps {
  session: ConflictSession;
  branch: string;
  remoteUrl: string;
  permissions: SyncEffectivePermissions;
  onCollapsedChange: (collapsed: boolean) => void;
  onAppendLogs: (
    logs: readonly { text: string; tone: "info" | "command" | "error" }[]
  ) => Promise<void>;
  onRequestAbortMerge: () => void;
}

export function ConflictTerminalPanel({
  session,
  branch,
  remoteUrl,
  permissions,
  onCollapsedChange,
  onAppendLogs,
  onRequestAbortMerge,
}: ConflictTerminalPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [input, setInput] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [logsCleared, setLogsCleared] = useState(false);

  const shortcuts = [
    { label: "状态", cmd: "git status" },
    { label: "差异", cmd: "git diff --stat" },
    { label: "获取", cmd: `git fetch origin ${branch}` },
    { label: "历史查询", cmd: `git log --oneline --decorate -n 20 origin/${branch}` },
    { label: "合并", cmd: `git merge --no-edit origin/${branch}` },
    { label: "暂存", cmd: `git stash push -u -m "sync/${branch}"` },
    { label: "拉取", cmd: `git pull --no-rebase origin ${branch}` },
    { label: "推送", cmd: `git push origin ${branch}` },
    { label: "中止合并", cmd: "git merge --abort" },
  ];

  async function runCommand(cmdText: string) {
    if (!cmdText.trim()) return;
    if (collapsed) {
      setCollapsed(false);
      onCollapsedChange(false);
    }
    const result = evaluateTerminalCommand({
      command: cmdText,
      branch,
      remoteUrl,
      session,
      permissions,
    });
    setNotice(result.toastMessage ?? null);
    setLogsCleared(false);
    await onAppendLogs(result.logs);
    if (result.action === "abort_merge") {
      onRequestAbortMerge();
    }
  }

  return (
    <section className="h-full min-h-0 flex flex-col rounded-lg border border-slate-700 bg-slate-900 text-slate-200 overflow-hidden">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 bg-slate-800 px-3 py-2">
        <div className="flex items-center gap-2 text-[11px] font-semibold">
          <Terminal className="h-3.5 w-3.5 text-emerald-400" />
          <span>终端 · 隔离工作树（白名单 Git）</span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {shortcuts.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => void runCommand(s.cmd)}
              className="rounded border border-slate-600 bg-slate-700 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-slate-600 cursor-pointer"
            >
              {s.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setLogsCleared(true);
              setNotice(null);
            }}
            className="rounded border border-slate-600 bg-slate-700 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-slate-600 cursor-pointer"
          >
            清空输出
          </button>
          <button
            type="button"
            aria-label={collapsed ? "展开终端" : "折叠终端"}
            onClick={() => {
              const next = !collapsed;
              setCollapsed(next);
              onCollapsedChange(next);
            }}
            className="ml-1 rounded p-1 text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            {collapsed ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="flex-1 min-h-0 flex flex-col p-3 space-y-2 overflow-hidden">
          {notice && (
            <div className="rounded bg-rose-950/70 border border-rose-700 px-2.5 py-1 text-[11px] text-rose-200">
              {notice}
            </div>
          )}
          <div
            aria-live="polite"
            className="min-h-0 flex-1 overflow-y-auto space-y-1 font-mono text-[11px] leading-relaxed"
          >
            {(logsCleared ? [] : session.terminalLogs).map((line) => (
              <div
                key={line.id}
                className={
                  line.tone === "command"
                    ? "text-emerald-300"
                    : line.tone === "error"
                      ? "text-rose-300 whitespace-pre-wrap"
                      : "text-slate-300 whitespace-pre-wrap"
                }
              >
                {line.text}
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cmd = input;
              setInput("");
              void runCommand(cmd);
            }}
            className="shrink-0 flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="输入白名单 Git 命令（如 git status）"
              aria-label="终端命令"
              className="flex-1 rounded border border-slate-600 bg-slate-800 px-2.5 py-1.5 font-mono text-[11px] text-slate-100 focus:border-blue-400 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded bg-blue-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-blue-700 cursor-pointer"
            >
              执行
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
