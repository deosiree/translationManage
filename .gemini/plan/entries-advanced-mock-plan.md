# 词条管理高级 Mock — 公理设计 Plan（HITL-1 确认包）

## 0. 文档元数据

| 项 | 值 |
| --- | --- |
| goalId | `GOAL-ENTRIES-ADVANCED-MOCK` |
| 状态 | 待 HITL-1 审批 |
| 日期 | 2026-12-16 |
| 仓库 / worktree | `F:/Documents/Repertory/PRs/workspaces/translationManage/feat-entries` |
| 基线 HEAD | `dd3dc179bd540c462fe1c187c4182050000b40ab`（= origin/main） |
| 分支 | `deosiree/feat-entries` |
| 需求源 | `F:/Documents/Repertory/k3code/translationManage/.gemini/spec/entries-management-advanced-mock-spec.md` v0.7 |
| 关联 Issue | `#3`（模块主线，保持 OPEN，PR 用 `Refs #3`）、`#14`（跨模块公共规范） |
| PR 目标分支 | `main`，停在 HITL-2，不合并 |
| 模式 | 新需求设计（公理设计：FR-01..13 / DP-01..13） |
| 协作 Skill 计划 | `$align` 已完成（会话 ID 51020323，用户选 A 全量）→ 本 Plan → HITL-1 → `@扇出扇入` 任务拆解与并行实现（deepseek harness）→ 新子代理审查 → PR → HITL-2 |
| 性能口径 | 速度第一：纯 Mock、复用 Ports/Adapters + localStorage mock store；不接 DB/Go/Git；测试只跑 vitest 定向 + 四项总检 |

---

## 1. 六维查漏补缺与需求边界

| 维 | 结论 |
| --- | --- |
| ① 用户与触发 | 4 身份（admin / reviewer / translator / noperm）进入 `/entries`；入口含 `/dashboard` 下钻（`selectedIds`）与 `/sync` 回流 |
| ② 主路径与数据流 | 产品树（范围）→ 合并表（查询）→ 行编辑/审核/预翻译/导入导出（写草稿与审核状态）→ dirtyCount → 跳 `/sync` |
| ③ 异常与回退 | 403 无权限；缺快照灰禁+弹窗；冲突锁编辑；预翻译冲突不写；导入失败行不落库；索引降级；规则 block 阻断 |
| ④ 非目标 | 真实 DB/Go/向量/机翻/Git/CI；改源文本；伪本地化；本地编译自测；历史 diff；改 glossary/config/sync 页面；新增/删除源词条 |
| ⑤ 约束与不变量 | 见 §5（INV-01..20）与 §6（PT-01..12 特性测试） |
| ⑥ 可机判验收 | Spec §7 AT-01..44（实存 38 条）逐条映射 §3 列 + §10 任务；验证命令 `pnpm typecheck && pnpm lint && pnpm test && pnpm build` |

`NEEDS CLARIFICATION`：无阻断项。4 条 Spec 内部矛盾按 §7 读法处理，HITL-1 一并确认。

**证据边界**：现状结论全部来自本 worktree 源码（HEAD `dd3dc17`）与 GitHub Issue 读回；Spec 结论来自 v0.7 文档；无实测性能数据。

---

## 2. FR 追踪矩阵（FR-01..13）

