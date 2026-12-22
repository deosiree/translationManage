import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildBatchPrompt,
  buildWebAiBatches,
  DEFAULT_WEB_AI_GLOSSARY,
  deduplicateJiFanRows,
  extractPlaceholders,
  fanOutExportCsv,
  hasChineseChars,
  type JiFanDatasetFile,
  type JiFanRawRow,
  matchGlossaryTerms,
  parseAndValidateWebAiResponse,
  type WebAiBatchSlice,
  type WebAiSavedBatchResult,
} from "@/modules/entries/domain/webAiBatch";
import {
  buildDemoResponseForSlice,
  REAL_DOUBAO_B1_SAMPLE_LINES,
} from "@/modules/entries/domain/webAiDemoFixtures";

function loadRealDataset(): JiFanDatasetFile {
  const filePath = resolve(process.cwd(), "public/mock/ji-fan-entries.json");
  return JSON.parse(readFileSync(filePath, "utf8")) as JiFanDatasetFile;
}

function makeRow(overrides: Partial<JiFanRawRow> & { id: string; entry: string }): JiFanRawRow {
  return {
    comment: "",
    tag: "MainWindow",
    source: "unit_test",
    dict: "",
    en: "",
    ru: "",
    es: "",
    ...overrides,
  };
}

describe("webAiBatch 领域引擎（AC-01 / AC-02）", () => {
  it("AC-01：真实 6,542 条机翻数据集去重统计与行覆盖精确命中", () => {
    const dataset = loadRealDataset();
    const { stats, tasks } = deduplicateJiFanRows(dataset.rows);

    expect(stats.totalRows).toBe(6542);
    expect(stats.validSourceCount).toBe(6538);
    expect(stats.skippedEmptyCount).toBe(4);
    expect(stats.uniqueTaskCount).toBe(4751);
    expect(stats.deduplicatedSavedCount).toBe(1787);
    expect(stats.trilingualCount).toBe(1695);
    expect(stats.trilingualRowCoverage).toBe(2108);
    expect(stats.bilingualCount).toBe(3056);
    expect(stats.bilingualRowCoverage).toBe(4430);
    expect(stats.placeholderRowCount).toBe(626);
    expect(stats.newlineRowCount).toBe(52);
    expect(stats.pipeRowCount).toBe(3);
    expect(stats.quoteRowCount).toBe(3);
    expect(tasks.length).toBe(4751);
  });

  it("AC-02①：三语/双语打包格式与术语子集精确注入（含防元宝 \\\\n 双转义规则）", () => {
    const rows: JiFanRawRow[] = [
      makeRow({ id: "1", entry: "告警项：%1" }),
      makeRow({ id: "2", entry: "加入升级包" }),
      makeRow({ id: "3", entry: "运行库状态", en: "Runtime status" }),
    ];
    const { tasks } = deduplicateJiFanRows(rows);
    const triSlice = buildWebAiBatches(tasks, "all_trilingual", 30)[0];
    const biSlice = buildWebAiBatches(tasks, "ru_es_only", 30)[0];

    expect(triSlice).toBeDefined();
    expect(biSlice).toBeDefined();
    if (!triSlice || !biSlice) return;

    const triTerms = matchGlossaryTerms(triSlice.tasks, DEFAULT_WEB_AI_GLOSSARY);
    expect(triTerms.map((t) => t.zh)).toEqual(["告警项", "升级包"]);

    const triPrompt = buildBatchPrompt(triSlice);
    expect(triPrompt).toContain('[序号, "en", "ru", "es"]');
    expect(triPrompt).toContain("\\\\n");
    expect(triPrompt).toContain("告警项 => en: Alarm Item");
    expect(triPrompt).toContain("升级包 => en: Upgrade Package");
    expect(triPrompt).not.toContain("断路器");
    expect(triPrompt).toContain(JSON.stringify([1, "告警项：%1"]));

    const biPrompt = buildBatchPrompt(biSlice);
    expect(biPrompt).toContain('[序号, "ru", "es"]');
    expect(biPrompt).toContain("运行库 => ru: База данных выполнения");
    expect(biPrompt).toContain(JSON.stringify([1, "运行库状态", "Runtime status"]));
  });

  it("AC-02②：doubao_clean 预设与真实豆包 B1 30 条样本 100% 校验通过", () => {
    expect(REAL_DOUBAO_B1_SAMPLE_LINES.length).toBeGreaterThanOrEqual(30);

    const realEntries = [
      "告警项：%1",
      "entity type id",
      "点对点",
      "其他表(%1.%2)和本表有双向关联或多对多的关联关系，不能改成循环表！",
      "Missing keys in project description: %1.",
      "请联系研发人员根据故障报告分析进程崩溃原因并处理",
      "跨库关系输入有误，请检查之后再确认！",
      "类型不一致，不允许拖拽！",
      "加入升级包",
      "定位目录",
      "清理维护包运行数据成功！",
      "输入关键字过滤路径...",
      "类名称/别名重名或产生循环继承！",
      "西班牙文",
      "节点[%1]：时区[%2]，UTC偏移[%3秒]",
      "延时（毫秒）",
      "金仓license检查失败",
      "取值标识",
      "打印曲线",
      "图形模板仅支持已知类别的全选或全不选：%1",
      "压缩 %1 到 %2 失败！",
      "新密码不能为空",
      "Hour",
      "运行库中\n显示顺序",
      "%1\nOID=%2\n层级=%3，直接子节点=%4，目标层节点=%5\n%6\n未请求的name等字段不会额外读库补齐。",
      "图形编辑工具启动失败：%1\n程序路径：%2",
      "%1 in %2 at offset %3.\n",
      "unexpected closing <%1> tag\n",
      "该位串被\n%1\n引用，禁止删除！",
      "\n已勾选不展示数据：仅统计结构，不建立可见表格/树展示。",
    ];
    const b1Rows = realEntries.map((entry, idx) => makeRow({ id: `real-${idx + 1}`, entry }));
    const { tasks } = deduplicateJiFanRows(b1Rows);
    const b1Slice: WebAiBatchSlice = {
      batchId: "real-doubao-b1",
      batchNumber: 1,
      kind: "trilingual",
      mode: "all_trilingual",
      tasks,
      sourceRowCoverage: tasks.length,
      highRiskCount: tasks.filter((t) => t.hasPlaceholder || t.hasNewline || t.hasSpecialChars)
        .length,
    };

    const rawRealDoubao = [
      "```jsonl",
      ...REAL_DOUBAO_B1_SAMPLE_LINES.map((row) => JSON.stringify(row)),
      "```",
    ].join("\n");
    const realResult = parseAndValidateWebAiResponse(rawRealDoubao, b1Slice);
    expect(realResult.isAllPassed).toBe(true);
    expect(realResult.passedCount).toBe(30);
    expect(realResult.failedCount).toBe(0);
    expect(realResult.missingCount).toBe(0);
    expect(realResult.autoFixedNewlineCount).toBe(0);

    // 验证 edge_cases_first 下三语批与双语批使用 doubao_clean 均 100% 通过
    const dataset = loadRealDataset();
    const { tasks: allTasks } = deduplicateJiFanRows(dataset.rows);
    const batches = buildWebAiBatches(allTasks, "edge_cases_first", 30);
    const firstTri = batches.find((b) => b.kind === "trilingual");
    const firstBi = batches.find((b) => b.kind === "bilingual");
    expect(firstTri).toBeDefined();
    expect(firstBi).toBeDefined();
    if (!firstTri || !firstBi) return;

    const triDemo = parseAndValidateWebAiResponse(
      buildDemoResponseForSlice(firstTri, "doubao_clean"),
      firstTri
    );
    expect(triDemo.isAllPassed).toBe(true);
    expect(triDemo.passedCount).toBe(firstTri.tasks.length);

    const biDemo = parseAndValidateWebAiResponse(
      buildDemoResponseForSlice(firstBi, "doubao_clean"),
      firstBi
    );
    expect(biDemo.isAllPassed).toBe(true);
    expect(biDemo.passedCount).toBe(firstBi.tasks.length);
  });

  it("AC-02③：yuanbao_double_escape 自动还原 \\\\n 并统计 autoFixedNewlineCount", () => {
    // 含换行任务
    const withNlRows = [
      makeRow({ id: "nl-1", entry: "图形编辑工具启动失败：%1\n程序路径：%2" }),
      makeRow({ id: "nl-2", entry: "告警项：%1" }),
    ];
    const { tasks: withNlTasks } = deduplicateJiFanRows(withNlRows);
    const nlSlice = buildWebAiBatches(withNlTasks, "all_trilingual", 30)[0];
    expect(nlSlice).toBeDefined();
    if (!nlSlice) return;

    const nlResponse = buildDemoResponseForSlice(nlSlice, "yuanbao_double_escape");
    expect(nlResponse).toContain("\\\\n");
    const nlValidated = parseAndValidateWebAiResponse(nlResponse, nlSlice);
    expect(nlValidated.isAllPassed).toBe(true);
    expect(nlValidated.passedCount).toBe(2);
    expect(nlValidated.autoFixedNewlineCount).toBeGreaterThan(0);
    expect(nlValidated.rows[0]?.parsed?.autoFixedNewline).toBe(true);
    expect(nlValidated.rows[0]?.parsed?.en).toContain("\n");
    expect(nlValidated.rows[0]?.parsed?.en).not.toContain("\\n");

    // 无换行任务也必须演示触发自动修复且最终全通过
    const noNlRows = [makeRow({ id: "plain-1", entry: "定位目录" })];
    const { tasks: noNlTasks } = deduplicateJiFanRows(noNlRows);
    const noNlSlice = buildWebAiBatches(noNlTasks, "all_trilingual", 30)[0];
    expect(noNlSlice).toBeDefined();
    if (!noNlSlice) return;

    const noNlValidated = parseAndValidateWebAiResponse(
      buildDemoResponseForSlice(noNlSlice, "yuanbao_double_escape"),
      noNlSlice
    );
    expect(noNlValidated.isAllPassed).toBe(true);
    expect(noNlValidated.autoFixedNewlineCount).toBe(1);
    expect(noNlValidated.autoFixedIndices).toEqual([1]);
  });

  it("AC-02④：broken_truncated 保留合法前缀并精准拦截且生成补漏包", () => {
    const rows = [
      makeRow({ id: "b-1", entry: "告警项：%1" }),
      makeRow({ id: "b-2", entry: "加入升级包" }),
      makeRow({ id: "b-3", entry: "定位目录" }),
      makeRow({ id: "b-4", entry: "打印曲线" }),
      makeRow({ id: "b-5", entry: "取值标识" }),
      makeRow({ id: "b-6", entry: "新密码不能为空" }),
    ];
    const { tasks } = deduplicateJiFanRows(rows);
    const slice = buildWebAiBatches(tasks, "all_trilingual", 30)[0];
    expect(slice).toBeDefined();
    if (!slice) return;

    const brokenText = buildDemoResponseForSlice(slice, "broken_truncated");
    const result = parseAndValidateWebAiResponse(brokenText, slice);

    expect(result.isAllPassed).toBe(false);
    expect(result.missingCount).toBe(4);
    expect(result.failedCount).toBe(2);
    expect(result.retryTaskCount).toBe(6);
    expect(result.retryPrompt).not.toBeNull();

    const codes = new Set(result.rows.flatMap((row) => row.issues.map((i) => i.code)));
    expect(codes.has("missing_row")).toBe(true);
    expect(codes.has("placeholder_mismatch")).toBe(true);
    expect(codes.has("chinese_leak")).toBe(true);

    // 验证抗截断合法前缀被正常保留
    const mixedTruncated = [
      "```jsonl",
      JSON.stringify([1, "Locate Directory", "Перейти к каталогу", "Localizar directorio"]),
      '[2, "Broken truncated line',
      "```",
    ].join("\n");
    const twoSlice: WebAiBatchSlice = {
      batchId: "trunc-2",
      batchNumber: 1,
      kind: "trilingual",
      mode: "all_trilingual",
      tasks: slice.tasks.slice(-2),
      sourceRowCoverage: 2,
      highRiskCount: 0,
    };
    const truncRes = parseAndValidateWebAiResponse(mixedTruncated, twoSlice);
    expect(truncRes.passedCount).toBe(1);
    expect(truncRes.missingCount).toBe(1);
    expect(truncRes.parseErrorLines.length).toBe(1);
    expect(truncRes.retryTaskCount).toBe(1);
  });

  it("AC-02⑤：占位符提取与多重集比对 100% 拦截修改/删除 %1 或 <%1>", () => {
    expect(extractPlaceholders("unexpected closing <%1> tag\n")).toEqual(["<%1>"]);
    expect(extractPlaceholders("%1 %L2 %s %d %f {0} {{user}} <%3> %1")).toEqual([
      "%1",
      "%L2",
      "%s",
      "%d",
      "%f",
      "{0}",
      "{{user}}",
      "<%3>",
      "%1",
    ]);

    const rows = [
      makeRow({ id: "p-1", entry: "告警项：%1 与 %1" }),
      makeRow({ id: "p-2", entry: "unexpected closing <%1> tag\n" }),
    ];
    const { tasks } = deduplicateJiFanRows(rows);
    const slice = buildWebAiBatches(tasks, "all_trilingual", 30)[0];
    expect(slice).toBeDefined();
    if (!slice) return;

    const badPayload = [
      JSON.stringify([
        1,
        "unexpected closing %1 tag\n",
        "неожиданный закрывающий тег <%1>\n",
        "etiqueta de cierre inesperada <%1>\n",
      ]),
      JSON.stringify([2, "Alarm Item: %1", "Элемент тревоги: %1 %1", "Elemento de alarma: %1 %1"]),
    ].join("\n");

    const res = parseAndValidateWebAiResponse(badPayload, slice);
    expect(res.isAllPassed).toBe(false);
    expect(res.failedCount).toBe(2);
    expect(res.rows[0]?.issues.some((i) => i.code === "placeholder_mismatch")).toBe(true);
    expect(res.rows[1]?.issues.some((i) => i.code === "placeholder_mismatch")).toBe(true);
  });

  it("AC-02⑥：非中文译文残留汉字 100% 拦截（en/ru/es 均生效）", () => {
    expect(hasChineseChars("Alarm 告警")).toBe(true);
    expect(hasChineseChars("Элемент тревоги: %1")).toBe(false);

    const rows = [
      makeRow({ id: "c-1", entry: "定位目录" }),
      makeRow({ id: "c-2", entry: "打印曲线" }),
      makeRow({ id: "c-3", entry: "取值标识" }),
    ];
    const { tasks } = deduplicateJiFanRows(rows);
    const slice = buildWebAiBatches(tasks, "all_trilingual", 30)[0];
    expect(slice).toBeDefined();
    if (!slice) return;

    const raw = [
      JSON.stringify([1, "Locate 目录", "Перейти к каталогу", "Localizar directorio"]),
      JSON.stringify([2, "Print Curve", "Печать кривой 曲线", "Imprimir curva"]),
      JSON.stringify([3, "Value Identifier", "Идентификатор значения", "Valor 标识"]),
    ].join("\n");

    const res = parseAndValidateWebAiResponse(raw, slice);
    expect(res.failedCount).toBe(3);
    for (const row of res.rows) {
      expect(row.issues.some((i) => i.code === "chinese_leak")).toBe(true);
    }
  });

  it("AC-02⑦：扇出导出 CSV 覆盖全部重复源行且包含 UTF-8 BOM 与标准转义", () => {
    const rows: JiFanRawRow[] = [
      makeRow({ id: "r-1", entry: '多个id用","隔开', comment: "" }),
      makeRow({ id: "r-2", entry: '多个id用","隔开', comment: "  " }),
      makeRow({ id: "r-3", entry: "第一行\n第二行", comment: "" }),
      makeRow({ id: "r-4", entry: "", comment: "empty row skipped" }),
    ];
    const { tasks } = deduplicateJiFanRows(rows);
    const taskQuote = tasks.find((t) => t.entry === '多个id用","隔开');
    const taskNl = tasks.find((t) => t.entry === "第一行\n第二行");
    expect(taskQuote).toBeDefined();
    expect(taskNl).toBeDefined();
    if (!taskQuote || !taskNl) return;

    const saved: Record<string, WebAiSavedBatchResult> = {
      "batch-1": {
        batchId: "batch-1",
        kind: "trilingual",
        savedAt: "2026-12-22T00:00:00.000Z",
        passedCount: 2,
        totalCount: 2,
        autoFixedNewlineCount: 0,
        translationsByTaskKey: {
          [taskQuote.taskKey]: {
            en: 'Separate ids with ","',
            ru: 'Разделите id ","',
            es: 'Separe ids con ","',
          },
          [taskNl.taskKey]: {
            en: "Line 1\nLine 2",
            ru: "Строка 1\nСтрока 2",
            es: "Línea 1\nLínea 2",
          },
        },
      },
    };

    const exported = fanOutExportCsv(rows, saved);
    expect(exported.csv.startsWith("\uFEFF")).toBe(true);
    expect(exported.filledRowCount).toBe(3);
    expect(exported.totalRows).toBe(4);
    expect(exported.csv).toContain('"Separate ids with "","""');
    expect(exported.csv).toContain('"Line 1\nLine 2"');
    // r-1 和 r-2 均被扇出填充
    expect(exported.csv.split('"Separate ids with "","""').length - 1).toBe(2);
  });

  it("edge_cases_first 模式下每个切片内 kind 严格单一且先三语后双语", () => {
    const dataset = loadRealDataset();
    const { tasks } = deduplicateJiFanRows(dataset.rows);
    const batches = buildWebAiBatches(tasks, "edge_cases_first", 50);

    let seenBilingual = false;
    for (const batch of batches) {
      const kinds = new Set(batch.tasks.map((t) => t.kind));
      expect(kinds.size).toBe(1);
      expect(kinds.has(batch.kind)).toBe(true);

      // 批内 riskScore 降序不增
      for (let i = 1; i < batch.tasks.length; i += 1) {
        const prev = batch.tasks[i - 1];
        const curr = batch.tasks[i];
        if (prev && curr) {
          expect(prev.riskScore).toBeGreaterThanOrEqual(curr.riskScore);
        }
      }

      if (batch.kind === "bilingual") {
        seenBilingual = true;
      } else {
        expect(seenBilingual).toBe(false);
      }
    }
    expect(batches.length).toBe(34 + 62);
  });

  it("校验规则附加覆盖：重复序号、列数错误与术语软提示不阻断通过", () => {
    const rows = [
      makeRow({ id: "x-1", entry: "告警项：%1" }),
      makeRow({ id: "x-2", entry: "定位目录" }),
    ];
    const { tasks } = deduplicateJiFanRows(rows);
    const slice = buildWebAiBatches(tasks, "all_trilingual", 30)[0];
    expect(slice).toBeDefined();
    if (!slice) return;

    // 术语未按表翻译只给 glossaryWarnings，不影响通过
    const softWarnRes = parseAndValidateWebAiResponse(
      [
        JSON.stringify([1, "Warning entry: %1", "Пункт тревоги: %1", "Aviso: %1"]),
        JSON.stringify([2, "Locate dir", "Найти каталог", "Ubicar directorio"]),
      ].join("\n"),
      slice
    );
    expect(softWarnRes.isAllPassed).toBe(true);
    expect(softWarnRes.rows[0]?.glossaryWarnings.length).toBeGreaterThan(0);

    // 重复序号 + 列数错误
    const errRes = parseAndValidateWebAiResponse(
      [
        JSON.stringify([1, "Alarm Item: %1", "Элемент тревоги: %1", "Elemento de alarma: %1"]),
        JSON.stringify([1, "Alarm Item: %1", "Элемент тревоги: %1", "Elemento de alarma: %1"]),
        JSON.stringify([2, "Locate Directory", "Перейти к каталогу"]),
      ].join("\n"),
      slice
    );
    expect(errRes.isAllPassed).toBe(false);
    expect(errRes.rows[0]?.issues.some((i) => i.code === "duplicate_index")).toBe(true);
    expect(errRes.rows[1]?.issues.some((i) => i.code === "wrong_column_count")).toBe(true);
  });

  it("全量 96 批（50 条/批）演示预设不变量：3 预设在任意批次均 100% 符合契约", () => {
    const dataset = loadRealDataset();
    const { tasks } = deduplicateJiFanRows(dataset.rows);
    const batches = buildWebAiBatches(tasks, "edge_cases_first", 50);
    expect(batches.length).toBe(96);

    for (const batch of batches) {
      const cleanRes = parseAndValidateWebAiResponse(
        buildDemoResponseForSlice(batch, "doubao_clean"),
        batch
      );
      expect(cleanRes.isAllPassed).toBe(true);
      expect(cleanRes.passedCount).toBe(batch.tasks.length);

      const ybRes = parseAndValidateWebAiResponse(
        buildDemoResponseForSlice(batch, "yuanbao_double_escape"),
        batch
      );
      expect(ybRes.isAllPassed).toBe(true);
      expect(ybRes.autoFixedNewlineCount).toBeGreaterThan(0);

      const brokenRes = parseAndValidateWebAiResponse(
        buildDemoResponseForSlice(batch, "broken_truncated"),
        batch
      );
      expect(brokenRes.isAllPassed).toBe(false);
      expect(brokenRes.missingCount).toBeGreaterThan(0);
      expect(brokenRes.failedCount).toBeGreaterThan(0);
      expect(brokenRes.retryPrompt).not.toBeNull();
      const codes = new Set(brokenRes.rows.flatMap((r) => r.issues.map((i) => i.code)));
      expect(codes.has("missing_row")).toBe(true);
      expect(codes.has("chinese_leak")).toBe(true);
      expect(codes.has("placeholder_mismatch") || codes.has("empty_translation")).toBe(true);
    }
  });
});
