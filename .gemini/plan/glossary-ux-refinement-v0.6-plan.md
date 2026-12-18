# 术语库聚类查重工作台与交互收口 v0.6（执行基线）

> 状态：`APPROVED_FOR_EXECUTION`
> 日期：2026-12-17
> 分支：`deosiree/feat-similarity-and-orphan`（本次读取时确认）
> 关联：Issue #5；Issue #5 继续保持 OPEN，Mock/UI 验收 PR 使用 `Refs #5`
> 用户本轮确认：聚类查重数据区选用 **B：簇汇总表 + 右侧明细抽屉**。
> 当前授权：PR #24 已按用户指令合并；已追评 Issue #5。继续实施本计划、验证、推送并创建 `Refs #5` 新 PR；独立审查和平台必需检查通过后按正常流程自动合并。不得绕过 required review/check 或 branch protection；Issue #5 保持 OPEN。

## 0. 本轮修订摘要

本稿承接此前 v0.6 交互收口草案，并按用户选定的 B 方案和最新规则归属修订：

1. 聚类查重结果区采用全宽簇汇总表，查看单簇时在结果区右侧打开明细抽屉；大簇抽屉内使用翻译分组快捷筛选和虚拟滚动成员表。
2. 聚类规则统一归入配置管理的固定场景 `glossary.cluster_qc`。术语库页只提供 `关键字 / 词条 / 翻译` 过滤及 `重新聚类 / 查询 / 重置 / 重置忽略` 四个操作，不展示算法开关或相似度参数。
3. 把原先拟放在术语库页的 `[✓] Comment`、`[✓] 语种` 控件移到配置管理；配置场景补齐相应规则数据。配置页现有通用字段名“阈值”过于笼统，计划候选文案为“最低相似度”。
4. 保留此前已对齐的 2×2 导航、术语沉淀命名、三 Tab 质检结构、归档只读、空挂部门范围，以及词元 Comment、模块筛选和表单外置 Label 等修正。
5. 按用户要求继续推进至交付门；C1–C4 采用第 8 节明确列出的执行默认值，并保留为可追踪假设，不再作为开始实现的阻塞项。

原型参考：[方案 B 簇汇总表与明细抽屉](../../../../../_tmp/windows-user-temp/codex-glossary-cluster-review-20261217/cluster-layout-review.html)。它是独立临时目录下的交互稿，不属于仓库实现文件。

## 1. 目标、问题与边界

### 1.1 目标

收口 `/glossary` 的术语沉淀与质检交互，并补足配置中心与聚类引擎之间的 Mock 配置链路。用户能区分“用语义检索找参考”和“聚类查重治理全库”，能在大簇中快速看分布、定位成员并完成合并、区分或忽略。

### 1.2 当前证据

- [SimilarityCheckView.tsx](../../src/modules/glossary/components/SimilarityCheckView.tsx) 目前在页面内显示阈值滑块、关键词筛选和重新聚类按钮，并把一个簇的所有成员直接渲染为表格行。
- [types.ts](../../src/modules/glossary/domain/types.ts) 的 `TermClusterQueryParams` 直接接收阈值，`SimilarityClusterMember` 尚无 `comment` 字段；`TokenTermFilter` 虽已有 `comment`，但 `TokenTermRecord` 没有对应属性。
- [configCenter.ts](../../src/shared/contracts/configCenter.ts) 已有固定场景键 `glossary.cluster_qc`，`VectorScene` 目前只有通用 `threshold` 等字段，没有 Comment、语种或空挂比例配置。
- [VectorsTab.tsx](../../src/modules/config/pages/tabs/VectorsTab.tsx) 把该场景的相似度字段统一显示为“阈值”。
- [similarity-capabilities.md](../../docs/spec/similarity-capabilities.md) 当前写有“相似检查支持阈值调节”，需改为页面消费配置、配置中心维护规则。
- Issue #5 的 2026-12-17 追评要求全库双信号聚类、人工处理簇、空挂共用聚类事实源，以及归档产品只读边界；本轮已追加 v0.6 阶段追踪评论。

### 1.3 非目标

- 不接真实 Go 后端，不改路由，不改同步/Git 提交流程，不增加新的固定向量场景键。
- 不把语义检索改成全库聚类，也不把词元候选挖掘改成检索重排。
- 不自动合并、删除或回写词条管理；任何真实数据处置仍须落在已定义的术语库写边界内。
- 不关闭 Issue #5；Mock/UI 阶段的 PR 继续使用 `Refs #5`。新 PR 经独立审查与平台门禁通过后按本轮授权自动合并，不伪造 GitHub review，也不绕过平台要求。

## 2. 用户已确认的产品决策

| 区域 | 已确认决定 |
| --- | --- |
| 顶层导航 | 保持 `完整词条 / 原子词元` × `术语沉淀 / 术语质检` 2×2；保留返回总览。 |
| 术语沉淀 | 两类对象都在“术语查询”内提供 `常规查询 | 语义检索`；语义检索通过阈值弹窗设值，确认后立即查询；保留统一“查询 / 重置”。 |
| 原子词元沉淀 | 另有唯一“候选挖掘”入口，需选择产品；候选新增前拦截所选产品中的异译冲突。 |
| 术语质检 | 完整词条和原子词元都保留 `异译冲突 | 聚类查重 | 空挂清理` 三 Tab；空挂清理不选产品，扫描当前可见部门全部产品，包含归档产品。 |
| 聚类规则 | 所有聚类判断规则由配置管理维护；术语库聚类页只保留三项过滤和四个操作。 |
| 聚类数据区 | 选用 B：簇汇总表 + 右侧明细抽屉。 |
| 模块筛选 | 词元沉淀沿用现有六个业务模块选项，名称统一为“模块”，并使用多选。 |
| 归档产品 | 可查看历史异译告警；所有回写词条管理的动作灰禁并显示提示；术语库侧动作保持可用。 |
| 空挂清理 | 空挂按部门范围内所有产品（含归档）的引用数合计为 0；建议删除/保留按簇内空挂比例二档判断；只写术语库，删除前二次确认。 |

