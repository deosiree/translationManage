# 实施计划：合并 `origin/main` + 左侧导航栏 Stripe / Vercel 混合双态重构

- **目标**：合并 `origin/main`（#28 术语库下线、#45 词条工具栏重构）解决 PR #46 冲突，并将左侧导航栏重构为 **展开态方案 A（220px 发丝树）+ 收起态方案 C（64px 紧凑图标轨 + Fixed Flyout）**，配合 **44px 极简白底顶栏**。
- **用户已确认策略**：
  1. 首次打开默认 **展开态 `220px`**，展开/收起偏好持久化至 `localStorage`（`tm_sidebar_collapsed`）。
  2. 同步合入 `origin/main` 并清理 `glossary` / `vectorScenes` / `entries:review` 残留，将 `tm_config_v1` 存储版本升至 `8`。
  3. 停在 HITL-2（`awaiting_review`），不自动合并 PR #46。

## 关键跨模块兼容契约
1. `nav[aria-label="主功能导航"]` 直接挂载于 `<aside>` 下（`<aside>` 拥有 `w-[220px]` / `w-[64px]` 类）。
2. `nav[aria-label="主功能导航"]` 中前 4 个顶级 `<a>` 顺序与精确文本严格为 `首页 / 词条管理 / 公共词条库 / 配置管理`（收起态使用 `sr-only` 保留文本，折叠箭头与子菜单置于 `<a>` 外部，Flyout 渲染于 `<nav>` 外部）。
3. 侧栏折叠按钮不使用 `aria-expanded` 属性。
4. 顶栏上下文指示不使用 `aria-label="面包屑导航"`。
5. `环境管理` 在展开树与收起 Flyout 中均严格受 `Boolean(user?.isAdmin)` 控制。

## 验收门禁
- `#28` 零残留正则扫描 0 命中。
- `pnpm exec biome check .`、`pnpm typecheck`、`pnpm lint`、`pnpm exec vitest run --maxWorkers=2`、`pnpm build` 全量 exit 0。
- `tests/public-entries/publicEntriesRoute.test.tsx` 零修改通过。
- `ego-browser`（`Profile 2`）双视口（`1440×900` 与 `1280×720`）验收通过并留存截图。
- PR #46 `mergeable: "MERGEABLE"`，停在 HITL-2。