| FR | 可观察结果 | 来源 | 机判验收 | DP | 耦合 | 任务 |
| --- | --- | --- | --- | --- | --- | --- |
| FR-01 | 无 `entries:read` → `/entries` 403 不加载数据；树 公司→部门→产品→模块，点击切换范围 | Spec §2.2 第 2 条；FR-01 | AT-01/02 | DP-01 | 已解耦 | T-02, T-04, T-07 |
| FR-02 | 多条件筛选（语种→选中的语种只筛该语种完整度/状态）；表头全选作用当前筛选；跨页跨产品保留；清空归零；行编辑按 `productId+entryId` | FR-02 | AT-03/04 | DP-02 | 已解耦 | T-04, T-07, T-09 |
| FR-03 | 仅 `entries:edit` 可改翻译；只写 translations；保存后 dirtyCount 增；approved/rejected 再编辑回 pending；取消丢弃；只读/归档/锁禁用；审核状态不计脏 | FR-03 | AT-05/06/35 | DP-03 | 已解耦 | T-02, T-04, T-07 |
| FR-04 | 预翻译五来源（术语库/文件/产品/机翻/组合）+ 冲突方案（来源\|自身）+ 空白策略（保留空白\|用非空白填充）+ 冲突内联与聚合 + 规则1 block 灰禁 | FR-04, §4.1 | AT-07/37..44 | DP-04 | 已解耦 | T-03, T-05, T-07 |
| FR-05 | 导出弹窗（范围/记录数/语种/字段/格式/去重键）；导入 UTF-8 CSV 预览（更新/未匹配/重复/格式错误）；失败行 Excel；聚合回填映射 | FR-05 | AT-09/10/33 | DP-05 | 已解耦 | T-03, T-06, T-07 |
| FR-06 | `entries:review` 才能审；弹窗显示已选/产品/语种/状态；只改状态；通过时提交术语库（沉淀/挂载/冲突拒绝保持待审核）；去术语库消警带参 | FR-06 | AT-11/12/31/34 | DP-06 | 已解耦 | T-02, T-04, T-07 |
| FR-07 | 0..7 规则结果可定位；`block` 阻断保存与导入，`report` 仅提示；导出失败行；词条页不改规则 | FR-07 | AT-14/33 | DP-07 | 已解耦 | T-01, T-03, T-06 |
| FR-08 | 快照首次拉取创建、每次拉取更新；缺快照灰禁+弹窗；重新拉取后全量 hash 对比列出本地修改 | FR-08, §3.1 | AT-15/16 | DP-08 | 已解耦 | T-01, T-03, T-08, T-07 |
| FR-09 | 只显示 dirtyCount + 跳 `/sync`；无提交/冻结/哈希；同步门禁读英文基准+规则阻断+冲突；远端冲突锁编辑 | FR-09 | AT-17/18/20 | DP-09 | 已解耦 | T-04, T-07, T-08 |
| FR-10 | 120px 导航不变；树与表各自滚动；表头 sticky、分页固定 | FR-10, Issue #14 | AT-19 | DP-10 | 已解耦 | T-04, T-07 |
| FR-11 | 相似推荐：空输入不发请求；按 `entry.search_recommend` 阈值/TopK 降序；索引生命周期 UNINDEXED/BUILDING/READY/STALE/DEGRADED；>3s 本地编辑距离；可复制引用跳术语库 | FR-11, §5 | AT-13/27 | DP-11 | 已解耦 | T-01, T-03, T-08, T-07 |
| FR-12 | 产品树多选合并成一张表，每行带产品/分支来源；取消恢复；不动表选；空产品不报错 | FR-12 | AT-28 | DP-12 | 已解耦 | T-02, T-07 |
| FR-13 | 聚合/取消聚合互斥，默认取消；聚合配置模态框可选任意列，默认「词条+Tag+Comment」，每次从默认开始；聚合行「聚合数」+「详情」弹窗组表；组内编辑应用全组并正确增脏 | FR-13 | AT-29/30/36/41 | DP-13 | 已解耦 | T-03, T-05, T-07 |

---

## 3. DP 设计矩阵（DP 为行，FR 为列；`X`=改变该 DP 可能改变该 FR；空白=已核实无直接影响）

列顺序：`FR-01 | FR-03 | FR-12 | FR-13 | FR-02 | FR-06 | FR-07 | FR-04 | FR-05 | FR-08 | FR-09 | FR-10 | FR-11`