## 3. 公理设计：功能需求与设计参数

| FR | 功能需求 | DP（设计参数） | 耦合与隔离 |
| --- | --- | --- | --- |
| FR-01 命名清晰 | 沉淀检索与全库治理能从标题上区分。 | `常规查询 | 语义检索` 分段控件；质检 Tab 命名 `聚类查重`。 | 分段控件只管理沉淀页检索模式；字段精确/模糊匹配仍留给表单高级功能。 |
| FR-02 术语沉淀查询 | 两类对象保留完整过滤条件，语义检索阈值确认后立即执行。 | 共用分段控件、阈值弹窗、统一查询/重置；相似查询消费 `comment / visibleScope / modules` 等当前条件。 | 不改配置中心和 `/entries` 的查询入口；沉淀查询参数与全库聚类参数分离。 |
| FR-03 规则归配置中心 | 聚类开关、阈值及空挂建议规则由固定场景统一保存和读取。 | 扩展共享 `VectorScene` 契约与 `glossary.cluster_qc` 默认值；配置 UI 只对该固定场景显示 Comment、语种和空挂规则；“阈值”改用清楚的场景化文案。 | 其他向量场景的结构和通用编辑行为保持原样；术语页不复制配置状态。 |
| FR-04 聚类查询操作 | 用户能过滤当前聚类结果、按当前规则重新计算、清空过滤或恢复忽略项。 | 外置 Label：`关键字 / 词条 / 翻译`；操作按 `重新聚类 / 查询 / 重置 / 重置忽略` 排列。 | 查询只过滤已有簇及其成员，不改变聚类快照；重新聚类读取同一配置场景并刷新快照。 |
| FR-05 B 方案大簇治理 | 大小不同的簇都能快速扫描和复核；1001 条成员仍可操作。 | 主区每簇一行；点击后在结果区右侧打开抽屉；抽屉提供代表词条、簇类型、成员数、未引用数、状态、翻译分组快捷筛选、簇内搜索、基准词条、批量移出本簇和虚拟滚动成员表。 | 抽屉遮罩只覆盖聚类结果区，不覆盖过滤区、全局导航或质检 Tab；移出成员不删除词条。 |
| FR-06 异译冲突边界 | 多产品树选择与归档只读规则一致，避免重复选择入口和顶部独立面板与冲突表动作矛盾。 | 保留 `QaScopePickerModal` 的产品树多选作为唯一范围选择入口，将遮罩限制在当前 Tab 内容区；移除重复的单产品选择入口和 `▶ 运行质检` 二次选择入口，选定范围直接驱动冲突查询；移除独立销警面板，将术语库侧/词条侧动作统一放在冲突表；选择归档产品时词条回写动作 disabled + tooltip。 | 只影响异译冲突 Tab；聚类查重和空挂 Tab 不等待产品选择。 |
| FR-07 词元数据一致 | Comment 过滤、候选挖掘产品范围和表头有真实数据支撑。 | `TokenTermRecord` 补齐 `comment`；过滤器实际消费该值；候选挖掘透传所选产品和频次。 | 只扩展 glossary 域与 Mock 数据，不改 entries store。 |
| FR-08 表单与空挂细节 | 所有控件可辨识、键盘可用，空挂比例方向明确。 | `/glossary` 控件采用外置 Label；多选支持点击外部和 ESC 关闭；占簇比例明确显示 `≥`；“翻译类型”统一为“语种”；补齐词元质检重置按钮。 | 不改 dashboard/entries 的组件和文案。 |
| FR-09 可验证的规模 | 真实展示差异覆盖小簇与超大簇。 | 固定 mock fixture：至少 3、6、8 条小簇及一个恰好 1001 条成员的大簇；成员表窗口化渲染并显示总数/当前渲染数。 | 1001 是 UI fixture，不代表正式产品规模上限。 |
| FR-10 大簇计算速度 | 重新聚类与空挂建议生成不得因 1001 条单簇出现不必要的全量编辑距离计算。 | 复用规范化文本与相似度结果；当连通分量双信号标签已确定后跳过不影响结果的重复比较；限制空挂相似样例返回数量并稳定排序。以比较次数回归断言守住预算，并验证簇成员、标签和排列确定性不变。 | 算法优化不得改变双信号语义或空挂建议；T1 测量当前基线后固定比较次数预算。 |

### 3.1 配置中心规则建议

聚类规则继续使用固定场景 `glossary.cluster_qc`，不新增 scene key。场景保留现有相似度 `threshold`（默认 0.70），补齐 Comment/语种选项和空挂比例规则（默认 0.50）。

建议的场景字段：

```ts
clusterOptions: {
  useComment: boolean;
  useLanguage: boolean;
  languages: GlossaryLanguageKey[];
  orphanRatioThreshold: number;
}
```

