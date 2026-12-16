# 配置中心 v2 Mock（I-01）公理设计 Plan — HITL-1 确认包

- planId: `PLAN-CONFIG-CENTER-V2-I01`
- status: `awaiting_hitl_1`
- createdAt: 2026-12-16
- workspace: `F:/Documents/Repertory/PRs/workspaces/translationManage/basslet`
- baseline: `origin/main` = `dd3dc17`（含 #10、#12、#13、#18）
- 旧分支: `feat/config-center-i01` / PR #16 OPEN、CONFLICTING（旧 v1 方案，被 v2 Spec 取代）
- 目标 Spec: `F:/Documents/Default-Obsidian/思源/词库翻译工具/new新流程方案设计/配置管理/配置管理与跨模块联动_Agent实现Spec（Mock版）.md`（2026-12-16 15:13，v2）
- 当前 Issue: #15（OPEN，父 #14）

## 0. 基线事实（实测）

| 项 | 实测 |
| --- | --- |
| main HEAD | `dd3dc17` |
| `pnpm test`（leatherjacket 工作树，main） | 18 文件 / 96 测试全部通过 |
| `pnpm typecheck` | exit 0 |
| `pnpm lint` | exit 1：110 条格式化错误，全部来自工作树 CRLF 与 Biome `lineEnding` 默认 lf 冲突（`src/index.css`、`src/main.tsx` 等）；旧分支在 `biome.json` 加 `"lineEnding": "auto"` 后通过 |
| 旧 PR #16 conflict | `src/modules/config/pages/ConfigPage.tsx`、`tests/config/environmentConfig.test.tsx` |
| 相关旧代码 | `src/modules/config/pages/ConfigPage.tsx` 仅 108 行旧 5 Tab 占位（tasks/users/roles/dictionaries/environment）；`src/shared/contracts/configCenter.ts` 不存在于 main |
| 产品树位置 | `src/modules/entries/adapters/productTreeSeed.ts` + `src/modules/entries/components/EntryProductTree.tsx`；glossary 也从 entries 引 `PRODUCT_TREE_SEED` |
| auth 预置 | `MockPresetAccount = "admin" \| "reviewer" \| "translator"`；`translator.department = "通用平台部"` 被 `tests/sync/sync.test.ts` 依赖 |
| /config 深链 | `DashboardToolbar.tsx` → `/config?product=prod-develop`；`BindingDetailDrawer.tsx` → `/config?product=<id>&tab=roles&from=sync` |
| 路由校验 | `src/app/router.tsx` `CONFIG_TAB_IDS` 为旧 5 值，`validateSearch` 产 `{product, tab, from}` |
| Orca | CLI 1.4.311 可用；`orca orchestration worker-start --agent dsh` 支持；`bot:扇出扇入` 已给出；运行时 worker capacity = unknown |

## 1. 目标与非目标

### 1.1 目标（本轮 I-01 v2）

1. 冻结 `src/shared/contracts/configCenter.ts` v2 Zod 契约：三维权限（菜单→功能项→产品范围）、共享部门/产品树、规则 0–7、模板自持、自动化任务列表、VectorBase 单行 + 3 业务分组共 4 固定 scene、`ProductRepoInfo` 只读。
2. 抽取 `src/shared/product-tree/**`（种子、类型、`ProductTree` 组件、查询辅助）；entries/glossary 保持原行为（兼容 re-export）。
3. 重建 `/config` 六 Tab：权限配置、可信度规则配置、规则模板配置、自动化配置、向量化配置（4 二级标签）、环境配置（仅 DEV）。
4. 只读列表 + 整块替换二级子页（`?tab=&id=&mode=view|edit` 深链、面包屑返回、脏态离开三选弹窗）。
5. 保留并扩展开发面板：业务 Mock / Mock 登录开关独立、分模块数据源、全量/单表重置、恢复默认、四类快捷身份；环境 Tab 仅 `import.meta.env.DEV`。
6. 全量自动化测试、lint/typecheck/test/build、Vite 开发页验收；新开子代理独立审查；PR 后停 HITL-2，不合并。

### 1.2 非目标