| DP \ FR | 01 | 03 | 12 | 13 | 02 | 06 | 07 | 04 | 05 | 08 | 09 | 10 | 11 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| DP-01 范围与稳定身份 | X | X | X | X | X | X | | X | X | | X | | |
| DP-03 翻译草稿与审核状态分账 | | X | | X | X | X | X | X | X | | X | | X |
| DP-12 产品树多选与合并查询 | | | X | X | X | | | X | | | X | | |
| DP-13 共享聚合组件与组详情 | | | | X | X | | | X | X | | X | | |
| DP-02 查询与表格选择 | | | | | X | X | | X | X | | | | |
| DP-06 审核与术语冲突 | | | | | | X | | | | | | | |
| DP-07 配置与规则消费 | | | | | | | X | X | X | | X | | X |
| DP-04 英文校验与预翻译五来源 | | | | | | | | X | X | | X | | |
| DP-05 文件交换与映射 | | | | | | | | | X | | | | |
| DP-08 快照维护与缺快照恢复 | | | | | | | | | | X | X | | |
| DP-09 产品脏状态与同步导航 | | | | | | | | | | | X | | |
| DP-10 页面布局适配 | | | | | | | | | | | | X | |
| DP-11 相似场景消费与索引降级 | | | | | | | | | | | | | X |

**结构判断**：13×13 方阵；对角 13 个 X 全部存在；所有非对角 X 都在上三角；无 `?`。判为**可解耦（上三角）**。

**DP 调整顺序（从上到下）**：`DP-01 → DP-03 → DP-12 → DP-13 → DP-02 → DP-06 → DP-07 → DP-04 → DP-05 → DP-08 → DP-09 → DP-10 → DP-11`。对应任务波次：先冻结身份与存储分账（T-01/T-02），再冻结聚合与选择语义（T-03/T-05），最后是消费型 DP（T-06/T-08）。

**耦合重设计说明**（初稿两处耦合已消）：
- 初稿把「审核状态」放进 `TranslateStatus` 单字段（FR-03 与 FR-02/FR-06/FR-09 互相牵连，行内非对角 X 落到下三角）。改为 **DP-03 新开 `reviewByLanguage` 映射 + 内容字段独立**，行内 X 全部回到右上方。
- 初稿把「互斥聚合」当主表私有视图（DP-13 与 DP-02/FR-02 双向耦合）。改为 **shared 层 `AggregateView` 纯函数 + 配置模态框组件**，主表与预翻译冲突区只以 props 消费，DP-13 行 X 只在 FR-13 右侧。

**信息公理**：
- 候选 A：扩展现有 `translateStatus` 为每语种枚举。候选 B：新增独立 `reviewStatusByLanguage`。无实测成功率 `p`，**信息量无法量化**；按独立公理判 B 胜（A 使 DP-03 与 DP-02/DP-06/DP-09 出现双向 X，违反独立性公理）。
- 候选 A2：聚合做数据结构重排（改 items）；A3：聚合仅视图层分组（原 items 不变，组内编辑逐条写回）。同样无法量化；A3 满足「聚合不改数据」不变量（INV-09），选 A3。

---

## 4. DP 落地清单（对应文件与写集）