`threshold` 继续复用 `VectorScene` 已有字段。配置合同使用共享的 `GlossaryLanguageKey` schema/type，不从 config contract 反向导入 glossary 域类型；glossary 域复用该语种 key 类型。`clusterOptions` 仅允许出现在 `glossary.cluster_qc`，由带场景判别的 schema 校验。Comment 如何影响双信号连通及语种关闭后的跨语种行为列为 HITL-1 裁决项；实现前不得用 `any`、静默默认或两套配置副本绕过。

### 3.2 B 方案交互契约

1. 簇汇总表每个簇只占一行，展示代表词条、簇类型、成员数、未引用数、处理状态和“查看明细”。
2. 点击行在聚类结果区内打开右侧抽屉；切换另一簇时保持抽屉打开并切换内容，关闭后回到完整汇总表。
3. 抽屉顶部固定拟合并基准，默认选引用数最高成员；用户可将其他成员设为基准。
4. 翻译分组快捷筛选显示各译文数量；成员明细使用固定行高虚拟列表，配簇内搜索、跨滚动多选和“移出本簇”。
5. “合并 / 区分 / 忽略”作用于整个簇；“移出本簇”只改变当前聚类快照在本工作台会话中的展示归属，跨过滤和抽屉关闭保留，下一次“重新聚类”后清除并按最新规则重算；不删除术语、不写 glossary 术语数据、不回写词条管理。
6. 小簇打开抽屉后直接列出全部成员；大簇先展示摘要和分组分布，成员通过搜索、分组筛选和虚拟滚动查看，不把 1001 行同时挂入 DOM。

## 4. 数据流与职责边界

1. `glossary.cluster_qc` 是聚类规则单一事实源；glossary adapter 通过现有配置端口读取该 scene，配置保存后，“重新聚类”使用最新场景配置生成 entry/token 聚类结果及空挂建议，不在 glossary 页面或 glossary store 留规则副本。
2. `queryTermClusters` 不再由页面传入局部 threshold 或 checkOptions；其页面参数只描述过滤条件，并返回完整簇及命中成员集合/计数。`reclusterTerms` 按当前配置和当前可见部门范围强制刷新聚类快照；`resetIgnoredClusters` 仅将当前对象类型与部门范围内的忽略簇恢复为待处理。空挂清理与聚类查重消费同一份规则和聚类快照。
3. 聚类结果的过滤条件为 `keyword / term / translate`，按“查询”动作生效；过滤只影响簇和成员展示，不重新生成或切分簇。
4. `/glossary` 完整词条与原子词元各自独立查询对象类型；所有处置仅写 glossary mock store。`entries` store 不作为聚类或空挂的写目标。
5. `comment` 进入 entry/token 术语模型和聚类成员数据；空 Comment 不得因为相等而制造相似边。
6. `QaScopePickerModal` 产品树多选只供异译冲突查询且为唯一范围入口；归档只读通过统一策略函数计算，不能只靠按钮文案控制。

## 5. 不可打破的不变量（候选验收契约）

1. `I1 导航`：`/glossary` 顶栏为固定 2×2；两类术语质检均为三 Tab：`异译冲突 | 聚类查重 | 空挂清理`。
2. `I2 命名`：术语沉淀分段项固定为 `常规查询` / `语义检索`；质检项固定为 `聚类查重`；聚类页面不出现算法阈值、Comment/语种规则复选框或规则编辑器。
3. `I3 配置唯一源`：聚类相似度、Comment/语种规则和空挂建议比例只在 `glossary.cluster_qc` 保存；页面重新聚类读取配置中心现值；没有页面 state 覆盖。
4. `I4 操作`：聚类页只显示 `关键字 / 词条 / 翻译` 和四个操作按钮；查询只过滤既有簇/成员；重置只清空过滤；重置忽略只恢复 ignored disposition；重新聚类按当前配置重算，不自动清除 ignored disposition。
5. `I5 B 布局与速度`：汇总表每簇一行；抽屉不遮住导航、Tab 与过滤区；虚拟列表仅渲染可视区及少量缓冲行；成员总数与过滤计数准确；“移出本簇”只在当前工作台快照展示状态生效，过滤和抽屉关闭不恢复，重新聚类后清除；在 1001 成员 mock 簇下，搜索、翻译筛选、滚动和选择仍可操作，不因一次性渲染全部成员卡住页面。
6. `I6 安全写边界`：合并、区分、忽略、移出本簇和空挂删除均不回写 entries store；空挂删除二次确认；归档产品的词条回写动作 disabled 且带 tooltip。
7. `I7 部门范围`：聚类与空挂范围只含当前用户可见部门所有产品，含归档，不越权；空挂判据是部门产品引用总数为 0。
8. `I8 聚类确定性`：相同输入及相同配置下，任意输入排列产生相同簇、成员顺序与标签；仅展示成员数 ≥ 2 的聚类簇。
9. `I9 外置 Label`：术语库 input 的 placeholder 不用冒号伪装 label；空值 option 不含冒号；原有表头“翻译类型”改“语种”。
10. `I10 类型安全`：新增/更新代码不引入 `any`、`@ts-ignore`、无依据的双写或兼容包装；过滤字段与算法规则字段分型分层。
11. `I11 计算速度`：1001 成员固定 fixture 的编辑距离比较次数必须低于当前实现实测基线；跳过/缓存不得改变完整聚类成员、标签与排列确定性；空挂相似样例数量有明确上限且顺序稳定。

## 6. 实施阶段、依赖与写集