- I-02 全站动态 RBAC/菜单守卫/403/只读横幅/路径拦截；I-03 词条与同步；I-04 术语库与首页。
- 真实 Go/DB/GitLab/向量库/CI/Cron。
- 改动 sync、glossary、dashboard、entries 业务模块（entries 仅做产品树引用替换与 re-export）。
- 合并 PR、改 #14 正文、评论 #8。

## 2. 公理设计（FR / DP）

| FR | 可机判验收结果 | DP | 本轮 |
| --- | --- | --- | --- |
| FR-01 | 共享 Zod 契约（三维权限/部门用户/ProductRepoInfo/任务列表/VectorBase+VectorScene）通过合法/非法样例；`DEV=true` 环境 Tab 可见可操作；`DEV=false` 不渲染且回落首业务 Tab，`enableMockAuth` 不反向开门；`src/shared/product-tree` 被 config 与 entries 共用且 entries 快照不变 | DP-01 共享契约 + shared 产品树 + 环境门控 | I-01 |
| FR-02 | 左部门树点选筛选只读用户表；部门配置与用户编辑进三树子页；未勾菜单时功能项/产品树禁用；未授节点灰显；缩权返回裁剪清单；测试科只读；超管只读提示仅后端可改；无用户 CRUD | DP-02 三维权限与产品范围 | I-01 |
| FR-03 | 规则页左产品树（归档只读）；表格列 名称\|启用\|描述\|操作，编号隐藏；浏览/编辑子页；白/黑互斥；三维 AND（中文值、多选+输入）；300ms 预检，空交集标黄禁保存，不显示“命中样本：N 条”；工具栏产品级覆盖/合并导入导出（Diff + CONFIRM） | DP-03 可信度规则与三维预检 | I-01 |
| FR-04 | 模板页无左树；新建/删除(二次确认)/拷贝(+ (1)(2)…)；自持规则定义；行级单模板导入导出（覆盖/按编号合并）；浏览子页显示 `selectedByProductIds`；产品反选模板唯一入口在规则页工具栏 | DP-04 规则模板与产品反选 | I-01 |
| FR-05 | 自动化列表；浏览/编辑子页：脚本下拉 2 项（术语检查和索引 / 同步和兜底提交）、`needsProduct` 才显示产品多选、cadence 4 值、HH:mm、KV 参数增删（`key = value`）；通道一只写派生，通道二仅活跃产品、冲突挂起、检查点让位 | DP-05 自动化任务 | I-01 |
| FR-06 | 向量化 4 二级标签（基座 + 词条 + 术语库 + 翻译审查）；基座单行仅浏览/编辑；业务页新建/删除/拷贝，4 固定 scene_key 禁删；词条页带产品树；权重和=1、TopK、超时；改模型标 STALE、超时标 DEGRADED | DP-06 向量化配置 | I-01 |
| FR-07 | 全站 RBAC 守卫 | DP-07 | I-02 |
| FR-08 | 词条单入口/冲突锁 | DP-08 | I-03 |
| FR-09 | 同步唯一提交 | DP-09 | I-03 |
| FR-10 | 术语/首页消费 | DP-10 | I-04 |

### 2.1 I-01 设计矩阵（DP 为行，FR 为列）

| DP \ FR | FR-01 | FR-02 | FR-03 | FR-04 | FR-05 | FR-06 |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| DP-01 共享契约+产品树+门控 | X | X | X | X | X | X |
| DP-02 三维权限 |  | X |  |  |  |  |
| DP-03 可信度规则 |  |  | X | X |  |  |
| DP-04 规则模板 |  |  |  | X |  |  |
| DP-05 自动化任务 |  |  |  |  | X |  |
| DP-06 向量化配置 |  |  |  |  |  | X |

- 6×6 方阵，严格上三角（下三角全空，对角全 X）→ **解耦设计**。
- DP 调整顺序：DP-01 → DP-02 → DP-03 → DP-04 → DP-05 → DP-06（自上而下）。
- 已知约束：DP-03 的“规则编辑子页/受模板影响”通过 `RuleTemplate` 只读派生 `selectedByProductIds` 降低 FR-03/FR-04 耦合；模板不持有 `targetProductIds`。
- 信息量：无生产概率分布，无法量化；设计信息定性来自未知项清单：HITL-1 时未决决策 = 0（见 §7 假设）。

## 3. 隐性不变量（机器可判）

