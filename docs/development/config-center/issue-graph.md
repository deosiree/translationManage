# Issue 依赖图：配置管理与跨模块联动

## 图谱元数据

- Goal：[goal.md](goal.md)，goalId CONFIG-CENTER-CROSS-MODULE，baselineVersion 1，status draft。
- 父级 Issue：#14，复用已创建的跨模块追踪 Issue；I-01 已创建为 [#15](https://github.com/deosiree/translationManage/issues/15) 并挂靠关系读回成功；未修改 #14 正文。
- 仓库：deosiree/translationManage；本地工作区：basslet。
- 最后核对 GitHub：2026-12-15。I-01 已发布为 #15 并挂靠 #14；I-02 至 I-04、#14 正文索引和 #8 评论未发布。
- 依赖事实源：下方节点表；Mermaid 只呈现表中 blocked_by 边。
- 当前授权：用户审核通过 Wave 0；仅 I-01 已授权实现、验证、批量提交、推送和开 PR，完成后停在 HITL-2。I-02 至 I-04 仍是未授权排程候选。

## 节点与依赖

| Local ID | GitHub Issue | 标题/职责 | Goal IDs | blocked_by | Wave | parallel_group | 文件所有权 | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| I-01 | [#15](https://github.com/deosiree/translationManage/issues/15) | 共享配置契约、配置中心六 Tab、开发环境配置门控与快捷身份 Mock | G-02、G-03、G-04、G-05、G-09 | — | 1 | P-1，串行 | src/shared/contracts/configCenter.ts；src/shared/config/**；src/shared/mock/**；src/modules/config/**；src/modules/auth/domain/types.ts；src/modules/auth/adapters/mockAuthAdapter.ts；src/modules/auth/pages/LoginPage.tsx；tests/config/**；tests/auth/** | in_progress |
| I-02 | 草稿，尚无编号/URL | 全站动态鉴权、导航、403/只读提示与路径默认拒绝 | G-03、G-09 | I-01；X-MAIN-CURRENT | 2 | P-2，串行 | src/app/router.tsx；src/modules/auth/**；src/shared/layout/**；tests/auth/**；tests/router.test.tsx | draft |
| I-03 | 草稿，尚无编号/URL | 词条单入口、相似推荐/规则校验、同步冲突和夜间状态 | G-05、G-06、G-09 | I-01；I-02；X-PR12-MERGED；X-MAIN-CURRENT | 2 | P-3，候选并行 | src/modules/entries/**；src/modules/sync/**；tests/entries/**；tests/sync/** | draft |
| I-04 | 草稿，尚无编号/URL | 术语库/首页消费向量场景、CI 降级和 TSV 消缺 | G-07、G-08、G-09 | I-01；I-02；X-PR10-MERGED；X-MAIN-CURRENT | 2 | P-3，候选并行 | src/modules/glossary/**；src/modules/dashboard/**；tests/glossary/**；tests/dashboard/** | draft |

### 外部阻塞条件

| Local gate ID | 含义 | 适用节点 | 当前状态 |
| --- | --- | --- | --- |
| X-MAIN-CURRENT | 对应隔离工作树已更新到开工时实时核对的最新 main | I-02 至 I-04 | I-01 开工前已核对 main=`9824ac84287b350ab697285b248bf434d7723efe`；其余节点开工前仍须读回 |
| X-PR12-MERGED | PR #12 已合入目标 main，且其内容已包含在 I-03 的工作基线 | I-03 | not-synced；开工前需读回 |
| X-PR10-MERGED | PR #10 已合入目标 main，且其内容已包含在 I-04 的工作基线 | I-04 | not-synced；开工前需读回 |

计划稿曾记录 #10 和 #12 为开放 PR，属于历史状态，不作为当前 GitHub 事实。

### 依赖类型与并行规则

- blocked_by 表示实现阻塞项；Issue 依赖和外部基线条件都必须满足，不能用 related 替代。
- P-1 与 P-2 串行：I-02 要等 I-01 完成并合入。
- P-3 仅是 I-03/I-04 的候选并行组。启动前须满足 I-01/I-02 与相应 PR 合入条件，并使用独立 worktree；代码写集、测试数据和共享接口均须隔离。
- 若 I-03 与 I-04 需要改动相同共享接口，暂停并留给后置单写者；当前不允许从图上的候选并行推断实际已排程或获授权。

## 依赖关系图

```mermaid
flowchart TD
  MAIN --> I02["I-02 动态鉴权与路径拦截"]
  MAIN --> I03["I-03 词条与同步联动"]
  MAIN --> I04["I-04 术语与首页消费"]
  I01 --> I02
  I01 --> I03
  I01 --> I04
  I02 --> I03
  I02 --> I04
  PR12["X-PR12-MERGED PR #12 已合入 main"] --> I03
  PR10["X-PR10-MERGED PR #10 已合入 main"] --> I04
```

上图所有边均来自节点表的 blocked_by 字段；表格为唯一事实源。

## Goal 覆盖

| Goal 验收 ID | Issue / 项目级验收 | 验收证据 | 状态 |
| --- | --- | --- | --- |
| G-01 | 项目级：全部 Issue 与隔离工作区 | 两工作区状态、只读基线和路径检查记录 | mapped |
| G-02 | I-01 | Zod 合同测试；DEV 与生产构建对环境 Tab 的可见性验收 | mapped |
| G-03 | I-01、I-02 | 部门缩权、测试科只读、菜单/直达路由和路径 403 验收 | mapped |
| G-04 | I-01 | 规则边界、三维 AND、空交集、导入 Diff 与失败回退验收 | mapped |
| G-05 | I-01、I-03 | 活跃/归档产品、双通道写入隔离、让位/冲突状态验收 | mapped |
| G-06 | I-03 | 提交入口核查、脏态和冲突锁/解除测试 | mapped |
| G-07 | I-01、I-04 | scene_key、STALE、DEGRADED 与文本兜底验收 | mapped |
| G-08 | I-04 | CI 超时仅报告、TSV 导出和消缺验收 | mapped |
| G-09 | I-01、I-02、I-03、I-04 | 布局、模块边界和权限验收 | mapped |
| G-10 | 项目级终验：I-01 至 I-04 汇总 | 每个 PR 的验证日志、页面验收、状态读回及用户 HITL-2 记录 | mapped |

## 图谱检查结果

- 唯一节点 ID：PASS，I-01 至 I-04 各一项；外部门槛以 X- 前缀区分。
- 缺失节点引用：PASS，无。
- 环检测：PASS；依赖均指向后续节点或外部前置条件。
- 未映射 Goal ID：PASS，无；G-01 与 G-10 为项目级验收锚点。
- 路径/接口冲突：当前计划写集无重叠；共享契约固定由 I-01 单写，启动前仍须复核实际变更。
- 可安全并行节点：候选为 I-03 与 I-04；须各自外部 PR 前置条件满足、共享接口冻结且使用独立 worktree。
- 当前已解锁节点：I-01 已获授权并进入实现；I-02 至 I-04 未获本轮授权，仍受依赖和外部基线门槛约束。
- GitHub 与本地图同步：I-01 → #15 已创建、挂靠 #14 并读回；I-02 至 I-04 及 #14 正文索引、#8 评论仍未发布。

## 责任角色与合并决策

| 角色 | 当前分配 |
| --- | --- |
| Issue 作者 | deosiree（#15 实时读回） |
| 实现者 | Codex（本会话） |
| PR 作者 | deosiree（当前 gh 认证账号；创建时读回核实） |
| Reviewer | 用户（待 HITL-2 审查） |
| Merge decision maker | 用户；必须针对当前 PR 明确放行并满足平台门禁 |

以上角色尚未分配；不能根据本地图或潜在并行关系推断。

## 本地图与 GitHub 同步记录

| 时间 | 节点 | 本地依赖 | GitHub 依赖读回 | 结果/原因 |
| --- | --- | --- | --- | --- |
| 2026-12-15 | I-01 至 I-04 | 见节点表 | not-synced | 仅 Wave 0 获准；本地草稿，未写入 GitHub |
| 2026-12-15 | I-01 | X-MAIN-CURRENT 已满足 | #15 OPEN；已挂靠 #14；main SHA `9824ac84287b350ab697285b248bf434d7723efe` | I-01 实现授权已生效；PR/合并未发生；合并需 HITL-2 明确放行 |
