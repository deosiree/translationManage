# 预翻译「基于 AI（网页协作）」三阶段递进演示 Mock 与开会需求方案计划

> 创建日期：2026-12-21
> 目标工作区：`F:\Documents\Repertory\PRs\workspaces\translationManage\refactor`（分支 `deosiree/refactor`，基线提交 `605b0a7`）
> 前置实测依据：`F:\DownLoads\机翻.xlsx` 全量统计 + `ego-browser` 无登录态实测豆包 / 元宝 / DeepSeek 网页版

---

## 0. 第一性原理诊断与前置实测结论

### 0.1 真实业务数据账（`F:\DownLoads\机翻.xlsx`）
- **原始规模**：6,542 行数据（有效源文 6,538 行；其中英文已填 4,430 行、英文缺失 2,112 行、俄文缺失 6,542 行、西文缺失 6,542 行）。
- **高危字符分布**：占位符（`%1..%6`、`<%1>` 等）**650 条**、内嵌换行 `\n` **52 条**、管道符 `|` / `||` **3 条**、双引号 `"` **3 条**、Tab **0 条**、反引号 **0 条**。
- **确定性去重收益**：按 `(词条, comment, 已有英文)` 唯一键去重后降至 **4,751 条唯一任务**（白省 **1,787 条 / 27.3%** 重复翻译量）：
  - **三语模式（补英+俄+西）**：**1,695 条**唯一任务（扇出覆盖 2,108 行）
  - **双语模式（已有英文，仅补俄+西）**：**3,056 条**唯一任务（扇出覆盖 4,430 行，带入已有英文既提准又省 33% Output Tokens）

### 0.2 网页 AI 最优线协议与无登录实测结果
- **选定线协议**：**紧凑编号数组 JSONL**（放进单个 ```` ```jsonl ```` 代码块）
  - 三语输入：`[1,"告警项：%1"]` → 输出：`[1,"Alarm Item: %1","Элемент тревоги: %1","Elemento de alarma: %1"]`
  - 双语输入：`[1,"重新加载参数成功","Successfully reloaded parameters"]` → 输出：`[1,"Параметры успешно перезагружены","Parámetros recargados correctamente"]`
  - 相比对象 JSON 省 **40%+ Output Tokens**；天然免疫 `|`、`"`、`,`、HTML、`\n` 和网页吞 Tab；单行独立解析天然抗截断。
- **无登录态真实跑分（`ego-browser` Default Profile，0 登录）**：
  - **豆包网页版** (`www.doubao.com/chat`)：免登录直用，连续 3 轮 0 弹窗；30 条批 30/30 通过、50 条含引号/管道符/HTML/换行批 50/50 通过（约 30~35s），0 中文残留、0 换行双转义。**首选演示平台**。
  - **腾讯元宝网页版** (`yuanbao.tencent.com/chat`)：免登录直用，连续 3 轮 0 拦截；30 条批 30/30、50 条批 50/50 全合法。**实测抓出真坑**：元宝会将 JSON 中的 `\n` 双转义为 `\\n`（B1 命中 7 行、B2 命中 3 行），解析器加确定性还原规则即可 100% 自动修复。
  - **DeepSeek 网页版** (`chat.deepseek.com`)：未登录强制跳转 `/sign_in`，不可免登录使用（仅支持免费账号登录后使用）。

### 0.3 运维成本转移边界（反画饼原则）
- 业务系统内只沉淀**确定性工程代码**（去重、切片、术语子集拼装、JSONL 解析、元宝 `\\n` 纠偏、占位符/缺行/中文残留门禁、补漏包生成、扇出回填），写完后几乎零运维。
- **不内置重型 AI Agent 调度层**，不把翻译员的体力运维转嫁成开发者的模型升级/限流/Key 计费/客诉运维债。

---

## 1. 明确目标（要素 1）

本次仅在本地完成**开会决策验证双件套**（拍板后再走 Issue 驱动正式开发与录屏）：

