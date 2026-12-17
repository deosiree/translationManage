# 配置管理与跨模块联动 Spec、图解及 Mock 分批演进计划（I-01 实施中）

## 文档元数据

- `planId`: `PLAN-CONFIG-CENTER-SPEC-AND-MOCK-V2`
- `status`: `in_progress`
- `approvedScope`: `Wave 0 已审核通过；仅实现 GitHub #15 / I-01，完成验证、批量提交、推送和开 PR；之后停在 HITL-2 等用户代码审查，不合并`
- `createdAt`: `2026-12-15`
- `updatedAt`: `2026-12-15`
- `repository`: `F:\Documents\Repertory\PRs\workspaces\translationManage\basslet`
- `workspaceBranch`: `feat/config-center-i01`（从 Wave 0 工作分支快进同步到实时 main `9824ac84287b350ab697285b248bf434d7723efe` 后创建；与主工作区 `F:\Documents\Repertory\k3code\translationManage` 严格隔离）
- `migratedFromSession`: `3b2b1b21-d28e-4fa2-b467-cbcf2a1a5b58`
- `umbrellaIssue`: `#14`（OPEN；复用现有父项，未改父项正文）
- `activeIssue`: `#15`（I-01；OPEN；已通过 GitHub 子 Issue API 挂靠 #14 并读回子项列表确认）
- `relatedIssues`: `#8`、PR `#10`、PR `#12` 在 I-01 开工前实时读回均为 OPEN；PR #10/#12 目标分支为 main。后续 I-03/I-04 开工前仍须重新读取。
- `planBackupPath`: `F:\Documents\Repertory\PRs\workspaces\translationManage\basslet\.gemini\plan\config-permission-spec-and-mock-plan.md`
- `wave0Deliverables`:
  - **Agent 实现版 Spec**：`F:\Documents\Default-Obsidian\思源\词库翻译工具\new新流程方案设计\配置管理\配置管理与跨模块联动_Agent实现Spec（Mock版）.md`
  - **领导汇报版需求文档（4 节同构 SOP + 少字多图）**：`F:\Documents\Default-Obsidian\思源\词库翻译工具\new新流程方案设计\配置管理\配置管理与跨模块联动需求方案（领导汇报图解版）.md`
  - **5 组高清同源 `.drawio` + `.drawio.svg`**：`F:\Documents\Default-Obsidian\思源\词库翻译工具\new新流程方案设计\assets\drawio\配置-00~04_*.drawio(.svg)`
  - **本地 Goal / DAG / 子 Issue 草稿（挂靠 `#14`）**：`F:\Documents\Repertory\PRs\workspaces\translationManage\basslet\docs\development\config-center\{goal.md,issue-graph.md,issue-drafts.md}`
- `readOnlyBaselines`:
  - `F:\Documents\Default-Obsidian\思源\词库翻译工具\new新流程方案设计\配置管理\配置管理与权限体系 Spec（优化版·含评审多方案）.md`
  - `F:\Documents\Default-Obsidian\思源\词库翻译工具\new新流程方案设计\配置管理\UX交互链路流转与状态机审核文档.md`
  - `F:\Documents\Default-Obsidian\思源\词库翻译工具\new新流程方案设计\整体流程闭环\国际化 Qt 工具集流程闭环需求总纲（L1 图解版）.md`
  - `F:\Documents\Default-Obsidian\思源\词库翻译工具\new新流程方案设计\B端整体重构的流程闭环\B端重写与翻译CI_Eval功能需求与评审清单（L2）.md`
  - `F:\Documents\Repertory\k3code\translationManage\.gemini\plan\frontend-refactor-java-auth-and-mock-workbench.md`（主工作区旧 Plan，严格只读零触碰）

---

## 一、明确目标（Goal）

在隔离工作区 `basslet` 内，基于已审核的配置管理方案与 UX 状态机文档、已创建的跨模块主 Issue `#14` 公共规范与子 Issue 记录要求，以及历史会话 `3b2b1b21` 已对齐的决议，分波次交付「配置管理与 5 大跨模块联动」的定稿 Spec、领导图解方案及可交互前端 Mock，并严格保障主工作区与并行 PR（`#10`、`#12`）零冲突：