| DP | 落地载体（写集） |
| --- | --- |
| DP-01 | `src/modules/entries/domain/types.ts`、`domain/identity.ts`（新，`entryKeyOf`） |
| DP-02 | `domain/selection.ts`、`src/shared/selection/*`（复用）、`components/EntryFilterBar.tsx` |
| DP-03 | `domain/types.ts`（`reviewByLanguage`）、`adapters/mockEntriesAdapter.ts`、`domain/reviewStatus.ts`（新） |
| DP-04 | `domain/pretranslate.ts`（新）、`components/PreTranslateModal.tsx` |
| DP-05 | `domain/csvExchange.ts`（新）、`components/ExportEntriesModal.tsx`、`components/ImportEntriesModal.tsx`（新） |
| DP-06 | `adapters/mockEntriesAdapter.ts`（review 入口）、`components/ReviewEntriesModal.tsx` |
| DP-07 | `domain/configConsume.ts`（新）、`modules/config/domain/types.ts`（增量字段）、`modules/config/adapters/mockConfigAdapter.ts`（只读方法） |
| DP-08 | `domain/snapshot.ts`（新）、`components/SnapshotDialog.tsx`（新） |
| DP-09 | `domain/types.ts`（`dirtyCount` 语义）、`components/EntryToolbar.tsx`、`pages/EntriesPage.tsx`、`hooks/useEntriesWorkspace.ts` |
| DP-10 | `components/EntryTable.tsx`、`pages/EntriesPage.tsx`（布局不动 `WorkspaceLayout`） |
| DP-11 | `domain/similarity.ts`（新）、`components/SimilarityPanel.tsx`（新） |
| DP-12 | `components/EntryProductTree.tsx`、`hooks/useEntriesWorkspace.ts`、`adapters/mockEntriesAdapter.ts`（多产品查询） |
| DP-13 | `src/shared/aggregate/{core.ts,AggregateConfigModal.tsx,GroupDetailDialog.tsx}`（新）、`components/EntryTable.tsx` |

---

## 5. 隐式不变量（硬约束，实现与测试必须逐条成立）

| ID | 不变量 | 机判方式 |
| --- | --- | --- |
| INV-01 | 写翻译内容 ⇒ `dirtyCount` 增；该语种审核状态若为 `approved`/`rejected` 则回落 `pending_review`；只写审核状态 ⇒ `dirtyCount` 不变、快照 hash 不变 | PT-01/PT-02 |
| INV-02 | `dirtyCount` = 产品内与种子不同的内容 patch 数（`dirtyByProduct[pid].length`）；审核状态永不进入 dirty 集合 | PT-01 |
| INV-03 | 行身份 = `productId + entryId`；合并表内不得用 `entryId` 单独定位 | PT-04 |
| INV-04 | 只能写 `translations`（及审核状态走独立接口）；`entry/key/tag/comment/entrySource/diFileName/maxByte/updater` 传给 `updateEntryPatch` 时被白名单拒绝（抛错或忽略，统一为忽略且不改值） | PT-03 |
| INV-05 | 无 `entries:read` → 不渲染表格、不调 `queryEntries`；无 `entries:edit` → 无编辑按钮；无 `entries:review` → 无审核按钮、无审核状态下拉，写入默认 `pending_review` | PT-11 |
| INV-06 | 审核状态仅三态 `pending_review/approved/rejected`，按语种存储；「已翻译/未翻译」属内容完整度，不是审核态 | PT-02 |
| INV-07 | 树多选只改查询范围，不清空表选；表选总数 = Σ`getSelectedCount(selection, total)` | PT-04 |
| INV-08 | 表头全选只作用于当前范围+已提交筛选命中的条目，不扩到其他产品或模块 | PT-04 |
| INV-09 | 聚合只改视图；组内编辑对组内每条记录逐条 `updateEntryPatch`，各产品 dirtyCount 分别递增 | PT-05, PT-06 |
| INV-10 | 聚合/取消聚合互斥；默认取消聚合；聚合配置每次打开从 `["entry","tag","comment"]` 开始，不持久化 | PT-05 |
| INV-11 | 空白语义：`trim()` 后空串统一 `""`；「保留空白」+来源=自身 → 不写；「保留空白」+来源=来源 → 写来源；「用非空白填充」→ 写来源 | PT-07 |
| INV-12 | 预翻译冲突项不接受自动写入，保留原值，不计 dirty；「应用 N 条」只落已解决项 | PT-07 |
| INV-13 | `/entries` 无提交/冻结按钮、无 commit 弹窗、无 `commitProductChanges` 调用、不生成哈希；`dirtyCount>0` 只显示数量与 `/sync` 链接 | PT-12 |
| INV-14 | 快照 = 内容投影 SHA-256：按 `productId + ':' + entryId + ':' + lang + ':' + trim(text)` 排序拼接；与审核状态、显示顺序无关 | PT-08 |
| INV-15 | 术语库 `reject` 回写只改对应语种审核状态，不改翻译、不增 dirty、不回待审核 | PT-02 |
| INV-16 | 相似推荐：空输入零请求；索引态非 `READY` 不伪造命中；耗时 >3000ms 切 `DEGRADED` 并用本地编辑距离；结果按 similarity 降序 | PT-09 |
| INV-17 | CSV 导入：UTF-8；block 规则命中行不落库；未唯一映射行不覆盖（记录行号/原值/原因）；失败行 Excel 只含失败行 | PT-10 |
| INV-18 | `WorkspaceLayout` 导航宽 `w-[120px]` 不改；树与表各自滚动；表头 `sticky`；分页固定在表格容器底部 | AT-19 |
| INV-19 | mock store `tm_entries_*` 版本从 2 升到 3 触发种子重建（旧本地数据丢弃可接受） | PT-01 初始化断言 |
| INV-20 | 不改 `glossary` / `sync` 模块内部实现；`config` 只做增量只读扩展（新增字段与方法，不改既有语义） | `git diff --stat` 白名单校验 |

