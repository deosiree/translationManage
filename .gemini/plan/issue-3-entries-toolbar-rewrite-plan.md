# Issue #3 追评：词条管理工具栏下拉重构与核心流重写计划（公理设计 + TDD）

> **关联 Issue**：[#3](https://github.com/deosiree/translationManage/issues/3)（`feat(entries): 重构迁移词条管理模块`，Mock 阶段按原约定使用 `Refs #3` 且合入后保持 `OPEN`）
> **诊断基线**：分支 `feat-entries` · 基线 Commit `87414f5704e1abf2fcfcbd8dce388b2617717f9e` · 预期 PR 目标分支 `main`
> **策略原则**：**彻底删旧重写（Clean-Room Rewrite）**，不做旧壳补丁；**TDD + 特性测试先行**，先用自动化测试锁死保留域不变量与新需求红灯，再按公理设计解耦顺序重写；**开发期仅执行 `entries` 模块测试验证（`pnpm vitest run tests/entries`），不执行全量跨模块测试**。

---

## 一、明确目标与非目标边界（Plan 要素 1）

### 1.1 目标
将 `/entries` 词条管理工作台的顶部工具栏从“3 分组动态平铺”彻底重写为“5 入口下拉风格”，并同步重构背后的 5 条核心业务流：
1. **翻译 ▾（主按钮，2 项下拉）**：
   - `本地翻译`：彻底删除旧 6 Tab 与 AI 策略/网页协作；重写为单一「优先级组合方案」面板（初始默认 `1. 公共词条库（勾选）`、`2. 指定产品`、`3. 机翻`，三者均可勾选/取消与上下调整优先级顺序），表格单行操作「预翻译」同步更名为「翻译」并与批量共用同一弹窗。
   - `导入翻译`：并入翻译下拉，用户选择已翻译文件导入；后台自动识别普通词条文件或聚合代表项文件并回填（普通按 ID 精准写，聚合按固定聚合键扇出回填），不新增源词条，保留校验失败行明细与导出。
2. **聚合 / 取消聚合（一键切换，无弹窗）**：
   - 取消自定义聚合字段弹窗（删除 `AggregateConfigModal`），规则写死为 **`词条 + Comment + 英文`**，并在按钮 `title`/悬停 tips 中显式展示（`按「词条 + Comment + 英文」聚合`）。
   - 聚合态作为轻量 Mock 持久化属性（含「聚合列表」「聚合数量」）存入前端 Mock Store（无需真实 DB 建模），切产品/刷新可恢复。
3. **同步与比对 ▾（5 项下拉，严格对齐设计图）**：
   - 菜单固定 5 项且常驻可点：`拉取`、`处理冲突`、`提交`、`推送` | 分割线 | `历史比对`（删除旧动态「同步」合并按钮及 `GitActionButton` 动效壳）；多选产品树时默认作用于当前聚焦产品；未绑定 Git、无冲突、无可推送提交或无变更时均给出明确提示（有未解决冲突时阻断推送并引导处理冲突）。
   - **提交**：校验变更数据，只展示实际变更词条明细与校验状态；有无变更均给出明确提示（无变更禁提交）。
   - **历史比对**：彻底改为**纯 Git 端双版本差异比对**（基线 Commit A vs 目标 Commit B），移除 DB 端列、移除冲突混入、移除推送按钮。
   - **无本地提交记录回滚**：B 端不做本地提交记录与 `reset` 能力；在规格文档中补充「GitLab `revert` 增量回滚 + B 端拉取最新代码」标准操作说明。
4. **导出（极简范围确认 + 统一双 Sheet 无感导出）**：
   - 极简弹窗仅保留「导出范围」（有勾选默认已勾选 N 条，未勾选默认当前筛选全部 M 条）与「导出列」，彻底移除手工“去重/不去重”与去重键选项。
   - 确认后导出单一统一文件，内含 **2 个 Sheet**：
     - Sheet 1：`完整词条`（全量明细行）
     - Sheet 2：`聚合代表项`（按 `词条 + Comment + 英文` 去重的代表项，附聚合组标识与聚合数量）
   - 文件名按当前聚合态打标区分（如 `<product>_聚合.xls` / `<product>_普通.xls`），用户无感操作。
5. **列设置**：按截图改为**纯图标按钮**（保留 `aria-label="列设置"` 与悬浮 tips），并保持与查询区「翻译语种」完全独立。

### 1.2 明确非目标
- 不接入真实 Go 后端与真实 Git/GitLab 服务（保持 Mock Adapter + `EntriesPort` 契约闭环）。
- 不新增源词条（导入/本地翻译/行内编辑严格遵循只写 `translations` 白名单）。
- 不做 B 端「本地提交记录」及 `git reset` 回滚。
- 不保留「基于 AI（网页协作）」及任何 AI 翻译策略。
- 不修改左侧产品状态树、查询栏（`EntryFilterBar`）、冲突解决单表（`EntriesConflictView` 主干）与非 `entries` 业务模块。
- 开发验证阶段不运行全量跨模块测试套件（仅针对 `tests/entries` 运行验证）。

---

## 二、公理设计分析（Axiomatic Design）

### 2.1 模式与 6 维查漏补缺核查
- **分析模式**：既有项目优化（局部删旧重写）
- **证据边界**：
  - *代码已证明*：`EntryToolbar.tsx` 现为 3 分组 + `GitActionButton` 动态合并「同步」；`PreTranslateModal.tsx` 含 6 Tab（含 `WebAiBatchTab`）；`AggregateConfigModal.tsx` 仅被 `EntriesPage.tsx` 引用；`EntriesHistoryDiffView.tsx` 现为单 Commit 对 DB 对比并含推送；`public-entries` 模块已存在 `getPublicEntriesPort()`；`tests/entries/` 含 9 个测试文件（其中 4 个为废弃的 WebAi / 旧工具栏相似查询测试）。
  - *用户已确认*：通过 `/align` 3 轮确认——去 AI 策略、去本地提交记录（改写 GitLab revert 文档）、彻底删旧重写、聚合态持久化（聚合列表/聚合数量）+ 双 Sheet 统一无感导出、废弃旧测试并仅跑本模块测试。
  - *NEEDS CLARIFICATION*：无阻塞项；仅保留实现细节默认假设（导出在浏览器端生成标准双 Sheet Excel XML `.xls`/SpreadsheetML 或标准 ZIP `.xlsx` 无需新增第三方依赖，且纯函数输出结构化 `ExportWorkbookModel` 供 TDD 机判）。
- **6 维核查**：① 触发场景（`/entries` 工具栏 5 入口与行内翻译）已闭环；② 主路径数据流（`UI → Domain纯函数 → EntriesPort → Store`）已闭环；③ 异常边界（未绑定 Git、无变更提交、未解决冲突禁推、导入失败行导出、回滚改走 GitLab revert）已闭环；④ 非目标明确；⑤ 不变量 `INV-01..INV-08` 锁定；⑥ 验收标准与实跑证据可机判。

### 2.2 需求追踪矩阵（FR-01..FR-07 ↔ DP-01..DP-07）

| FR 编号 | 来源 | 可机判验收条件（Pass/Fail） | 对应 DP | 抽象层级 | 耦合状态 | Plan 阶段 |
| --- | --- | --- | --- | --- | --- | --- |
| **FR-01** | Issue #3 追评 + 截图 | 工具栏仅渲染 5 个顶层入口：`翻译▾`（展开仅 `本地翻译`/`导入翻译`）、`聚合`/`取消聚合`（hover tips 含「词条 + Comment + 英文」）、`同步与比对▾`（展开仅 `拉取`/`处理冲突`/`提交`/`推送` + 分割线 + `历史比对`）、`导出`、`列设置`；无旧 3 分组/动态「同步」按钮 | **DP-01**：重写无状态受控 `EntryToolbar.tsx`（固定下拉菜单，删 `GitActionButton` 与 `.git-action-slot`） | UI 交互壳层 | 独立 | Phase 4（Fan-in） |
| **FR-02** | 用户对齐 #1 | 点击「本地翻译」或行内翻译打开单一优先级编排弹窗：无多 Tab、无 AI 入口；默认「公共词条库」第 1，产品（多选源产品）与机翻（单选引擎）可勾选及调整上下顺序；按优先级命中首个非空来源写入，冲突进入预览决断 | **DP-02**：重写 `LocalTranslateModal.tsx` + `domain/localTranslate.ts`（对接 `public-entries` + 产品库 + 机翻有序回退，复用 `planPreTranslate`） | 领域引擎 + 弹窗 | 独立 | Phase 3 |
| **FR-03** | Issue #3 追评 + 对齐 #3 | 点击「导入翻译」选择已翻译文件（或导入文本/文件对象）；系统自动识别普通文件（按 `entryId` 写单条）或聚合代表项文件（按 `词条 + Comment + 英文` 扇出写整组），不新增源词条，失败行明细展示且可导出失败行 | **DP-03**：重写 `ImportTranslateModal.tsx` + `domain/importAutoDetect.ts`（解析双 Sheet/CSV 并自动判别普通 vs 聚合模式） | 领域引擎 + 弹窗 | 依赖 DP-04 聚合键 | Phase 3 |
| **FR-04** | Issue #3 追评 + 对齐 #3 | 点击「聚合」不弹窗，直接按 `词条 + Comment + 英文` 生成并持久化聚合态（产品维度保存聚合开关、每组「聚合列表/memberIds」与「聚合数量/aggregateCount」）；刷新/切回产品保持聚合态；点击「取消聚合」清除持久化态 | **DP-04**：新建 `domain/aggregation.ts` + Store 持久化聚合态字段（删除 `AggregateConfigModal.tsx`） | 核心数据模型与持久化 | 基础依赖源 | Phase 2 |
| **FR-05** | Issue #3 追评 + 对齐 #2 | 点击「提交」先校验当前产品真实变更：无变更时明确提示“当前无待提交变更”且禁提交；有变更时仅展示变更词条明细与质量校验结果，提交后清空本地修改并更新 `aheadCount`；拉取/处理冲突/推送行为完整，删旧 `syncWithGit` | **DP-05**：重写 `GitCommitModal.tsx` + `EntriesPort.getPendingCommitDiff(productId)` 变更明细查询 | Git 工作流 + 弹窗 | 独立 | Phase 3 |
| **FR-06** | Issue #3 追评 | 点击「历史比对」进入纯 Git 双版本差异视图：提供「基线版本 Commit」与「目标版本 Commit」双选择器，表格仅展示两 Git 版本间翻译差异；无「DB 端翻译」列、无冲突标记/操作列、无「推送」按钮；支持模块过滤与 CSV 导出 | **DP-06**：重写 `EntriesHistoryDiffView.tsx` + `EntriesPort.getGitVersionDiff(productId, baseHash, targetHash, moduleName?)`（删除 `pushHistoryDiff`） | Git 只读 Diff 引擎 + 视图 | 独立 | Phase 3 |
| **FR-07** | Issue #3 追评 + 对齐 #2/#3 | 点击「导出」按所选/筛选词条生成统一双 Sheet 导出文件（Sheet 1 完整词条 + Sheet 2 聚合代表项含聚合数量），无手工“去重/不去重”选项，文件名按当前聚合态打标区分；文档补充 GitLab `revert` + B 端拉取回滚指引 | **DP-07**：重写 `ExportEntriesModal.tsx` + `domain/exportWorkbook.ts`（双 Sheet 纯构建器）+ 回滚规范文档 | 导出引擎 + 文档 | 依赖 DP-04 聚合键 | Phase 3 |

### 2.3 设计矩阵（DP 为行，FR 为列；按解耦顺序排列）

> 图例：`X` = 改变该 DP 会直接影响对应 FR；空白 = 已核实无影响；`?` = 证据不足（本矩阵已消除全部 `?`）。

| DP \ FR | FR-04 (持久化聚合) | FR-02 (本地翻译) | FR-03 (导入翻译) | FR-05 (校验提交) | FR-06 (纯Git比对) | FR-07 (双Sheet导出) | FR-01 (下拉工具栏) |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **DP-04** 聚合键与持久化模型 | **X** | | **X** | | | **X** | |
| **DP-02** 本地优先级翻译 | | **X** | | | | | |
| **DP-03** 自动识别导入 | | | **X** | | | | |
| **DP-05** 校验变更提交 | | | | **X** | | | |
| **DP-06** 纯 Git 双版本 Diff | | | | | **X** | | |
| **DP-07** 双 Sheet 导出 + 回滚文档 | | | | | | **X** | |
| **DP-01** 5 入口下拉工具栏 | | | | | | | **X** |

### 2.4 结构判断与信息量分析
- **结构判断**：`7 × 7` 方阵、**严格上三角矩阵（解耦设计 / Decoupled Design）**，无环耦合。
- **正确执行顺序（上三角自上而下）**：
  1. **先锁定 DP-04**（`词条 + Comment + 英文` 聚合键与持久化聚合属性），作为 `DP-03`（聚合导入扇出）与 `DP-07`（Sheet 2 代表项生成）的唯一事实源；
  2. **并行/顺序实现互不耦合的 DP-02、DP-03、DP-05、DP-06、DP-07**；
  3. **最后 Fan-in 组装 DP-01**（`EntryToolbar` + `useEntriesWorkspace` + `EntriesPage`）。
- **信息公理**：缺少真实线上用户误操作率与任务耗时分布观测数据，信息量 `I = -log2(p)` **无法量化**；定性上，通过写死聚合键、取消手工去重切换、改为双 Sheet 统一导出，消除了用户在聚合/导出/导入三个环节的格式决策分支，显著降低操作错误面。

---

## 三、不可打破的不变量与爆炸半径边界（Plan 要素 4）

### 3.1 必须锁进自动化测试的不变量（Invariants）
- **INV-01（写白名单与不新增词条）**：行内编辑、本地翻译、导入翻译只能更新既有词条的 `translations`，绝不新增源词条、绝不修改 `entry`/`comment`/`tag`/`key`。
- **INV-02（固定聚合键等价性与持久化）**：聚合键严格等于 `[entry.trim(), comment.trim(), translations.english.trim()]`；任意词条集合聚合后展平与原集合逐条守恒，且 `sum(group.aggregateCount) === totalRows`；持久化状态在重新挂载/切回产品后完整还原。
- **INV-03（双 Sheet 导出守恒）**：导出产物永远包含 `完整词条` 与 `聚合代表项` 两个 Sheet；Sheet 1 行数 === 导出源集合条数；Sheet 2 行数 === 按固定聚合键去重后的组数；Sheet 2 所有代表项的 `aggregateCount` 之和 === Sheet 1 总行数。
- **INV-04（导入自动识别与原子失败隔离）**：导入同时支持普通文件（按 `entryId` 更新单条）与聚合代表文件（按聚合键扇出更新同组全部成员）；`invalid`/`unmatched`/`duplicate`/`blocked` 行绝不写入，且失败行导出仅包含失败行。
- **INV-05（提交强校验门禁）**：无真实变更时 `pendingChanges.length === 0`，弹窗/操作明确提示「当前无待提交变更」且禁止提交；有变更时仅展示真实变更行（字段/前后值），提交后清零当前产品未提交改动并递增 `aheadCount`。
- **INV-06（历史比对纯 Git 隔离）**：历史比对只比较两个 Git Commit（`baseCommitHash` vs `targetCommitHash`），不受本地 DB 未提交脏数据影响，不显示「DB 端翻译」「操作」「推送」或冲突态。
- **INV-07（保留域无回归）**：左侧产品树右键增改与状态 Icon、查询栏 `PatternSearchInput`/`TagMultiSelect`/`是否修改`/`近似查询`、跨页全选三态、列设置独立性、缺快照门禁、冲突解决单表二元决策全部零回归。
- **INV-08（爆炸半径约束）**：
  - **允许删除的废弃文件**：
    - `src/modules/entries/components/WebAiBatchTab.tsx`
    - `src/modules/entries/components/WebAiSelectionSteps.tsx`
    - `src/modules/entries/components/webAiStageData.ts`
    - `src/modules/entries/domain/webAiBatch.ts`
    - `src/modules/entries/domain/webAiDemoFixtures.ts`
    - `src/modules/entries/domain/webAiEntrySource.ts`
    - `src/modules/entries/components/GitActionButton.tsx`
    - `src/modules/entries/components/SimilarQueryModal.tsx`
    - `src/shared/aggregate/AggregateConfigModal.tsx`
    - `public/mock/ji-fan-entries.json`
    - 旧测试：`tests/entries/webAiBatch.test.ts`、`tests/entries/webAiBatchTab.test.tsx`、`tests/entries/webAiEntrySource.test.ts`、`tests/entries/similarQuery.test.tsx`
  - **允许修改/重写的文件**：`src/modules/entries/**`、`src/index.css`（仅删废弃 `.git-action-slot` 样式）、`tests/entries/**`、`docs/spec/entries-refactor-26.md`（或新增 `docs/spec/entries-toolbar-rewrite.md` 含 GitLab revert 回滚规范）。
  - **禁止触碰**：`src/modules/{auth,config,dashboard,glossary,public-entries,sync}/**`、`tests/{auth,config,dashboard,glossary,public-entries,sync}/**`。

---

## 四、TDD 分阶段执行计划（先特性测试锁现状，再红-绿-重构）

### Phase 0：废弃清理 + 保留域特性测试锁定（Characterization Tests）
- **动作**：
  1. 删除确认废弃的 4 个旧测试脚本及旧文件清单中的无引用死代码（先确认零外部引用）。
  2. 新增 `tests/entries/preservedBehavior.characterization.test.tsx`，把现有**保留域的真实行为**锁死进自动化测试（产品树状态/右键增改、查询栏筛选与 `是否修改`/`近似查询`、跨页全选、列设置独立性、单表冲突解决 `用 Git / 用 DB`、缺快照门禁），作为后续重写的爆炸半径防线。
- **阶段验证**：`pnpm vitest run tests/entries/preservedBehavior.characterization.test.tsx tests/entries/domainProperties.test.ts tests/entries/selection.test.ts`

### Phase 1：DP-04 固定聚合键与持久化模型（TDD Red → Green）
- **Red**：新增 `tests/entries/aggregation.test.ts`，锁定 `INV-02`（固定键 `entry + comment + english`、聚合列表/聚合数量投影、展平守恒、Store 持久化与跨挂载恢复、取消聚合清空持久化）。
- **Green**：实现 `src/modules/entries/domain/aggregation.ts` 并在 `mockEntriesAdapter.ts` / `EntriesPort` 接入持久化聚合态 API（`getAggregationState` / `setProductAggregated`）。
- **阶段验证**：`pnpm vitest run tests/entries/aggregation.test.ts`

### Phase 2：并行领域引擎重写（DP-02 / DP-03 / DP-05 / DP-06 / DP-07，TDD Red → Green）
- **DP-02 本地优先级翻译**：
  - Red：`tests/entries/localTranslate.test.ts`（默认公共词条库第 1、产品/机翻可勾选与重排顺序、按序命中首个非空来源、无 AI 源、冲突进预览决断、`INV-01`）。
  - Green：新建 `domain/localTranslate.ts` + 重写 `LocalTranslateModal.tsx`（删除旧 `PreTranslateModal.tsx`），适配器接入 `getPublicEntriesPort()` 公共词条库查询。
- **DP-03 自动识别导入翻译**：
  - Red：`tests/entries/importAutoDetect.test.ts`（自动识别普通表 vs 聚合代表表、普通按 ID 精准写、聚合按 `entry+comment+english` 扇出写整组、不新增源词条、失败行明细与导出、`INV-04`）。
  - Green：新建 `domain/importAutoDetect.ts` + 重写 `ImportTranslateModal.tsx`（替代旧 `ImportEntriesModal.tsx`）。
- **DP-05 校验变更提交**：
  - Red：`tests/entries/commitValidation.test.ts`（无变更时返回空列表并禁提交/给提示；有变更时仅返回变更词条明细含前后值；提交后清空未提交变更并推进 `aheadCount`、`INV-05`）。
  - Green：在 `EntriesPort` + `mockEntriesAdapter.ts` 新增 `getPendingCommitChanges(productId)`，移除 `syncWithGit`；重写 `GitCommitModal.tsx`。
- **DP-06 纯 Git 双版本历史比对**：
  - Red：`tests/entries/gitVersionDiff.test.ts`（选基线 Commit A 与目标 Commit B 输出纯 Git 差异；不受 DB 未提交脏改动干扰；不含推送与冲突解决、`INV-06`）。
  - Green：在 `EntriesPort` + `mockGitWorkspaceStore.ts` / `mockEntriesAdapter.ts` 新增 `getGitVersionDiff(productId, baseCommitHash, targetCommitHash, moduleName?)`，移除 `pushHistoryDiff`；重写 `EntriesHistoryDiffView.tsx`。
- **DP-07 统一双 Sheet 导出 + GitLab 回滚文档**：
  - Red：`tests/entries/exportWorkbook.test.ts`（验证双 Sheet 模型：`完整词条` + `聚合代表项` 守恒 `INV-03`、文件名按聚合态打标、Workbook 序列化可被 `importAutoDetect` 往返解析）。
  - Green：新建 `domain/exportWorkbook.ts` + 重写 `ExportEntriesModal.tsx`；更新规格文档补充 **GitLab `revert` + B 端「拉取」增量回滚规范**。

### Phase 3：DP-01 工具栏下拉重写与工作台 Fan-in（TDD Red → Green）
- **Red**：重写 `tests/entries/entriesToolbarAndFlows.test.tsx`（替换旧 `entriesPage.test.tsx` / `entriesRefactor26.test.tsx` 中已废弃的旧 3 分组、旧 6 Tab、旧单 Commit 历史比对断言），覆盖全部 5 入口端到端交互。
- **Green**：重写 `EntryToolbar.tsx`、`useEntriesWorkspace.ts`、`EntriesPage.tsx`（接入全部新组件，移除所有废弃引用），清理 `src/index.css` 废弃 `.git-action-slot` 样式。

### Phase 4：本模块验证与交付（严格只跑 `entries` 模块测试）
- 执行本模块测试与静态门禁：
  1. `pnpm vitest run tests/entries`（仅运行 `entries` 模块全部测试）
  2. `pnpm typecheck`
  3. `pnpm lint`（0 error / 0 warning）
  4. `pnpm build`
- （可选）本地 dev server 真实浏览器验收（使用 `ego-browser` 检查工具栏 5 入口交互与视觉对齐截图）。

---

## 五、可机判 Pass/Fail 完成标准与实跑证据（Plan 要素 2 & 3）

| 验收项 | 机判标准 | 必须出示的实跑证据 |
| --- | --- | --- |
| 废弃文件清理 | 10 个废弃源码/数据文件 + 4 个旧测试脚本已删除，全仓零悬空引用 | `git status --short` + `pnpm typecheck` 退出码 0 |
| 保留域特性测试 | 特性测试全部通过，证明树/查询/跨页全选/列设置/冲突解算无回归 | `pnpm vitest run tests/entries/preservedBehavior.characterization.test.tsx` 输出 |
| FR-01 ~ FR-07 自动化测试 | 所有新 TDD 单测与集成测试 100% Pass | `pnpm vitest run tests/entries` 完整通过汇总（文件数/用例数/退出码 0） |
| 静态门禁与构建 | TS 零错误、Biome 0 error / 0 warning、Vite 生产构建成功 | `pnpm typecheck && pnpm lint && pnpm build` 关键输出 |
| 回滚文档说明 | 规格文档明确记载「GitLab `revert` + B 端拉取」增量回滚流程 | 文档 diff 路径与行号链接 |

---

## 六、HITL-1 确认包（等待用户批准后执行）

- **协作 Skill 计划**：`$issue-pr-loop`（外环流程与 HITL-1/2 门禁）+ `$公理设计需求分析`（已完成 FR/DP 矩阵）+ `/align`（已完成 3 轮对齐）。
- **当前会话真实可用执行路由**（请确认其一）：
  1. **单 Agent 顺序执行（本会话 Gemini Neon，默认推荐）**：单模块内共享 `port.ts`/`types.ts`/`useEntriesWorkspace.ts`，零合并冲突且 TDD 红绿节奏连贯。
  2. **主协调 + 只读/写子代理（`invoke_subagent`）**：Phase 1 后将独立域引擎分片并行，最后主会话 Fan-in 集成。
  > 说明：当前会话未通过 `/swarm` 启动原生 Swarm，故不宣称启动 Swarm。
- **外部动作授权清单（逐项确认；默认不含合并）**：
  - [ ] **本地重写实现**：按本计划删除旧文件/旧测试、按 TDD 重写代码与文档，仅跑 `tests/entries` + `typecheck` + `lint` + `build`
  - [ ] **GitHub Issue #3 追评**：在 Issue #3 下追加本次重构规格与验收清单评论
  - [ ] **Git 提交与推送**：提交并推送至当前分支 `feat-entries`
  - [ ] **创建 PR**：向 `main` 发起 PR（`Refs #3`，交付后停在 HITL-2 `awaiting_review`，**明确不授权合并**）
