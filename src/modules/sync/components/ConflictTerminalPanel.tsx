import { ChevronDown, ChevronUp, Terminal } from "lucide-react";
import { useState } from "react";
import { evaluateTerminalCommand } from "../domain/terminal";
import type { ConflictSession, SyncEffectivePermissions } from "../domain/types";

interface ConflictTerminalPanelProps {
  session: ConflictSession;
  branch: string;
  remoteUrl: string;
  permissions: SyncEffectivePermissions;
  onAppendLogs: (
    logs: readonly { text: string; tone: "info" | "command" | "error" }[]
  ) => Promise<void>;
  onAbortMerge: () => Promise<void>;
}

export function ConflictTerminalPanel({
  session,
  branch,
  remoteUrl,
  permissions,
  onAppendLogs,
  onAbortMerge,
}: ConflictTerminalPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [input, setInput] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const shortcuts = [
    { label: "状态", cmd: "git status" },
    { label: "差异", cmd: "git diff --stat" },
    { label: "获取", cmd: `git fetch origin ${branch}` },
    { label: "历史查询", cmd: `git log --oneline --decorate -n 20 origin/${branch}` },
    { label: "拉取", cmd: `git pull --no-rebase origin ${branch}` },
    { label: "推送", cmd: `git push origin ${branch}` },
    { label: "中止合并", cmd: "git merge --abort" },
  ];

  async function runCommand(cmdText: string) {
    if (!cmdText.trim()) return;
    setCollapsed(false);
    const result = evaluateTerminalCommand({
      command: cmdText,
      branch,
      remoteUrl,
      session,
      permissions,
    });
    setNotice(result.toastMessage ?? null);
    await onAppendLogs(result.logs);
    if (result.action === "abort_merge") {
      await onAbortMerge();
    }
  }

  return (
    <section className="rounded-lg border border-slate-700 bg-slate-900 text-slate-200 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 bg-slate-800 px-3 py-2">
        <div className="flex items-center gap-2 text-[11px] font-semibold">
          <Terminal className="h-3.5 w-3.5 text-emerald-400" />
          <span>Bash · 隔离工作树（白名单 Git）</span>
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
            aria-label={collapsed ? "展开终端" : "折叠终端"}
            onClick={() => setCollapsed((v) => !v)}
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
        <div className="p-3 space-y-2">
          {notice && (
            <div className="rounded bg-rose-950/70 border border-rose-700 px-2.5 py-1 text-[11px] text-rose-200">
              {notice}
            </div>
          )}
          <div
            aria-live="polite"
            className="max-h-28 overflow-y-auto space-y-1 font-mono text-[11px] leading-relaxed"
          >
            {session.terminalLogs.map((line) => (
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
            className="flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="输入白名单 Git 命令（如 git status）"
              aria-label="Git 命令"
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