---

## 6. 特性测试（property tests，位于 `tests/entries/*.test.ts(x)`）

| ID | 性质 | 断言形态 |
| --- | --- | --- |
| PT-01 | dirty 单调与幂等 | 随机序列：内容写→dirty∈{+1,0}；状态写→dirty 恒等；重复保存同值→dirty 不增 |
| PT-02 | 审核状态机 | 穷举 (初始态 × 动作) 12 格：edit 内容→pending；仅改态→原态；reject 回写→rejected 且内容不变 |
| PT-03 | 写白名单 | 任意非 translations 字段写入不改变记录快照 |
| PT-04 | 选择代数 | 随机 toggle/全选/清空/树切换：总数=Σ组计数；树切换前后 selection 恒等 |
| PT-05 | 聚合等价 | 任意行集合与列子集：展平后集合相等；组数=唯一键数；空列集时「确定」禁用 |
| PT-06 | 组内编辑写回 | 组内 N 条 → N 个产品各自 dirty 增量 = 该产品命中数 |
| PT-07 | 预翻译策略真值表 | 2 策略 × 2 来源 × 2 空/满 = 8 格，逐格断言写入值与 dirty |
| PT-08 | 快照稳定 | 输入重排/状态变化→hash 恒等；任一语种内容变化→hash 变 |
| PT-09 | 相似降序 | 输出序列单调不增；空输入请求计数 0；超时分支返回 DEGRADED 标记 |
| PT-10 | 导入行级校验 | 混合通过/失败行：落库数=通过行数；失败行不改变任何记录 |
| PT-11 | 权限矩阵 | 4 身份 × {read, edit, review, commit} 结果符合 INV-05/13 |
| PT-12 | 无提交入口 | 渲染 `/entries` 后 DOM 无 /提交|冻结|Commit|Push/ 按钮；`commitProductChanges` 未被调用（spy） |

AT 对照：AT-01/02‥AT-20、AT-27..AT-44 逐条映射到上表或 e2e 级 `tests/entries/entriesPage.test.tsx`（见 §10 T-10）。

---

## 7. Spec 矛盾读法（HITL-1 一并确认）

| ID | 原文 | 本 Plan 读法 |
| --- | --- | --- |
| R-01 | §11 仍写「补预翻译三来源」，FR-04 为五来源 | 以 FR-04 为准：五来源；§11 为遗留文案，不改原 Spec 文件，本 Plan 记录勘误 |
| R-02 | FR-05 导入预览含「新增」行，§2.2 第 10 条与 C-08 禁新增源词条 | 导入只做「更新」；「新增」行记为「未匹配（不支持新增）」失败行，不落库 |
| R-03 | FR-10「不改全局导航宽度」 vs §2.3 / #14 的 120px | 现状 `WorkspaceLayout.tsx:70` 已是 `w-[120px]`；读作「不得变更现有 120px」 |
| R-04 | 现行工具栏有「提交（N）」与冻结弹窗，FR-09 要求删除 | 全部删除（按钮、弹窗、hook mutation、port/adapter 方法、文案）；现有测试断言同步改写 |

