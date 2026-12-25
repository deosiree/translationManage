# 配置管理精简重构计划（Issue #15 追评，TDD + 公理化不变量）

## 1. 明确目标

将 `/config` 配置管理从「页内二层左侧导航 + 6 个重型 Tab」重构为：
- 移除 `/config` 内部第二层左侧导航栏，并入主框架 `WorkspaceLayout` 左侧「配置管理」的可折叠二级导航：
  1. 用户管理（`/config/users`）
  2. 菜单管理（`/config/menus`）
  3. 规则管理（`/config/rules`）
  4. 环境管理（`/config/environment`，沿用 PR #23 口径仅 `user.isAdmin` 可见）
- 菜单管理参考 Nebula `apex_dev/src/views/system/menu` 做全局精简实战版（顶级菜单 Tab + 目录/页面树形表 + 菜单新建/编辑弹窗 + 页面「功能项」配置弹窗 + 搜索与列设置），去掉顶部项目下拉、功能项 APIs、API 白名单、仅平台显示、多语言输入、YAML 导入导出。
- 用户管理采用彻底精简的 2 维 RBAC（一个用户 = 一个角色）：去掉部门权限上限裁剪与产品范围，仅维护「基础信息 + 菜单与功能项权限」（动态读取菜单管理树，对齐 Nebula 角色左右双栏权限树、`(x/y)` 占比、「补链」蓝标与不误选同页他项、过滤范围全选/清空、保存清洗与至少 1 名启用超管防自锁）。
- 规则管理保留按产品维护 0–7 规则、黑白名单互斥、300ms 三维预检、空交集禁保存、导入 Diff+CONFIRM 与脏态离开弹窗；下线模板/自动化/向量化三个 UI Tab 并移除规则页「从模板应用」入口。
- 保留 `vectorScenes` 底层兼容切片，保护 `glossary` 零破坏。

## 2. 可机判 Pass/Fail 完成标准

- **INV-01**：`configCenterMockStore.get().vectorScenes` 始终含 `glossary.cluster_qc` 且 `glossary` 测试全绿。
- **INV-02**：新版 `ConfigUser` 无 `productScopes`，配置领域无部门权限上限裁剪；零新增 `any` 与 `!` 非空断言。
- **INV-03..INV-09**：全局菜单三态类型合法、无环、路由全局唯一、权限码全局唯一、父隐藏锁子隐藏、核心系统入口（`config`/`config-users`/`config-menus`）不可删/隐藏/改类型、删节点级联清理用户授权无悬空 ID。
- **INV-10..INV-15**：权限左树剥离功能项并准确展示 `(x/y)` 占比、断链补链标入 `gapIds` 且不误选同页他项、勾选/取消页级联、过滤 scope 全选/清空、保存清洗孤立项、至少 1 名启用超管防自锁、账号大小写不敏感唯一。
- **INV-16..INV-18**：`/config/*` 无第二层左侧 `<aside>`；主框架左侧「配置管理」保留 `w-[120px]` 与 `navLinks[4].textContent === "配置管理"`，并可展开 4 项二级导航；旧 `/config?tab=...` 无 404 重定向；非超管隐藏且直达 `/config/environment` 回退 `/config/users`。
- **INV-19..INV-20**：规则管理 0–7 规则全部核心不变量保持且移除模板下拉；环境管理全部 Mock/数据源/延迟/重置/快捷身份能力保持。
- 门禁全绿：`pnpm exec biome check .`、`pnpm typecheck`、`pnpm lint`、`pnpm exec vitest run --maxWorkers=2`、`pnpm build` 均 exit 0。

## 3. 必须出示的实跑证据

- Phase 0 特性测试、各阶段 Red/Green 测试结果。
- 5 条全量门禁命令与退出码/关键输出。
- `ego-browser`（`profileId: "Profile 2"`）本地 Vite dev server 实页验收结果（`/config/users`、`/config/menus`、`/config/rules`、`/config/environment`、菜单→用户联动、非超管回退、零控制台报错）。
- 只读 `research` 子代理独立审查结论。
- GitHub Issue #15 追评读回、分支推送、PR 创建并读回状态（停在 HITL-2，不合并）。

## 4. 不可打破的不变量与边界

- **允许写集**：`.gemini/plan/config-center-simplify-i15-plan.md`、`docs/development/config-center/issues/I-01/develop.md`、`src/shared/contracts/configCenter.ts`、`src/shared/layout/WorkspaceLayout.tsx`、`src/app/router.tsx`、`src/modules/config/**`、`tests/config/**`、`tests/router.test.tsx`。
- **严格禁区**：`glossary`、`entries`、`public-entries`、`dashboard`、`sync`、`auth`、`shared/product-tree`、`shared/mock`、`shared/config`。
- **授权范围（A1–A4）**：本地实现与验证、追评 Issue #15、提交并推送 `feat-config-tab-mock`、创建 PR 指向 `main` 并停在 HITL-2；**禁止合并 PR（A5）**。

## 5. 解耦实施顺序

1. T-00（Phase 0）：落盘本计划并新建 `tests/config/characterization.test.tsx` 锁定现有真实行为。
2. T-01（Phase 1，DP-01）：共享契约 v3 与 Mock Store v7（保留 `vectorScenes` 兼容切片）。
3. T-02（Phase 2，DP-02/DP-03）：`menuLogic.ts` 与 `userPermLogic.ts` 纯领域引擎及 `configLogic.ts`/`configTabs.ts` 精简。
4. T-03（Phase 3，DP-04/DP-08）：`WorkspaceLayout.tsx` 二级导航、`router.tsx` 子路由与兼容重定向、`ConfigPage.tsx` 去二层左栏。
5. T-04（Phase 4，DP-05）：菜单管理 UI（`MenusTab`、`MenuTreeTable`、`MenuFormDialog`、`FunctionConfigDialog`）。
6. T-05（Phase 5，DP-06）：用户管理 UI（`UsersTab`、`UserEditDialog`、`MenuPermissionTree`、`FunctionPermissionList`）。
7. T-06（Phase 6，DP-07）：`RulesTab` 去模板并支持 `focusedProductId`，清理 6 个废弃文件，对齐测试。
8. T-07（Phase 7）：文档追记、全量门禁、浏览器 QA、独立只读审查、追评 #15、提交推送、开 PR 停在 HITL-2。
