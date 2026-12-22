export type DemoStepId = "step1" | "step2" | "step3" | "step4" | "step5";
export type ManualBatchSize = 50 | 100 | 150;
export type TradeoffFrequency = "low" | "medium" | "high";
export type TradeoffHorizon = "quarter" | "year";
export type ApiKeySupply = "company_key" | "personal_key";

export const BASELINE_TOTAL_ROWS = 6542;
export const BASELINE_VALID_ROWS = 6538;
export const BASELINE_UNIQUE_TASKS = 4751;
export const BASELINE_BATCHES_AT_50 = 96;
export const SHARED_BASE_DEV_HOURS = 16;
export const AGENT_EXTRA_DEV_HOURS = 24;

export interface DemoStepDef {
  id: DemoStepId;
  stepNum: number;
  label: string;
  shortTitle: string;
  subtitle: string;
}

export const DEMO_STEPS: readonly DemoStepDef[] = [
  {
    id: "step1",
    stepNum: 1,
    label: "1. 选型总览",
    shortTitle: "选型总览",
    subtitle: "4 分叉口与 5 路线",
  },
  {
    id: "step2",
    stepNum: 2,
    label: "2. 网页 AI 极限",
    shortTitle: "网页 AI 极限",
    subtitle: "直投与手工拆表",
  },
  {
    id: "step3",
    stepNum: 3,
    label: "3. 付费桌面端 AI",
    shortTitle: "付费桌面端 AI",
    subtitle: "Token 账与门槛",
  },
  {
    id: "step4",
    stepNum: 4,
    label: "4. 两条活路天平",
    shortTitle: "两条活路天平",
    subtitle: "同底座工时权衡",
  },
  {
    id: "step5",
    stepNum: 5,
    label: "5. 6,542 条工作台",
    shortTitle: "6,542 条工作台",
    subtitle: "真实跑批与校验",
  },
];

export interface TechForkPoint {
  id: string;
  title: string;
  question: string;
  optionA: {
    label: string;
    detail: string;
    tone: "risk" | "neutral";
  };
  optionB: {
    label: string;
    detail: string;
    tone: "recommended";
  };
}

export const TECH_FORK_POINTS: readonly TechForkPoint[] = [
  {
    id: "preprocess",
    title: "① 数据预处理与上下文压缩",
    question: "是否先做确定性去重、高危排序与紧凑打包？",
    optionA: {
      label: "原表直接投喂",
      detail: "6,542 行含 1,787 条重复（多付 27.3% 无效输出）与高危特殊字符，极易爆窗炸格式。",
      tone: "risk",
    },
    optionB: {
      label: "脚本确定性去重打包",
      detail: "按 [entry, comment, en] 唯一键压到 4,751 任务，并把已有英文带入双语批省 33% 输出。",
      tone: "recommended",
    },
  },
  {
    id: "dispatch",
    title: "② 批处理调度载体",
    question: "谁负责把 96 批任务逐批送给 AI 并收回结果？",
    optionA: {
      label: "人工拆表 / 本地桌面 Agent",
      detail: "人工拆 Excel 极易串行漏检；本地 Agent 需装环境且多轮循环成倍吞 Token。",
      tone: "neutral",
    },
    optionB: {
      label: "同底座分批工作台 / 后端队列",
      detail: "一期由系统打包配合免费网页粘贴（零运维）；高频期再换装 API 调度器，0 返工升级。",
      tone: "recommended",
    },
  },
  {
    id: "supply",
    title: "③ AI 供给与调用方式",
    question: "推理算力从哪里来，成本与运维落在谁身上？",
    optionA: {
      label: "个人订阅 / 直接接 API Agent",
      detail: "付费桌面端 ~$20/月配额易穿；内置 API Agent 则背上模型漂移、429 与 Key 运维债。",
      tone: "neutral",
    },
    optionB: {
      label: "先用免登录网页 AI（预留 API 接口）",
      detail: "豆包/元宝免登录 0 API 费用；协议层保持标准 JSONL，随时可切换公司/个人 API Key。",
      tone: "recommended",
    },
  },
  {
    id: "validation",
    title: "④ 结果校验与回填",
    question: "如何阻止缺译、丢 %1 与汉字残留污染正式词库？",
    optionA: {
      label: "肉眼抽查 / 让 AI 自检",
      detail: "626 条占位符与 52 条换行靠人工几乎必漏；AI 自检会漏掉自己编造的格式错误。",
      tone: "risk",
    },
    optionB: {
      label: "5 项确定性硬门禁 + 扇出 CSV",
      detail: "逐行 JSON.parse、元宝 \\\\n 自动纠偏、占位符多重集比对、补漏包生成与一键扇出回填。",
      tone: "recommended",
    },
  },
];

