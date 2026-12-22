# 词条 Git 差异状态与单元格三态高亮改造计划

## 1. 目标

将词条与 Git 远端基线的差异统一建模为**语种级「xx差异状态」**属性，替代零散的「是否修改」复选框与词条列红色「冲突」标签：

1. **语种级 5 列属性（默认隐藏）**：新增 `英文差异状态`、`俄文差异状态`、`西文差异状态`、`法文差异状态`、`中文差异状态`（列 key `diff:${EntryLanguageCode}`），在列设置中默认全部不显示，与现有 `review:${EntryLanguageCode}`（xx审核状态）对称。
2. **4 个原子态 + 完整状态机流转**：绑定 Git 的产品，每个语种处于 4 个互斥原子态之一：
   - `已同步 (synced)`：本地与远端基线一致，无未提交修改、无已提交未推送、无冲突。
   - `已提交 (committed)`：本地已有提交但尚未推送/同步到远端。
   - `修改待提交 (modified)`：本地有内容修改但尚未提交。
   - `有冲突 (conflict)`：该语种存在未解决的 Git 冲突。
3. **查询条件增加「差异状态」**：选项覆盖 `已同步 | 已提交 | 修改待提交 | 有冲突 | 全部 | 未同步的所有状态`，支持多选，并与「翻译语种」条件联动（未选语种时默认作用于全部语种）。
4. **移除「是否修改」复选框**及其筛选入口（`onlyModified` 从 UI、过滤条件定义与查询过滤中下线）。
5. **冲突 tag 改为红色高亮**：词条列「冲突」tag 改为与修改单元格一致的背景色样式（`bg-*-100/80 font-medium`）但使用红色系，表示冲突。
6. **未绑定 Git 产品**：不新增第五态，其全部语种差异状态统一视为 `已同步 (synced)`。

## 2. 领域模型

### 2.1 类型

```ts
export type EntryDiffStatus = "synced" | "committed" | "modified" | "conflict";
export type EntryDiffStatusFilterValue =
  | EntryDiffStatus
  | "all"
  | "unsynced";
```

`EntryRecord` 增加：

```ts
/** 每语种 Git 差异状态（4 个互斥原子态，唯一事实源）。 */
diffStatusByLanguage?: Record<EntryLanguageCode, EntryDiffStatus>;
```

`EntryQueryFilter` 增加：

```ts
diffStatus?: EntryDiffStatusFilterValue | "";
diffStatuses?: readonly EntryDiffStatusFilterValue[];
```

移除 `onlyModified?: boolean`。

### 2.2 状态判定优先级

由纯函数 `computeDiffStatusByLanguage` 统一计算：

1. 产品未绑定 Git → 所有语种 `synced`。
2. 该语种存在未解决冲突 → `conflict`。
3. 该语种在本地待提交修改集合中 → `modified`。
4. 该语种在本地已提交未推送集合中 → `committed`。
5. 否则 → `synced`。

优先级：`conflict > modified > committed > synced`。

### 2.3 状态机流转

| 触发动作 | 流转结果 |
| --- | --- |
| 初始 / 拉取远端且无本地改动 | `synced` |
| 行内编辑、批量编辑、导入、预翻译写入某语种内容 | 该语种 → `modified`（若仍存在冲突则保持 `conflict`） |
| 提交（commit） | 该产品所有 `modified` 语种 → `committed`；冲突语种仍为 `conflict` |
| 推送（push） | 已提交集合清空 → `committed` → `synced` |
| 同步（sync）成功 | 先提交本地修改，再推送并同步远端 → 清空已提交集合 → `synced` |
| 同步触发远端冲突 | 冲突条目对应语种 → `conflict`（优先级最高） |
| 解决冲突（单条 / 整文件 / 批量，选 Git 或 DB） | 新解决语种 → `committed`（待推送）；若仍有未提交修改则 `modified` |
| 未绑定 Git | 恒为 `synced` |

## 3. 表格与交互

### 3.1 列定义

`TABLE_COLUMN_DEFS` 在现有 `review:${lang}` 后增加 `diff:${lang}`：