本表是执行 DAG。已按用户要求将 handoff 发给 Orca bot `扇出扇入`，但其运行因 `tokenrouter` 模型不支持 `low` reasoning effort 而启动失败；本轮改由当前会话的受控 Codex 委派能力按同一 DAG 扇出，任务写集和依赖仍由主代理核验。T0/T1 串行冻结共享契约；T2A 配置 UI、T2B B 工作台、T2C 术语沉淀与其他质检视图写集分离，可在依赖解锁后并行；T3 单写者扇入后统一验收。

| 节点 | 交付内容 | 写集 | 依赖 |
| --- | --- | --- | --- |
| T0 配置合同与默认值 | 建共享 `GlossaryLanguageKey` schema/type；用带场景判别的 Zod 配置类型限定 `clusterOptions` 只属于 `glossary.cluster_qc`；补默认值及配置测试。共享合同不依赖 glossary 域类型。 | 新建 `src/shared/contracts/glossary.ts`；`src/shared/contracts/configCenter.ts`；`src/modules/config/domain/configLogic.ts`；`tests/config/contracts.test.ts`、`configCenter.test.ts` | HITL-1 裁决 |
| T1 聚类域与配置消费 | `comment` 数据流、过滤参数、配置规则消费、聚类与空挂共享规则、精确 1001 成员 mock 簇；优化重复距离计算和大簇空挂样例生成。先实测当前 1001 fixture 的编辑距离调用次数，再固定可重复的预算断言。 | `src/modules/glossary/domain/types.ts`、`port.ts`、`constants.ts`、`similarityEngine.ts`；`src/modules/glossary/adapters/glossaryGenerator.ts`、`mockGlossaryAdapter.ts`；必要时 `src/modules/glossary/hooks/useGlossaryWorkspace.ts` | T0 |
| T2A 配置界面 | 只在 `glossary.cluster_qc` 显示 Comment、语种多选、空挂比例规则和场景化相似度字段。 | `src/modules/config/pages/tabs/VectorsTab.tsx`；确有复用需要时新增的配置专用控件；`tests/config/configCenterPage.test.tsx` | T0 |
| T2B 聚类查重 B 工作台 | 簇汇总表、结果区抽屉、翻译分组、成员搜索/虚拟滚动、基准、多选移出与簇处置。 | `src/modules/glossary/components/SimilarityCheckView.tsx`；仅供 B 工作台使用的新组件 `src/modules/glossary/components/cluster-review/**` | T1 |
| T2C 术语沉淀与其他质检收口 | 分段查询、模块多选、唯一产品树多选入口、归档只读下沉、token Comment、重置、外置 Label 和空挂选择菜单 ESC/外部点击；移除重复产品选择及“运行质检”入口和独立销警面板。 | `src/modules/glossary/components/EntrySedimentView.tsx`、`TokenSedimentView.tsx`、`TermRecommendPanel.tsx`、`GlossaryOverview.tsx`、`EntryQaView.tsx`、`TokenQaView.tsx`、`OrphanCleanupView.tsx`、`QaScopePickerModal.tsx`；新增 `SegmentedControl.tsx`、`GlossaryMultiSelect.tsx`、`SimilarityThresholdModal.tsx`；所有引用迁移后删除 `AlertResolutionPanel.tsx` | T1；仅本节点改动这些文件；依赖 T2B 新建 `cluster-review/**`，不修改 `SimilarityCheckView.tsx`，因此二者可并行 |
| T3 Spec 与防回归验收 | 更新 `similarity-capabilities.md`；新增契约测试、1001 簇测试和页面交互测试；完整回归。 | `docs/spec/similarity-capabilities.md`；`tests/glossary/**`；`tests/config/**` | T2A/T2B/T2C |
| R1 双路独立审查 | OpenCode 2 harness 使用 DeepSeek 模型，以及 Antigravity harness 使用 Gemini 4 Neon（`gemini-4-neon`）；分别只读审查 I1–I11、完整 diff、性能回归、写边界与验证证据。记录实际 harness/model，不提交虚假 GitHub review。 | 只读；模型选择需以运行时探测结果为准 | T3 |
| G1 新 PR 与自动合并 | 推送实现、创建 `Refs #5` PR；双路审查通过且平台必需检查/保护规则满足后，按用户预授权正常合并；Issue #5 继续 OPEN。若平台要求人工 review/check 或任一审查阻断，停止于该门禁并如实报告，不使用管理员绕过。 | Git/GitHub | R1 通过 |

### 6.1 未来实现允许写集

- `src/modules/glossary/domain/**`
- `src/modules/glossary/adapters/glossaryGenerator.ts`、`src/modules/glossary/adapters/mockGlossaryAdapter.ts`
- `src/modules/glossary/hooks/useGlossaryWorkspace.ts`（仅当 T1 确需调整配置消费调用链）
- `src/modules/glossary/components/EntrySedimentView.tsx`、`TokenSedimentView.tsx`、`TermRecommendPanel.tsx`、`GlossaryOverview.tsx`、`EntryQaView.tsx`、`TokenQaView.tsx`、`OrphanCleanupView.tsx`、`QaScopePickerModal.tsx`、`SimilarityCheckView.tsx`、`cluster-review/**` 与计划列出的新控件/删除文件
- `src/shared/contracts/glossary.ts`（共享语种 key 合同）
- `src/shared/contracts/configCenter.ts`
- `src/modules/config/domain/configLogic.ts`
- `src/modules/config/pages/tabs/VectorsTab.tsx`
- 为配置 scene 持久化必需的 `src/modules/config/adapters/**`（只有实查发现现有 schema/store 无法保存该字段时）
- `tests/glossary/similarityOrphanViews.test.tsx`、`similarityOrphan.test.ts`、`mockGlossaryAdapter.test.ts`、`glossaryPage.test.tsx`（仅按契约扩展既有覆盖）
- `tests/config/contracts.test.ts`、`configCenter.test.ts`、`configCenterPage.test.tsx`（仅按契约扩展既有覆盖）
- `docs/spec/similarity-capabilities.md`
- 本计划文件