export interface RouteComparisonRow {
  id: string;
  name: string;
  status: "dead_end" | "viable";
  statusLabel: string;
  userCost: string;
  devOpsCost: string;
  hardBlocker: string;
  targetStep: DemoStepId;
  targetStepLabel: string;
}

export const ROUTE_COMPARISON_MATRIX: readonly RouteComparisonRow[] = [
  {
    id: "dump_web_ai",
    name: "整表直投免费网页 AI",
    status: "dead_end",
    statusLabel: "死胡同 · 已证伪",
    userCost: "看似 1 次操作，实则反复重跑返工",
    devOpsCost: "0（但坏数据污染线上）",
    hardBlocker: "约 47 万输出远超 8K 天花板，第 92 行错位、第 138 行截断、|| 炸表格",
    targetStep: "step2",
    targetStepLabel: "看翻车模拟",
  },
  {
    id: "manual_split",
    name: "纯人工拆表喂网页 AI",
    status: "dead_end",
    statusLabel: "死胡同 · 已证伪",
    userCost: "66 份 / 132 次搬运，3.5～5.1h/次（不含返工）",
    devOpsCost: "0（风险全压翻译员）",
    hardBlocker: "白干 27.3% 重复量，静默串位与 %1 占位符漏检无门禁拦截",
    targetStep: "step2",
    targetStepLabel: "算手工账",
  },
  {
    id: "desktop_ai",
    name: "个人付费桌面端 AI",
    status: "dead_end",
    statusLabel: "死胡同 · 已证伪",
    userCost: "装客户端 + 管配置 + 盯配额冷却",
    devOpsCost: "低（转为 IT 支持与合规排查）",
    hardBlocker: "多轮循环耗 150～350 万 Tokens/次，易打穿 ~$20/月 5h 配额；全员推不动",
    targetStep: "step3",
    targetStepLabel: "看 Token 账",
  },
  {
    id: "builtin_agent",
    name: "内置 API Agent（全自动）",
    status: "viable",
    statusLabel: "活路 · 同底座",
    userCost: "约 6 分钟/次（发起任务 + 审核抽查）",
    devOpsCost: "首期 40h + 持续运维 8～12h/季",
    hardBlocker: "低/中频难收回运维成本；需拍板 API Key 渠道与持续排障工时",
    targetStep: "step4",
    targetStepLabel: "比对天平",
  },
  {
    id: "hybrid_web_ai",
    name: "脚本清洗 + 免费网页 AI（半自动折中）",
    status: "viable",
    statusLabel: "活路 · 同底座",
    userCost: "约 21 分钟/次（96 批复制粘贴 + 一键校验）",
    devOpsCost: "首期 16h + 低运维约 1.5h/季",
    hardBlocker: "保留少量机械复制动作；若升至每周高频，建议无缝切换 API 适配器",
    targetStep: "step5",
    targetStepLabel: "进真实工作台",
  },
];

export const MANUAL_BATCH_ESTIMATES: Record<
  ManualBatchSize,
  {
    minMinutesPerChunk: number;
    maxMinutesPerChunk: number;
    riskLabel: string;
    riskTone: string;
  }
> = {
  50: {
    minMinutesPerChunk: 2.4,
    maxMinutesPerChunk: 3.5,
    riskLabel: "单批稳定但拆分极碎，来回切换最耗耐心",
    riskTone: "text-amber-700 bg-amber-50 border-amber-200",
  },
  100: {
    minMinutesPerChunk: 3.2,
    maxMinutesPerChunk: 4.6,
    riskLabel: "接近免费网页 AI 注意力衰减区，易出现零星串行",
    riskTone: "text-orange-700 bg-orange-50 border-orange-200",
  },
  150: {
    minMinutesPerChunk: 4.0,
    maxMinutesPerChunk: 5.8,
    riskLabel: "踩中单轮输出上限红线，截断与返工成本陡增",
    riskTone: "text-red-700 bg-red-50 border-red-200",
  },
};