编号 INV-01..INV-30，每条落地为测试断言或静态检查。

### 3.1 权限（INV-01..08）
- INV-01 有效权限 = 个人授权 ∩ 部门授权，按菜单/功能项/产品范围三层逐项交集。
- INV-02 保存部门授权后返回裁剪清单：被删除的 `userId` + 被裁项（菜单/功能项/产品）。
- INV-03 `readOnly=true` 部门（测试科 `dept-testing`）所有权限锁定，保存写项被拒并返回拒绝原因。
- INV-04 `isSuperAdmin=true` 全部权限勾选并禁用，保存被拒，提示“仅后端数据库可修改”。
- INV-05 未勾菜单 ⇒ 其功能项与产品范围双灰；取消菜单级联清空其功能项与产品范围。
- INV-06 `needsProduct=false` 的菜单（首页、配置管理）不产生/拒绝产品范围；仅同步管理、词条管理、术语库管理有产品范围。
- INV-07 配置中心权限按 Tab 授予（权限/规则/模板/自动化/向量化），不挂产品范围。
- INV-08 用户表无新增/删除/修改入口；左树点选仅筛选，不直接跳子页。

### 3.2 规则 / 模板（INV-09..16）
- INV-09 规则编号 0..7 为稳定内部键，表格隐藏但排序固定，模板 `ruleNumbers` 引用它。
- INV-10 白/黑名单产品级互斥（同一产品/分支全部规则单一 mode）。
- INV-11 三维 AND 预检：`spaces ∩ contentLevels ∩ languages` 非空；300ms 防抖；样本最多 50 条；页面不出现“命中样本：N 条”标题。
- INV-12 交集为空 ⇒ 禁用保存并标黄原因。
- INV-13 归档产品规则只读。
- INV-14 模板自持规则定义、不持有 `targetProductIds`；`selectedByProductIds` 为只读派生。
- INV-15 拷贝 = 深拷贝新 id，名称后缀 `(1)`、`(2)`…递增；删除模板/任务二次确认。
- INV-16 导入先 Diff 再要求输入 `CONFIRM` 才应用；覆盖/合并按规则编号；拒绝重复 id。规则导入为产品级，模板导入为行级单模板。

### 3.3 自动化（INV-17..20）
- INV-17 任务以列表存储；`needsProduct=false` 时隐藏且保存时忽略产品字段。
- INV-18 脚本下拉仅 2 项：`术语检查和索引`（needsProduct=false，只写派生）、`同步和兜底提交`（needsProduct=true）。
- INV-19 通道二仅在活跃产品启用时生效；`cadence ∈ daily|weekly|monthly|once`；`time` 为 `HH:mm` 24h。
- INV-20 KV 参数以 `{key,value}[]` 存储，增删行为；重复 key 保存前校验。

### 3.4 向量（INV-21..24）
- INV-21 四个固定 scene_key 常量：`entry.search_recommend`、`glossary.search_recommend`、`glossary.cluster_qc`、`dashboard.ci_guard_disambiguation`；禁止删除 4 固定项。
- INV-22 分组映射：基座单行（`VectorBase`）不可新建/删除/拷贝；`entries` 1 场景、`glossary` 2 场景、`review` 1 场景；新建场景只能落在 3 业务组。
- INV-23 `semanticWeight + keywordWeight = 1`（误差 ≤ 0.001）、`0≤threshold≤1`、`topK ∈ [1,100]`、`timeoutMs > 0`；非法值 Zod 拒绝。
- INV-24 修改 `VectorBase.model` ⇒ 所有启用场景 `indexState = STALE`；`timeoutMs` 超时（Mock 标记）⇒ `DEGRADED`；`READY/INDEXING` 恢复可回 READY。

### 3.5 页面骨架 / 深链 / 脏态（INV-25..27）
- INV-25 左侧 120px 主导航不动；config 根容器 `h-screen w-screen overflow-hidden` 语义；主工作区独立滚动；表头 sticky；不新增整页滚动。
- INV-26 子页地址参数 `tab`、`id`、`mode ∈ {view,edit}`；刷新直达子页；面包屑返回列表并保留树选中与查询；非法 tab 回落首个可见业务 Tab。
- INV-27 编辑脏态下切 Tab / 切树 / 返回/切产品触发弹窗：`取消`（留在原页）/`放弃`（丢改动）/`保存`（写 Store 后离开；规则页在 DEADLOCK_WARNING 时不可保存）。

