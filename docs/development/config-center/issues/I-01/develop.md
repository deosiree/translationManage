# I-01 v2 开发记录：配置中心六 Tab Mock（SaaS 重构）

## 元数据

- GitHub：[#15](https://github.com/deosiree/translationManage/issues/15)，已随 PR #20 合并关闭；2026-12-17 追补追评，父 Issue #14。
- Goal：CONFIG-CENTER-CROSS-MODULE；验收锚点 G-02、G-03、G-04、G-05、G-09。
- 规格基线：`F:/Documents/Default-Obsidian/思源/词库翻译工具/new新流程方案设计/配置管理/配置管理与跨模块联动_Agent实现Spec（Mock版）.md`（2026-12-16 15:13 v2）。
- Plan：`.gemini/plan/config-center-v2-i01-plan.md`（HITL-1 已批准，2026-12-16）。
- 工作分支：`feat/config-center-v2-i01`，基线 `origin/main = dd3dc17`。
- 旧分支 `feat/config-center-i01` / PR #16 已按 HITL-1 决议关闭（v1 方案被 v2 取代）。
- 授权：实现、验证、分批提交、推送、创建 PR 关联 #15；停在 HITL-2 等用户代码审查，不合并。

## 范围

- `src/shared/contracts/configCenter.ts` v2 Zod 契约：三维权限（菜单→功能项→产品范围）、共享部门/产品树、规则 0–7、模板自持、自动化任务列表、VectorBase 单行 + 4 固定 scene、ProductRepoInfo 只读。
- `src/shared/product-tree/**` 抽取（种子、类型、ProductTree 组件、查找辅助）；entries/glossary 兼容垫片，既有行为不变。
- `/config` 六 Tab：权限配置、可信度规则配置、规则模板配置、自动化配置、向量化配置（4 二级标签）、环境配置（仅超管 `user.isAdmin`）。
- 只读列表 + 整块替换二级子页（`?tab=&id=&mode=view|edit`）、页内「返回列表」操作、脏态离开三选弹窗。
- 环境面板保留并扩展：业务 Mock / Mock 登录开关独立、分模块数据源、全量/单表重置、恢复默认、四类快捷身份；环境 Tab 在开发/生产均仅超管可见，左侧分组标题为「超管」。

## 非目标

- I-02 全站 RBAC/守卫/403/路径拦截；I-03 词条与同步；I-04 术语库与首页。
- 真实 Go/DB/GitLab/向量/CI 集成。
- 改 sync/glossary/dashboard/entries 业务（entries 仅产品树引用替换与 re-export）。
- 合并 PR、改 #14 正文、评论 #8。

## 不变量与爆炸半径

见 Plan §3（INV-01..30、ST-01..05）与 §5（允许写集/禁区/单写者入口）。

## 任务 DAG

见 Plan §6（T-00..T-12）：T-00 基线 → T-01 共享产品树 / T-02 契约 → T-03 领域与 Store → T-04 骨架 → T-05..T-10 五 Tab + 环境门控/auth → T-11 Fan-in 集成 → T-12 新开只读子代理独立审查 → 开 PR → HITL-2。

## 验证证据

| 检查 | 命令/入口 | 结果 |
| --- | --- | --- |
| Biome | `pnpm exec biome check .` | exit 0；Checked 144 files，No fixes applied |
| TypeScript | `pnpm typecheck` | exit 0 |
| Lint | `pnpm lint` | exit 0；biome check 144 files |
| Tests | `pnpm test` | exit 0；23 文件 / 129 测试全通过（基线 18/96 + 新增 5 文件/33 测试） |
| Production build | `pnpm build` | exit 0；Vite built in ~327ms，产出 dist/assets |
| 独立审查（首轮） | 子代理 i01-v2-reviewer（HEAD 594e088） | 写集/禁区/门禁 Pass；4 个 Major：INV-10 白黑名单产品互斥、INV-19 任务时间/归档校验、INV-23 VectorBase 权重 refine、INV-27 脏态 editor 覆盖与清理 |
| 独立审查（复审） | 子代理 i01-v2-rereviewer（HEAD 49155ad） | 4/4 Major Pass；五条门禁全 exit 0；ST-01/ST-02 无越界；结论可提 PR |
| 页面验收 | `pnpm dev` / `pnpm preview` | not-run（本会话未手工起浏览器；由测试覆盖六 Tab 渲染、深链 view/edit、页内「返回列表」、脏态弹窗、DEV=false 回落） |
| PR 读回 | GitHub PR #20 | 已读回：PR `OPEN`，base=`main`，head=`feat/config-center-v2-i01`，mergeable=`MERGEABLE`，mergeStateStatus=`CLEAN`，正文含 `Closes #15`；无托管 CI 检查报告（`no checks reported`）；未合并，Issue #15 仍 `OPEN` |

补充：旧分支 `feat/config-center-i01` / PR #16 已按 HITL-1 决议关闭；新分支 `feat/config-center-v2-i01` 从 origin/main `dd3dc17` 建立。独立审查报告未落盘，仅在子代理返回中留存；当前停在 HITL-2，未合并。

## 2026-12-17 合并后追补（Issue #15 追评）

- 合并回归：PR #20 上线后，v2 `EnvironmentConfigPanel` 仍保留完整 Mock/数据源/延迟/数据集能力，但入口与挂载被 `import.meta.env.DEV` 隐藏，线上超管也看不到 v1 原有的「环境配置」。
- 新规则：环境配置在开发和生产均仅 `user.isAdmin === true` 可见；左侧分组标题由「开发」改为「超管」；非超管直达 `?tab=environment` 回落到第一个可见业务 Tab（权限配置），不挂载环境面板。
- 同步优化：移除测试科部门硬编码 `readOnly`（`DEPARTMENT_READ_ONLY_IDS` / `ConfigDepartment.readOnly` / `isDepartmentReadOnly`）及部门树「（只读）」括号、页头「全局只读」标签、部门只读提示横幅；测试科只读改由种子权限配置表达（仅保留读功能项），部门权限可正常配置编辑。
- 涉及：`ConfigPage.tsx`、`configTabs.ts`、`configLogic.ts`、`configCenter.ts`、`product-tree/seed.ts`、`PermissionsTab.tsx`、`EnvironmentConfigPanel.tsx`、Mock 配置 Store 版本 5，以及配置/路由/产品树测试。

## 2026-12-25 追评重构：配置管理精简为四模块二级导航（TDD + 公理化不变量）

- **导航与布局重构（INV-16..18）**：移除 `/config` 页内第二层左侧 `<aside>` 与垂直 `tablist`，并入主框架 `WorkspaceLayout` 左侧「配置管理」可折叠二级导航（保留 `w-[120px]` 与 `navLinks[4].textContent === "配置管理"`）；注册 `/config/users`、`/config/menus`、`/config/rules`、`/config/environment`，保留 `/config?tab=...` 无 404 重定向；环境管理沿用 PR #23 口径在开发/生产均仅 `user.isAdmin` 可见（路由 `beforeLoad` + 组件双重守卫）。
- **契约与兼容切片（INV-01..02）**：`src/shared/contracts/configCenter.ts` 升级至 `version: 3`（Mock Store 升级至 `version: 7`）；`ConfigMenuNodeSchema`（`.strict()`）移除 `apis`/`isSystemOnly`/多语言/`projectId`；`ConfigUserSchema`（`.strict()`）采用简化 2 维 RBAC（`menuIds` + `functionItemIds`，无部门上限与 `productScopes`）；保留 `vectorScenes`（含 `glossary.cluster_qc`）只读兼容切片，确保 `glossary` 模块与测试零破坏。
- **菜单管理精简实战版（INV-03..09）**：新建 `src/modules/config/domain/menuLogic.ts`、`MenusTab.tsx`、`components/menu/{MenuTreeTable,MenuFormDialog,FunctionConfigDialog}.tsx`，实现顶级菜单横向 Tab + 目录/页面树形表 + 列显隐持久化 + 路由/权限码全局判重 + 防成环 + 父隐藏继承锁 + `systemFixed` 核心入口保护（禁删/禁隐藏/禁改类型/禁改父级/禁隐藏含固定子项的目录）+ 删除节点级联清理用户授权。
- **用户管理简化 RBAC（INV-10..15）**：新建 `src/modules/config/domain/userPermLogic.ts`、`UsersTab.tsx`、`components/user/{UserEditDialog,MenuPermissionTree,FunctionPermissionList}.tsx`，实现用户列表筛选/启停/超管切换/批量删除、2-Tab 弹窗（基础信息 + 左右双栏菜单树与功能项权限，动态读菜单管理树）、`(x/y)` 占比、断链「补链」蓝标不误选同页他项、过滤 scope 全选/清空不越界泄漏至隐藏兄弟节点、保存清洗、至少 1 名启用超管防自锁、账号大小写不敏感唯一。
- **规则管理收敛与清理（INV-19..20）**：精简 `RulesTab.tsx`（移除模板下拉，支持 `?product=` 聚焦，切换导入模式即时重算差异预览）；保留 `EnvironmentConfigPanel.tsx` 全部能力；删除 7 个废弃文件（`PermissionsTab.tsx`、`TemplatesTab.tsx`、`AutomationTab.tsx`、`VectorsTab.tsx`、`SchedulePicker.tsx`、`SearchableMultiSelect.tsx`、`SelectMenu.tsx`）。
- **独立审查修复**：只读 `research` 子代理发现 2 Major + 3 Minor（搜索过滤目录时 `applyScopeMenuSelection` 泄漏至隐藏兄弟节点；`systemFixed` 子页面可改父级及父目录可级联隐藏固定子项；未使用 `SelectMenu.tsx`；提权超管未清理 `selectedIds`；`RulesTab` 切导入模式未重算 `importPlan`），已全部修复并补充回归单测；同时修复 `WorkspaceLayout` 折叠按钮 `aria-expanded` 与 `tests/glossary/glossaryPage.test.tsx` 的选择器冲突，以及用户表操作列单行排版。
- **验证证据**：
  - `pnpm exec biome check .`：exit 0（0 errors，1 pre-existing warning）
  - `pnpm typecheck`：exit 0
  - `pnpm lint`：exit 0（0 errors，1 pre-existing warning）
  - `pnpm build`：exit 0（`✓ built in 412ms`）
  - `pnpm exec vitest run --maxWorkers=2`：exit 0（48 test files / 313 tests 全通过）
  - 浏览器实页验收（`ego-browser`，`Profile 2`，`http://localhost:5175`）：`/config/users` `asideCount=1`/`mainAsideCount=0`，4 项二级导航完整；`/config/menus` 新建「QA验收页」+ `qa:read` 后在 `/config/users` 弹窗实时可见；`/config/rules` 无「从模板应用」；切为普通译员后重定向 `/config/users` 且「环境管理」入口与 Mock 开关彻底消失。
- **计划备份**：`.gemini/plan/config-center-simplify-i15-plan.md`。

## 2026-12-25 合并 `origin/main` 与 Stripe / Vercel 混合双态左侧导航重构

- **同步 `origin/main`（#28 术语库下线 & #45 词条工具栏重构）**：
  - 解决 `configCenter.ts`、`configLogic.ts`、`types.ts`、`WorkspaceLayout.tsx` 及测试文件冲突；保持删除 `AutomationTab.tsx` 与 `VectorsTab.tsx`。
  - 彻底清理 `glossary` 种子菜单与 4 个功能项、`fn-entries-review`（`entries:review`）、`RULE_SPACE_OPTIONS` 中的 `"术语库"`、以及旧 `vectorScenes` 兼容切片（已确认全库无消费方）；`configCenterMockStore` 版本升至 `8` 避免与 `main` 的 `version: 7` 冲突。
  - `src/app/router.tsx` 移除 `/glossary` 路由（落入 404）；`EnvironmentConfigPanel.tsx` 采纳 `main` 的 `#28` 改动（4 列数据源矩阵，移除术语库管理）。
  - 1 行同步修复 `tests/sync/syncPage.test.tsx:34`：将 `origin/main` PR #45 遗留的 `"Git 组"` 断言更新为 `role="toolbar", name="词条工具栏"`；`tests/public-entries/publicEntriesRoute.test.tsx` 与 `tests/entries/**` 相对 `origin/main` 零修改。
- **Stripe / Vercel 混合双态左侧导航（`.gemini/plan/stripe-sidebar-plan.md`）**：
  - 顶栏改为 `44px` 极简白底（`h-11 bg-white border-b border-slate-200`），配单色品牌块、动态上下文指示（无 `aria-label="面包屑导航"`）、用户胶囊与幽灵退出按钮。
  - 默认展开态 `220px`（方案 A，`#FAFAFA` 表面、`工作区` / `系统` 分组标题、统一 `34px` 行高、`border-l` 发丝树导轨与 `2px` 蓝色激活左竖标，无嵌套白框，折叠按钮无 `aria-expanded`）。
  - 收起态 `64px`（方案 C，紧凑 `44×40px` 图标轨，`sr-only` 保留顶级 `<a>` 精确文本，右上角 `6px` 蓝色状态点，点击「配置管理」弹出 `position: fixed` Flyout 浮层，含 1 行副标题，支持 `Escape` / 外部点击 / 跳转路由 / 展开自动关闭）。
  - 折叠偏好持久化至 `localStorage`（`tm_sidebar_collapsed`）；`环境管理` 在展开树与收起 Flyout 中均严格受 `Boolean(user?.isAdmin)` 控制。
- **验证证据**：
  - `#28` 零残留扫描：`src/` 0 命中；`tests/` 正向残留 0 命中（仅保留 `tests/entries/entriesToolbarAndFlows.test.tsx:85` 反向防回归断言）。
  - `pnpm exec biome check .`：exit 0（0 errors，17 pre-existing infos in `issueReport.ts`）
  - `pnpm typecheck`：exit 0
  - `pnpm lint`：exit 0（0 errors，17 pre-existing infos）
  - `pnpm build`：exit 0（`✓ built in 398ms`）
  - `pnpm exec vitest run --maxWorkers=2`：exit 0（46/46 files，236/236 tests passed）
  - `git diff origin/main -- tests/public-entries/publicEntriesRoute.test.tsx tests/entries/`：空（零修改）
  - `ego-browser`（`Profile 2`，临时 Vite `:5175`）实页验收：1440×900 展开 220px（`headerHeight=44`、`hasNestedWhiteBox=false`、`actionWrapIssues=0`、`docOverflowX=false`）与收起 64px + Flyout（`clipped=false`、4 项带副标题、跳转 `/config/rules` 自动关闭、刷新后宽度保持 `64`）、普通译员展开树与 Flyout 均无「环境管理」、`/glossary` 渲染 404、1280×720 `/entries` 收起 64px（`docOverflowX=false`、`mainOverflowX=false`、Flyout `clipped=false`），控制台 `0 error`、网络 `0` 个 `>= 400`。
