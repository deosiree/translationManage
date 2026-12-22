import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PreTranslateModal } from "@/modules/entries/components/PreTranslateModal";
import { WebAiBatchTab } from "@/modules/entries/components/WebAiBatchTab";
import { DEFAULT_ENTRIES_CONFIG } from "@/modules/entries/domain/configConsume";
import type { EntryRecord } from "@/modules/entries/domain/types";
import type { JiFanDatasetFile } from "@/modules/entries/domain/webAiBatch";

const SAMPLE_DATASET: JiFanDatasetFile = {
  sourceFile: "机翻.xlsx",
  exportedTitle: "词条导出_test",
  totalRows: 10,
  rows: [
    {
      id: "r1",
      entry: "告警项：%1",
      comment: "",
      tag: "RunCheckWidget",
      source: "run_check",
      dict: "",
      en: "",
      ru: "",
      es: "",
    },
    {
      id: "r2",
      entry: "告警项：%1",
      comment: "",
      tag: "RunCheckWidget",
      source: "run_check",
      dict: "",
      en: "",
      ru: "",
      es: "",
    },
    {
      id: "r3",
      entry: "运行库中\n显示顺序",
      comment: "",
      tag: "QObject",
      source: "gui_db_designer",
      dict: "",
      en: "",
      ru: "",
      es: "",
    },
    {
      id: "r4",
      entry: "2、查看当前系统时间: date -u || date 或 timedatectl",
      comment: "",
      tag: "BaseInfoCheckWidget",
      source: "base_info_check",
      dict: "",
      en: "",
      ru: "",
      es: "",
    },
    {
      id: "r5",
      entry: "升级包上传失败：%1",
      comment: "",
      tag: "PkgWidget",
      source: "pkg_mgr",
      dict: "",
      en: "",
      ru: "",
      es: "",
    },
    {
      id: "r6",
      entry: "重新加载参数成功",
      comment: "",
      tag: "SysWidget",
      source: "sys",
      dict: "",
      en: "Successfully reloaded parameters",
      ru: "",
      es: "",
    },
    {
      id: "r7",
      entry: "重新加载参数成功",
      comment: "",
      tag: "SysWidget",
      source: "sys",
      dict: "",
      en: "Successfully reloaded parameters",
      ru: "",
      es: "",
    },
    {
      id: "r8",
      entry: "   ",
      comment: "",
      tag: "Empty",
      source: "empty",
      dict: "",
      en: "",
      ru: "",
      es: "",
    },
    {
      id: "r9",
      entry: "unexpected closing <%1> tag",
      comment: "",
      tag: "Parser",
      source: "parser",
      dict: "",
      en: "unexpected closing <%1> tag",
      ru: "",
      es: "",
    },
    {
      id: "r10",
      entry: "维护包已就绪",
      comment: "",
      tag: "PkgWidget",
      source: "pkg_mgr",
      dict: "",
      en: "",
      ru: "",
      es: "",
    },
  ],
};

function makeRealEntry(
  overrides: Partial<EntryRecord> & { id: string; entry: string }
): EntryRecord {
  const { id, entry, translations: translationOverrides, ...rest } = overrides;
  return {
    id,
    productId: "prod-develop",
    key: `key.${id}`,
    entry,
    entryStatus: "active",
    translateStatus: "untranslated",
    reviewByLanguage: {
      chinese: "pending_review",
      english: "pending_review",
      russian: "pending_review",
      spanish: "pending_review",
      french: "pending_review",
    },
    tag: "MainWindow",
    entrySource: "main_window.ts",
    diFileName: "main_dict",
    comment: "",
    maxByte: 120,
    updater: "tester",
    updatedAt: "2026-12-22 10:00",
    translations: {
      chinese: entry,
      english: "",
      russian: "",
      spanish: "",
      french: "",
      ...translationOverrides,
    },
    ...rest,
  };
}