1. **恢复工作区基线**
   - 在 `F:\Documents\Repertory\PRs\workspaces\translationManage\refactor` 执行 `git checkout -- .`，将当前缺失的 222 个 tracked 文件完整恢复至 `605b0a7`（`deosiree/refactor`）。
2. **接入 `机翻.xlsx` 全量 6,542 条真词条作为按需懒加载本地 Mock 数据集**
   - 用一次性提取脚本将 `F:\DownLoads\机翻.xlsx` 全量 6,542 行转换为紧凑静态文件 `public/mock/ji-fan-entries.json`（不进 Biome/TSC 扫描、不增加首屏 JS 体积、不干扰现有产品种子和既有测试）。
3. **实现纯前端确定性领域引擎 `src/modules/entries/domain/webAiBatch.ts`**
   - 严格 TypeScript（零 `any`），完整覆盖：
     - `(entry, comment, existingEn)` 确定性去重分组与扇出映射；
     - 按模式拆批（`all_trilingual` 三语 1,695 条 / `ru_es_only` 双语 3,056 条 / `edge_cases_first` 高危边界优先），默认 50 条/批（可切 30/50）；
     - 紧凑数组 JSONL 提示词打包器（自动匹配本批命中术语、注入防元宝双转义指令）；
     - 确定性解析与 5 项强校验（代码块提取、逐行容错抗截断、元宝 `\\n` 双转义自动修复并计数、序号完整性/列数/占位符 `%1..%9`/`%L1`/`%s`/`<%1>`/`{0}`/非中文残留中文检查、术语一致性提示）；
     - 失败/缺失行一键生成「补漏包」Prompt；
     - 已通过批次按原行映射扇出并导出 UTF-8 BOM CSV（兼容 Excel 直接打开检查）。
4. **将现有预翻译弹窗的「基于 AI（RAG）」Tab 升级改造为三阶段递进演示工作台**
   - 保留底层枚举 `PreTranslateSourceId = "ai_rag"`，Tab 文案更新为 `基于 AI（网页协作）`（同步更新 `tests/entries/similarQuery.test.tsx` 中 1 处文案断言）。
   - 新增模块组件 `src/modules/entries/components/WebAiBatchTab.tsx` 嵌入 `PreTranslateModal.tsx`，提供三步递进演示：
     - **阶段 1「权重全放给 AI（原方案踩坑）」**：可交互翻车模拟器——展示 6,542 行原表约 47 万输出字符 vs 8K 输出天花板；点击「模拟直接甩整表给网页 AI」当场呈现第 138 行强制截断省略 `...以下省略`、行错位偏移标红、`%1` 丢失与 `||` 管道符炸裂 Markdown 表格的真实样例。
     - **阶段 2「权重全放给翻译员（手工拆表）」**：可交互工时账模拟器——可视化呈现 6,542 行纯人工拆 66 个 Excel / 132 次复制粘贴 / 3.5～5 小时搬运工时，以及无自动校验时的隐蔽错位与 `%1` 漏检风险（并附「为什么不内置全自动 Agent」的运维成本转移说明卡）。
     - **阶段 3「折中工作台（真实 6,542 条跑批）」**：全功能可用工作台——懒加载全量 6,542 条真词条（真实展示去重漏斗与 96 批列表），支持一键复制任意批次 Prompt 去无登录豆包/元宝实跑、粘贴代码块当场真校验、内置 3 个一键填充实测样本按钮（豆包 30 条全绿样本 / 元宝 30 条触发 `\\n` 自动修复样本 / 截断+丢 `%1`+中文残留拦截样本，防止开会断网翻车）、批次进度持久化至 `localStorage` 并支持导出扇出结果。
5. **产出开会防跑偏需求与汇报文档 `docs/spec/web-ai-batch-pretranslate-proposal.md`**
   - 包含：5 分钟控场逐字提纲、实测数据对比表、紧凑 JSONL 协议规范、**6 类“领导自说自话/跑偏打断”标准拦截应答卡**、运维边界声明、以及拍板后的 Issue 驱动拆解预告。