export function calculateManualEstimate(size: ManualBatchSize) {
  const cfg = MANUAL_BATCH_ESTIMATES[size];
  const chunkCount = Math.ceil(BASELINE_TOTAL_ROWS / size);
  const copyPasteOps = chunkCount * 2;
  const minHours = ((chunkCount * cfg.minMinutesPerChunk) / 60).toFixed(1);
  const maxHours = ((chunkCount * cfg.maxMinutesPerChunk) / 60).toFixed(1);
  return { chunkCount, copyPasteOps, minHours, maxHours, ...cfg };
}

export const FAILURE_ROOT_CAUSES: readonly { title: string; detail: string }[] = [
  {
    title: "输出 Token 硬天花板",
    detail:
      "6,542 行全量三语约 47 万字符，远超免费网页 AI 单轮约 8K Tokens 上限，必然在第 100~150 行截断省略。",
  },
  {
    title: "Markdown 表格遇特殊字符炸裂",
    detail:
      '词条内实测含 3 条管道符（如 "date -u || date"）、52 条换行与 3 条双引号，直接撑爆表格列数或破坏 CSV 边界。',
  },
  {
    title: "长上下文注意力衰减导致错位与丢参",
    detail:
      "百行以上输出极易从第 92 行开始串行，并吞掉或意译 %1 / <%1> 等程序占位符，上线直接触发显示异常。",
  },
  {
    title: "无确定性后置拦截门禁",
    detail:
      "缺少自动行数核对、占位符多重集比对与汉字残留扫描，坏结果混进正式词库只能靠线上客诉倒查。",
  },
];

export const MANUAL_RISK_LIST: readonly string[] = [
  "隐蔽行错位：人工回贴少复制 1 行或跨空行粘贴，后续数百条中/英/俄/西译文全部静默串位。",
  "%1 / <%1> 占位符漏检：626 条含占位符词条靠肉眼抽查几乎必漏，程序运行期将显示异常或格式化崩溃。",
  "内嵌换行与双引号破坏单元格：52 条多行词条粘贴回 Excel 极易裂成多行，破坏导入结构。",
  "零去重白做重复劳动：同一 [词条+Comment+英文] 重复出现 1,787 次，纯手工白白多搬运 27.3% 工作量。",
];

export const DESKTOP_AI_TOKEN_ACCOUNT = {
  pureInputMinW: 9,
  pureInputMaxW: 13,
  pureOutputMinW: 22,
  pureOutputMaxW: 30,
  pureTotalMinW: 31,
  pureTotalMaxW: 43,
  apiSingleCostRange: "约 1～3 元 / 次",
  agentMultiplierRange: "4～8 倍",
  agentTotalMinW: 150,
  agentTotalMaxW: 350,
  subscriptionQuotaNote: "~$20 / 月会员（常见 5 小时滚动配额）",
  barScaleMaxW: 350,
} as const;

export const DESKTOP_AI_ADOPTION_BARRIERS: readonly {
  title: string;
  tag: string;
  detail: string;
}[] = [
  {
    title: "全员安装客户端与环境门槛",
    tag: "部署难",
    detail:
      "桌面端/CLI Agent 需要安装运行环境、配置代理与项目路径；翻译员并非研发角色，遇到报错就会卡死在环境问题。",
  },
  {
    title: "自费订阅与配额冷却不可控",
    tag: "费用僵",
    detail:
      "每人 ~$20/月订阅成本远高于 1～3 元/次的纯内容 API 成本；一旦单次跑批吃掉 150～350 万 Tokens，直接触发 5 小时限额冷却。",
  },
  {
    title: "操作习惯与数据合规审批风险",
    tag: "合规险",
    detail:
      "终端权限、本地文件读写与个人海外账号直传公司词库，很难通过信息安全合规审计，也无法沉淀统一团队门禁。",
  },
];

export const FREQUENCY_OPTIONS: readonly {
  id: TradeoffFrequency;
  label: string;
  runsPerQuarter: number;
}[] = [
  { id: "low", label: "低频：大版本全量（1 次/季）", runsPerQuarter: 1 },
  { id: "medium", label: "中频：常规迭代（2 次/月）", runsPerQuarter: 6 },
  { id: "high", label: "高频：多产品每周跑批（1 次/周）", runsPerQuarter: 13 },
];

export const HORIZON_OPTIONS: readonly {
  id: TradeoffHorizon;
  label: string;
  quarters: number;
}[] = [
  { id: "quarter", label: "1 个季度", quarters: 1 },
  { id: "year", label: "1 年", quarters: 4 },
];

