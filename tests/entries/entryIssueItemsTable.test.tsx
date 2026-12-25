import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { type RefObject, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  EntryTable,
  type EntryTableHandle,
  type EntryTableProps,
} from "@/modules/entries/components/EntryTable";
import type { EntryIssueItem, EntryRecord } from "@/modules/entries/domain/types";
import { type AggregateGroup, groupRows } from "@/shared/aggregate";

function makeEntry(id: string, overrides: Partial<EntryRecord> = {}): EntryRecord {
  return {
    id,
    productId: "prod-test",
    key: `key.${id}`,
    entry: `词条-${id}`,
    entryStatus: "active",
    translateStatus: "translated",
    reviewByLanguage: {
      english: "approved",
      russian: "approved",
      spanish: "approved",
      french: "approved",
      chinese: "approved",
    },
    tag: "ui",
    entrySource: "common.ts",
    diFileName: "common_dict",
    comment: "注释",
    maxByte: 120,
    updater: "张工",
    updatedAt: "2026-12-01 10:00",
    translations: {
      english: `English ${id}`,
      russian: `Русский ${id}`,
      spanish: `Español ${id}`,
      french: `Français ${id}`,
      chinese: `中文 ${id}`,
    },
    ...overrides,
  };
}

const ISSUES: EntryIssueItem[] = [
  {
    ruleId: "missing_translation",
    ruleLabel: "缺少翻译",
    languages: ["russian", "spanish"],
    reason: "必需语言译文缺失或聚合文本为空。",
  },
  {
    ruleId: "consecutive_spaces",
    ruleLabel: "连续空格",
    languages: ["english"],
    reason: "包含多个连续空格。",
  },
];

interface HarnessProps {
  items: readonly EntryRecord[];
  tableRef?: RefObject<EntryTableHandle | null>;
  overrides?: Partial<EntryTableProps>;
}

function Harness({ items, tableRef, overrides }: HarnessProps) {
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  return (
    <EntryTable
      ref={tableRef}
      items={items}
      total={items.length}
      page={1}
      pageSize={20}
      loading={false}
      selection={new Map()}
      headerCheckState="unchecked"
      visibleColumns={[
        "index",
        "entry",
        "english",
        "russian",
        "spanish",
        "french",
        "chinese",
        "issueItems",
        "diff:english",
      ]}
      editingEntryId={editingEntryId}
      savingInline={false}
      canEdit
      aggregateFields={null}
      onToggleSelectAll={() => undefined}
      onToggleRow={() => undefined}
      onStartEdit={(row) => setEditingEntryId(`${row.productId}::${row.id}`)}
      onCancelEdit={() => setEditingEntryId(null)}
      onSaveEdit={async () => undefined}
      onSinglePreTranslate={() => undefined}
      onPageChange={() => undefined}
      onPageSizeChange={() => undefined}
      {...overrides}
    />
  );
}

