# Issue #29 公共词条库重构 Plan（`/public-entries` 词条管理简化版）

> 关联 Issue：https://github.com/deosiree/translationManage/issues/29（基线版本：`1218-同步管理拆解版`）
> 工作分支：`deosiree/refactor-b-excel`
> 授权状态：HITL-1 已批准（本地开发 + 更新 Issue #29 + 推送 + 创建 PR；**不包含合并 PR 或关闭 Issue**）

## 1. 明确目标

将公共词条库收敛为**去除了左侧产品树、Git 同步/冲突/历史比对与审核状态的「词条管理简化版」**，以最小爆炸半径落地独立模块 `/public-entries`：

1. **独立模块隔离**：新建 `src/modules/public-entries/` 与路由 `/public-entries`，侧边栏在「词条管理」后展示「公共词条库」，独立 Mock 存储 `tm_public_entries_v1`；旧 `src/modules/glossary/` 保持 0 改动留给 Issue #28。
2. **字段与词条管理对齐**：保留 `entry`（词条，必填）、`comment`（Comment，默认 `""`）、`translations`（`english`/`russian`/`spanish`/`french`/`chinese`）、`tag`、`entrySource`、`diFileName`、`maxByte`、`entryStatus`（`active`/`disabled`）、`updater`、`updatedAt`；唯一复合主键为 `entry.trim() + comment.trim()`。
3. **6 项收敛能力**：查（复用 `PatternSearchInput` / `TagMultiSelect` / `条件设置` / `列设置` / 分页）、增（独立「新增」弹窗）、改（行级编辑弹窗）、删（单条与批量删除二次确认）、导出（UTF-8 BOM `.csv`，带防公式注入中和）、导入（严格 UTF-8 BOM `.csv` 上传校验预览与非破坏性合并入库，内置标准模板下载）。
4. **明确非目标**：无左侧产品树、无 Git 同步/冲突/历史比对、无审核状态/`isModified`、无预翻译/聚合、无前端聚类分析与评审四步闭环、零新增 npm 依赖。

## 2. 公理设计（5×5 严格上三角解耦）

| DP \ FR | FR-02 BOM CSV引擎 | FR-01 模型与仓储 | FR-03 导入校验合并 | FR-04 B端工作台 | FR-05 路由与零破坏 |
| --- | :---: | :---: | :---: | :---: | :---: |
| **DP-02** `csvCodec.ts`（BOM/RFC 4180/防注入） | **X** | | X | X | |
| **DP-01** `identity.ts` + `MockPublicEntriesAdapter` | | **X** | X | X | |
| **DP-03** `importPlanner.ts`（校验与合并） | | | **X** | X | |
| **DP-04** `PublicEntriesPage` 简化工作台 UI | | | | **X** | |
| **DP-05** 路由 / 侧边栏 / 重定向接入点 | | | | | **X** |

- 解耦顺序：`(DP-02 ∥ DP-01) → DP-03 → DP-04 → DP-05`。
- 信息量：缺少线上成功率分布数据，标记为**无法量化**。

## 3. 可机判 Pass/Fail 完成标准

1. **纯函数与不变量**（`tests/public-entries/invariants.property.test.ts`）：INV-PE-01..06 全部断言通过。
2. **Mock 仓储**（`tests/public-entries/mockPublicEntriesAdapter.test.ts`）：CRUD、撞键拒绝、高级筛选、分页、导出 BOM CSV、导入预览/原子性/非破坏合并、`tm_public_entries_v1` 独立隔离与 `resetAllMockStores()` 全部通过。
3. **简化版工作台 UI**（`tests/public-entries/publicEntriesPage.test.tsx`）：默认列序与列设置、查询区无原生 `<select>`、新增/编辑/单删/批删/导出/模板下载/导入校验与入库刷新全通，且不包含 `拉取`/`推送`/`同步`/`冲突`/`历史版本比对`/`审批`/`审核状态`/`聚类分析`/`产品树` 等冗余交互。
4. **路由接入**（`tests/public-entries/publicEntriesRoute.test.tsx`）：侧边栏链接 `/public-entries`、未登录重定向 `/login?redirect=%2Fpublic-entries`、`resolveSafeRedirect("/public-entries")`、既有导航顺序与 `/glossary` 保持不变。
5. **工程门禁**：`pnpm typecheck`、`pnpm lint`、`pnpm exec vitest run --maxWorkers=4`、`pnpm build` 全部 exit code 0，零 `any`、零 `useImportType` 违规，既有 31 个测试文件零修改全绿。

## 4. 必须出示的实跑证据

1. `pnpm vitest run tests/public-entries`
2. `pnpm typecheck`
3. `pnpm lint`
4. `pnpm exec vitest run --maxWorkers=4`
5. `pnpm build`
6. `git diff --stat` 与 `git status --short`（证明红线目录 0 行修改）
7. `gh issue view 29` 与 `gh pr view` 实时读回证据

## 5. 不可打破的不变量与边界

### 8 条隐式不变量
- **INV-PE-01**：`publicEntryIdentityKey(entry, comment) === JSON.stringify([entry.trim(), comment.trim()])` 归一化幂等；同 `entry` 不同 `comment` 可共存；库内无重复复合主键，撞键必拒绝。
- **INV-PE-02**：导入基于原始字节 `Uint8Array` 严格校验首 3 字节 `0xEF 0xBB 0xBF` 且 `TextDecoder("utf-8", { fatal: true })` 解码通过；缺 BOM 或非法 UTF-8 必拒绝并提示「仅支持 UTF-8 BOM 编码的 CSV 文件」。
- **INV-PE-03**：含中英文、逗号、双引号、换行 `\n/\r\n` 的记录经导出 UTF-8 BOM CSV 字节流再送回导入解析器，全部字段 100% 还原且 0 报错。
- **INV-PE-04**：导出 CSV 对前导空白后以 `= + - @ \t \r` 开头的危险文本单元格自动加单引号 `'` 中和。
- **INV-PE-05**：`totalRows === items.length`、`validCount + invalidCount === totalRows`、`newCount + updateCount === validCount`；异常行必带非空 `errorMessage` 与 1-based 行号；非 `.csv`、空文件、缺 BOM、非法 UTF-8、未闭合引号、缺 `词条` 列头、仅表头均给清晰文件级错误。
- **INV-PE-06**：文件内重复复合主键后续行标为 `invalid`（附首行号）；命中已有复合主键仅用非空译文和非空元数据覆盖，空白单元格绝不清空原值；失败或 `validCount === 0` 时仓储零改动。
- **INV-PE-07**：独立 store `tm_public_entries_v1`（`version: 1`）不触碰 `tm_entries_v1` / `tm_glossary_*`，`resetAllMockStores()` 可完整恢复种子。
- **INV-PE-08**：既有文件仅允许改 `src/app/router.tsx`、`src/shared/layout/WorkspaceLayout.tsx`、`src/modules/auth/store.ts`；红线目录（`glossary`/`entries`/`config`/`dashboard`/`sync`/`workspace.ts`/`auth/domain/types.ts`/`package.json`/`pnpm-lock.yaml`/既有 `tests/**`）0 行修改。

### 关键 Pitfalls
- 绝不修改 `DEFAULT_WORKBENCH_MENUS`（锁定 `menus.length === 4`）。
- `NAV_ITEMS` 保持 `navLinks[0]=首页`、`navLinks[1]=词条管理`，「公共词条库」插入索引 2。
- 导入读取原始字节必须走 `file.arrayBuffer()`（兜底 `FileReader`），严禁 `file.text()`。
