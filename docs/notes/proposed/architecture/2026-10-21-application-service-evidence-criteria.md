---
title: applicationService 取证的五条判据与已判行归属
doc_type: architecture
module: sage-shell
topic: application-service-evidence-criteria
status: draft
created: 2026-10-21
updated: 2026-10-21
owner: self
source: ai
---

# applicationService 取证的五条判据与已判行归属

对应 ADR：[ADR-0383](../../../adr/ADR-0383.md)。本文是可执行清单；规范措辞以 ADR 为准。

## Problem

`applicationService` 有 122 条 `blocked`。2026-10-21 起四个会话分头判这些行，判据只活在
对话里。同一批行出现五种真实分歧：

1. 页面整体读了一次路由，是否等于本行被该路由供数。
2. 相邻状态的读路由能否证明本行。
3. 动作走 violation 路由是否影响本行展示证据。
4. 只测 legacy 渲染器的 spec 能否作证据。
5. 「读到 A 显示 A」是否算证明。

不落文档，下一批会重新推一遍，并且各自漂移。

## Decision

采用 [ADR-0383](../../../adr/ADR-0383.md) 的 D1 五条判据、D2 十条反例、D3 链式证据边界。

### 判据速查（逐行全部成立才可取证）

1. **compliant 路由**：`currentAuthority.status = compliant`；`violation` / `partial` 不行。
   豁免只覆盖「产生动作」，不覆盖「展示数据的来源」。
2. **真实消费点**：展示数据由该路由响应驱动，给 `file:line`；页面级门不算。
3. **测试真驱动**：跑真实消费路径并触发调用；整体注入 `readState` 不算。
4. **阴性对照**：证明「读到 B 时不是 A」。
5. **可达渲染器**：只认打包窗口可达的渲染面；legacy-only spec 不算。

### 什么不算证据（十条）

1. 路由注册了。2. 页面级门。3. 相邻状态的读路由。4. violation 写响应。5. legacy spec。
6. 注入式 `readState`。7. 只测成功态。8. fixture / 截图 / DOM 直投事件。
9. 「文案写未接线」。10. 「当前无 fetch」（N/A 问题，见 ADR-0382）。

### 已判行归属（22 行）

| 行 | 归属 | 依据 |
|---|---|---|
| `P02.search.empty` | 可取证 | `POST /.sage/search` compliant；`page.tsx:807` 消费；测试 `desktop-search.spec.tsx` 有阴性对照 |
| `O02.files.menu.open` | 可取证 | `POST /.sage/workspace/files/candidates` compliant；`page.tsx:1511` 消费；测试断言真实调用与 refused 态 |
| `P16.review.summary` | 可取证 | `GET /.sage/state`；`page.tsx:721/757` 消费；客户端驱动 + 渲染驱动 |
| `S10.context.usage` | 可取证（链式） | 三段各自有阴性；blocker 必须写「无端到端测试」 |
| `voice.tone.open` | UI 状态未落地 | 无控件；`speakVoice` 零消费 |
| `voice.speed.open` | UI 状态未落地 | 无控件；`speakSpeed` 零消费 |
| `voice.duration.open` | UI 状态未落地 | 无控件；`recordingMaxMinutes` 零消费 |
| `voice.input-device.open` | UI 状态未落地 | 无控件；`inputDevice` 零消费 |
| `voice.shortcut.edit` | UI 状态未落地 | 弹窗无 fetch；录制/保存 disabled |
| `shortcuts.send-menu.open` | UI 状态未落地 | 该行连修改按钮都没有（`settings-view.tsx:397`） |
| `shortcuts.edit.settings` | UI 状态未落地 | 弹窗壳无数据面 |
| `O02.sites.templates.open` | UI 状态未落地 | 菜单只回「尚未接通」（`page.tsx:1597`） |
| `O02.goal.mode.active` | 消费面不存在 | ui 已降；desktop 无 goalMode |
| `O02.plan.mode.active` | 消费面不存在 | ui 已降；desktop 无 planMode |
| `O01.context.menu.open` | 消费面不存在（相邻状态冒充） | 五项是常量；读路由属于 `O02.files.menu.open` |
| `shortcuts.default` | 缺读路由 | pane 无 fetch |
| `shortcuts.search.empty` | 缺读路由 | 本地过滤 |
| `shortcuts.search.voice` | 缺读路由 | 本地过滤 |
| `mode.default` | 缺读路由 | 静态结构 |
| `task-monitor.default` | 缺读路由 | 静态结构 |
| `P13.create.empty` | 页面级门 | 只有 `state.kind === 'read'` 门（`page.tsx:485`） |
| `P13.create.ready` | violation 路由 | 面板数据来自 `POST /.sage/workspace/adopt` 响应 |

## Alternatives considered

1. **只写本文，不写 ADR。** 否决：判据决定 148 行归属，需要可引用的强制编号。
2. **把本清单并进 ADR-0382。** 否决：0382 判「前件为假记 N/A」，本条判「前件为真怎么证」，方向相反。
3. **只写正面判据。** 否决：本批真正的产出是十条反例；只写正面，判据仍会漂移。
4. **用覆盖率代替判据。** 否决：覆盖率不区分可达渲染器与 legacy，也不区分页面级门与真实消费点。

## Consequences

1. 四个会话可对照同一张表判定；分歧从「理解不同」变成「事实不同」。
2. 本清单不放宽任何行：可取证 4 行仍需矩阵唯一写者逐行落证据。
3. 「什么不算证据」是下一批最容易违反的部分，尤其第 2、3、6 条。
4. 链式证据的 blocker 必须写明接缝未被端到端覆盖。
5. 判据变更走 ADR，不在对话里改。
