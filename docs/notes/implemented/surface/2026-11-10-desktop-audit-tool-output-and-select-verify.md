---
title: 桌面审计：工具原始文本折叠为「原始输出」；工作区关联 select 与搜索落点复核
doc_type: architecture
module: sage-shell
topic: desktop-audit-tool-output
status: stable
created: 2026-11-10
updated: 2026-11-10
owner: self
source: human+ai
---

# 桌面审计：工具原始文本折叠；select 与搜索落点复核

- 对应 ADR：[ADR-0455](../../../adr/ADR-0455.md)；前序 [ADR-0450](../../../adr/ADR-0450.md)–[ADR-0454](../../../adr/ADR-0454.md)。
- 用户 2026-11-10「同意下一步建议，开始执行」。

## Problem

1. F-019（P2）：真实回合中 shell 工具的原始 stdout（`ls` 列表）作为 `kind:'text'` 字段整段直出会话正文，会话阅读流被诊断细节淹没。
2. F-004 残留：工作区页「关联事项 / 关联工作区」两个原生 select 的选中项在早前读数中报「无名（menuitem None）」，需复核是产品缺陷还是 Chromium 原生弹层的平台限制。
3. 搜索页「打开事项」落点：F-018 修复后 `onOpenMatter` 已统一走 `openMatterFromRoster`（选择上下文 + 进入会话），需真机确认。

## Decision

1. `ToolResultFieldView` 的 `kind:'text'` 字段：超过 3 行或 200 字符时渲染为原生 `<details>`（summary「原始输出 · N 行」），短文本保持 `<pre>` 内联。证据不删除，一键可展开；键盘与读屏由原生 details 承担。
2. F-004 残留与搜索落点本批只复核不改码：select 选中值在 a11y 树中已暴露可读名（选中项文本）；若原生弹层菜单项仍报 None，记为 Chromium 平台限制，不为它替换原生 select。
3. 搜索「打开事项」复用 `openMatterFromRoster`，与名册页同一条选择 + 进入会话路径；搜索页不再保留自己的 `navigate('工作区')` 分支。
4. 真机复核推翻初稿「保留 `<code>{matterRef}</code>`」：命中行可见文本直出 `matter:…` 原始 ref，属 F-008 族违规。删除该元素；标识由 `data-matter-ref`（诊断/测试）与 aria-label（标题 + 命中字段中文名）承载，同名事项仍可由标题区分。
5. F-021（新发现，P2）：无活动事项时 `search.query` 投影读准入失败，路由回类型化失败 `{state:'unavailable'|'denied'|'stale', code, …}`；`classifySearchOutcome` 原只认 `read`/`refused`，把它压成 `search-result-unrecognised` 直出给用户。修法：分类器接受三种类型化失败态并透传真实 code。是否允许无事项时搜索（matter 命中来自本地草案，理论上不需要 matter scope）属准入架构问题，另行立项，不在本批改。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 在内核层不给 shell 工具发 text 字段 | 否 | 内核字段分类是 Ticket 033 契约；UI 折叠是呈现层职责，改内核 blast radius 大 |
| 所有 text 字段一律折叠 | 否 | 「OK」类单行结果展开成本高于收益；阈值只折叠真正成墙的输出 |
| 自绘下拉替换原生 select | 否（本批关闭） | 真机读数：选中值与弹层 menuitem 均为可读中文名，剩余 None 读数为 Chromium 原生弹层的平台限制，按 ADR 既定口径记录不改码 |
| 搜索命中保留 matterRef 判别 | 否（真机推翻） | `matter:` 原始 ref 直出可见文本违反无原始标识规则；`data-matter-ref` 已足够判别与测试 |

## Consequences

- 单测：`desktop-session-view.spec.tsx` 折叠/内联两态；`desktop-page.spec.tsx` 新增「搜索命中 → context/select → 新任务页 + 已打开事项 + 无原始 ref」用例；`desktop-search.spec.tsx` 新增类型化失败透传用例与 aria-label/data-matter-ref 断言。`test/product-app` 525 passed。
- `pnpm run gate`（quick）：59/59。

## 复验读数

- 打包链：`produce-inputs --replace → assemble --replace → sign-local --execute → dmg --execute --replace`；DMG `Sage-0.1.1-internal-arm64.dmg` sha256 `7d549e431fce7742…`，覆盖安装 `/Applications/Sage.app`（0.1.1）。签名两次 SecurityAgent 授权均由用户当场批准；一次 180 s 超时残留的用户信任项（指纹 `B8CCC78A…`）已按 export→删→import 流程清除后重签通过。
- F-019（dmg `0ae68218`，同码未变）：`has_raw_disclosure=true`、`has_ls_dump_inline=false`、`tool_section=true`（`shots/p6-F019-session.png`）。
- F-004 残留（dmg `0ae68218`/`7d549e43`）：工作区页「关联事项/关联工作区」选中值为可读中文（「选择事项」「未关联工作区」或事项标题），原生弹层 `--surface menu` 读数 menuitem 全为可读名；剩余个别 None 属 Chromium 原生弹层平台限制，按决策 2 记录不改码。
- 搜索落点（dmg `7d549e43`）：全部任务打开事项 → 搜索「差评」→ 命中行可读名「标题，命中字段：目标」无 `matter:` → 点击 → 落「任务脉络」会话 + 通知「已打开事项」，全页无 `matter:`（`shots/p7-search-landed.png`）。
- F-021（dmg `7d549e43`）：全新启动无活动事项 → 搜索 → 「搜索不可用（projection-read-unavailable）」，`search-result-unrecognised` 消失（`shots/p8-search-nomatter.png`）。
- 单测：`test/product-app` 43 文件 525 passed；`pnpm run gate`（quick）59/59（门禁自带两条 full/strict 豁免照旧）。
- `audit-check`：PASS；issues 21（P1 4 全部已修复复验；P2 15；P3 2；待确认 3）。