1. **前置核查：主工作区零污染确认（已完成只读核验）**：
   - Wave 0 核对时，主工作区 `F:\Documents\Repertory\k3code\translationManage` 位于 `main`，记录的 HEAD 为 `9824ac8`，tracked `git diff` 为空。Wave 0 开始核对时有 3 个非配置管理 untracked 文件；执行期间主工作区又出现 2 个词条/术语需求稿（`.gemini/spec/entries-management-advanced-mock-spec.md`、`.gemini/spec/术语库管理需求功能盘点-人工审查稿.md`），末次只读核对共见 5 个 untracked 文件。两份新增稿不在本任务写集，均保留未动；本次未向主工作区写入。
   - 后续全程绝不触碰主工作区任何文件，也不改动主工作区正在使用的旧 Spec/Plan。
2. **Wave 0（文档、图解与本地规划档案，零业务源码改动）**：
   - 产出 **Agent 实现版 Spec**：覆盖 `/config` 5 大业务 Tab + **开发态专属「环境配置」Tab（开发环境显示、生产环境隐藏）**、5 大跨模块联动契约、4 大状态机、共享契约 Schema、`#14` 公共布局/爆炸半径规范、`#8` 夜间双通道正交说明、5 处历史 UI 原型瑕疵修正与可机判 Pass/Fail 验收标准。
   - 产出 **领导汇报版需求文档**：遵循 L1/L2 的 4 节同构 SOP、全中文编号 `配置-1`~`配置-6`、少字多图、零 Mermaid、零代码片段、零抽象大词、100% 自明性写作。
   - 产出 **5 组同源 `.drawio` + 高清 `.drawio.svg`**（嵌入完整转义 `<mxfile>` XML `content=` 属性）。
   - 产出 **本地 `/issue-pr-loop` 规划档案**（`docs/development/config-center/{goal.md,issue-graph.md,issue-drafts.md}`）：直接挂靠已创建的跨模块主 Issue `#14`，包含 4 个垂直子 Issue 草稿（`I-01`~`I-04`，严格满足 `#14` 的 5 项子 Issue 记录要求）、对 `#14` 索引区的更新草稿、以及对 `#8` 的标准迁移评论草稿。
3. **Wave 1 ~ Wave 2（I-01 当前获批；后续节点分别授权）**：
   - `I-01`（Wave 1，GitHub #15，in_progress）：冻结共享契约 `src/shared/contracts/configCenter.ts`，交付 `/config` 完整交互 Mock（5 业务 Tab + 开发态可见/生产态隐藏的「环境配置」Tab）；保留并验证业务数据 Mock 和认证 Mock 两个独立开关、身份切换与数据重置。实现、验证、批量提交、推送和开 PR 已授权；PR 后停在 HITL-2；
   - `I-02`（Wave 2，依赖 `I-01`）：全站动态 RBAC 鉴权、菜单与路由守卫、403 缺省页、审计只读横幅与 GitLab 路径默认拒绝拦截；
   - `I-03`（Wave 2，依赖 `I-01, I-02`，**须待 PR `#12` 的同步管理变更合入 `main` 并同步基线后开工**）：词条管理去直接提交改造/冲突编辑锁/相似推荐/规则校验消缺 + 同步管理唯一人工提交中心/三方解冲突/夜间双通道与让位监控；
   - `I-04`（Wave 2，依赖 `I-01, I-02`，**须待 PR `#10` 的首页仪表盘变更合入 `main` 并同步基线后开工**，与 `I-03` 写集正交可并行）：术语库管理消费配置中心向量阈值/聚类参数与夜间覆盖快照展示 + 首页仪表盘消费 CI 护栏、0~7 号规则检查/超时降级与 TSV 消缺导出。

---

## 二、已对齐决策与本轮增量校准