export const API_SUPPLY_OPTIONS: readonly {
  id: ApiKeySupply;
  label: string;
  shortNote: string;
}[] = [
  { id: "company_key", label: "公司统一 Key / 网关", shortNote: "费用集中可控，需走采购与网关" },
  { id: "personal_key", label: "用户自备个人 API Key", shortNote: "省公司账单，不省开发运维" },
];

export interface AgentOpsTicket {
  id: string;
  month: string;
  severity: "P1" | "P2";
  title: string;
  impact: string;
  effortHours: number;
}

export const QUARTER_AGENT_TICKETS: readonly AgentOpsTicket[] = [
  {
    id: "OPS-01",
    month: "第 1 月",
    severity: "P1",
    title: "模型升级输出格式漂移热修",
    impact: "上游模型小版本更新后开始夹带解释文字与半截 JSON，全员批量任务解析报错。",
    effortHours: 3,
  },
  {
    id: "OPS-02",
    month: "第 1 月",
    severity: "P1",
    title: "429 限流卡死在 78% 排查断点",
    impact: "并发批跑触发服务商频控，需人工定位断点批号、补重试退避与幂等续跑状态。",
    effortHours: 2.5,
  },
  {
    id: "OPS-03",
    month: "第 2 月",
    severity: "P2",
    title: "API Key 欠费 / 代理中断",
    impact: "充值未及时续费或出口代理抖动，用户误以为系统故障，开发被迫协助排障与轮换密钥。",
    effortHours: 1.5,
  },
  {
    id: "OPS-04",
    month: "第 2 月",
    severity: "P2",
    title: "新增语种与 %L1/{count} 占位符改 Prompt 回归",
    impact: "新业务引入复合占位符与法语字段，需同步修改 Prompt 模板并跑全量回归集防误伤。",
    effortHours: 2,
  },
  {
    id: "OPS-05",
    month: "第 3 月",
    severity: "P1",
    title: "AI 译文质量差全变开发 Bug 客诉",
    impact: "黑盒自动回填弱化人工把关，用户把术语生硬、语境偏差一律提单给研发“修复翻译 Bug”。",
    effortHours: 2,
  },
];

export interface TradeoffSchemeEstimate {
  id: "manual" | "agent" | "hybrid";
  name: string;
  tag: string;
  userHours: number;
  devInitialHours: number;
  devOpsHours: number;
  devTotalHours: number;
  totalHours: number;
  apiCostText: string;
  riskSummary: string;
}

export interface TradeoffCalculationResult {
  runs: number;
  quarters: number;
  schemes: readonly TradeoffSchemeEstimate[];
  maxTotalHours: number;
  recommended: "hybrid" | "agent";
  recommendationTitle: string;
  recommendationDetail: string;
  apiSupplyNote: string;
}