describe("entries EntryTable issue items and editing interactions", () => {
  it("shows the issue items column after translations and before change status, with summary text and full tooltip", () => {
    const longText = Array.from({ length: 8 }, (_, index) => `line ${index + 1}`).join("\n");
    const items = [
      makeEntry("1", {
        entry: longText,
        issueItems: ISSUES,
      }),
      makeEntry("2", { issueItems: [] }),
    ];
    render(<Harness items={items} />);

    const headers = Array.from(document.querySelectorAll("thead th")).map((th) =>
      th.textContent?.trim()
    );
    expect(headers.indexOf("问题项")).toBeGreaterThan(headers.indexOf("中文翻译"));
    expect(headers.indexOf("问题项")).toBeLessThan(headers.indexOf("英文变更状态"));

    const rows = screen.getAllByRole("row").slice(1);
    const firstIssueCell = rows[0]?.querySelector('td[data-issue-items="true"]');
    expect(firstIssueCell).not.toBeNull();
    if (firstIssueCell) {
      const span = firstIssueCell.querySelector("span");
      expect(span?.textContent).toBe("俄文、西文：缺少翻译\n英文：连续空格");
      expect(span?.getAttribute("title")).toBe(
        "俄文、西文：缺少翻译（必需语言译文缺失或聚合文本为空。）\n英文：连续空格（包含多个连续空格。）"
      );
    }
    const secondIssueCell = rows[1]?.querySelector('td[data-issue-items="true"]');
    const secondSpan = secondIssueCell?.querySelector("span");
    expect(secondSpan?.textContent).toBe("-");
    expect(secondSpan?.getAttribute("title")).toBeNull();

    const clampedEntry = rows[0]?.querySelectorAll("td")[2]?.querySelector("span");
    expect(clampedEntry?.getAttribute("title")).toBe(longText);
    expect(clampedEntry).toHaveClass("line-clamp-5", "break-words", "[overflow-wrap:anywhere]");
    expect(clampedEntry).toHaveStyle({ WebkitLineClamp: "5" });
  });

  it("removes inline edit buttons and enters row edit via double click with 5-row textareas", async () => {
    const items = [makeEntry("1"), makeEntry("2")];
    const onSaveEdit = vi.fn(async () => undefined);
    render(<Harness items={items} overrides={{ onSaveEdit }} />);

    expect(screen.queryByRole("button", { name: "编辑" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "编辑组" })).not.toBeInTheDocument();

    // 双击交互元素不触发编辑
    fireEvent.doubleClick(screen.getByLabelText("选择词条 词条-1"));
    expect(screen.queryByLabelText("编辑英文翻译")).not.toBeInTheDocument();

    const firstRow = screen.getAllByRole("row")[1];
    if (!firstRow) throw new Error("Expected first row");
    fireEvent.doubleClick(firstRow);
    expect(screen.queryByLabelText("编辑 Comment")).not.toBeInTheDocument();
    const textarea = screen.getByLabelText("编辑英文翻译");
    expect(textarea.tagName).toBe("TEXTAREA");
    expect(textarea).toHaveAttribute("rows", "5");
    expect(textarea).toHaveStyle({ resize: "none" });
    expect(textarea).toHaveClass("max-h-20", "overflow-y-auto", "resize-none");
    expect(within(firstRow).getByRole("button", { name: "保存" })).toBeInTheDocument();
    expect(within(firstRow).getByRole("button", { name: "取消" })).toBeInTheDocument();

    // 未改动直接保存退出，不触发写入
    fireEvent.click(within(firstRow).getByRole("button", { name: "保存" }));
    expect(onSaveEdit).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("编辑英文翻译")).not.toBeInTheDocument();

    fireEvent.doubleClick(firstRow);
    fireEvent.change(screen.getByLabelText("编辑英文翻译"), {
      target: { value: "Changed English" },
    });
    await act(async () => {
      fireEvent.click(within(firstRow).getByRole("button", { name: "保存" }));
    });
    expect(onSaveEdit).toHaveBeenCalledWith(items[0], {
      translations: { english: "Changed English" },
    });
  });

  it("enters group edit by double click and writes back to all entries in the group", async () => {
    const items = [makeEntry("1"), makeEntry("2")];
    const groups: AggregateGroup<EntryRecord>[] = groupRows(items, ["tag"]);
    const onSaveGroupEdit = vi.fn(async () => undefined);
    render(
      <Harness
        items={items}
        overrides={{
          aggregateFields: ["tag"],
          pageGroups: groups,
          allGroups: groups,
          displayTotal: groups.length,
          onSaveGroupEdit,
          onOpenGroupDetail: () => undefined,
        }}
      />
    );

    expect(screen.queryByRole("button", { name: "编辑组" })).not.toBeInTheDocument();
    const groupRow = screen.getAllByRole("row")[1];
    if (!groupRow) throw new Error("Expected group row");
    fireEvent.doubleClick(groupRow);
    const textarea = screen.getByLabelText("编辑组内英文翻译");
    expect(textarea).toHaveAttribute("rows", "5");
    fireEvent.change(textarea, { target: { value: "Group English" } });
    await act(async () => {
      fireEvent.click(within(groupRow).getByRole("button", { name: "保存" }));
    });
    expect(onSaveGroupEdit).toHaveBeenCalledWith(items, {
      translations: { english: "Group English" },
    });
  });

  it("batch edits selected entries and selected aggregate groups through the table handle", async () => {
    const items = [makeEntry("1"), makeEntry("2")];
    const selected = items[0];
    if (!selected) throw new Error("Expected first entry");
    const ref: RefObject<EntryTableHandle | null> = { current: null };
    const onSaveBatchEdits = vi.fn(async () => undefined);
    const onBatchEditingChange = vi.fn();
    const { rerender } = render(
      <Harness
        items={items}
        tableRef={ref}
        overrides={{
          selectedEntries: [selected],
          onSaveBatchEdits,
          onBatchEditingChange,
        }}
      />
    );

    act(() => {
      expect(ref.current?.startBatchEdit()).toBe(true);
    });
    expect(onBatchEditingChange).toHaveBeenCalledWith(true);
    expect(ref.current?.isBatchEditing()).toBe(true);
    fireEvent.change(screen.getByLabelText("编辑英文翻译"), {
      target: { value: "Batch English" },
    });
    await act(async () => {
      await ref.current?.saveBatchEdit();
    });
    expect(onSaveBatchEdits).toHaveBeenCalledWith([
      { entries: [items[0]], translations: { english: "Batch English" } },
    ]);
    expect(ref.current?.isBatchEditing()).toBe(false);

    // 聚合视图批量编辑所选聚合组
    const groups = groupRows(items, ["tag"]);
    const selectedGroupKeys = new Set(groups.map((group) => group.groupKey));
    const groupSave = vi.fn(async () => undefined);
    rerender(
      <Harness
        items={items}
        tableRef={ref}
        overrides={{
          aggregateFields: ["tag"],
          pageGroups: groups,
          allGroups: groups,
          selectedGroupKeys,
          onSaveBatchEdits: groupSave,
        }}
      />
    );
    act(() => {
      expect(ref.current?.startBatchEdit()).toBe(true);
    });
    fireEvent.change(screen.getByLabelText("编辑组内英文翻译"), {
      target: { value: "Batch Group English" },
    });
    await act(async () => {
      await ref.current?.saveBatchEdit();
    });
    expect(groupSave).toHaveBeenCalledWith([
      { entries: items, translations: { english: "Batch Group English" } },
    ]);

    // 取消批量编辑丢弃草稿
    act(() => {
      ref.current?.startBatchEdit();
    });
    expect(ref.current?.isBatchEditing()).toBe(true);
    act(() => {
      ref.current?.cancelBatchEdit();
    });
    expect(ref.current?.isBatchEditing()).toBe(false);
  });
});