严禁修改 `src/app/router.tsx`、`src/modules/entries/**`、`src/modules/sync/**`、`src/modules/dashboard/**`。配置中心写集仅限固定术语聚类场景，不改向量基座、其他场景或权限结构。

## 7. 验收与实跑证据

### 7.1 自动化验收

- `pnpm typecheck` 通过。
- `pnpm lint` 或项目约定的 Biome 检查通过。
- `pnpm vitest run tests/glossary tests/config --no-file-parallelism --testTimeout=30000` 通过。
- `pnpm build` 通过。
- 配置测试验证 `glossary.cluster_qc` 默认值、字段校验、保存/重读、其他场景不显示聚类专属设置。
- 页面测试验证 B 主表每簇一行；选 1001 簇打开抽屉；虚拟列表 DOM 数显著小于总数；翻译组、簇内搜索、滚动多选、基准和移出动作可观察；大簇交互不因成员数量导致明显界面冻结；抽屉 ESC/关闭不关闭整页或阻断导航。
- 行为测试覆盖三项过滤、四个操作、忽略恢复、配置更新后重新聚类读取新规则、空 Comment 不产生相似边、输入排列不变性、部门引用范围及 1001 成员 fixture 的编辑距离调用次数预算。
- 归档产品组合测试验证词条回写按钮 disabled + tooltip；术语库侧动作仍可用；空挂/聚类不触及 entries store。
- 表单扫描验证 `/glossary` 外置 Label 与旧术语/表头清理。

### 7.2 运行与浏览器验收

- 运行 `/glossary` 本地入口并验证四个视图响应（完整词条/原子词元 × 术语沉淀/术语质检）。
- 按仓库当前 AGENTS 规则先运行 `ego-browser skill`，再用 `ego-browser nodejs` 创建本 Goal 的 TaskSpace，固定 `profileId: "Profile 2"`（yan）；在同一浏览器窗口检查 B 汇总表、抽屉开合、1001 条滚动、筛选与忽略恢复，并核对四个视图的真实页面交互。不得用 `opencli` 或 harness 内置浏览器自动化。
- 报告类型、Lint、单测、构建、运行和浏览器结果，不以编译通过代替页面验收。

### 7.3 必交证据

1. `pnpm typecheck`、Lint、指定 Vitest、`pnpm build` 实际 exit code 与摘要。
2. dev server 页面响应与浏览器交互记录。
3. `git status --short`、`git diff --stat`、允许写集校验。
4. OpenCode 2/DeepSeek 与 Antigravity/Gemini 4 Neon 两份只读审查报告，对 I1–I11 逐项给出结论，并附运行时报告的真实模型名。
5. PR 读回结果；不报告未发生的推送/PR/CI/合并。

## 8. 执行默认值（C1–C4）

用户已批准继续执行并选定 B 布局。结合 Issue #5 已记录的双信号判定、空挂规则和本轮“聚类规则归配置管理、术语库页只保留过滤与操作”的要求，以下执行默认值固定为本轮验收契约；它们不改变 Issue #5 已明确的业务边界。实现和独立审查必须逐项核对这些规则。

| ID | 执行项 | 采用值 | 影响 |
| --- | --- | --- | --- |
| C1 | 配置界面的相似度字段如何命名 | 使用 `最低相似度` 并显示百分数；相似度达到配置值及以上才满足该信号。沿用 `glossary.cluster_qc` 当前默认值 0.70。 | 仅改场景文案和显示格式，不改变默认相似度。 |
| C2 | 配置中的 `Comment` 选项如何影响聚类 | 双信号主判定仍为“词条相似 × 翻译相似”。启用 Comment 时，只将非空 Comment 相似度作为双主信号均高时的上下文判别依据；Comment 为空不产生相似边，也不单独建立簇。关闭时不比较 Comment。 | 维持已有“同实体候选 / 多义待区分”标签语义；不让 Comment 取代任一主信号。 |
| C3 | 配置中的 `语种` 选项关闭时如何比较 | 默认启用并只在同语种内比较；关闭后允许跨语种比较。配置的语种多选用于限制参与聚类的语种；空选表示全部可见语种。 | 影响候选比较范围；聚类仍限当前用户可见部门，含归档产品。 |
| C4 | `关键字 / 词条 / 翻译` 对汇总表与明细如何生效 | “查询”按条件过滤已生成的簇和成员；命中成员所在簇仍显示完整簇总数，抽屉列出匹配成员并标明当前过滤数，不重新切分簇。`重新聚类` 始终读取配置并对当前可见部门全库重算。 | 查询不改变聚类事实源；重置只清空过滤，重置忽略只恢复已忽略簇。 |

以上四项作为本轮实施默认值执行，不再阻塞任务拆解。若检查现有固定场景、Issue #5 已合并实现或平台规则发现与该契约冲突，先保留证据并只阻塞受影响的具体任务；不得静默改写规则或扩张写集。

## 9. 外部动作授权与停止点

