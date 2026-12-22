# Issue #39：全局移除工作台面包屑导航

- Issue：https://github.com/deosiree/translationManage/issues/39
- 初始基线：main / 3b4c735；提交 PR 前已重新拉取 origin/main，最新基线为 dd0f8b7（合入 PR #40）。
- 当前实现提交：859ec4c（基于 dd0f8b7）。
- 状态：awaiting_review；PR 已创建并读回，停在 HITL-2。
- PR：https://github.com/deosiree/translationManage/pull/41（OPEN；base=`main`；head=`codex/issue-39-remove-global-breadcrumbs`；`mergeable=MERGEABLE`、`mergeStateStatus=CLEAN`；closing reference 指向 Issue #39）。
- 停止点：创建并读回关联 PR 后停在 HITL-2；不合并
- 执行路由：主代理负责生产源码与扇入验收；Agent A 负责测试文件；Agent B 负责受跟踪规格/开发文档；三者写集分离

## 目标

删除登录后工作台所有页面的全局面包屑区域，移除仅服务该区域的共享状态和页面写入逻辑，回收顶部 40px 空间。保留主功能侧栏选中态以及现有页面内返回操作。

## 证据与现状

- src/shared/layout/WorkspaceLayout.tsx 在主内容上方渲染 40px 面包屑区域，并消费 breadcrumb store。
- src/shared/layout/breadcrumbStore.ts 暴露 subLabel、items、hidden 及 setter。
- Dashboard、Entries、Public Entries、Glossary、Config、SyncConflict 页面读写该 store。
- Entries 冲突/历史视图已使用页面内“后退”返回表格；Config 子页已有“返回列表”。
- GitHub Issue #39 为 OPEN。PR #37 仍 OPEN，base=`main`、head=`deosiree/feat-entries-diff-status`，GitHub 显示 `mergeable=CONFLICTING`、`mergeStateStatus=DIRTY`；它与本 Issue 有 `EntriesPage.tsx` 文件交集但无功能依赖，本分支已重放到最新 `main`。
- 工作区原有 `.env.production`、`.gitignore` 和其他未跟踪 `.gemini/` 内容均保留，未纳入本 Issue 提交。

## 功能需求与验收

- FR-01：所有登录工作台路由均不渲染全局面包屑导航。
- FR-02：侧栏继续标识当前模块；Entries 冲突/历史“后退”保留当前产品、筛选和选择并返回表格；Config 子页“返回列表”继续有效。
- FR-03：生产代码不再依赖全局 breadcrumb store；受跟踪规格、计划和测试反映新行为。
- 布局验收：原 40px 行消失，主内容直接使用释放空间。
- 浏览器验收：Dashboard、Entries 表格/冲突/历史、Public Entries、Glossary、Config 主页与配置子页均无全局面包屑；检查 Entries 返回状态。

## 设计矩阵

FR-01 为移除全局导航，FR-02 为保留模块识别与页内返回，FR-03 为清理共享状态和回归材料。

| 设计参数 | FR-01 | FR-02 | FR-03 |
| --- | --- | --- | --- |
| DP-01 移除 WorkspaceLayout 面包屑行 | X | X | |
| DP-02 使用现有侧栏和页面内返回操作 | | X | |
| DP-03 删除 store/写入点并更新文档测试 | | | X |

矩阵为 3×3 上三角结构，按 DP-01、DP-02、DP-03 顺序实施。信息量无法量化，当前没有候选成功概率数据。

## 任务 DAG

1. T0 基线与开放 PR 状态确认（完成）：重新抓取 `origin/main` 到 `dd0f8b7`；核对 Issue #39 OPEN、PR #37 OPEN 且状态为 `CONFLICTING`/`DIRTY`。
2. T1 产品代码（完成）：移除 WorkspaceLayout 面包屑行和 breadcrumbStore；删除全部页面读写与过期 store 清理。
3. T2 回归测试（完成）：更新全局消失断言，并覆盖侧栏模块状态、Entries 返回保留筛选/选择、Config 返回列表。
4. T3 规格文档（完成）：更新 entries 规格、计划和配置开发记录中的面包屑要求。
5. T4 Fan-in（完成）：全仓无生产代码对 breadcrumbStore 的引用；完整测试、类型检查、构建、改动文件 lint 和浏览器验收结果见下文。
6. T5 发布（完成）：分支已推送，PR #41 正文含 `Closes #39`；已读回 base/head/closing reference 和可合并状态，停在 HITL-2。

## 验证记录

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 全量测试 | `pnpm exec vitest run --maxWorkers=4` | 通过：36 个测试文件、281 项测试 |
| 类型检查 | `pnpm typecheck` | 通过 |
| 生产构建 | `pnpm build` | 通过；Vite 构建完成 |
| 全仓 lint | `pnpm lint` | 失败：23 项 error、2 项 warning、4 项 info；均不在本次单独检查的改动源码/测试文件中 |
| 改动源码/测试 lint | `pnpm exec biome check`（17 个改动源码/测试文件） | 通过 |
| 页面验收 | ego-browser + 本地 Vite / mock 管理员登录 | 通过：Dashboard、Entries 表格/冲突/历史、公共词条库、术语库、配置与冲突重定向入口均无面包屑 landmark；内容区起始位置为 y=48px，无额外 40px 面包屑行 |
| Entries 返回 | 搜索“设备连接已断开”，选择 1 条，打开历史视图后点「后退」 | 通过：返回表格后搜索词和选中项均保留，未出现面包屑 |
| Config 返回 | 打开权限配置中的用户编辑子页，再点「返回列表」 | 通过：返回 2 位用户列表，未出现面包屑 |
| 差异空白检查 | `git diff --check origin/main...HEAD` | 通过 |
| PR 读回 | `gh pr view 41`、`gh pr checks 41` | PR #41 为 OPEN、MERGEABLE/CLEAN，closing reference 指向 #39；GitHub 未报告 checks。Issue #39 保持 OPEN，等待合并后关闭。 |

## 边界与授权

允许：Issue #39 范围内计划、源码、测试和受跟踪规格更新；创建分支、提交、推送并开关联 PR。
不包含：改动无关脏文件、合并 PR、关闭 Issue 或扩大业务功能范围。