describe("WebAiBatchTab 五步选型与验证工作台", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("步骤 1 展示 4 个分叉口与 5 路线对比矩阵，并支持快捷跳步", () => {
    render(<WebAiBatchTab initialDataset={SAMPLE_DATASET} />);

    expect(screen.getByRole("tab", { name: /1.*选型总览/ })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(screen.getByText("① 数据预处理与上下文压缩")).toBeInTheDocument();
    expect(screen.getByText("② 批处理调度载体")).toBeInTheDocument();
    expect(screen.getByText("③ AI 供给与调用方式")).toBeInTheDocument();
    expect(screen.getByText("④ 结果校验与回填")).toBeInTheDocument();

    expect(screen.getAllByText("死胡同 · 已证伪")).toHaveLength(3);
    expect(screen.getAllByText("活路 · 同底座")).toHaveLength(2);
    expect(screen.getByText("整表直投免费网页 AI")).toBeInTheDocument();
    expect(screen.getByText("纯人工拆表喂网页 AI")).toBeInTheDocument();
    expect(screen.getByText("个人付费桌面端 AI")).toBeInTheDocument();
    expect(screen.getByText("内置 API Agent（全自动）")).toBeInTheDocument();
    expect(screen.getByText("脚本清洗 + 免费网页 AI（半自动折中）")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "看 Token 账" }));
    expect(screen.getByRole("tab", { name: /3.*付费桌面端 AI/ })).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  it("步骤 2 展示整表直投翻车模拟与 50/100/150 行手工工时账联动", () => {
    render(<WebAiBatchTab initialDataset={SAMPLE_DATASET} />);

    fireEvent.click(screen.getByRole("tab", { name: /2.*网页 AI 极限/ }));
    expect(screen.getByText("6,542 行")).toBeInTheDocument();
    expect(screen.getByText("约 47 万字符")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "模拟直接甩整表给网页 AI" }));
    expect(screen.getByText("第 92 行")).toBeInTheDocument();
    expect(screen.getByText(/自第 92 行起译文与原文静默串行/)).toBeInTheDocument();
    expect(screen.getByText(/date -u \|\| date/)).toBeInTheDocument();
    expect(screen.getByText(/%1 占位符丢失/)).toBeInTheDocument();
    expect(screen.getByText(/以下省略 6,404 行/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "查看原因拆解" }));
    expect(screen.getByText("输出 Token 硬天花板")).toBeInTheDocument();

    expect(screen.getByText("66 份")).toBeInTheDocument();
    expect(screen.getByText("132 次")).toBeInTheDocument();
    expect(screen.queryByText("为什么不直接做内置全自动 AI Agent？")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "50 行/份" }));
    expect(screen.getByText("131 份")).toBeInTheDocument();
    expect(screen.getByText("262 次")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "150 行/份" }));
    expect(screen.getByText("44 份")).toBeInTheDocument();
    expect(screen.getByText("88 次")).toBeInTheDocument();
  });

  it("步骤 3 展示纯内容与桌面 Agent Token 对比及 ~$20/月 会员门槛", () => {
    render(<WebAiBatchTab initialDataset={SAMPLE_DATASET} />);

    fireEvent.click(screen.getByRole("tab", { name: /3.*付费桌面端 AI/ }));
    expect(screen.getByText(/31～43 万 Tokens/)).toBeInTheDocument();
    expect(screen.getByText(/150～350 万 Tokens \/ 次/)).toBeInTheDocument();
    expect(screen.getByText(/~\$20 \/ 月会员/)).toBeInTheDocument();
    expect(screen.getByText("全员安装客户端与环境门槛")).toBeInTheDocument();
    expect(screen.getByText("自费订阅与配额冷却不可控")).toBeInTheDocument();
    expect(screen.getByText("操作习惯与数据合规审批风险")).toBeInTheDocument();
  });

  it("步骤 4 切换频次、周期与 API Key 供给联动更新，并可展开 5 条 OPS 工单", () => {
    render(<WebAiBatchTab initialDataset={SAMPLE_DATASET} />);

    fireEvent.click(screen.getByRole("tab", { name: /4.*两条活路天平/ }));
    expect(screen.getByText(/当前频次建议：先落「半自动折中底座」/)).toBeInTheDocument();
    expect(screen.getByText(/公司统一 Key：单次纯内容 API 费用极低/)).toBeInTheDocument();
    expect(screen.getByText("0 返工同底座架构")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /用户自备个人 API Key/ }));
    expect(screen.getByText(/用户自备个人 Key：只省下极小的公司 API 账单/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "1 年" }));
    expect(screen.getByText("4 次")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /高频：多产品每周跑批/ }));
    expect(screen.getByText("52 次")).toBeInTheDocument();
    expect(screen.getByText(/当前高频场景：内置 API Agent 进入正 ROI 区间/)).toBeInTheDocument();

    expect(screen.queryByText("OPS-01")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /模拟 1 季度内置 Agent 运维工单/ }));
    expect(screen.getByText("OPS-01")).toBeInTheDocument();
    expect(screen.getByText("OPS-02")).toBeInTheDocument();
    expect(screen.getByText("OPS-03")).toBeInTheDocument();
    expect(screen.getByText("OPS-04")).toBeInTheDocument();
    expect(screen.getByText("OPS-05")).toBeInTheDocument();
  });

  it("步骤 5 展示去重漏斗、架构预留说明条，并完整演示豆包全绿保存、元宝自动修复与故障拦截补漏", () => {
    render(<WebAiBatchTab initialDataset={SAMPLE_DATASET} />);

    fireEvent.click(screen.getByRole("tab", { name: /5.*6,542 条工作台/ }));

    expect(
      screen.getByText(/当前由免费网页 AI 承接推理，未来高频可无缝切换为 API 适配器/)
    ).toBeInTheDocument();

    // 去重统计：10 原始行 → 9 有效 → 7 唯一任务，省 2 条
    expect(screen.getByText("10 原始行")).toBeInTheDocument();
    expect(screen.getByText("9 有效")).toBeInTheDocument();
    expect(screen.getByText("7 唯一任务")).toBeInTheDocument();
    expect(screen.getByText(/省 2 条/)).toBeInTheDocument();

    // 平台徽章
    expect(screen.getByText("免登录首选")).toBeInTheDocument();
    expect(screen.getByText("免登录，自动修 \\\\n")).toBeInTheDocument();
    expect(screen.getByText("强制登录")).toBeInTheDocument();

    // 豆包全绿 + 保存进度写入 localStorage
    const exportButton = screen.getByRole("button", { name: /导出已通过扇出 CSV/ });
    expect(exportButton).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "填入豆包实测样本（全绿）" }));
    expect(screen.getByText("通过 5")).toBeInTheDocument();
    expect(screen.getByText("失败 0")).toBeInTheDocument();
    expect(screen.getByText("缺失 0")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "复制补漏包 Prompt" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "保存本批进度" }));
    const rawSaved = window.localStorage.getItem("tm_web_ai_batch_progress_v1");
    expect(rawSaved).not.toBeNull();
    const parsedSaved = JSON.parse(rawSaved ?? "{}") as Record<
      string,
      { passedCount: number; translationsByTaskKey: Record<string, unknown> }
    >;
    const savedEntries = Object.values(parsedSaved);
    expect(savedEntries).toHaveLength(1);
    expect(savedEntries[0]?.passedCount).toBe(5);
    expect(exportButton).not.toBeDisabled();

    // 元宝实测样本：触发 \\n 自动修复且全部通过
    fireEvent.click(screen.getByRole("button", { name: /填入元宝实测样本/ }));
    expect(screen.getByText("通过 5")).toBeInTheDocument();
    expect(screen.getByText(/已自动修复元宝 \\\\n 双转义 [1-9]\d* 处/)).toBeInTheDocument();

    // 故障样本：拦截失败/缺失并启用补漏包按钮
    fireEvent.click(screen.getByRole("button", { name: /填入故障样本/ }));
    expect(screen.getByText(/缺失 [1-9]\d*/)).toBeInTheDocument();
    expect(screen.getByText(/失败 [1-9]\d*/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "复制补漏包 Prompt" })).not.toBeDisabled();
  });

  it("未传 initialDataset 时拉取失败显示重试态且重试后可恢复", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new Error("网络断开"))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(SAMPLE_DATASET), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );

    render(<WebAiBatchTab />);
    fireEvent.click(screen.getByRole("tab", { name: /5.*6,542 条工作台/ }));

    await waitFor(() => expect(screen.getByText(/词条数据加载失败/)).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "重试加载" }));

    await waitFor(() => expect(screen.getByText("7 唯一任务")).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("传入真实词条时步骤 5 使用真实筛选结果且不拉取 Mock，进度与演示数据隔离", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    window.localStorage.setItem(
      "tm_web_ai_batch_progress_v1",
      JSON.stringify({
        "demo-batch": {
          batchId: "demo-batch",
          kind: "trilingual",
          savedAt: "2026-12-22T00:00:00.000Z",
          passedCount: 1,
          totalCount: 1,
          autoFixedNewlineCount: 0,
          translationsByTaskKey: {},
        },
      })
    );

    const realEntries = [
      makeRealEntry({ id: "prod-develop-entry-0001", entry: "告警项：%1" }),
      makeRealEntry({ id: "prod-develop-entry-0002", entry: "告警项：%1" }),
      makeRealEntry({ id: "prod-develop-entry-0003", entry: "运行库中\n显示顺序" }),
    ];

    render(<WebAiBatchTab sourceEntries={realEntries} sourceLabel="已勾选 3 条词条" />);
    fireEvent.click(screen.getByRole("tab", { name: /5.*6,542 条工作台/ }));

    expect(screen.getByText(/当前真实词条范围（已勾选 3 条词条）/)).toBeInTheDocument();
    expect(screen.getByText("3 原始行")).toBeInTheDocument();
    expect(screen.getByText("3 有效")).toBeInTheDocument();
    expect(screen.getByText("2 唯一任务")).toBeInTheDocument();
    expect(screen.getByText(/省 1 条/)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

    const exportButton = screen.getByRole("button", { name: /导出已通过扇出 CSV/ });
    expect(exportButton).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "填入豆包实测样本（全绿）" }));
    expect(screen.getByText("通过 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "保存本批进度" }));

    const realStorageKeys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key?.startsWith("tm_web_ai_batch_progress_v1:real:")) realStorageKeys.push(key);
    }
    expect(realStorageKeys).toHaveLength(1);
    const baseSaved = JSON.parse(
      window.localStorage.getItem("tm_web_ai_batch_progress_v1") ?? "{}"
    ) as Record<string, unknown>;
    expect(Object.keys(baseSaved)).toEqual(["demo-batch"]);
    expect(exportButton).not.toBeDisabled();
  });

  it("真实词条为空范围时展示明确空态且不拉取演示 Mock", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<WebAiBatchTab sourceEntries={[]} sourceLabel="当前筛选全部 0 条词条" />);

    fireEvent.click(screen.getByRole("tab", { name: /5.*6,542 条工作台/ }));

    expect(screen.getByText(/当前词条范围内没有可预翻译的有效词条/)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("PreTranslateModal 将当前作用域真实词条透传给网页 AI 工作台", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const entry = makeRealEntry({
      id: "prod-develop-entry-0009",
      entry: "升级包上传失败：%1",
    });

    render(
      <PreTranslateModal
        open
        scope={{ kind: "selection", count: 1, mode: "include" }}
        scopeEntries={[entry]}
        submitting={false}
        canReview
        configView={DEFAULT_ENTRIES_CONFIG}
        blankPolicyDisabled={false}
        stage="form"
        conflicts={[]}
        keptBlankCount={0}
        onPreview={async () => undefined}
        onApply={async () => undefined}
        onClose={() => undefined}
      />
    );

    fireEvent.click(screen.getByRole("tab", { name: "基于 AI（网页协作）" }));
    fireEvent.click(screen.getByRole("tab", { name: /5.*6,542 条工作台/ }));

    expect(screen.getByText(/当前真实词条范围（已勾选 1 条词条）/)).toBeInTheDocument();
    expect(screen.getByText("1 原始行")).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