| 动作 | 当前状态 |
| --- | --- |
| 本地计划文件 | 已授权并已按 B 方案、执行默认值和当前合并授权更新。 |
| 本地源码、测试、Spec | 用户已同意按本计划继续实施；写集限制见第 6 节。 |
| 联系 Orca bot `扇出扇入` | 用户已明确要求由该 bot 拆解并协调实现。协调器可使用 DeepSeek Harness、Codex、OpenCode 2；需由其按依赖和写集决定分工，子代理不得写 GitHub。 |
| 独立审查 | 完成实现与本地验证后，分别使用 OpenCode 2 harness（用户指定由其运行 DeepSeek）和 Antigravity harness 只读审查。OpenCode 2 是运行 DeepSeek 的 harness，不是 Antigravity 的下游模型；不得把 `dsh` 或其他模型冒报成 OpenCode 2/DeepSeek。原定 Claude Sonnet 5.5（`claude-sonnet-5-5`）因第三方配额 429 无法完成审查；用户已批准改由同一 Antigravity harness 使用 Gemini 4 Neon（实时模型目录 ID `gemini-4-neon`）完成第二路独立审查。审查报告首行须记录实际 harness/model；若运行时模型身份不符或无法确认，则该路仍为 blocked。 |
| 更新 Issue #5 或发表新评论 | 已授权；按阶段追加计划、实现、验证、双路审查、PR 和合并记录。Issue #5 保持 OPEN，PR 只用 `Refs #5`。 |
| 同步本地功能分支 | 已授权将 `deosiree/feat-similarity-and-orphan` 快进到已合并的 `origin/main`，作为后续实现基线；保留所有未跟踪的 `.gemini` 运行日志和历史计划。 |
| 推送分支、创建 PR | 已授权在实现、验证和双路独立审查完成后推送对应功能分支并创建新的 `Refs #5` PR。 |
| 合并新 PR | 用户已明确授权自动正常合并，不要求其再人工审查；只有两路独立审查通过且 GitHub 所需 review/check、分支保护和其他平台门禁均满足时才执行。不得伪造平台 review、绕过门禁或使用管理员强制合并。若平台要求本会话用户未能提供的必需审批，停在该门禁并报告。 |

**当前阶段：执行中，直至新 PR 合并与追评核验。** PR #24 已按用户要求合并并关闭；新一轮进入 HITL-2 后按本节既有合并授权及平台规则自动收口，不再等待用户重复确认。

### 9.1 第二路审查模型调整记录（2026-12-17）

- Antigravity/Claude Sonnet 5.5 调用因第三方配额返回 HTTP 429，且 Orca 复核会话结束时未产出审查正文；不得将其计为通过。
- 用户选择继续方案后，批准同一 Antigravity harness 改用 Gemini 4 Neon（`gemini-4-neon`）执行只读独立复核。该模型 ID 已由当前工作区的实时模型目录确认。
- Gemini 4 Neon 复核已完成：Orca session `c9fdce71-cde7-4344-a699-5802739b8053`，报告首行身份为 `Harness: Antigravity | Model: Gemini 4 Neon`；审查完整 tracked diff、新增源与测试文件、关联只读调用方，并遵守不写文件、不跑测试/基准、不写 GitHub 的要求。
- 审查结果：Critical 0、Major 4、Minor 7、Info 2 组（检查范围与 I1–I11 核对记录）。Major：`R2-01` 归档产品的“不通过”仍能回写 entries；`R2-02` 空挂 Top-24 预筛不保证与全量相似度排序等价且测试复用了相同预筛逻辑；`R2-03` 语种“全部”在语义检索被默认收窄成英文；`R2-04` 空挂结果 thresholds 返回常量而非配置值。Minor：`R2-05` 虚拟列表筛选后未重置滚动位置；`R2-06` 簇表/抽屉缺少完整元信息、中文语种名及当前渲染数；`R2-07` 异译冲突筛选缺少可见 Label 且空挂百分号换行；`R2-08` 空查询时模式指示与内容区失步；`R2-09` 配置保存未失效 glossary 缓存；`R2-10` 聚类引擎没有直接按部门引用数判定空挂且缓存 miss 返回共享数组引用；`R2-11` 测试未覆盖上述边界及忽略处置保留。
- R1 当前状态：未通过。三个受控 Codex 子代理分别处理不重叠写集：`R2-02/R2-10` 聚类引擎与纯函数测试；`R2-05/R2-06/R2-07(空挂)` B 工作台与空挂视图；`R2-01/R2-03/R2-04/R2-07(质检)/R2-08` 质检、沉淀、适配器与页面测试。`R2-11` 按相关写集补测。`R2-09` 涉及 `src/modules/config/pages/ConfigPage.tsx`，该文件不在第 6.1 节批准写集；不扩写该文件，暂作为已记录的非阻断 Minor 保留。其余修复、独立复核与验证完成前不推送、不创建新 PR。

### 9.2 第一轮双路审查与后续修复（2026-12-17）