### 3.6 环境门控 / Mock 能力 / 回归边界（INV-28..30）
- INV-28 环境 Tab 可见性与面板挂载只由 `import.meta.env.DEV`（组件层唯一的 `isDevelopment` 来源）；`DEV=false` 时隐藏 Tab、不挂载面板、`?tab=environment` 回落到首业务 Tab；`enableMockAuth` 与 `mockAuthEnabled` 均不能反向打开。
- INV-29 业务 Mock 开关（`mockEnabled`）与 Mock 登录开关（`mockAuthEnabled`）字段与行为独立；`mockAuthEnabled` 默认取 `env.enableMockAuth`，仅 DEV 生效；登录页快捷按钮条件 = `DEV && mockAuthEnabled`（`LoginPage` 显式 prop 传入时以 prop 为准以保持旧测）。
- INV-30 保留：分模块数据源切换、全量重置、单 Store 重置、恢复默认、四类快捷身份（管理员/普通业务用户/翻译科译员/测试科只读）；Mock 数据源不得宣称真实 Go 调用。旧预置 `admin/reviewer/translator` 的权限集合与 `department` 值不得改变（sync/glossary/entries/auth 既有测试依赖）。

### 3.7 契约与依赖（STATIC）
- ST-01 新契约集中 `src/shared/contracts/configCenter.ts`；跨模块只经共享契约，不直读 `src/modules/config/adapters/*`；静态检查：`src/modules/{entries,sync,glossary,dashboard,auth}` 中不得 import `@/modules/config`。
- ST-02 禁止新增 `any` 与 `!` 非空断言（Biome `noExplicitAny=error` + grep `as any` / 非空语法在 changed files ≤ baseline）。
- ST-03 `biome.json` 加 `"lineEnding": "auto"`（解决基线 110 条 CRLF 噪声，使 `pnpm lint` 可作门禁）。
- ST-04 旧 config 种子 `createConfigSeed` 从 `src/shared/mock/seed.ts` 移除，仅 config 模块持有新种子；`tm_config_v1` 版本升至 3（旧 localStorage 自动恢复新种子）。
- ST-05 旧 /config 深链兼容：`tab=roles` 归一为 `permissions`；`product` 与 `from` 参数保留并渲染来源横幅与返回链接（dashboard → 首页，sync → 同步管理）。

## 4. 特性测试（characterization）清单

### 4.1 锁眼（先跑基线、文件内新增 characterization）
| 测试文件 | 锁定内容 | 处置 |
| --- | --- | --- |
| `tests/product-tree.test.ts`（新） | 共享树快照：公司 3 家、部门 8 个（含新增 `dept-translation`、`dept-testing`）、产品节点 id/name/path/entryCount 全量哈希；`findProductById/findFirstProductNode` 行为；entries 与 config 看到的是同一对象源（引用相等/深等） | 新增 |
| `tests/auth/auth.test.tsx`（改） | 既有 4 用例保持：admin/reviewer/translator 权限、noperm、quickLogin 按钮 prop 语义、Session 持久化 | 追加：`businessUser`/`readOnlyAuditor` 预置权限数组快照；`translator.department === "通用平台部"` |
| `tests/auth/auth.characterization.test.tsx`（新） | 锁定 3 个旧预置的 `permissions` 完整数组与 `department`、`roleNames`、`isAdmin`、`menus.length=5`、`noperm.menus=[]` | 新增 |
| `tests/router.test.tsx`（改） | 未登录跳 /login?redirect；`/` → `/dashboard`；面包屑无旧 Mock 徽章；首项导航 首页/同步管理 | 改断言：/config 首 Tab 名称由“任务管理”改“权限配置”；其余不动 |
| `tests/config/environmentConfig.test.tsx`（重写） | DEV 下 环境配置 Tab 末尾可见；`mockEnabled` 默认 true；开关切换、分模块数据源、全量重置（种子恢复）、恢复默认、单 Store 重置、快捷身份切换、控制台错误 0 | 重写为新 Tab 名/新面板断言，保留所有旧行为检查 |
| `tests/config/configCenter.test.ts`（新） | 新 domain/logic/utils 单测：权限交集、裁剪清单、只读/超管、规则预检（空/非空/300ms/≤50）、模板拷贝命名、导入 diff+CONFIRM、向量权重和/固定 scene 禁删/STALE/DEGRADED、legacy tab 归一 | 新增 |
| `tests/config/configCenterPage.test.tsx`（新） | 六 Tab 渲染；子页深链 view/edit；面包屑返回；脏态弹窗 3 分支；DEV=false 回落（`ConfigWorkspace isDevelopment={false}`） | 新增 |
| 其余 16 个既有测试文件 | 不改一字，必须全绿（dashboard 26、glossary 12 等 → 96 总数） | 不动 |