- `diff:english` → 英文差异状态
- `diff:russian` → 俄文差异状态
- `diff:spanish` → 西文差异状态
- `diff:french` → 法文差异状态
- `diff:chinese` → 中文差异状态

全部 `defaultVisible: false`，可通过「列设置」开启；`ALL_COLUMN_KEYS` 同步白名单，避免持久化偏好丢弃新列。

### 3.2 单元格展示

- 普通行与聚合行表头/单元格均支持 `diff:*` 列。
- 单元格以 badge 展示状态文案，并携带 `data-diff-status` 便于测试：
  - 已同步：中性灰样式
  - 已提交：蓝色系
  - 修改待提交：与修改单元格一致的琥珀色系（`bg-amber-100/80 font-medium text-amber-950`）
  - 有冲突：红色系（`bg-red-100/80 font-medium text-red-950`）
- 词条列冲突 tag：保留「冲突」文案，样式改为 `rounded bg-red-100/80 px-1.5 py-0.5 text-[10px] font-medium text-red-950`，与修改高亮同为纯背景色强调、无边框。

### 3.3 差异状态查询条件

`FILTER_CONDITION_DEFS` 移除 `onlyModified`（是否修改），新增：

```ts
{ key: "diffStatus", label: "差异状态", defaultVisible: true }
```

查询区使用 `TagMultiSelect`（可输入多选）渲染，选项：

- `已同步 (synced)`
- `已提交 (committed)`
- `修改待提交 (modified)`
- `有冲突 (conflict)`
- `全部 (all)`
- `未同步的所有状态 (unsynced)`

过滤语义：

- 未选择任何值 → 不限制。
- 包含 `all` → 不限制（等价「全部」）。
- `unsynced` 展开为 `committed | modified | conflict`。
- 其余选中态按并集匹配；`翻译语种` 已选时仅在所选语种上匹配，未选时在全部 5 个语种上任一语种命中即可。
- 勾选/选择后通过查询/重置生效，与现有查询区交互一致。

## 4. Mock 数据与状态存储

- `GitWorkspaceState` 增加 `committedLangsByProduct: Record<string, Record<string, EntryLanguageCode[]>>`。
- 初始种子提供可见的四态演示数据：
  - `prod-develop`：6 条冲突、4 条修改待提交、1 条已提交（entry-0003 english），其余已同步。
  - `prod-mon-cn-1120`：3 条修改待提交、1 条已提交（entry-0001 english），其余已同步。
  - `prod-gateway` / `prod-toolbox`：预置已提交语种，配合既有 aheadCount。
  - `prod-mon-620`：全部已同步。
  - `prod-cloud` 等未绑定产品：视为已同步。
- `getProductGitSnapshot` 返回 `modifiedLangsByEntry`、`committedLangsByEntry`、`conflictLangsByEntry`，由适配器计算 `diffStatusByLanguage`。
- 冲突解决时仅将「本次由 unresolved 变为 resolved」的条目语种记入已提交集合，避免重复计入。

## 5. 验收标准

- **AC-D1**：默认不显示 5 个差异状态列；列设置中可开启，表头显示对应「xx差异状态」。
- **AC-D2**：表格正确渲染 4 个原子态文案与样式；词条列冲突 tag 为红色背景高亮样式（`bg-red-100/80` + 红色文字系）。
- **AC-D3**：查询区存在「差异状态」条件且选项覆盖 6 项；验证 `全部` 不过滤、`未同步的所有状态` 命中 committed/modified/conflict、单态筛选与语种联动正确。
- **AC-D4**：界面不再存在「是否修改」复选框或条件设置项。
- **AC-D5**：状态机单测/集成测试覆盖：编辑 → 修改待提交；提交 → 已提交；推送/同步成功 → 已同步；同步冲突 → 有冲突；解决冲突 → 已提交；未绑定 Git → 已同步。
- **AC-D6**：`pnpm lint`、`pnpm typecheck`、定向测试、`pnpm vitest run --maxWorkers=4`、`pnpm build` 全部通过，零 `any`、零外部 API。
