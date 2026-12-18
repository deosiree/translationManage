import { useEffect, useMemo, useState } from "react";
import type { SimilarityClusterMember } from "../../domain/types";

const ROW_HEIGHT = 42;
const OVERSCAN = 5;
const VIEWPORT_HEIGHT = 360;

interface ClusterVirtualMemberListProps {
  members: SimilarityClusterMember[];
  baselineMemberId: string;
  baselineTranslate: string | undefined;
  selectedMemberIds: ReadonlySet<string>;
  onToggleMember: (memberId: string) => void;
  onSetBaseline: (memberId: string) => void;
  onRenderedCountChange: (count: number) => void;
}

export function ClusterVirtualMemberList({
  members,
  baselineMemberId,
  baselineTranslate,
  selectedMemberIds,
  onToggleMember,
  onSetBaseline,
  onRenderedCountChange,
}: ClusterVirtualMemberListProps) {
  const [scrollTop, setScrollTop] = useState(0);
  const visibleRange = useMemo(() => {
    const visibleCount = Math.ceil(VIEWPORT_HEIGHT / ROW_HEIGHT) + OVERSCAN * 2;
    const start = Math.max(
      0,
      Math.min(Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN, members.length - visibleCount)
    );
    return { start, end: Math.min(members.length, start + visibleCount) };
  }, [members.length, scrollTop]);
  const visibleMembers = members.slice(visibleRange.start, visibleRange.end);

  useEffect(() => {
    onRenderedCountChange(visibleMembers.length);
  }, [onRenderedCountChange, visibleMembers.length]);

  return (
    <div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-slate-200">
      <div className="grid grid-cols-[32px_minmax(120px,1fr)_minmax(140px,1.2fr)_64px_80px] items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 text-[11px] font-medium text-slate-600">
        <span aria-hidden="true" />
        <span>词条</span>
        <span>翻译</span>
        <span>引用数</span>
        <span>基准</span>
      </div>
      <section
        aria-label={`簇成员，共 ${members.length} 条`}
        className="overflow-auto overscroll-contain"
        style={{ height: VIEWPORT_HEIGHT }}
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      >
        <div style={{ height: visibleRange.start * ROW_HEIGHT }} aria-hidden="true" />
        {visibleMembers.map((member) => {
          const isBaseline = member.id === baselineMemberId;
          const differsFromBaseline = Boolean(
            baselineTranslate && member.translate !== baselineTranslate
          );
          return (
            <div
              key={member.id}
              className={`grid grid-cols-[32px_minmax(120px,1fr)_minmax(140px,1.2fr)_64px_80px] items-center gap-2 border-b border-slate-100 px-3 text-xs ${
                differsFromBaseline ? "bg-amber-50/70" : "bg-white"
              }`}
              style={{ height: ROW_HEIGHT }}
            >
              <input
                type="checkbox"
                aria-label={`选择成员 ${member.text}`}
                checked={selectedMemberIds.has(member.id)}
                onChange={() => onToggleMember(member.id)}
              />
              <span className="truncate font-medium text-slate-900" title={member.text}>
                {member.text}
              </span>
              <span className="truncate font-mono text-slate-700" title={member.translate}>
                {member.translate}
              </span>
              <span className="tabular-nums text-slate-600">{member.referenceCount}</span>
              {isBaseline ? (
                <span className="text-[10px] font-semibold text-blue-700">当前基准</span>
              ) : (
                <button
                  type="button"
                  className="text-left text-[10px] text-blue-700 hover:underline"
                  onClick={() => onSetBaseline(member.id)}
                >
                  设为基准
                </button>
              )}
            </div>
          );
        })}
        <div
          style={{ height: (members.length - visibleRange.end) * ROW_HEIGHT }}
          aria-hidden="true"
        />
      </section>
    </div>
  );
}