### 4.2 门禁命令（每任务提交前与集成后）
```
pnpm exec biome check .            # 0 error
pnpm typecheck                     # exit 0
pnpm lint                          # 0 error
pnpm test                          # 全部通过，总数 >= 96 + 新增
pnpm build                         # exit 0
```
页面验收：`pnpm dev` → http://127.0.0.1:5173 以管理员快捷登录，遍历 6 Tab 与深链；`pnpm preview`（build 后）验证无环境 Tab、无快捷 Mock 登录入口。

## 5. 爆炸半径（写集与禁区）

### 5.1 允许写集（I-01 v2）
```
biome.json
src/shared/contracts/configCenter.ts
src/shared/product-tree/**
src/shared/config/runtimeConfig.ts
src/shared/mock/seed.ts                       # 仅 createConfigSeed 相关行
src/modules/config/**
src/modules/entries/domain/types.ts           # 仅 re-export 产品树类型
src/modules/entries/adapters/productTreeSeed.ts   # 仅 re-export 兼容垫片
src/modules/entries/components/EntryProductTree.tsx # 仅转引用 shared ProductTree（wrapper）
src/modules/auth/domain/types.ts              # 仅 MockPresetAccount 扩展
src/modules/auth/adapters/mockAuthAdapter.ts  # 仅追加预置
src/modules/auth/pages/LoginPage.tsx          # 仅 mockAuthEnabled store 读取
src/app/router.tsx                            # 仅 config validateSearch 与 tab 归一导入
tests/config/**
tests/auth/**
tests/router.test.tsx
tests/product-tree.test.ts
tests/characterization/** (如果拆分)
.gemini/plan/**、docs/development/config-center/**
```

### 5.2 禁区（任何 diff 出现即失败）
- `src/modules/sync/**`、`src/modules/glossary/**`、`src/modules/dashboard/**`、`src/shared/layout/**`
- `src/modules/entries/**` 除上列 3 个 shim 文件
- `src/modules/config/**` 以外的 `any` 新增（全仓 grep diff）
- 任何 `tests/{sync,glossary,dashboard,entries,selection}/**`、`tests/mockStore.test.ts`、`tests/env.test.ts`、`tests/setup.ts`
- 主工作区 `F:/Documents/Repertory/k3code/translationManage` 任何文件
- `package.json` 依赖（除确需零新增；预计 0 新增）

### 5.3 文件互斥约束（给 Swarm）
- 共享入口：`src/modules/config/index.ts`、`src/modules/config/pages/ConfigPage.tsx`、`src/modules/config/domain/types.ts` 由 T-04/T-05/Fan-in 单写者持有。
- 五个业务 Tab 各自一文件（`PermissionsTab.tsx`、`RulesTab.tsx`、`TemplatesTab.tsx`、`AutomationTab.tsx`、`VectorsTab.tsx`）+ 各自编辑子页文件；互不写同一文件。
- 每个 Tab 只输出“注册信息片段”给 Fan-in（`tabRegistry` 或 ConfigPage 直接 import）；不并发改 ConfigPage。

## 6. 任务 DAG（草稿，交 扇出扇入 拆解）