---

## 2. 分阶段实施顺序与并行切分评估

| 阶段 | 内容 | 涉及文件 |
| :--- | :--- | :--- |
| **Step 0** | 恢复 `refactor` 工作区至 `605b0a7` 并验证基线 `pnpm test` | 工作区 `git checkout -- .` |
| **Step 1** | 转换 `F:\DownLoads\机翻.xlsx` 全量 6,542 条真词条为懒加载 JSON，并抽样核验统计数字 | `public/mock/ji-fan-entries.json` |
| **Step 2A（可独立）** | 编写纯领域引擎 `webAiBatch.ts` + 实测演示预设样本 `webAiDemoFixtures.ts` + 完整单测 `tests/entries/webAiBatch.test.ts` | `src/modules/entries/domain/webAiBatch.ts`、`src/modules/entries/domain/webAiDemoFixtures.ts`、`tests/entries/webAiBatch.test.ts` |
| **Step 2B（可独立）** | 编写开会防跑偏需求汇报文档 | `docs/spec/web-ai-batch-pretranslate-proposal.md` |
| **Step 3** | 实现三阶段递进演示组件 `WebAiBatchTab.tsx`、改造 `PreTranslateModal.tsx` 与 `constants.ts`、编写/更新组件测试 | `src/modules/entries/components/WebAiBatchTab.tsx`、`src/modules/entries/components/PreTranslateModal.tsx`、`src/modules/entries/domain/constants.ts`、`tests/entries/similarQuery.test.tsx`、`tests/entries/webAiBatchTab.test.tsx` |
| **Step 4** | 全量校验（`pnpm lint` / `pnpm typecheck` / `pnpm test` / `pnpm build`）+ 本地 Vite 启服并用 `ego-browser` 端到端实跑三阶段交互验证 | 终端实跑 + 浏览器验收 |

> **并行说明**：Step 2A 与 Step 2B 文件完全正交；待计划获批后按当前运行环境能力直接有序高效落地（注：当前未启用 `/swarm` 会话，不虚报 Swarm，全部改动由本人核验差异与实跑证据）。

---

## 3. 可机判 Pass/Fail 完成标准（要素 2）

| 编号 | 验收项 | 机判 Pass 标准 |
| :--- | :--- | :--- |
| **AC-01** | 工作区恢复与数据完整性 | `public/mock/ji-fan-entries.json` 精准包含 **6,542** 条记录；经 `webAiBatch.ts` 分组去重后，`validSourceCount === 6538`、`uniqueTaskCount === 4751`、`trilingualCount === 1695`、`bilingualCount === 3056`（与 Python 实测数字 100% 吻合）。 |
| **AC-02** | 紧凑 JSONL 打包与防呆校验单测 | `tests/entries/webAiBatch.test.ts` 全部通过，至少覆盖：① 三语/双语打包与术语命中注入；② 豆包真实 30 条返回 100% 通过；③ 元宝真实含 `\\n` 双转义返回被自动还原且 `autoFixedNewlineCount > 0`；④ 漏行/末尾截断时保留有效前缀并生成精准补漏包；⑤ 修改/删掉 `%1` 或 `<%1>` 占位符被 100% 拦截；⑥ 非中文译文残留汉字被 100% 拦截；⑦ 扇出还原覆盖所有重复源行。 |
| **AC-03** | 三阶段递进演示 UI 与既有契约 | `tests/entries/webAiBatchTab.test.tsx`、`tests/entries/similarQuery.test.tsx`、`tests/entries/entriesPage.test.tsx` 及全仓库 `pnpm test` 100% PASS；三阶段可切换，阶段 1/2 模拟器点击可触发真实错误/工时面板，阶段 3 可一键填充实测样本并完成验数与保存批次。 |
| **AC-04** | 代码质量与构建门禁 | `pnpm lint`（Biome 0 error，零 `any`）、`pnpm typecheck`（`tsc --noEmit` 0 error）、`pnpm build`（Vite 构建成功）全部退出码 `0`。 |
| **AC-05** | 真实浏览器端到端实跑 | 本地启服后通过 `ego-browser` 打开 `/entries` → 点击「翻译」→ 切到「基于 AI（网页协作）」Tab，实测走完阶段 1 模拟翻车 → 阶段 2 工时账 → 阶段 3 加载 6,542 条真数据、复制第 1 批、填入实测返回通过校验，控制台无报错。 |
| **AC-06** | 汇报防跑偏文档完备性 | `docs/spec/web-ai-batch-pretranslate-proposal.md` 包含 5 分钟逐字提纲、三家无登录实测表、6 类领导打断拦截话术、协议规范与 Issue 拆分预告。 |

