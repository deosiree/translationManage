# 进度记录 — 术语库 v0.5（相似检查 / 空挂清理 / 候选挖掘 / 词条管理相似查询）

- 分支：`deosiree/feat-similarity-and-orphan`
- 关联 Issue：`#5`（本轮）、`#22`（跨模块子 Issue，挂 `#14`）
- 写集：`src/modules/glossary/**`、`src/modules/entries/{components,domain,pages}/**` 指定文件、`tests/**`、`docs/spec/**`

## 已完成

- 顶栏 `GlossarySubNav` 恢复 2×2；移除 `similarity` / `orphan-cleanup` 浮动入口。
- 完整词条 / 原子词元 术语质检对称 3 子 Tab：`异译冲突 | 相似检查 | 空挂清理`；仅异译冲突选产品。
- 术语沉淀：`术语查询`（查询 / 相似查询双按钮）；原子词元沉淀 = `术语查询 | 候选挖掘`；候选挖掘需选产品 + 异译拦截；移除「手动新增词元」。
- 全库聚类 `buildTermClusters`（带宽 Levenshtein + 词频上界剪枝 + 缓存，Mock 池上限 180）；相似检查展示 size≥2 簇；空挂清理无产品选择器，按部门引用 0 + 占簇比例二档判定。
- 词条管理：`EntryToolbar` 新增「相似查询」按钮 + 「预翻译 - 基于 AI（RAG）」；`SimilarQueryModal`（勾选二次确认、结果仅弹窗）；`PreTranslateModal` 第 4 Tab。
- 文档：`docs/spec/similarity-capabilities.md`（四段式）。
- 测试：`tests/glossary/similarityOrphan.test.ts`（9）、`similarityOrphanViews.test.tsx`（3）、`tests/entries/similarQuery.test.tsx`（3）。

## 验证结果

- `pnpm typecheck` ✅
- `pnpm test` ✅ 21 文件全通过
- `pnpm build` ✅
- 改动文件 biome 0 告警；仓库既有未触碰文件保留原有格式告警。