| id | 职责与验收 | deps | writes | mode | 权重 | 隔离 |
| --- | --- | --- | --- | --- | --- | --- |
| T-00 | PR #16 关闭；新分支 `feat/config-center-v2-i01` 从 `origin/main`(dd3dc17) 建；基线 96 测试/typecheck/build 记录；`biome.json` lineEnding auto 后 lint 清零 | — | biome.json；docs/development/config-center/issues/I-01/develop.md | rw | 6 | share |
| T-01 | shared 产品树抽取 + entries/glossary 兼容垫片；新增 `tests/product-tree.test.ts` 快照；entries/glossary 测试仍绿 | T-00 | src/shared/product-tree/**；entries 3 垫片；tests/product-tree.test.ts | rw | 5 | worktree |
| T-02 | configCenter v2 Zod 契约（三维权限/部门用户/ProductRepoInfo/规则/模板/自动化/VectorBase+VectorScene/四 scene_key）；合法/非法样例测试；`tests/config/contracts.test.ts` | T-00 | src/shared/contracts/configCenter.ts；tests/config/contracts.test.ts | rw | 6 | worktree |
| T-03 | 领域逻辑 + 种子 + Mock Store + port：`intersectGrants`/`pruneUserGrantsOnDeptShrink`/`canSaveRule`（三维交集、300ms 常量）/`copyNameSuffix`/`normalizeLegacyTab`/`applyModelChange→STALE`/`applyTimeout→DEGRADED`/`getVisibleConfigTabs`/`resolveSubpage`；测试 `tests/config/domain.test.ts` | T-02 | src/modules/config/domain/**；src/modules/config/adapters/**；src/shared/mock/seed.ts；tests/config/domain.test.ts | rw | 5 | worktree |
| T-04 | 页面骨架 + 子页深链 + 面包屑 + 脏态弹窗 + 环境门控：`ConfigWorkspace`（`isDevelopment` 参数）与 `ConfigPage`；`?tab/id/mode` 校验；空业务 Tab 占位；`tests/config/configCenterPage.test.tsx` | T-03 | src/modules/config/pages/ConfigPage.tsx；src/modules/config/components/ConfigWorkspace.tsx；configTabQuery.ts；tests/config/configCenterPage.test.tsx | rw | 4 | worktree |
| T-05 | 权限配置 Tab + 三树子页（部门/用户；裁剪清单提示；测试科只读；超管只读） | T-03 | PermissionsTab.tsx；PermissionsEditPage.tsx；…（专属子文件）；tests/config/permissions.test.tsx | rw | 3 | worktree |
| T-06 | 规则 Tab + 编辑子页 + 预检防抖 + 选模板/导入导出 Diff/CONFIRM | T-03 | RulesTab.tsx；RuleEditPage.tsx；RulesImportExport；tests/config/rules.test.tsx | rw | 3 | worktree |
| T-07 | 模板 Tab + 编辑/浏览 + 拷贝/删除确认 + 行级导入导出 | T-03 | TemplatesTab.tsx；TemplateEditPage.tsx；tests/config/templates.test.tsx | rw | 2 | worktree |
| T-08 | 自动化 Tab + 子页（脚本下拉/needsProduct/周期/时间/KV/通道说明） | T-03 | AutomationTab.tsx；AutomationEditPage.tsx；tests/config/automation.test.tsx | rw | 2 | worktree |
| T-09 | 向量化 Tab（4 二级标签/基座单行/3 业务组/固定 scene 禁删/STALE/DEGRADED/权重校验） | T-03 | VectorsTab.tsx；VectorEditPage.tsx；tests/config/vectors.test.tsx | rw | 2 | worktree |
| T-10 | 环境门控 + auth 预置 + 面板重建：`mockAuthEnabled` 独立、DEV gate、4 类快捷身份、旧 3 预置不动；env config 测试重写、auth characterization、router.test 断言更新 | T-04 | runtimeConfig.ts；auth 3 文件；EnvironmentConfigPanel.tsx；LoginPage；tests/config/environmentConfig.test.tsx；tests/auth/**；tests/router.test.tsx | rw | 4 | worktree |
| T-11 | Fan-in 集成：五 Tab 挂入 ConfigPage；`src/modules/config/index.ts` 导出；`src/app/router.tsx` validateSearch 接 legacy 归一；全量 lint/typecheck/test/build；Vite 页面验收；diff 允许清单核对 | T-04..T-10 | ConfigPage.tsx；config/index.ts；router.tsx；develop.md | rw | 2 | share |
| T-12 | 独立审查（新子代理）：对 T-11 最终 HEAD 只读审查（不写业务代码），输出审查报告 + 阻断项清单；通过后外环开 PR | T-11 | docs/development/config-center/issues/I-01/review.md | ro | 1 | inherit |

- 关键路径：T-00 → T-02 → T-03 → T-04 → T-11 → T-12。
- 并发候选中段：T-05..T-10（写集互斥，T-10 依赖 T-04）。
- 共享入口只有 T-04（ConfigPage/ConfigWorkspace）与 T-11（ConfigPage/router/index/develop）为单写者。
- 写集两两无交集（按 glob 核对）；每个 `rw` 使用独立 worktree，`ro` 只读 inherit。

### 6.1 并发 Schema（HITL-1 附带）
- 独立任务总数：13（T-00..T-12）
- 用户指定写/读最大并发约束：未指定（unknown；由 扇出扇入 自行调度，若需上限由用户指定 K）
- 运行时 Worker capacity：unknown（orca worker-list 可查，不虚构）
- 依赖与关键路径输入：见上表
- 共享入口 Fan-in 候选：`src/modules/config/pages/ConfigPage.tsx`、`src/modules/config/index.ts`、`src/app/router.tsx`

## 7. 假设与未知

- AS-01：I-01 只覆盖 v2 Spec 的 FR-01..FR-06；I-02..I-04 不在本轮。
- AS-02：旧预置 `translator.department` 保留“通用平台部”以满足 sync 测试；新增“测试科只读”预置 department=“测试科”。
- AS-03：`EnvironmentConfigPanel` 结构保留原组件文件与既有 aria 名称（“启用 Mock 模式”、“重置全部 Mock 数据”等），新测沿用/更新断言。
- AS-04：`mockAuthEnabled` 存于 `runtimeConfig`（localStorage `tm_runtime_config_v1` schema 加 optional 字段 default `env.enableMockAuth`），不写主 seed。
- AS-05：无生产性能目标（Q-01），不写性能压测门槛；300ms/50 条、15 秒、3 秒为交互功能要求。

## 8. HITL-1 确认包

### 8.1 拟执行动作
1. 关闭 PR #16（备注：旧 v1 方案，被 v2 Spec 取代），分支 `feat/config-center-i01` 保留只读。
2. 从 `origin/main` `dd3dc17` 新建分支 `feat/config-center-v2-i01`（basslet 工作树）；`.gemini/` 与 `docs/development/config-center/` 的未跟踪规划文档保留；写本 plan 与新 `develop.md`。
3. 按 §6 DAG 通过 Orca 路由 `扇出扇入` 拆解并扇出子代理（`--agent dsh`）实施 T-00..T-11；关键节点（T-03 契约冻结点、T-04 骨架完成、全部任务扇入 T-11）完成后新开独立子代理（只读）审查 T-12；审查阻断项回炉修复后重审。
4. 全部门禁通过后 commit（按写集批次）、push 新分支、gh pr create 以 `main` 为 base 并引用 `Closes #15`；读回 PR 后停 HITL-2，不合并。
5. 可选：更新 Issue #15 正文为 v2 口径（在 HITL-1 一并授权后才做）。

### 8.2 外部动作授权清单
- [ ] 关闭 PR #16
- [ ] 创建新分支 `feat/config-center-v2-i01` 并推送
- [ ] 提交（本地）与推送新分支
- [ ] 创建新 PR 关联 #15（不合并）
- [ ] （可选）更新 Issue #15 正文
- 默认授权：实现、测试、本地验证、文档（不涉及合并）

### 8.3 停止点
- 本回复为 HITL-1 确认包，等待用户确认后开始 T-00。
- 用户确认后按上表连续推进；需求/范围/验收变化回到 HITL-1。
- 最终停在 HITL-2（PR 已开已读回，等用户代码审查/放行）；未获明确放行不合并。

### 8.4 路由证据
- Orca CLI 1.4.311；`orca orchestration worker-start --help` 显示 `--agent dsh`（DeepSeek Harness）支持；`bot:扇出扇入` 由会话给定。
- 写集/依赖/安全约束通过 Orca Run 传给 扇出扇入，由它自行拆解和调度；子 Worker 禁止写 GitHub（外环单写者）。