1. **边界选择（继承 `3b2b1b21` 方案 A）**：Spec 一次性写全配置管理及 5 大跨模块联动契约；Mock 代码按 `I-01 → I-02 → I-03 || I-04` 拆成 4 个垂直子 Issue 分波次落地并逐个开 PR 审查合入。
2. **双文档分工（继承 `3b2b1b21`）**：领导汇报版遵循项目 L1/L2 4 节同构 SOP（少字多图 + draw.io + 全中文编号）；Agent 实现版采用自明性工程 Spec（页面拆解 + 联动契约 + 状态机 + Schema + Pass/Fail 验收）。两份均落盘至 Obsidian `配置管理/` 目录。
3. **跨模块主 Issue 直接复用 `#14`（本轮新增校准）**：`#14` 已在 GitHub 创建，不再新建 `M-00`；4 个子 Issue 草稿严格包含 `#14` 规定的 5 要素（用户场景与涉及模块、调用链/数据源/写入方/状态流、隐式不变量/权限边界/冲突处理/失败回退、影响范围、可观察验收与关联 PR），并在发布后挂靠至 `#14`。
4. **「环境配置」Tab 开发显示 / 生产隐藏策略（本轮新增校准）**：
   - 完整保留现有 [EnvironmentConfigPanel.tsx](file:///F:/Documents/Repertory/k3code/translationManage/src/modules/config/components/EnvironmentConfigPanel.tsx) 里的 Mock 开关、分模块数据源策略（Mock/Go）、Mock 数据集全量/单表重置、恢复默认配置及快捷身份切换，并与新权限体系联动（补齐测试科/多部门快捷体验账号，切号实时生效只读横幅与 403 守卫）；
   - **显式补齐环境门控**：当前仓库代码在生产环境也会渲染「环境配置」Tab，本次改造升级为**仅在开发环境显示、生产环境彻底隐藏**。可见性只由 `import.meta.env.DEV` 控制；`enableMockAuth` 只作为开发面板内可编辑的设置，不能反向打开生产环境的 Tab。生产构建须过滤 `environment`，并在直接访问或恢复到该 Tab 时回落至首个可见业务 Tab，不挂载 Mock 调试面板。
5. **三处口径冲突统一 + `#8` 夜间双通道解耦 + 5 处静态原型瑕疵修正（继承 `3b2b1b21`）**：
   - 4 个内置 `scene_key` 统一为 `entry.search_recommend`、`glossary.search_recommend`、`glossary.cluster_qc`、`dashboard.ci_guard_disambiguation`；
   - 三维 AND 空交集严格禁用「保存生效」并标黄提示原因；
   - 夜间任务正交拆分为**通道 1（术语检查与索引更新，严格只写派生状态、不改译文、不提交，守住 `#8` 红线）**与**通道 2（自动同步与兜底提交，按活跃产品开关运行、策略 A/B 插件切换、冲突即挂起）**；
   - 修正 3 张静态 UI 原型的 5 处瑕疵（子视图拆分与锁图标补全、摘要条方位文案与语种基线继承、让位/直推 CI 分列、归档项目明确未勾禁用、权重/TopK 可编辑与 RRF/FFR 词典说明）。

---

## 三、公理设计需求分析（FR / DP 与解耦矩阵）

- **分析模式**：新模块需求设计（配置管理）+ 既有项目优化（5 大跨模块联动 + 环境配置生产态隐藏修复）

### 3.1 需求追踪矩阵（FR-01 ~ FR-10）与设计参数（DP-01 ~ DP-10）

| FR 编号 | 可观察功能需求（Pass/Fail 口径） | 需求来源 | 对应 DP | 耦合状态 | 子 Issue |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FR-01** | 建立跨模块共享契约（权限码、统一产品 ID/双编码语种映射、规则/自动化/向量策略、工作区脏态/冲突锁）；保留「环境配置」Tab 且满足**开发环境可见、生产环境隐藏**并与新权限数据联动切号 | 仓库现状 + 用户新增约束 + `#14` | **DP-01**：共享契约层 `src/shared/contracts/configCenter.ts`（Zod 强校验）+ 环境门控与 Mock Store 注册桥接 | 解耦根因 | `I-01` |
| **FR-02** | `/config` 支持扁平功能项 CRUD、部门权限配置（缩权自动裁剪下属超标权限并返回受影响清单）、用户子集带锁锁定及「部门↔GitLab 路径」映射（未映射默认拒绝） | Spec 二/七 + UX 2.1 | **DP-02**：RBAC 权限计算与路径映射配置模块 | 解耦 | `I-01` |
| **FR-03** | `/config` 支持按产品+分支管理 0~7 号规则、白/黑名单互斥单选、三维 AND 独立卡片（300ms 预检摘要+50 条样本抽屉、空交集禁保存）、导入 Diff 预检（输入 `CONFIRM`）及双写失败重试 | Spec 三 + UX 2.2/3.1 + 对齐决议 | **DP-03**：产品级规则引擎、三维 AND 预检与导入导出模块 | 解耦 | `I-01` |
| **FR-04** | `/config` 支持规则模板 CRUD、复制复用与勾选多目标产品统一下发 | Spec 四 | **DP-04**：规则模板库与跨项目下发模块 | 解耦 | `I-01` |
| **FR-05** | `/config` 支持夜间双通道配置（活跃产品勾选/已归档未勾禁用、通道 1 术语检查只读调度参数[承接 `#8`]、通道 2 同步脚本策略 A/B 与直推 CI、分片+检查点让位） | Spec 五 + UX 2.3/3.2 + `#8` | **DP-05**：夜间双通道自动化策略与让位配置模块 | 解耦 | `I-01` |
| **FR-06** | `/config` 支持全局语种向量基座（权重与 TopK 可编辑、改模型触发 `STALE`）+ 4 大内置 `scene_key` 与动态新增挂载点（JSON/KV/Schema 三视图校验与双写镜像） | Spec 六 + UX 2.4/3.4 + 对齐决议 | **DP-06**：向量基座与动态场景注册表模块 | 解耦 | `I-01` |
| **FR-07** | 全站主导航、路由守卫、403 缺省页、审计只读横幅与推仓路径默认拒绝拦截均实时读取配置中心权限定型与部门缩权结果 | Spec 二 + UX 2.1 + `#14` | **DP-07**：全站动态鉴权守卫、只读横幅与路径拦截器 | 解耦 | `I-02` |
| **FR-08** | `/entries` 落实单入口公理（移除直接「提交(N)」与提交弹窗→改为未提交徽章+跳 `/sync`+二次确认放弃改动），补齐 `CONFLICTED` 锁、`AUTO_COMMITTED` 提示、`entry.search_recommend` 推荐与规则校验回显 | Spec 五/六 + UX 2.3/3.3 | **DP-08**：词条工作区单入口改造、推荐面板与规则校验联动 | 解耦 | `I-03` |
| **FR-09** | `/sync` 升级为唯一人工提交中心（文件 Diff 树、人工 `add/commit/push`+路径拦截 403、冲突三方合并解锁词条、夜间双通道与让位续跑状态面板） | Spec 五 + UX 2.3/3.2/3.3 + PR `#12` 基线 | **DP-09**：同步管理唯一提交中心、三方解冲突与夜间调度监控 | 解耦 | `I-03` |
| **FR-10** | `/glossary` 消费 `glossary.search_recommend`/`glossary.cluster_qc` 并展示 `STALE/DEGRADED` 与 `#8` 覆盖快照；`/dashboard` 消费 `dashboard.ci_guard_disambiguation`、呈现规则阻断/15s 降级仅报告并支持一键导出 TSV 跳消缺 | Spec 三/六 + UX 2.2/3.4 + `#8` + PR `#10` 基线 | **DP-10**：术语库与首页仪表盘配置消费及消缺闭环适配器 | 解耦 | `I-04` |

### 3.2 设计矩阵（DP 为行、FR 为列；`X`=存在依赖，空白=核实无影响）

| DP \ FR | FR-01 | FR-02 | FR-03 | FR-04 | FR-05 | FR-06 | FR-07 | FR-08 | FR-09 | FR-10 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **DP-01**（共享契约与环境门控） | **X** | X | X | X | X | X | X | X | X | X |
| **DP-02**（权限与路径配置） | | **X** | | | | | X | | | |
| **DP-03**（产品规则与三维预检） | | | **X** | X | | | | X | | X |
| **DP-04**（规则模板下发） | | | | **X** | | | | | | |
| **DP-05**（夜间双通道自动化） | | | | | **X** | | | X | X | X |
| **DP-06**（向量基座与场景注册） | | | | | | **X** | | X | | X |
| **DP-07**（全站动态鉴权与路径拦截） | | | | | | | **X** | X | X | X |
| **DP-08**（词条单入口/推荐/校验） | | | | | | | | **X** | | |
| **DP-09**（同步唯一提交与解冲突） | | | | | | | | | **X** | |
| **DP-10**（术语与首页消费适配器） | | | | | | | | | | **X** |

- **结构判断**：10×10 严格**上三角解耦矩阵（Decoupled Design）**，对角全 `X` 且下三角全空。
- **确定实施顺序（自上而下）**：`DP-01` + `DP-02..06`（`I-01`） → `DP-07`（`I-02`） → `DP-08`+`DP-09`（`I-03`） 与 `DP-10`（`I-04`）并行候选（前提是对应前置 PR `#12` / `#10` 已合入 `main`）。
- **信息量分析**：缺乏真实生产并发概率分布，标注为**无法量化**；但相较模块间直读内部 Store，单向依赖契约层彻底消除了循环返工与跨分支合并冲突。

---

## 四、可机判 Pass/Fail 完成标准（Acceptance Criteria）

### 4.1 Wave 0 机判标准（7 项全 `PASS` 且退出码 `0`）
1. `CHECK_WORKSPACE_ISOLATION`：主工作区 `F:\Documents\Repertory\k3code\translationManage` 的 tracked `git diff` 为空；原有 3 个非配置管理 `.gemini` 文件保留，执行期间出现的 2 份词条/术语需求稿保留且未触碰；主工作区不含本规划文件或 `docs/development/config-center`。新工作区 `basslet` 仅有本规划备份与 3 份 Wave 0 本地规划文档新增，`src/` 与 `tests/` 零修改。
2. `CHECK_BASELINE_UNTOUCHED`：所有只读基线文档（2 份配置旧审核稿 + L1/L2 + 主工作区旧 Plan）字节数与修改时间零改动。
3. `CHECK_5_DRAWIO_VALID_AND_EMBEDDED`：5 组 `.drawio` 与 `.drawio.svg` 均落盘、XML 合法、`.drawio.svg` 含可解码 `content=` 属性、同父级节点矩形零重叠不越界；5 张图与 3 张静态 UI 原型 100% 嵌入领导汇报版。
4. `CHECK_LEADER_SOP_AND_STYLE`：领导汇报版严格具备 `## 1.`~`## 4.` 四主章；第 2 节 `- [ ]` 计数为 `0`；全文代码块、`SPEC-|FR-\d|DP-\d|L1-R|L2-` 及禁用抽象大词计数均为 `0`；第 4 节完整覆盖 `配置-1`~`配置-6`。
5. `CHECK_AGENT_SPEC_COMPLETE`：Agent Spec 覆盖 `FR-01`~`FR-10`、5 大跨模块联动、4 大状态机、5 业务 Tab + 开发态专属「环境配置」Tab（可见性只由 `import.meta.env.DEV` 控制）、`#14` 公共视口布局与爆炸半径账本、4 个统一 `scene_key`（无废弃旧短名残留）、`#8` 夜间双通道说明与 5 处 UI 原型瑕疵修正表。
6. `CHECK_GOAL_DAG_AND_EPIC14`：`goal.md` 包含完整目标验收锚点；`issue-graph.md` 挂靠已创建的 `#14`、100% 映射验收锚点、依赖表无环且 `I-01`~`I-04` 写集互不重叠（且注明 `I-03` 依赖 PR `#12`、`I-04` 依赖 PR `#10` 的合入基线约束）；`issue-drafts.md` 包含 4 份满足 `#14` 五要素要求的子 Issue 草稿 + `#14` 索引追加草稿 + `#8` 迁移评论草稿。
7. `CHECK_PLAN_BACKUP_COMPLETE`：本计划文件落盘；当前获批范围明确为动作 A，Wave 0 完成后状态更新为 `awaiting_wave0_review`。

### 4.2 Wave 1 ~ Wave 2 门禁标准（每子 Issue 均须全项通过）
- `pnpm format --check`、`pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build` 全部 exit 0（0 error / 0 warning）；
- `I-01` 必须包含**可机判单测**验证：「环境配置」Tab 仅由开发构建标志控制：`DEV=true` 时无论 `enableMockAuth` 值如何均可见且可切换 Mock/重置/切号；`DEV=false` 时无论 `enableMockAuth` 值如何都完全隐藏且不可渲染；
- 新增领域单测与组件测试覆盖对应 FR、状态机与跨模块爆炸半径；
- 本地 `vite` 热更新可验对应页面；PR 使用 `Refs #<子Issue>`（Mock 阶段不自动关闭原 Issue），合并后回写 `#14` 追踪索引；未经 HITL-2 明确放行严禁自动合并。

---

## 五、必须出示的实跑证据（Required Evidence）

1. **Wave 0**：机判校验脚本完整终端输出（7/7 `PASS`，exit 0）+ 全部产物路径与字节大小 + 主工作区与 `basslet` 的 `git status --short` 只读对比证据；已完成并经用户审核通过。
2. **Wave 1 ~ Wave 2（每子 Issue）**：`format / typecheck / lint / test / build` 实跑输出摘要、环境配置开发/生产态双场景单测结果、核心 diff 摘要、GitHub Issue/PR 实时读回 URL 与状态。

---

## 六、不可打破的不变量与边界（Invariants & Boundaries）

1. **主工作区与旧 Spec/Plan 严格隔离**：严禁修改、删除或覆盖主工作区 `F:\Documents\Repertory\k3code\translationManage` 任何文件及旧 Spec/Plan；所有开发均在隔离工作区 `basslet`（或独立子分支）内完成。
2. **开发环境配置保留与生产隐藏底线**：保留「环境配置」Tab 全部 Mock 调试与数据重置能力并联动新权限切号，同时强制门控为**开发环境显示、生产环境隐藏**。
3. **跨模块公共 UI/UX 不变量（继承 `#14`）**：全站根布局锁定 `h-screen w-screen overflow-hidden`，左侧 120px 纵向主导航，容器各自独立滚动，表头 `sticky top-0` 且分页区固定底部，禁用脆弱的 `calc(100vh-...)`。
4. **单入口公理与夜间双通道底线（继承 `#8` + 定稿方案）**：人工提交唯一入口只在 `/sync`，`/entries` 严禁保留直接提交入口；夜间通道 1（术语检查与索引）只更新派生状态，绝不改译文或自动提交；夜间通道 2（自动同步）仅对开启开关的活跃产品运行且冲突即挂起。
5. **权限与路径防越权底线**：严格满足 `用户权限 ⊆ 部门权限`；部门缩权自动剥离下属超标权限；测试科锁死全局只读不可超配；未映射 GitLab 路径一律 `403` 默认拒绝。
6. **公理设计与 Schema 锁定红线（`#14` 核心约束）**：跨模块契约沉淀在 `src/shared/contracts/` 并以 Zod 强校验；严禁跨模块直引内部 Mock Store；严禁新增 `any` 或 `!`。
7. **外部动作门禁**：本会话已明确授权仅对 #15/I-01 实现、验证、批量提交、推送和创建 PR；未授权更新 #14 正文、评论 #8、实现 I-02 至 I-04 或合并。PR 创建并读回后必须停在 HITL-2 等用户代码审查；不得自动合并。