---

## 4. 必须出示的实跑证据（要素 3）

执行完成后必须向用户交付以下一手实跑结果（绝不口头声称）：
1. `public/mock/ji-fan-entries.json` 的校验脚本输出（精准显示 `6542` 总行、`6538` 有效源文、`4751` 去重、`1695` 三语、`3056` 双语）。
2. `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build` 的真实终端退出码与测试通过汇总。
3. 本地启动前端服务后，`ego-browser` 真实访问 `/entries` 预翻译弹窗三阶段交互验证的结果摘要（验证 6,542 条真数据加载、阶段 1 截断模拟、阶段 2 工时计算、阶段 3 豆包/元宝样本校验与故障拦截）。
4. `git status -s` 与修改文件清单（证明未触碰无关模块、未推远端）。

---

## 5. 不可打破的不变量与边界（要素 4）

1. **零外部 API 与零后端耦合**：前端代码不得包含任何大模型 API Key、外部 LLM 请求或后端接口改造；网页 AI 仅作为剪贴板外部协作对象。
2. **零 `any` 与严守 Biome 规范**：所有新增 TS/TSX 严格通过 `biome check .` 与 `tsc --noEmit`，不引入 `any` 或 `@ts-ignore`。
3. **不破坏既有 5 个预翻译来源与产品数据**：`glossary` / `file` / `product` / `machine` / `combo` 五个 Tab 的交互、表单提交、预览与冲突应用逻辑保持 100% 兼容；`entryGenerator.ts` 全局 Mock 种子不做侵入性改动。
4. **先本地后远端、先拍板后 Issue**：本次只做本地提交前验证交付，严禁 `git push`、严禁自动建 GitHub Issue 或开 PR；开会拍板后再进入 Issue 驱动开发与演示视频录制。
5. **诚实口径**：文档与 UI 中明确披露“内置 Agent 会导致运维成本转移”“DeepSeek 不可无登录”“元宝需自动修 `\\n` 双转义”，绝不画“零成本永久复用”的大饼。


---

## v2 修订：升级为「5 步选型与递进演示」（2026-12-21）

> 修订动机：用户审阅 v1（三阶段演示）后指出两点关键缺口：① 仅靠阶段 2 角落说明卡无法把“内置全自动 Agent 的持续运维成本”与“用户使用时间成本”正面摆在同一天平上；② 缺失“个人付费桌面端 AI（如本地 CLI/IDE Agent）”路径与“先全局选型分叉口、再逐项排除死胡同、最后二选一拍板”的汇报逻辑。用户真实立场：愿意开发内置 Agent，但尊重领导“想简单/低运维”约束，因此把 **3 条死胡同证伪 + 2 条共用同一底座的活路（半自动折中 vs 内置 API Agent）** 摊开供领导二选一。