export function calculateTradeoffModel(
  frequency: TradeoffFrequency,
  horizon: TradeoffHorizon,
  apiKeySupply: ApiKeySupply
): TradeoffCalculationResult {
  const freqDef = FREQUENCY_OPTIONS.find((item) => item.id === frequency) ?? FREQUENCY_OPTIONS[0];
  const horizonDef = HORIZON_OPTIONS.find((item) => item.id === horizon) ?? HORIZON_OPTIONS[0];
  const runs = freqDef.runsPerQuarter * horizonDef.quarters;
  const quarters = horizonDef.quarters;

  const manualUserHours = Number((runs * 4.3).toFixed(1));
  const hybridUserHours = Number((runs * 0.35).toFixed(1));
  const agentUserHours = Number((runs * 0.1).toFixed(1));

  const hybridOpsHours = Number((quarters * 1.5).toFixed(1));
  const agentOpsPerQuarter = frequency === "high" ? 12 : frequency === "medium" ? 10 : 8;
  const agentOpsHours = Number((quarters * agentOpsPerQuarter).toFixed(1));

  const companyApiMin = runs * 1;
  const companyApiMax = runs * 3;
  const apiCostText =
    apiKeySupply === "company_key"
      ? `公司账单约 ${companyApiMin}～${companyApiMax} 元（按 1～3 元/次）`
      : "公司账单 0 元（员工自费约 1～3 元/次，含注册/充值门槛）";

  const apiSupplyNote =
    apiKeySupply === "company_key"
      ? "公司统一 Key：单次纯内容 API 费用极低（仅 1～3 元），真正需要拍板的是持续开发运维工时与网关审批。"
      : "用户自备个人 Key：只省下极小的公司 API 账单，却额外制造注册充值、跨境代理与合规顾虑，且完全省不掉开发运维债！";

  const schemes: readonly TradeoffSchemeEstimate[] = [
    {
      id: "manual",
      name: "纯人工拆表（对照基线）",
      tag: "无去重无校验",
      userHours: manualUserHours,
      devInitialHours: 0,
      devOpsHours: 0,
      devTotalHours: 0,
      totalHours: manualUserHours,
      apiCostText: "0 元（免费网页端）",
      riskSummary: "高漏检与静默串位风险，多做 27.3% 重复搬运。",
    },
    {
      id: "agent",
      name: "内置 API Agent（全自动）",
      tag: "同底座 + API 适配器",
      userHours: agentUserHours,
      devInitialHours: SHARED_BASE_DEV_HOURS + AGENT_EXTRA_DEV_HOURS,
      devOpsHours: agentOpsHours,
      devTotalHours: SHARED_BASE_DEV_HOURS + AGENT_EXTRA_DEV_HOURS + agentOpsHours,
      totalHours: Number(
        (agentUserHours + SHARED_BASE_DEV_HOURS + AGENT_EXTRA_DEV_HOURS + agentOpsHours).toFixed(1)
      ),
      apiCostText,
      riskSummary:
        apiKeySupply === "personal_key"
          ? "需承受模型漂移/429 运维债 + 个人 Key 注册合规阻力。"
          : "需持续承担模型漂移/限流/Key 监控与翻译客诉运维债。",
    },
    {
      id: "hybrid",
      name: "脚本清洗 + 免费网页 AI（半自动折中）",
      tag: "同底座 · 一期首选",
      userHours: hybridUserHours,
      devInitialHours: SHARED_BASE_DEV_HOURS,
      devOpsHours: hybridOpsHours,
      devTotalHours: SHARED_BASE_DEV_HOURS + hybridOpsHours,
      totalHours: Number((hybridUserHours + SHARED_BASE_DEV_HOURS + hybridOpsHours).toFixed(1)),
      apiCostText: "0 元（免登录豆包 / 元宝）",
      riskSummary: "仅保留轻量复制粘贴动作，几乎零上游 API 运维债。",
    },
  ];

  const maxTotalHours = Math.max(...schemes.map((item) => item.totalHours), 1);
  const recommended: "hybrid" | "agent" = frequency === "high" ? "agent" : "hybrid";

  const recommendationTitle =
    recommended === "hybrid"
      ? "当前频次建议：先落「半自动折中底座」（低运维跑通）"
      : "当前高频场景：内置 API Agent 进入正 ROI 区间（可 0 返工复用底座）";

  const recommendationDetail =
    recommended === "hybrid"
      ? `${horizonDef.label}共跑 ${runs} 次，半自动折中用户仅花 ${hybridUserHours}h，比内置 Agent 少背 ${(
          SHARED_BASE_DEV_HOURS +
            AGENT_EXTRA_DEV_HOURS +
            agentOpsHours -
            (SHARED_BASE_DEV_HOURS + hybridOpsHours)
        ).toFixed(1)}h 开发与持续运维工时；未来若升至每周高频，可直接替换 API 适配器。`
      : `${horizonDef.label}共跑 ${runs} 次，多人并行每周反复复制的体感摩擦上升；若领导愿意批准持续运维（约 ${agentOpsHours}h）与稳定 API 渠道，可在半自动底座上直接加装 API 适配器，0 返工升级。`;

  return {
    runs,
    quarters,
    schemes,
    maxTotalHours,
    recommended,
    recommendationTitle,
    recommendationDetail,
    apiSupplyNote,
  };
}

export const PLATFORM_BADGES: readonly {
  name: string;
  status: string;
  detail: string;
  tone: string;
}[] = [
  {
    name: "豆包网页版",
    status: "免登录首选",
    detail: "30/30、50/50 压力批全过，约 30~35s，0 中文残留、0 换行双转义",
    tone: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  {
    name: "腾讯元宝",
    status: "免登录，自动修 \\\\n",
    detail: "30/30、50/50 全合法；实测抓出 JSON \\\\n 双转义（B1 7 行 / B2 3 行），系统已自动还原",
    tone: "border-blue-200 bg-blue-50 text-blue-800",
  },
  {
    name: "DeepSeek 网页版",
    status: "强制登录",
    detail: "未登录访问强制跳转 /sign_in，无法用于免登录直连演示",
    tone: "border-slate-300 bg-slate-100 text-slate-600",
  },
];