---

## 8. 爆炸半径

**直接写集（允许改）**
- `src/modules/entries/**`（domain / adapters / components / hooks / pages）
- `src/shared/aggregate/**`（新）
- `src/modules/auth/domain/types.ts`（权限码 +`entries:read`,`entries:edit`；`mockAuthAdapter.ts` 预设身份分配）
- `src/modules/config/domain/types.ts`、`src/modules/config/adapters/mockConfigAdapter.ts`（增量只读：`targetLanguages`、规则 0..7 摘要、`entry.search_recommend` 阈值）
- `tests/entries/**`、`tests/auth/**`、`tests/config/**`（同步断言）

**禁止改**：`src/shared/layout/WorkspaceLayout.tsx`、`src/modules/glossary/**`、`src/modules/sync/**`、`src/modules/dashboard/**`、`src/modules/config/components/**`、`src/modules/config/pages/**`、`.gemini/spec/**`（主工作区文件）。

**受影响测试（必然要改）**：`tests/entries/entriesPage.test.tsx`（提交按钮、3 Tab 预翻译、单 `translateStatus` 断言）、`tests/entries/mockEntriesAdapter.test.ts`、`tests/auth/auth.test.tsx`（权限码增多）、`tests/config/environmentConfig.test.tsx`（仅当 config 类型字段被断言时）。

**权限分配**：`admin`=read+edit+review；`reviewer`=read+review；`translator`=read+edit；`noperm`=无。

---

## 9. 任务 DAG（交 `@扇出扇入` 拆解；子代理使用 deepseek harness）

**并发 Schema**：独立任务 11 个（含 1 个审查任务）；建议最大并发 4；运行时 Worker capacity = `unknown`（由 `@扇出扇入` 实核）；关键路径 `T-01 → T-02 → T-04 → T-07 → T-10 → T-11`；共享入口 Fan-in 单写者 = `useEntriesWorkspace.ts`、`EntriesPage.tsx`（归 T-07）；GitHub 写入只由外环（lead）执行。

