# I-01 开发记录：配置管理共享契约与 Mock 页面

## 元数据

- GitHub：[#15](https://github.com/deosiree/translationManage/issues/15)，OPEN，父 Issue #14。
- Goal：CONFIG-CENTER-CROSS-MODULE；验收锚点 G-02、G-03、G-04、G-05、G-09。
- 状态：`awaiting_review`。
- 目标分支：`main`；开工时基线 `9824ac84287b350ab697285b248bf434d7723efe`。
- 工作分支：`feat/config-center-i01`。
- 用户授权：实现 I-01、验证、分批提交、推送并开 PR；开 PR 后停在 HITL-2 等用户代码审查。未授权合并、编辑 #14 正文、评论 #8 或实现 I-02 至 I-04。

## 本 Issue 范围

- 共享 Zod 契约、配置 Mock 种子/Store 和配置域服务。
- `/config` 五个业务 Tab：权限与路径、产品规则、规则模板、夜间自动化、向量基座与场景。
- 保留开发环境配置 Tab，DEV 构建显示、生产构建不渲染。
- 保留业务数据 Mock 开关、模块数据源选择、全量/单 Store 重置和恢复默认。
- 新增独立的 Mock 登录开关；仅 DEV 可编辑和生效；提供管理员、普通业务用户、翻译科、测试科只读快捷身份。
- 对应配置/Auth 单测、类型/格式/Lint/构建检查和本地 Vite 页面验收。

## 非目标

- 全站动态 RBAC、菜单/路由守卫、403、全站只读横幅与仓库路径写入拦截。
- 词条、同步、术语库、首页消费端改造；真实服务、DB、Git、向量或 CI 集成。
- 改造全站公共布局。本地页面遵循当前 main 公共布局。
- Issue #14 正文索引、Issue #8 评论、其它 Issue 发布或合并。

## 写集

- `src/shared/contracts/configCenter.ts`
- `src/shared/config/runtimeConfig.ts`（DEV Mock 登录开关状态）
- `src/shared/mock/seed.ts`、`src/shared/mock/storage.ts`（仅需要时）
- `src/modules/config/**`
- `src/modules/auth/domain/types.ts`、`src/modules/auth/adapters/mockAuthAdapter.ts`、`src/modules/auth/pages/LoginPage.tsx`
- `tests/config/**`、`tests/auth/**`

共享契约、Store、UI 与登录入口按依赖串行集成；I-01 写集与其它 Issue 写集不混入本分支。

## 实施顺序与提交批次

1. **共享契约与领域 Mock**：定义稳定 ID、状态、权限/组织/路径、产品/规则/模板、自动化和向量场景 Schema；建立有代表性的种子数据与 Mock Store；服务端响应均标为模拟状态。
2. **配置页面五业务 Tab**：替换历史任务/用户/角色/辞典占位页；实现可观察的筛选、编辑、保存、校验、Diff、失败/重试和状态反馈。
3. **开发环境门控与既有工具**：环境 Tab 可见性仅由 `import.meta.env.DEV` 决定；恢复现有全部 Mock 调试工具；业务 Mock 与认证 Mock 独立；登录页只在 DEV 且 Mock 登录设置开启时显示快捷入口。
4. **身份与回归验收**：补充普通业务用户、翻译科和测试科只读身份；验证生产构建不挂载开发面板且不存在快捷 Mock 登录入口。
5. **提交批次**：先提交共享契约/领域/种子；再提交配置交互页；最后提交门控/认证入口与测试和文档。每批只 stage 已审阅的 I-01 文件，并在提交前检查 staged diff。
6. **全量验证与交付**：执行 `pnpm exec biome check .`、`pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build`，启动 Vite 做页面验收；审阅完整 diff 与提交历史，推送并创建以 `main` 为 base、正文关联 `#15` 的 PR；读回 PR 并停在 HITL-2。

## 可观察验收

- 五个业务 Tab 有各自的数据、主要操作、校验反馈和 Mock 状态；无原有任务/用户/角色/辞典占位卡。
- 个人权限被部门上限约束；测试科只读；无路径映射时拒绝写操作。
- 规则 0 至 7 可配置；名单类型互斥；三维 AND 防抖 300ms，样本不超过 50；空交集禁保存；导入 Diff 与输入 `CONFIRM` 后才应用；模拟镜像失败保留草稿并可重试。
- 模板支持 CRUD、复制、多产品下发及结果提示。
- 自动化支持活跃产品、归档禁用、双通道、策略 A/B、冲突挂起、分片和安全点让位；通道一只写派生状态，不改译文或提交。
- 向量配置支持权重、TopK、四个固定 `scene_key` 和合法扩展场景；模型变更标记 `STALE`，超时降级标记 `DEGRADED`。
- DEV=true 始终显示环境 Tab；DEV=false 无论持久化值如何都不显示 Tab、不挂载面板；缓存或直达状态不能绕过门控。
- DEV 下业务 Mock 与 Mock 登录开关可独立切换；全量/单 Store 重置、恢复默认和四类快捷身份可用。测试科身份权限为空且不能借 Mock 设置获得写权。
- Mock 结果清楚标示为本地演示状态，不宣称真实后端写入。

## 验证证据

| 检查 | 命令/入口 | 结果 |
| --- | --- | --- |
| Biome | `pnpm lint`（运行 `biome check .`） | 通过；108 个文件，无错误 |
| TypeScript | `pnpm typecheck` | 通过；exit 0 |
| Tests | `pnpm test` | 通过；16 个测试文件、71 项测试 |
| Production build | `pnpm build` | 通过；exit 0，Vite 生产构建完成 |
| 开发态浏览器 | `http://127.0.0.1:5173/`，OpenCLI | 通过；快捷管理员登录、配置页六个 Tab、权限页和模板多产品下发交互可见；下发后只更新本地草稿；浏览器控制台 error 数为 0 |
| 生产态浏览器 | `http://127.0.0.1:4173/`，OpenCLI | 通过；普通登录后配置页仅有五个业务 Tab，无「环境配置」Tab；登录页无快捷 Mock 登录按钮 |
| 恢复默认 | `tests/config/environmentConfig.test.tsx` | 通过；恢复默认只创建草稿，保存之前 Mock Store 保持原值 |
| 模板下发 | `tests/config/configCenter.test.ts`、`tests/config/environmentConfig.test.tsx` | 通过；按目标产品分支与名单模式应用选定规则，点击保存前不写 Mock Store |
| GitHub 检查 | `gh pr checks 16 --repo deosiree/translationManage` | 无检查报告；当前分支没有托管 CI 结果 |
| PR 读回 | GitHub PR #16、Issue #15 REST API | 已读回：PR `OPEN`，base=`main`，head=`feat/config-center-i01`；实现代码末提交 `094eea17fa069a9f17a32fa386af7042941dec18`；正文含 `Closes #15`；PR 未合并，Issue #15 仍为 `OPEN` |

补充行为核验：夜间自动化冲突模拟会明确显示任务挂起、检查点已保存及解除冲突状态；规则预检防抖为 300ms，命中样本列表最多 50 条。

## 反馈与交接

- 用户要求完成 PR 后停在 HITL-2，由用户先审查代码；不得合并。
- PR：[#16：feat(config): 落地共享配置契约与配置管理六 Tab 交互 Mock](https://github.com/deosiree/translationManage/pull/16)，状态 `OPEN`，base `main`，正文包含 `Closes #15`，当前为 `awaiting_review`。
- 提交批次：`4a727cf033becc5b1695f7358352d257bea68253`（共享契约与 Mock 域）、`d5a33f675bfeb6e22a1e0a2e49c0da05d9a297ff`（五业务页面）、`094eea17fa069a9f17a32fa386af7042941dec18`（开发态工具与身份门控）。
- Issue #15 当前仍为 `OPEN`；PR 未合并。GitHub 尚无该分支检查报告，托管 CI 状态为空。
