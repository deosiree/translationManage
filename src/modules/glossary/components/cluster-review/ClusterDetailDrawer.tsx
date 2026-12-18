import { useCallback, useEffect, useMemo, useState } from "react";
import { LANGUAGE_LABELS } from "../../domain/constants";
import type { SimilarityCluster, SimilarityClusterMember } from "../../domain/types";
import { ClusterVirtualMemberList } from "./ClusterVirtualMemberList";

interface ClusterDetailDrawerProps {
  cluster: SimilarityCluster;
  matchedMemberIds: ReadonlySet<string>;
  onClose: () => void;
  onRemoveMembers: (memberIds: string[]) => void;
  onSetDisposition: (disposition: "merge" | "distinguish" | "ignore") => void;
  isDispositionPending: boolean;
}

function getBaselineMember(
  members: SimilarityClusterMember[]
): SimilarityClusterMember | undefined {
  return [...members].sort(
    (left, right) => right.referenceCount - left.referenceCount || left.id.localeCompare(right.id)
  )[0];
}

export function ClusterDetailDrawer({
  cluster,
  matchedMemberIds,
  onClose,
  onRemoveMembers,
  onSetDisposition,
  isDispositionPending,
}: ClusterDetailDrawerProps) {
  const [baselineMemberId, setBaselineMemberId] = useState(
    () => getBaselineMember(cluster.members)?.id ?? ""
  );
  const [selectedMemberIds, setSelectedMemberIds] = useState<ReadonlySet<string>>(() => new Set());
  const [search, setSearch] = useState("");
  const [translationFilter, setTranslationFilter] = useState<string | null>(null);
  const [onlyDifferent, setOnlyDifferent] = useState(false);
  const [renderedMemberCount, setRenderedMemberCount] = useState(0);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const matchedMembers = useMemo(
    () => cluster.members.filter((member) => matchedMemberIds.has(member.id)),
    [cluster.members, matchedMemberIds]
  );
  const baseline =
    cluster.members.find((member) => member.id === baselineMemberId) ??
    getBaselineMember(cluster.members);
  const handleRenderedCountChange = useCallback((count: number) => {
    setRenderedMemberCount(count);
  }, []);
  const signalLabel = cluster.signalType === "same_entity" ? "同实体候选" : "多义待区分";
  const dispositionLabel =
    cluster.status === "pending"
      ? "待处理"
      : cluster.status === "merge"
        ? "已合并"
        : cluster.status === "distinguish"
          ? "已区分"
          : "已忽略";
  const languageLabels = (cluster.languages.length > 0 ? cluster.languages : [cluster.language])
    .map((language) => LANGUAGE_LABELS[language])
    .join("、");
  const translationGroups = useMemo(() => {
    const groups = new Map<string, number>();
    for (const member of matchedMembers) {
      groups.set(member.translate, (groups.get(member.translate) ?? 0) + 1);
    }
    return [...groups].sort(
      ([translationA, countA], [translationB, countB]) =>
        countB - countA || translationA.localeCompare(translationB)
    );
  }, [matchedMembers]);
  const visibleMembers = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return matchedMembers.filter((member) => {
      if (translationFilter !== null && member.translate !== translationFilter) return false;
      if (onlyDifferent && baseline && member.translate === baseline.translate) return false;
      if (
        needle &&
        !`${member.text}\n${member.translate}\n${member.comment}`
          .toLocaleLowerCase()
          .includes(needle)
      ) {
        return false;
      }
      return true;
    });
  }, [baseline, matchedMembers, onlyDifferent, search, translationFilter]);
  const matchedMemberIdsSignature = useMemo(
    () => matchedMembers.map((member) => member.id).join("\u0000"),
    [matchedMembers]
  );
  const resetKey = useMemo(
    () =>
      JSON.stringify([
        cluster.id,
        search,
        translationFilter,
        onlyDifferent,
        baseline?.id,
        matchedMemberIdsSignature,
      ]),
    [baseline?.id, cluster.id, matchedMemberIdsSignature, onlyDifferent, search, translationFilter]
  );

  function toggleMember(memberId: string): void {
    setSelectedMemberIds((current) => {
      const next = new Set(current);
      if (next.has(memberId)) next.delete(memberId);
      else next.add(memberId);
      return next;
    });
  }

  function removeSelectedMembers(): void {
    const memberIds = [...selectedMemberIds].filter((memberId) =>
      cluster.members.some((member) => member.id === memberId)
    );
    if (memberIds.length === 0 || cluster.members.length - memberIds.length < 2) return;
    onRemoveMembers(memberIds);
    setSelectedMemberIds(new Set());
  }

  return (
    <>
      <button
        type="button"
        aria-label="关闭聚类明细抽屉"
        tabIndex={-1}
        className="absolute inset-0 z-10 cursor-default bg-slate-950/25 transition-opacity"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-label={`聚类明细：${baseline?.text ?? cluster.id}`}
        aria-modal="false"
        className="absolute inset-y-0 right-0 z-20 flex w-[min(82%,960px)] min-w-[620px] flex-col gap-3 border-l border-slate-200 bg-white p-4 shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">簇成员明细</h2>
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                {languageLabels}
              </span>
              <span className="text-xs text-slate-500">
                总成员 {cluster.members.length} 条 · 查询命中 {matchedMembers.length} 条
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-600">
              类型：{signalLabel} · 未引用：{cluster.orphanCount} 条 · 状态：{dispositionLabel}
            </p>
            <p className="mt-1 truncate text-xs font-medium text-slate-700" title={baseline?.text}>
              代表词条：{baseline?.text ?? cluster.id}
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭聚类明细抽屉"
            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
            onClick={onClose}
          >
            关闭
          </button>
        </header>

        <section className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2">
          <div className="min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-wide text-blue-700">
              拟合并基准（主词条）
            </div>
            <div className="truncate text-xs font-semibold text-slate-900" title={baseline?.text}>
              {baseline?.text ?? "尚无基准成员"}
              <span className="ml-2 font-mono font-normal text-slate-600">
                {baseline?.translate}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["merge", "distinguish", "ignore"] as const).map((disposition) => (
              <button
                key={disposition}
                type="button"
                disabled={isDispositionPending}
                onClick={() => onSetDisposition(disposition)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {disposition === "merge"
                  ? "合并至基准"
                  : disposition === "distinguish"
                    ? "区分多义"
                    : "忽略此簇"}
              </button>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-[11px] font-medium text-slate-600">
            簇内搜索
            <input
              type="search"
              aria-label="簇内搜索"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-8 rounded-md border border-slate-300 px-2 text-xs font-normal text-slate-800 outline-none focus:border-blue-500"
            />
          </label>
          <label className="flex h-8 items-center gap-2 text-[11px] text-slate-600">
            <input
              type="checkbox"
              checked={onlyDifferent}
              onChange={(event) => setOnlyDifferent(event.target.checked)}
            />
            仅看与基准翻译不同
          </label>
          <button
            type="button"
            disabled={
              selectedMemberIds.size === 0 || cluster.members.length - selectedMemberIds.size < 2
            }
            onClick={removeSelectedMembers}
            title={
              cluster.members.length - selectedMemberIds.size < 2
                ? "移出后至少保留 2 条成员"
                : undefined
            }
            className="h-8 rounded-md bg-rose-600 px-3 text-[11px] font-medium text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            移出本簇（已选 {selectedMemberIds.size} 条）
          </button>
        </div>

        <div className="flex min-h-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={translationFilter === null}
            onClick={() => setTranslationFilter(null)}
            className={`rounded-full border px-2.5 py-1 text-[10px] ${translationFilter === null ? "border-blue-300 bg-blue-50 text-blue-700" : "border-slate-200 text-slate-600"}`}
          >
            全部变体（{matchedMembers.length}）
          </button>
          {translationGroups.map(([translation, count]) => (
            <button
              key={translation}
              type="button"
              aria-pressed={translationFilter === translation}
              onClick={() =>
                setTranslationFilter(translationFilter === translation ? null : translation)
              }
              title={translation}
              className={`max-w-56 truncate rounded-full border px-2.5 py-1 text-[10px] ${translationFilter === translation ? "border-blue-300 bg-blue-50 text-blue-700" : "border-slate-200 text-slate-600"}`}
            >
              {translation}（{count}）
            </button>
          ))}
        </div>

        <ClusterVirtualMemberList
          key={resetKey}
          members={visibleMembers}
          baselineMemberId={baseline?.id ?? ""}
          baselineTranslate={baseline?.translate}
          selectedMemberIds={selectedMemberIds}
          onToggleMember={toggleMember}
          onSetBaseline={setBaselineMemberId}
          onRenderedCountChange={handleRenderedCountChange}
        />
        <footer className="flex items-center justify-between text-[10px] text-slate-500">
          <span>
            当前过滤 {visibleMembers.length} / 查询命中 {matchedMembers.length} 条；跨滚动选择{" "}
            {selectedMemberIds.size} 条
          </span>
          <span>
            当前渲染 {renderedMemberCount} / 总成员 {cluster.members.length} 行
          </span>
        </footer>
      </aside>
    </>
  );
}
