# Issue #26 词条管理重构 Plan

> 对应 Spec：[entries-refactor-26.md](file:///F:/Documents/Repertory/PRs/workspaces/translationManage/refactor/docs/spec/entries-refactor-26.md)
> 关联 Issue：https://github.com/deosiree/translationManage/issues/26

## 1. 明确目标

按照彻底收口架构定稿 Issue #26 Spec 并交付完整可运行的 Mock 工作台页面：
1. 沉淀跨模块共享契约 `src/shared/contracts/workspace.ts`（含词条管理 #26、首页仪表盘 #27、公共词条库 #29），明确产品树节点类型为 `'company' | 'directory' | 'product' | 'module'`。
2. 彻底收口 `/sync` 入口（移除侧边栏菜单并重定向至 `/entries`），移除旧“审核/导入/相似查询/前往同步管理”工具栏按钮。
3. 重构词条管理主工作台：3 组顶部工具栏（Git 组 / 表格组 / 布局组）、查询区（`条件设置` / `是否修改` / 直接作用主表格的 `近似查询`）、独立列设置（默认隐藏 `xx状态` 列）、单元格修改高亮、支持右键创建目录/创建产品（含绑定 Git 开关）/编辑的左侧状态树，以及极简冲突解决与历史版本比对互斥视图和顶部「后退」无损回退。
4. 按 Issue #39 移除所有登录工作台页面的全局面包屑及其共享状态，保留活动侧栏和页面内「后退」/「返回列表」操作。

## 2. 可机判 Pass/Fail 完成标准

- **Contract & Tree**：`src/shared/contracts/workspace.ts` 完整导出 3 组共享契约，`ProductTreeNode.type` 精确为 `'company' | 'directory' | 'product' | 'module'`。
- **Navigation Closure**：侧边栏无“同步管理”；访问 `/sync` 与 `/sync/conflict/$taskId` 重定向至 `/entries`；`pnpm typecheck` 通过。
- **UI & Mock Behavior**（由自动化测试 `tests/entries/entriesRefactor26.test.tsx` 及既有测试机判）：
  - 默认表格隐藏所有 `review:*` 状态列；查询区选择特定语种后，列设置全部 5 个语种列仍可自由勾选；
  - 勾选 `是否修改` 后表格仅保留 `isModified=true` 的行，且修改单元格存在 `data-modified="true"`；
  - 查询区存在 `条件设置` 与 `近似查询`，点击 `近似查询` 在主表格按相似度降序展示匹配词条，不依赖旧术语库弹窗；
  - 左侧树产品节点与模块节点均展示状态标识；右键可执行创建目录、创建产品（含“是否需要绑定 Git”开关）、编辑；
  - 切换 `冲突` / `历史版本比对` 模式后主区互斥切换，左侧树右键被禁用，点击子视图顶部「后退」无损返回表格模式；
  - 冲突视图不包含多视图切换、内置终端与右侧树；点击单条及文件名右侧 `用 Git` / `用 DB` 实时更新解决状态、剩余计数与左侧树状态。
- **Global Navigation**：Dashboard、Entries、Public Entries、Glossary、Config 等工作台路由均不渲染全局面包屑；主侧栏活动态及 Entries/Config 页面内返回操作保持有效；清理 breadcrumb store 及全部生产写入点。

## 3. 必须出示的实跑证据

在最终汇报时必须基于实际运行输出给出以下命令结果：
1. `pnpm typecheck`（退出码 0）
2. `pnpm test`（全部测试文件及测试用例通过，无跳过或放宽断言）
3. `pnpm lint`（Biome 校验退出码 0）
4. `pnpm build`（Vite 生产构建退出码 0）

## 4. 不可打破的不变量与边界

1. **`tm_entries_v1` 存储兼容**：不改变 `tm_entries_v1` 的 `version: 3` 和体积约束（`< 5000` 字节）；不污染 `prod-develop-entry-0001` 的 `dirtyCount`；Git/冲突/预置修改/树扩展状态统一隔离在独立 store `tm_entries_git_workspace_v1` 中，并纳入 `resetAllMockStores()`。
2. **INV-04 写白名单**：行内编辑与预翻译写回词条内容只写 `translations`，不篡改 `entry` / `tag` / `comment` 等只读元信息。
3. **跨模块零破坏**：`src/shared/product-tree/types.ts` 同时保留 `type` 与 `kind`，保证 `glossary`、`config`、`dashboard` 现有逻辑与测试正常编译运行。
4. **本期不做边界**：查询区“翻译语种”与“列设置”保持完全独立，不做任何联动自动取消勾选。

## 5. 架构取舍说明

- **激进收口 vs 渐进兼容**：采用用户确认的彻底收口方案——不在词条页保留旧 `/sync` 跳转、审核/导入入口或旧术语库弹窗耦合，直接将 `/sync` 路由器重定向到 `/entries`，避免双状态源与两套冲突界面并存。
- **独立 Git 工作区 Store**：采用独立 `tm_entries_git_workspace_v1` 存储模拟远端基线、冲突分组、提交历史和用户对树节点的增改，与 `tm_entries_v1` 补丁层正交叠加，既满足本地修改高亮与历史 Commit 演进，又零风险守住既有适配器不变量。

---

## 6. Design Feedback（10 项）修订计划

### 6.1 明确目标
根据用户在 `http://[::1]:8090/entries` 提交的 10 条 UI/交互设计反馈，精简工作台与冲突解决视图：
1. **工具栏降噪**（Feedback #1/#2/#3/#7）：移除冲突/提交按钮数字徽章及“本地已修改”胶囊，左侧统一展示 `已选 X 条`。
2. **产品树状态纯 Icon 化与无提示条禁用右键**（Feedback #4/#5/#6/#10）：产品与模块节点均仅展示状态 Icon（无文字、无数字），移除“范围选择模式（右键已禁用）”提示条。
3. **扁平层级与顶部「后退」**（Feedback #8）：为 `冲突解决` 与 `历史版本比对` 子视图提供「后退」按钮无损返回词条表格；Issue #39 将移除范围扩展到所有工作台页面的全局面包屑。
4. **冲突解决单表化与查询/属性/文案统一**（Feedback #9）：合并为单张表格，新增包含 `词条`/`词条来源`/`语种`/`Tag`/`Comment`/`翻译`/`变更` 的查询区，表格补齐 `词条` / `Tag` / `Comment` / `词条来源` 列，支持整表批量与行级二元决策，并将“译文”改为“翻译”、“词条 Key”改为“词条”，原「当前状态」统一改称「变更」并置于「Git 端翻译」与「DB 端翻译」之间。

### 6.2 可机判 Pass/Fail 完成标准
- `EntryToolbar` 不含数字徽章及 `本地已修改` 胶囊，未选中时展示 `已选 0 条`。
- `ProductTree` 状态节点 `toHaveTextContent("")` 且内含 `<svg>`，`data-git-status` 准确反映 `conflict`/`modified`/`synced`/`unbound`；不渲染 `范围选择模式（右键已禁用）`。
- `WorkspaceLayout` 不渲染全局面包屑；`EntriesConflictView` 与 `EntriesHistoryDiffView` 无内嵌 `<nav aria-label="视图面包屑">`，并提供顶部「后退」按钮；主侧栏继续标识模块，Config 子页使用「返回列表」。冲突视图仅 1 张 `<table>`，含查询区及新列，全文不含 `译文` 与 `词条 Key`。历史版本比对复用同一视图结构，保留基线 Commit 选择与导出差异 CSV；作为只读 diff 视图不渲染操作列、`用 Git`/`用 DB` 按钮及冲突摘要 tag，仅无未解决冲突、存在 diff 且有已提交未推送改动时显示「推送」按钮。

### 6.3 必须出示的实跑证据
执行并记录退出码与关键统计结果：`pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build`。

### 6.4 不可打破的不变量与边界
- 保持底部分页条 `第 X / Y 页，共 N 条` 与既有聚合汇总 `聚合视图：共 X 组（原始 Y 条）` 不变。
- `ConflictEntryItem` 新属性均为可选扩展，兼容既有 `workspace.ts` 契约结构及 `tm_entries_v1` 存储不变量。

---

## 7. Git 动态按需显隐、200ms 微动效与按钮配色 SOP 修订计划

### 7.1 明确目标
1. **Git 按钮按需显隐状态机**：取消灰禁，不需要的 Git 按钮隐藏，仅当产品存在对应待执行动作时显示（`历史版本比对` 常驻）：
   - 本地有修改显示 `提交`；有已提交未推送且远端无更新显示 `推送`；远端有更新且无未推送显示 `拉取`；二者并存显示 `同步`（隐藏 `拉取`/`推送`）；产生冲突显示 `冲突`。
2. **200ms 双向缩放淡入/淡出微动效**：在 `src/index.css` 定义 `git-action-in` / `git-action-out`（`scale(0.95) <-> scale(1)` + fade，`200ms ease-out`，`transform-origin` 锚定触发侧），通过 `GitActionButton` 组件管理进场与 200ms 退场后卸载。
3. **按钮配色 SOP**：严格对齐 Ant Design 蓝白 B 端标准（`翻译`/`查询` 为蓝底主按钮，Git 动态操作为蓝框浅蓝底，`冲突` 为红框浅红底，其余常驻次按钮统一白底灰框悬停蓝框蓝字）。

### 7.2 可机判 Pass/Fail 完成标准
- `prod-mon-620`（已同步）仅显示 `历史版本比对`，经行内修改 → `提交`（含 `.git-action-enter` 与 `bg-blue-50`）→ `推送` → 全部收起；
- `prod-mon-cn-195` 显示 `拉取`，拉取后收起；`prod-toolbox` 显示 `同步` 且隐藏 `拉取`/`推送`，同步后收起；
- `prod-mon-cn-1120` 初始显示 `拉取` + `提交`，提交后合并为 `同步`，点击 `同步` 触发远端冲突后隐藏 `同步` 并显示红框 `冲突`。

### 7.3 必须出示的实跑证据
执行并记录结果：`pnpm typecheck`、`pnpm lint`、`pnpm test tests/entries`、`pnpm exec vitest run --maxWorkers=4`、`pnpm build`。

### 7.4 不可打破的不变量与边界
- `EntryToolbar` 新增 props 均保持可选，确保跨测试文件向后兼容。
- `prefers-reduced-motion: reduce` 下关闭微动效并直接卸载已隐藏按钮，不阻塞用户与自动化测试。

---

## 8. 查询区全部下拉框升级为可输入多选下拉框

### 8.1 明确目标
参考 Ant Design `ant-select-selection-overflow` 多选组件形态，将 `/entries` 主查询区（`翻译语种`、`完整度`、`审核状态`、`词条状态`）与冲突解决查询区（`词条来源`、`语种`、`变更`）的**全部 7 处单选下拉框**改造为可输入多选下拉框，并在检索适配层支持数组多选匹配（字段内 OR、字段间 AND）。

### 8.2 可机判 Pass/Fail 完成标准
- 主查询区与冲突解决查询区内不再包含任何原生 `<select>`；
- `TagMultiSelect` 支持内联输入过滤选项、多选呈现多个带移除按钮的 Tag Chip、一键清空、键盘 `ArrowUp/Down/Enter/Backspace`；
- 多选语种后移除单个标签仍正确触发单语种与混合多语种过滤，且旧单选 `EntryQueryFilter` 调用（`tests/entries/mockEntriesAdapter.test.ts`）100% 保持通过。

### 8.3 必须出示的实跑证据
执行并记录结果：`pnpm typecheck`、`pnpm lint`、`pnpm test tests/entries`、`pnpm exec vitest run --maxWorkers=4`、`pnpm build`。

### 8.4 不可打破的不变量与边界
- `EntryQueryFilter` 既有单选字段保留兼容映射，`matchesFilter` 单选退化行为与改造前完全等价。
- 弹出列表选中项遵循 AntD 蓝白 B 端 SOP（`bg-blue-50 text-blue-700`）。

---

## 9. 全局高级搜索框、表格与树精简、Git 同步收口与弹窗绑定拆解（Round 4–6）

### 9.1 明确目标
1. 抽象零外部依赖的全局三态模式匹配引擎 `src/shared/utils/textPatternMatch.ts` 与全局输入框组件 `src/shared/ui/PatternSearchInput.tsx`（内置 `区分大小写 Aa / Alt+C`、`全字匹配 ab / Alt+W`、`使用正则表达式 .* / Alt+R` 及正则语法浮动报警），替换 `/entries` 主查询区（7 个）与冲突解决查询区（4 个）全部文本输入框，并移除“精确匹配”复选框；
2. 精简 `/entries` 主表与产品树：移除主表“产品/分支”列、将“Comment”列移至“词条”左侧、去除词条列“已修改”标签及 mono Key 副行、修改翻译单元格去掉 `ring-1 ring-amber-300` 边框仅保留背景高亮、移除产品树“产品树多选”次标题；
3. 收口 Git 工具栏与微交互：当远端更新（`behindCount > 0`）与本地待提交或待推送提交同时存在时合并显示 `同步`（隐藏 `拉取`/`提交`/`推送`，含本地改动时点同步经「提交并同步词条改动」弹窗闭环）；替换原 `scale(0.95)` 动效为 `.git-action-slot` 横向平滑展宽（180ms）；
4. 增强 `ProductTreeNodeModal`：产品表单新增必选多选“语种”属性，勾选“是否需要绑定 Git”后展示“分支绝对路径”，实时通过 `src/shared/utils/gitBranchUrl.ts` 自动拆解“仓库地址”和“远端分支”。

### 9.2 可机判 Pass/Fail 完成标准
- `textPatternMatch` 对大小写、Unicode 全字边界（英文/点号 Key/中文）、正则表达式与非法正则安全兜底全部断言通过，且向后兼容旧 `exactMatch: true`；
- `PatternSearchInput` 开关点击、`Alt+C/W/R` 快捷键、非法正则 `role="alert"` 与 `aria-invalid="true"`、清空按钮全部通过；
- 主表无“产品/分支”列头，`Comment` 列索引严格小于 `词条` 列索引，修改单元格仅含 `bg-amber-100/80` 不含 `ring-1`/`ring-amber-300`，词条列无“已修改”与 `sync.baseline.conflict.0002` 等 Key，树侧边栏无“产品树多选”，主查询区无“精确匹配”；
- Git 工具栏满足横向展宽槽 `.git-action-slot` 结构，且 `mon-cn-1.12.0` 初始合并显示 `同步`（隐藏 `拉取`/`提交`）并经提交同步触发冲突；
- 创建/编辑产品弹窗校验分支绝对路径（支持 GitLab/GitHub/Bitbucket 多级分支），自动回填 `仓库地址` 与 `远端分支` 并持久化到树节点供二次编辑回显。

### 9.3 必须出示的实跑证据
执行并记录结果：`pnpm typecheck`、`pnpm lint`、`pnpm build`、`pnpm test tests/shared tests/entries`、`pnpm exec vitest run --maxWorkers=4`。

### 9.4 不可打破的不变量与边界
- 保留 `EntryQueryFilter.exactMatch` 适配器兼容分支，不破坏既有单测 `tests/entries/mockEntriesAdapter.test.ts`；
- 不修改 `glossary` / `config` / `dashboard` / `sync` 模块既有页面实现；
- 禁止使用 `any`、非空断言 `!` 或 `transition-all`，遵守 Biome 与 WCAG 无障碍规范。

---

## 10. 历史版本比对只读 diff 视图修正

### 10.1 明确目标
1. 历史版本比对不再承担冲突决策：移除行级/整表 `用 Git` / `用 DB` 按钮、`操作` 列与 `共 X 条 · 未解决 Y 条` 摘要 tag，冲突解决动作只在冲突解决视图完成。
2. 历史 diff 从真实冲突状态派生：未解决冲突显示「冲突」；冲突已解决为 `Git` 时无历史差异、该行不显示；冲突已解决为 `DB` 或无冲突时显示真实 `新增` / `修改` / `删除`，不再叠加展示冲突与 diff 类型。
3. 历史查询区 `变更` 筛选项为 `冲突` / `新增` / `修改` / `删除`；保留基线 Commit 选择、分支标识、模块过滤、导出差异 CSV 与顶部「后退」。
4. 仅当无未解决冲突、存在 diff 且有已提交未推送改动时显示「推送」按钮；`pushHistoryDiff` 校验未解决冲突并复用通用推送状态清理，推送后按钮隐藏且 diff 状态保持真实结果。

### 10.2 可机判 Pass/Fail 完成标准
- 历史视图表头不含 `操作`，DOM 中不存在 `用 Git` / `用 DB` 按钮及 `conflict-table-summary` / `history-table-summary` 摘要 tag；
- 历史 `变更` 多选下拉选项严格为 `冲突` / `新增` / `修改` / `删除`，可按「冲突」筛选；
- 未解决冲突行显示「冲突」；冲突解决为 `Git` 后该行从历史视图消失；解决为 `DB` 后显示对应 `新增` / `修改` / `删除`；
- 尚有未解决冲突时即使存在 diff 也不显示「推送」；全部解决且存在已提交未推送改动时显示「推送」，点击推送成功后提示 `已推送产品「...」历史版本比对结果` 且按钮隐藏。

### 10.3 必须出示的实跑证据
执行并记录结果：`pnpm typecheck`、`pnpm lint`、`pnpm build`、`pnpm test tests/entries`、`pnpm exec vitest run --maxWorkers=4`。

### 10.4 不可打破的不变量与边界
- 移除 `historyResolutionsByProduct` 与历史决策接口，历史 diff 唯一事实源为冲突状态；
- `ConflictEntryItem.isConflict` 为可选扩展，不破坏冲突解决视图及既有契约；
- 不改变 `tm_entries_v1` 存储结构与既有冲突/推送状态机。

---

## 11. 冲突解决 / 历史版本比对子视图条件设置、列设置与展示收口

### 11.1 明确目标
1. 为冲突解决视图与历史版本比对视图补充与主表一致的「条件设置」与「列设置」能力（组件本地状态，切换视图恢复默认）。
2. 条件设置默认仅显示 `词条`、`语种`、`翻译`；其余 `词条来源`、`Tag`、`Comment`、`变更` 可按需勾选显示。
3. 列设置默认显示 `词条`、`Comment`、`语种`、`Git 端翻译`、`变更`、`DB 端翻译`；`Tag`、`词条来源` 默认隐藏并可自由切换；冲突解决视图 `操作` 列保持常显，历史视图不渲染 `操作` 列。
4. 去掉表格词条列的 Key 副标题；历史视图「导出差异」按钮更名为「导出」；去掉子视图标题旁重复的产品名 `develop`。

### 11.2 可机判 Pass/Fail 完成标准
- 历史视图默认表头严格为 `词条` / `Comment` / `语种` / `Git 端翻译` / `变更` / `DB 端翻译`，不含 `Tag`、`词条来源`、`操作`；冲突视图默认表头为上述六列 + `操作`，不含 `Tag`、`词条来源`；
- 两个视图查询区默认仅渲染 `词条`、`语种`、`翻译`，通过「条件设置」可勾选开启 `词条来源`、`Tag`、`Comment`、`变更`；「列设置」可勾选显示 `Tag`、`词条来源`；
- 词条列无 Key 副标题（DOM 文本中不出现 `alarm.device.offline.0001` 等 Key）；标题旁无 `span.font-semibold.text-slate-800` 重复产品名；历史视图存在「导出」按钮且不存在「导出差异」按钮。

### 11.3 必须出示的实跑证据
执行并记录结果：`pnpm typecheck`、`pnpm lint`、`pnpm build`、`pnpm test tests/entries`、`pnpm exec vitest run --maxWorkers=4`。

### 11.4 不可打破的不变量与边界
- 不改变冲突解决视图行级/整表 `用 Git` / `用 DB` 决策能力与历史视图只读 diff 语义；
- 不改变默认筛选/列状态之外的既有数据查询、推送状态机与 Mock 存储结构。