- OpenCode 2 harness 的只读审查由 Orca agent `opencode2` 执行，报告模型为 DeepSeek `deepseek-v4.1-flash`（provider `agentrouter-openai`）。审查开始时 API 返回 `ECONNREFUSED` 并重试，之后成功交付；检查基线为 HEAD `4ba731683e0d89c03555fad079b889d204771559`，结果 Critical 0、Major 0、Minor 3、Info 2，I1–I11 全部 PASS。运行时未提供 OpenCode 2 的版本字符串，但 Orca 启动回执及 Dispatch 记录的 agent id 为 `opencode2`。
- Antigravity harness 使用 Gemini 4 Neon Medium（配置模型 `gemini-4-neon`，effort `medium`）对同一候选只读复审；结果 Critical 0、Major 0、Minor 3、Info 3，I1–I11 全部 PASS。
- Gemini R1 的阈值弹窗取消状态与“重置忽略”两项 Minor 已关闭：首次取消回到常规查询，已运行语义检索再次取消保留语义模式；测试明确证明 merge/distinguish 保留且仅 ignore 复位。编辑距离剪枝虽已加入舍入边界 helper 和 80%/90% 精确比例用例，但没有覆盖非整除舍入区间，且多重集预筛仍采用未舍入比较；R2 已将它确认为未完全关闭，当前任务将同时修正剪枝和预筛。
- 第一轮 OpenCode 2/DeepSeek 报告的三个 Minor 具体为：适配器缓存命中可能共享 `members` 可变数组；`mockGlossaryAdapter.ts` 重复实现引擎已有的 `normalizedText/editSimilarity`；部门/可见范围切换使用单槽且顺序敏感签名，可能增加 1001 条池重复重建。修复后复审将逐项验证：前两项纳入 adapter 写集修复；单槽缓存性能项作为非正确性风险记录，除非验证发现页面性能不满足 I11，否则不改变缓存架构。
- 第二轮审查新增问题：Gemini 指出多重集上界预筛仍以未舍入比例比较，OpenCode 将其判定为 C1 Major（`shared/maxLen` 未舍入而编辑相似度按整数四舍五入）；OpenCode 另指出现有页面测试未明确断言簇内搜索与设为基准。两路复审一致确认阈值弹窗取消、忽略重置状态测试已关闭。当前修复任务分别处理算法及边界测试、adapter 阈值与缓存隔离、页面交互断言；完成后需更新此节审查记录。
- 修复后验证：`pnpm typecheck` exit 0；`pnpm lint` exit 0（2 warnings、4 infos）；`pnpm exec vitest run tests/glossary tests/config --no-file-parallelism --testTimeout=30000` exit 0（8 文件、90/90 测试）；`pnpm build` exit 0；`git diff --check` exit 0；`http://localhost:8090/glossary` HTTP 200。
- Gemini 指出的弹窗取消交互已由视图自动化用例覆盖，但浏览器复验尚未完成：先前打开的 `glossary-v06-validation` ego-browser TaskSpace 当前不可见，运行时只列出用户拥有的 Profile 2 页面。按 ego-browser 指南等待用户决定恢复原 TaskSpace 或授权建立新的 Profile 2 TaskSpace；不打开或接管用户自己的页面。
- 修复后第二轮 OpenCode 2/DeepSeek 与 Antigravity/Gemini 4 Neon 只读复审待完成；两路均需检查当前同一候选与 I1–I11，并报告真实模型身份。审查通过、浏览器验收完成及其余收口证据齐备前，不推送、不创建新 PR。

### 9.3 第二轮复审问题修复与末轮验收（2026-12-18）

- 修复前的第二轮 OpenCode 2/DeepSeek 只读审查：Critical 0、Major 1、Minor 2。Major 为编辑相似度使用整数四舍五入，而 term/translation 多重集预筛仍用未舍入上界，导致阈值边界漏边；Minor 为 1001 条页面用例缺少簇内搜索/设为基准断言，以及本节未记载 OpenCode 第一轮三个 Minor 的具体结论。
- 修复前的第二轮 Antigravity/Gemini 4 Neon 只读审查：Critical 0、Major 0、Minor 3、Info 3。Minor 为多重集预筛舍入边界、适配器配置阈值浮点换算、已知 R2-09 配置保存不自动失效 glossary 缓存。
- 已修复复审中的代码与测试问题：term/translation 多重集预筛统一使用 `maxLen - sharedCount <= maxDistanceAtThreshold`，保留长度差剪枝；新增 70/80/90% 的非整除舍入边界测试，覆盖编辑距离与聚类结果一致；adapter 将配置阈值换算为整数百分数、复用引擎 `editSimilarity`，并深拷贝缓存返回的成员和语种；1001 条工作台页面测试增加簇内搜索、设为基准、异译筛选与移出断言。
- 第一轮 OpenCode 2 提出的缓存成员共享引用与重复相似度函数已修复；部门/可见范围切换使用单槽缓存可能重复重建仍作为性能观察项记录。R2-09 涉及 `ConfigPage.tsx`，超出第 6.1 节写集，仍为已记录的非阻断项；重新聚类强制读取当前规则。审查文档现已补录两轮 OpenCode findings，便于逐项核验。
- 修复后的全量验证：`pnpm typecheck` exit 0；`pnpm lint` exit 0（2 warnings、4 infos）；`pnpm exec vitest run tests/glossary tests/config --no-file-parallelism --testTimeout=30000` exit 0（8 文件、95/95 测试）；`pnpm build` exit 0；`git diff --check` exit 0。一次初跑因新增页面测试存在未使用局部变量而使 typecheck/build 失败，已移除无用绑定并重跑全部上述命令通过；Lint 初跑的导入顺序及格式错误也已按指定文件修正。
- 最终浏览器验收使用新建 ego-browser TaskSpace `glossary-v0.6-final-check`，Profile 2（yan）；完成后执行 `task.finish({ keep: [] })`，TaskSpace 已关闭。完整词条与原子词元沉淀/质检入口均实际打开；首次取消语义阈值弹窗恢复常规查询，确认检索后重新打开并取消仍保留语义模式；候选挖掘选择 `prod-mon-cn-1120` 后运行，待评估推荐从 6 项更新为 8 项。
- 浏览器实测质检产品树多选 2 个产品/10 个模块；归档产品 `prod-mon-cn-195` 有 12 条冲突，词条回写与“不通过”操作均禁用且显示只读原因，切回活动产品 `prod-develop` 后行级“不通过”可用。词条聚类页显示 26 个簇/2,193 个成员，首簇正好 1,001 条；抽屉按译文筛选 Bravo 得 200 条、虚拟列表仅渲染 19 行，基准可切换，移出后成员数降至 1,000，重新聚类恢复 1,001；忽略后簇退出待办，重置忽略恢复。过滤翻译后汇总仍显示总数 1,001、命中 200，重置恢复完整结果；抽屉 Escape 关闭后 Tab 和过滤区仍可用。
- 空挂清理页面实测 27 条记录，显示“空挂比例 ≥”且百分号独立；语种多选菜单按 Escape 和点击外部均关闭；打开删除确认并取消后记录仍为 27 条。原子词元空挂视图在选择 `prod-develop` 后返回 0 条并显示空态。配置中心只读查看 `glossary.cluster_qc`：最低相似度 70、空挂占比 50、Comment 开启、按语种限制开启且未指定单个语种；未保存任何配置变更。抽屉现场截图：`C:\Users\Administrator\ego\glossary-v0.6-final-check-20261217\cluster-drawer-bravo.png`。
- 上述第二轮报告均针对修复前候选；修复后候选的 OpenCode 2/DeepSeek 与 Antigravity/Gemini 4 Neon 独立复审已完成，结果与候选绑定记录见 9.4。两路均确认 I1–I11、C1–C4 通过且没有 Critical/Major；计划内 Issue 追评、提交、推送与 `Refs #5` PR 进入下一阶段。

