import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UTF8_BOM } from "@/modules/public-entries/domain/csvCodec";
import { PublicEntriesPage } from "@/modules/public-entries/pages/PublicEntriesPage";
import { resetAllMockStores } from "@/shared/mock/storage";

function makeBomFile(csvText: string, fileName = "import.csv"): File {
  const body = new TextEncoder().encode(csvText);
  const bytes = new Uint8Array(UTF8_BOM.length + body.length);
  bytes.set(UTF8_BOM, 0);
  bytes.set(body, UTF8_BOM.length);
  return new File([bytes.slice().buffer], fileName, { type: "text/csv" });
}

function makeRawFile(bytes: Uint8Array, fileName: string, type = "text/csv"): File {
  return new File([bytes.slice().buffer], fileName, { type });
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <PublicEntriesPage />
    </QueryClientProvider>
  );
}

describe("PublicEntriesPage (simplified entries workspace)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAllMockStores();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetAllMockStores();
  });

  it("renders default simplified column order without git/review/product-tree/cluster controls and has no native select", async () => {
    const { container } = renderPage();
    expect(await screen.findByText("Breaker Opening Interlock")).toBeInTheDocument();

    const headers = within(screen.getByRole("table"))
      .getAllByRole("columnheader")
      .map((th) => th.textContent?.trim());
    // 首列为全选框列，随后默认列序与词条管理一致
    expect(headers.slice(1)).toEqual([
      "序号",
      "Comment",
      "词条",
      "英文翻译",
      "俄文翻译",
      "西文翻译",
      "法文翻译",
      "中文翻译",
      "操作",
    ]);

    // 不存在原生 <select>
    expect(container.querySelectorAll("select")).toHaveLength(0);

    // 职责收敛：无 Git/审批/聚类/产品树控件
    for (const forbidden of [
      "拉取",
      "推送",
      "同步",
      "冲突",
      "历史版本比对",
      "审批",
      "审核状态",
      "聚类分析",
      "产品树",
    ]) {
      expect(screen.queryByRole("button", { name: forbidden })).not.toBeInTheDocument();
    }
    expect(screen.queryByText(/审核状态/)).not.toBeInTheDocument();

    // 列设置可开启可选列
    fireEvent.click(screen.getByRole("button", { name: "列设置" }));
    fireEvent.click(screen.getByLabelText("显示列 tag"));
    fireEvent.click(screen.getByLabelText("显示列 词条状态"));
    expect(screen.getByRole("columnheader", { name: "tag" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "词条状态" })).toBeInTheDocument();
  });

  it("supports create (including duplicate composite key error), edit, and single/batch delete with confirm", async () => {
    renderPage();
    expect(await screen.findByText("Breaker Opening Interlock")).toBeInTheDocument();

    // 新增词条
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    const createDialog = screen.getByRole("dialog", { name: "新增公共词条" });
    fireEvent.change(within(createDialog).getByLabelText("词条"), {
      target: { value: "电压越上限" },
    });
    fireEvent.change(within(createDialog).getByLabelText("Comment"), {
      target: { value: "遥测告警" },
    });
    fireEvent.change(within(createDialog).getByLabelText("英文翻译"), {
      target: { value: "Over Voltage Alarm" },
    });
    fireEvent.click(within(createDialog).getByRole("button", { name: "保存" }));

    expect(await screen.findByText("电压越上限")).toBeInTheDocument();

    // 重复复合主键提交提示错误
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    const dupDialog = screen.getByRole("dialog", { name: "新增公共词条" });
    fireEvent.change(within(dupDialog).getByLabelText("词条"), {
      target: { value: "电压越上限" },
    });
    fireEvent.change(within(dupDialog).getByLabelText("Comment"), {
      target: { value: "遥测告警" },
    });
    fireEvent.change(within(dupDialog).getByLabelText("英文翻译"), {
      target: { value: "Dup" },
    });
    fireEvent.click(within(dupDialog).getByRole("button", { name: "保存" }));
    expect(await within(dupDialog).findByRole("alert")).toHaveTextContent("已存在");
    fireEvent.click(within(dupDialog).getByRole("button", { name: "取消" }));

    // 编辑刚刚新增的行
    const targetRow = screen.getByText("电压越上限").closest("tr");
    expect(targetRow).not.toBeNull();
    if (!targetRow) return;
    fireEvent.click(within(targetRow).getByRole("button", { name: "编辑" }));
    const editDialog = screen.getByRole("dialog", { name: "编辑公共词条" });
    fireEvent.change(within(editDialog).getByLabelText("英文翻译"), {
      target: { value: "Voltage High Limit Alarm" },
    });
    fireEvent.click(within(editDialog).getByRole("button", { name: "保存" }));
    expect(await screen.findByText("Voltage High Limit Alarm")).toBeInTheDocument();

    // 单条删除（带二次确认）
    const editedRow = screen.getByText("电压越上限").closest("tr");
    expect(editedRow).not.toBeNull();
    if (!editedRow) return;
    fireEvent.click(within(editedRow).getByRole("button", { name: "删除" }));
    const confirmSingle = screen.getByRole("dialog", { name: "确认删除公共词条" });
    fireEvent.click(within(confirmSingle).getByRole("button", { name: "确认删除" }));
    await waitFor(() => {
      expect(screen.queryByText("电压越上限")).not.toBeInTheDocument();
    });

    // 勾选批量删除（带二次确认）
    const breakerRow = screen.getByText("Breaker Opening Interlock").closest("tr");
    expect(breakerRow).not.toBeNull();
    if (!breakerRow) return;
    fireEvent.click(within(breakerRow).getByRole("checkbox"));
    expect(screen.getByText("已选 1 条")).toBeInTheDocument();
    const toolbar = screen.getByRole("toolbar", { name: "公共词条操作栏" });
    fireEvent.click(within(toolbar).getByRole("button", { name: "删除" }));
    const confirmBatch = screen.getByRole("dialog", { name: "确认删除公共词条" });
    fireEvent.click(within(confirmBatch).getByRole("button", { name: "确认删除" }));
    await waitFor(() => {
      expect(screen.queryByText("Breaker Opening Interlock")).not.toBeInTheDocument();
    });
  });

  it("supports Condition Settings, PatternSearchInput filtering, and Reset", async () => {
    renderPage();
    expect(await screen.findByText("Breaker Opening Interlock")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "条件设置" }));
    fireEvent.click(screen.getByLabelText("显示条件 Comment"));

    fireEvent.change(screen.getByRole("textbox", { name: "Comment" }), {
      target: { value: "告警消音弹窗" },
    });
    fireEvent.click(screen.getByRole("button", { name: "查询" }));
    await waitFor(() => {
      expect(screen.getByText("Acknowledge")).toBeInTheDocument();
      expect(screen.queryByText("Breaker Opening Interlock")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "重置" }));
    expect(await screen.findByText("Breaker Opening Interlock")).toBeInTheDocument();
  });

  it("validates UTF-8 BOM CSV import errors and applies valid rows while preserving existing languages", async () => {
    renderPage();
    expect(await screen.findByText("Breaker Opening Interlock")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "导入" }));
    const dialog = screen.getByRole("dialog", { name: "导入公共词条" });
    const fileInput = within(dialog).getByLabelText("选择 CSV 文件");
    const confirmBtn = within(dialog).getByRole("button", { name: "确认入库" });
    expect(confirmBtn).toBeDisabled();

    // 1. 缺 UTF-8 BOM 必须报错并禁用确认入库
    fireEvent.change(fileInput, {
      target: {
        files: [makeRawFile(new TextEncoder().encode("词条,英文翻译\r\n测试,Test"), "no-bom.csv")],
      },
    });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("UTF-8 BOM");
    expect(confirmBtn).toBeDisabled();

    // 2. 空文件必须报错
    fireEvent.change(fileInput, {
      target: { files: [makeRawFile(new Uint8Array(0), "empty.csv")] },
    });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("空");
    expect(confirmBtn).toBeDisabled();

    // 3. 缺必需列头必须报错
    fireEvent.change(fileInput, {
      target: { files: [makeBomFile("foo,bar\r\n1,2", "bad-header.csv")] },
    });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("词条");
    expect(confirmBtn).toBeDisabled();

    // 4. 非 CSV 后缀必须报错
    fireEvent.change(fileInput, {
      target: { files: [makeBomFile("词条,英文翻译\r\n测试,Test", "bad.xlsx")] },
    });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(".csv");
    expect(confirmBtn).toBeDisabled();

    // 5. 合法 UTF-8 BOM（新增 + 更新覆盖 + 异常行）预览与确认入库
    const csv = [
      "词条,Comment,英文翻译,俄文翻译,西文翻译,法文翻译,中文翻译,tag,词条来源,辞典名称,字节限制,词条状态",
      "断路器分闸闭锁,主接线画面,Breaker Open Lock V2,,,,,,,,,",
      "母线接地告警,新增测试,Busbar Ground Alarm,,,,母线接地告警,alarm,busbar.ts,alarm_dict,64,正常",
      ",缺失词条,ShouldFail,,,,,,,,,",
    ].join("\r\n");

    fireEvent.change(fileInput, {
      target: { files: [makeBomFile(csv, "valid.csv")] },
    });
    expect(await within(dialog).findByText(/共 3 行/)).toBeInTheDocument();
    expect(within(dialog).getByText(/新增 1/)).toBeInTheDocument();
    expect(within(dialog).getByText(/更新覆盖 1/)).toBeInTheDocument();
    expect(within(dialog).getByText(/异常 1/)).toBeInTheDocument();
    expect(confirmBtn).not.toBeDisabled();

    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "导入公共词条" })).not.toBeInTheDocument();
    });

    // 验证主表实时刷新：新增行出现、更新行英文生效且原有俄文未清空
    expect(await screen.findByText("Busbar Ground Alarm")).toBeInTheDocument();
    expect(screen.getByText("Breaker Open Lock V2")).toBeInTheDocument();
    expect(screen.getByText("Блокировка отключения выключателя")).toBeInTheDocument();
  });

  it("exports UTF-8 BOM CSV via Blob URL and triggers template download", async () => {
    const capturedBlobs: Blob[] = [];
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    const createObjectUrlMock = vi.fn((blob: Blob) => {
      capturedBlobs.push(blob);
      return "blob:mock-public-entries";
    });
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: createObjectUrlMock,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      writable: true,
      value: revokeObjectUrlMock,
    });
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      renderPage();
      expect(await screen.findByText("Breaker Opening Interlock")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "导出" }));
      const exportDialog = screen.getByRole("dialog", { name: "导出公共词条" });
      fireEvent.click(within(exportDialog).getByRole("button", { name: "确认导出" }));

      await waitFor(() => {
        expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
      });
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      const exportedBlob = capturedBlobs[0];
      expect(exportedBlob).toBeDefined();
      if (exportedBlob) {
        const buffer = await exportedBlob.arrayBuffer();
        const head = Array.from(new Uint8Array(buffer).subarray(0, 3));
        expect(head).toEqual([0xef, 0xbb, 0xbf]);
      }

      // 模板下载
      fireEvent.click(screen.getByRole("button", { name: "导入" }));
      const importDialog = screen.getByRole("dialog", { name: "导入公共词条" });
      fireEvent.click(within(importDialog).getByRole("button", { name: "下载标准模板 CSV" }));
      expect(createObjectUrlMock).toHaveBeenCalledTimes(2);
    } finally {
      Object.defineProperty(URL, "createObjectURL", {
        configurable: true,
        writable: true,
        value: origCreateObjectURL,
      });
      Object.defineProperty(URL, "revokeObjectURL", {
        configurable: true,
        writable: true,
        value: origRevokeObjectURL,
      });
    }
  });
});
