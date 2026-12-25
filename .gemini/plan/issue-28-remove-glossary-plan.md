# Issue #28 实施计划：下线术语库管理模块及清理跨模块术语耦合

- **Issue**：https://github.com/deosiree/translationManage/issues/28
- **分支**：`deosiree/chore-refactor`
- **HITL-1 授权边界**：本地计划落盘、代码/测试/README 清理、静态扫描与工程门禁、`ego-browser` 浏览器验收、本地 `git commit`、`git push`、创建指向 `main` 且正文包含 `Closes #28` 的 PR。**停在 HITL-2（`awaiting_review`）；不合并 PR，不关闭 Issue #28。**

## 1. 明确目标

1. 物理删除 `src/modules/glossary/`（28 个文件）与 `tests/glossary/`（5 个文件）。
2. 移除 `/glossary` 路由（直接访问落入 404 并可返回首页）、侧边栏「术语库管理」入口、`VITE_GLOSSARY_PROVIDER`、`glossary:*` / `entries:review` 权限与默认菜单中的术语库项。
3. 清理跨模块术语耦合：
   - **词条管理**：删除 `SimilarQueryModal.tsx` 与 `ReviewEntriesModal.tsx`；移除「基于术语库」预翻译 Tab、「翻译后审核状态」下拉/提示、「去术语库消警 →」banner、术语索引加载与审核冲突回写。
   - **配置中心**：移除 `glossary` 菜单与 `entries:review`、自动化 `script-glossary-check` 及术语定时任务、向量化「向量化术语库」页签及聚类场景/选项、规则空间 `"术语库"`、环境配置术语库数据源与术语文案；`tm_config_v1` 升版 `v6 -> v7`。
4. **保留红线（零破坏）**：
   - `src/modules/dashboard/**` 与 `tests/dashboard/**` **0 行修改**（完整保留 DB 端「审核状态」卡片、`reviewSummary`、`reviewDetails`、`exportIssuesCsv.ts`）。
   - 词条管理保留纯本地翻译审核状态与筛选/列设置（`EntryRecord.reviewByLanguage`、`ReviewStatus`、`TranslateStatus`、`reviewStatus.ts`、`EntryFilterBar` 审核筛选、`EntryTable` 5 个默认隐藏的审核状态列、`EntriesPage` 聚合详情审核列、`updateReviewStatuses`），彻底断开与术语库、权限门控与阻断校验的关联。
   - `WebAiBatchTab.tsx`、`webAiBatch.ts`、`webAiDemoFixtures.ts`、`tests/entries/webAi*` **0 行修改**。
   - `src/modules/public-entries/**` 仅更新 5 语种类型导入路径，功能零改动。
   - `entryGenerator.ts` 保持 1001 条确定性输出不变。
   - `package.json`、`pnpm-lock.yaml`、`src/modules/sync/**`、`docs/development/**`、`docs/spec/**` **0 行修改**。

## 2. 可机判 Pass/Fail 完成标准

1. **目录与残留扫描**：`src/modules/glossary` 与 `tests/glossary` 不存在；`src/` 与 `tests/` 中 `modules/glossary|contracts/glossary|contracts/entryReview|VITE_GLOSSARY_PROVIDER|glossary\.cluster_qc|glossary\.search_recommend|script-glossary-check|glossary:switchScope|glossary:delete|entries:review|SimilarQueryModal|ReviewEntriesModal|去术语库消警|基于术语库` 命中数为 0。
2. **红线零修改**：`git diff -- src/modules/dashboard tests/dashboard src/modules/entries/components/WebAiBatchTab.tsx src/modules/entries/domain/webAiBatch.ts src/modules/entries/domain/webAiDemoFixtures.ts package.json pnpm-lock.yaml` 输出为空。
3. **工程门禁**：`pnpm typecheck`、`pnpm lint`、`pnpm exec vitest run --maxWorkers=4`、`pnpm build` 全部 exit 0，无新增 `any`。
4. **浏览器验收**：使用 `ego-browser` 实测侧边栏 4 项无「术语库管理」、`/glossary` 显示 404 且可返回首页、`/dashboard` DB 端含「审核状态」卡片、`/entries` 保留审核筛选/列设置且无「基于术语库」与「翻译后审核状态」、`/public-entries` 正常、`/config` 无术语库与 `entries:review` 项，控制台 0 error 且网络 0 个 `status >= 400` 请求。

## 3. 必须出示的实跑证据

- 残留扫描命令与输出（0 命中）
- 红线 `git diff` 输出（空）
- `pnpm typecheck` / `pnpm lint` / `pnpm exec vitest run --maxWorkers=4` / `pnpm build` 关键输出与退出码
- `ego-browser` 验收结果（页面状态、控制台与网络错误计数）
- `git diff --stat`、`git status --short`、`git diff --check`
- `gh pr view` 实时读回（PR URL、base/head、mergeable、closingIssuesReferences）

## 4. 不可打破的不变量与边界

- 公共 5 语种联合类型收敛至 `src/shared/contracts/languages.ts`（`EntryLanguageKey`）。
- 预翻译默认来源切换为 `"file"`，默认组合条件为 `file + product`。
- `configCenterMockStore` 版本升为 `7`，`VectorSceneSchema` 保留 `.strict()` 拒绝非法 `clusterOptions`。
- 停在 HITL-2 `awaiting_review`，不合并 PR，不关闭 Issue #28。