### 9.4 修复后候选 R3 双路独立复审（2026-12-18）

- OpenCode 2 只读复审：Orca Dispatch `ctx_9ef1ac3a0b22` / Task `task_a27030973007`；运行时身份为 Harness `OpenCode`、Model `deepseek-v4.1-flash`、Provider `agentrouter-openai`。结论为代码与测试契约 PASS，I1–I11 与 C1–C4 全部 PASS；Critical 0、Major 0、Minor 1、Info 4。唯一 Minor 是计划已记录且超出批准写集的 R2-09（配置保存后未主动失效 glossary 查询缓存）；单槽缓存性能列为 Info。审查全程未改文件、未运行检查或执行 GitHub 操作。
- Antigravity 只读复审：Orca Dispatch `ctx_bcae2dda1c22` / Task `task_28bad3d5c401`；运行时身份为 Harness `Antigravity`、Model `gemini-4-neon`（Gemini 4 Neon）、effort `medium`。I1–I11 与 C1–C4 全部 PASS；Critical 0、Major 0、Minor 2、Info 1。Minor 为已记录的 R2-09 与单槽缓存的范围切换重复构建性能观察项；无阻断。审查全程未改文件、未运行检查或执行 GitHub 操作。
- 两路在同一工作区、同一 HEAD `4ba731683e0d89c03555fad079b889d204771559` 上检查相同的 35 个候选目标文件，包括完整 tracked diff、7 个新增源文件与本计划。候选摘要算法：合并 `git diff --name-only HEAD` 与 `git ls-files --others --exclude-standard` 的路径并排序去重；仅保留 `docs/spec/`、`src/`、`tests/` 路径及本计划；现存文件写入大写 SHA-256、两个空格和仓库相对路径，删除项写 `DELETED`、两个空格和路径；按 LF 连接且不加末尾换行后，对 UTF-8 字节计算 SHA-256。协调者在两路审查后重新计算，35 文件清单 SHA-256 为 `3E9E87C5892545A402279705EDAF46D48A6AC89F7E91B7DC4492C4300F60FD27`，与审查前和 Antigravity 独立复核值一致。OpenCode 尝试的是不同、未约定的序列化格式，无法据此复现该摘要；它同时确认目标路径集合、HEAD 与工作区状态未变，不能据此判定候选发生变化。
- 扇入验收：两项必需复审 Task 均为 Orca `completed`，Dispatch 均为 `succeeded/settled`；主代理复核了身份、逐项报告、上述哈希及舍入剪枝、adapter 阈值/缓存副本、1001 成员抽屉搜索/基准/筛选/移出/虚拟滚动测试证据。候选代码与测试在审查期间保持不变；R3 记录本身是审查完成后追加的计划元数据，不改动实现。
- 剩余非阻断风险：ConfigPage 缓存失效仍按 HITL-1 写集边界保留为 R2-09；部门/可见范围切换的单槽缓存可能触发额外重建，现有 1001 成员比较预算和结果正确性未受影响。R3 没有 Critical 或 Major；完成 Issue 阶段追评后，按既定授权进入提交、推送与新 PR 阶段。

## 10. 设计资料

- 用户选择的 B 布局原型：`cluster-layout-review.html`（独立临时目录）。
- Issue #5 的最新需求：<https://github.com/deosiree/translationManage/issues/5#issuecomment-7766122516>。
- OpenRefine 的簇编辑流程要求人工确认建议并选择保留值或跳过该簇；用于支持抽屉内逐簇审阅和显式处置。<https://openrefine.org/docs/manual/cellediting>
- TanStack Virtual 与 AG Grid 文档说明大列表应只渲染视口内行，并按数据是否需要分块加载选择客户端或远端模型；本计划对 1001 条 Mock 先采用客户端虚拟列表。<https://tanstack.com/virtual/latest/docs/introduction>、<https://www.ag-grid.com/react-data-grid/row-models/>