### v2.1 明确目标（要素 1）
1. **升级 [WebAiBatchTab.tsx](file:///F:/Documents/Repertory/PRs/workspaces/translationManage/refactor/src/modules/entries/components/WebAiBatchTab.tsx) 为 5 步递进演示工作台**（新增纯数据/估算模块 `src/modules/entries/components/webAiStageData.ts`）：
   - **步骤 1｜选型总览**：4 个核心技术分叉口（数据预处理 / 批处理调度 / AI 供给与调用 / 校验与回填）+ 5 条完整路线四维对比矩阵（标明 3 条死胡同已证伪、2 条同底座活路二选一）。
   - **步骤 2｜网页 AI 极限**：合并整表直投翻车模拟（第 138 行截断、第 92 行错位、`%1` 丢、`||` 炸表格）与 `50/100/150` 行纯人工拆表工时账与 4 条隐蔽风险。
   - **步骤 3｜付费桌面端 AI**：坦诚展示本地付费桌面端 Agent 能做成，但量化呈现纯内容单趟 `31~43 万` Tokens（API 约 `1~3 元`）vs 多轮循环实耗 `150~350 万` Tokens（单次易打穿 `~$20/月` 会员 5h 配额）及装客户端/自费会员/操作合规 3 大推广硬门槛。
   - **步骤 4｜两条活路天平**：可交互切换使用频次（低频 1 次/季 / 中频 2 次/月 / 高频 1 次/周）、周期（1 季度 / 1 年）、API Key 供给方式（公司统一 Key / 用户自备个人 API Key），对比用户时间成本 vs 开发首期+持续运维工时；提供「模拟 1 季度内置 Agent 运维工单」（5 类按月故障工单）；突出“两条活路 100% 共用同一确定性底座，0 返工无缝升级”。
   - **步骤 5｜真实 6,542 条半自动工作台**：保留懒加载全量真词条、去重漏斗、3 组防断网预设、5 项硬校验、补漏包、`localStorage` 进度与 CSV 导出；修复右上角 3 家平台徽章 `truncate` 截断问题，并补充 API 适配器预留说明。
2. **同步微调 `constants.ts`** 中 `ai_rag` 的 `hint`（保持 `label: "基于 AI（网页协作）"` 不变）。
3. **同步重写升级 `docs/spec/web-ai-batch-pretranslate-proposal.md`**：对齐 5 步递进叙事、5 分钟逐字提纲、个人 API Key 利弊、付费桌面端百万 Token 账，并将领导打断拦截应答卡扩充为 **8 张**。
4. **同步升级 `tests/entries/webAiBatchTab.test.tsx`** 完整覆盖 5 步交互。

### v2.2 可机判 Pass/Fail 完成标准（要素 2）
- **AC-V2-1**：`webAiBatchTab.test.tsx` 覆盖 5 步切换、步骤 1 选型矩阵、步骤 2 整表模拟+手工工时账、步骤 3 百万 Token 对比、步骤 4 频次/周期/Key 切换联动+5 类运维工单展开、步骤 5 真数据工作台三预设与失败重试，全部 PASS。
- **AC-V2-2**：`pnpm lint`、`pnpm typecheck`、`pnpm vitest run tests/entries`、`pnpm build` 全部退出码 `0`（零 `any`、零 `@ts-ignore`）。
- **AC-V2-3**：`ego-browser` 在已运行 `http://127.0.0.1:5173/entries` 实跑 5 步交互，控制台 `0 Error`，步骤 5 平台徽章文字完整无截断。

### v2.3 必须出示的实跑证据（要素 3）
- `pnpm lint` / `pnpm typecheck` / `pnpm vitest run tests/entries` / `pnpm build` 真实退出码与汇总；
- `ego-browser` 5 步实跑摘要与新截图（`v2-step1-overview.png`、`v2-step3-desktop-paid.png`、`v2-step4-tradeoff-tickets.png`、`v2-step5-workbench.png`）；
- `git diff -w --stat` 与 `127.0.0.1:5173` 服务持续存活核验。

### v2.4 不可打破的不变量与边界（要素 4）
- 不改 `webAiBatch.ts`、`webAiDemoFixtures.ts`、`public/mock/ji-fan-entries.json`；
- 不破坏其余 5 个预翻译来源 Tab 与 `similarQuery.test.tsx` / `webAiBatch.test.ts`；
- 保持常驻 `http://127.0.0.1:5173` Vite 服务不被关闭；
- 零外部 API 调用、零 `any`、仅本地改动（严禁 `git push`、严禁创建 Issue/PR）。