| 任务 | 依赖 | 写集（互斥） | 交付 |
| --- | --- | --- | --- |
| T-01 地基 | — | `entries/domain/types.ts`、`domain/constants.ts`、`domain/port.ts`、`domain/identity.ts`、`domain/reviewStatus.ts`、`domain/configConsume.ts`、`modules/auth/domain/types.ts`、`modules/auth/adapters/mockAuthAdapter.ts`、`modules/config/domain/types.ts`、`modules/config/adapters/mockConfigAdapter.ts`、`shared/aggregate/types.ts` | 类型/权限/配置消费契约冻结；store key 与版本 3 常量 |
| T-03 纯逻辑 + 特性测试 | T-01 | `entries/domain/pretranslate.ts`、`csvExchange.ts`、`snapshot.ts`、`qualityRules.ts`、`similarity.ts`、`shared/aggregate/core.ts`、`tests/entries/{pretranslate,csvExchange,snapshot,qualityRules,similarity,aggregateCore}.test.ts` | PT-05/07/08/09/10/11 绿 |
| T-02 适配器与存储 | T-01 | `entries/adapters/mockEntriesAdapter.ts`、`adapters/entryGenerator.ts`、`adapters/index.ts`、`tests/entries/mockEntriesAdapter.test.ts`、`tests/entries/reviewStatus.test.ts` | PT-01/02/03 绿；remove commit；per-language review；多产品查询；快照 hash；导入回写 |
| T-04 主表/工具栏/审核弹窗 | T-01, T-02 | `components/EntryTable.tsx`、`EntryToolbar.tsx`、`ReviewEntriesModal.tsx`、`EntryFilterBar.tsx` | 删除提交/冻结与 Comment 编辑；语种+审核状态成对列；审核冲突跳转 |
| T-05 预翻译 + 聚合 UI | T-01, T-03 | `components/PreTranslateModal.tsx`、`shared/aggregate/AggregateConfigModal.tsx`、`shared/aggregate/GroupDetailDialog.tsx`、`shared/aggregate/index.ts` | 五来源表单、双策略、内联冲突、规则1 灰禁、聚合配置与详情弹窗 |
| T-06 导入导出 | T-01, T-03 | `components/ExportEntriesModal.tsx`、`components/ImportEntriesModal.tsx` | 范围/字段/格式/去重键；导入预览与失败行导出 |
| T-08 快照/相似面板 | T-01, T-03 | `components/SnapshotDialog.tsx`、`components/SimilarityPanel.tsx` | 缺快照弹窗；相似推荐降级与复制引用 |
| T-07 集成（fan-in 单写者） | T-02, T-04, T-05, T-06, T-08 | `hooks/useEntriesWorkspace.ts`、`pages/EntriesPage.tsx`、`components/EntryProductTree.tsx` | 产品树多选、合并查询、聚合状态机、快照流程、dirtyCount 跳 `/sync`、挂载所有弹窗 |
| T-09 页面级测试 | T-07 | `tests/entries/entriesPage.test.tsx` | AT-01..20/27..44 可机判断言；PT-04/06/12 |
| T-10 全量验证 | T-09 | 无（只读+执行） | `pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全绿；输出存档 |
| T-11 独立审查（新子代理） | T-10 | 无写；只出报告 | 对照 §5 不变量 × §3 矩阵逐条核；Critical/Major 需修复后复审 |

**子代理约束（写入每份 brief）**：① 先读 `AGENTS`/仓库规则与目标文件；② 只用 T 字头写集，越界即停并回报；③ 不改 Spec、不改 glossary/sync/dashboard；④ 不得 `git push` / `gh` 写入；⑤ 交付格式：改了什么、PT/AT 命中、执行的命令与真实输出；⑥ 模型走 deepseek harness（由 `@扇出扇入` 指定具体型号与并发上限）。

---

## 10. 审查门与 PR

- **节点审查**：T-02、T-03 完成各开 1 次独立子代理抽查（不写代码），确认 INV-01..06、INV-16/17 与矩阵方向；发现问题回到对应任务，不进入下一波。
- **全量扇入审查**：T-07/T-09 完成后开**新**子代理（不带实现上下文）做全量审查：INV-01..20、AT 映射、测试真实性、写集越界检查（`git diff --stat`）、Spec 读法 R-01..R-04。Critical/Major=0 才允许提 PR。
- **PR**：分支 `deosiree/feat-entries` → `main`；标题 `feat(entries): 词条管理高级 Mock（公理设计、五来源预翻译、聚合视图、快照与审核分账）`；正文含 `Refs #3`、`Refs #14`、FR/DP 矩阵摘要、PT/AT 结果、未运行项、风险；创建后 `gh pr view --json` 读回；**停在 HITL-2，不合并**。

---

## 11. HITL-1 确认包

**待审**：本 Plan（§1–§10）；读法 R-01..R-04；权限分配。

**授权清单（勾选项）**
1. 本地修改（写集见 §8）——已授权（用户选 A）
2. 建分支/切换分支：已在 `deosiree/feat-entries`
3. 推送 `origin deosiree/feat-entries` —— 需确认
4. 创建 PR（目标 `main`，`Refs #3`、`Refs #14`）—— 需确认
5. 合并 —— **未授权**（HITL-2 明确放行后另办）
6. 新建/更新 Issue —— 不执行（本 Plan 不建新 Issue）

**批准后执行顺序**：用户回「HITL-1 通过 / 批准计划」→ 直接进入实现阶段（或把本文件交 `@扇出扇入` 拆解扇出）→ T-01..T-11 → 新子代理审查 → 推送并开 PR → HITL-2。
