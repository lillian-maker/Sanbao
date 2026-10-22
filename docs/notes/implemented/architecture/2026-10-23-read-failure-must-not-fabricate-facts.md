---
title: 读取失败不得伪造事实——三态读取、fail-closed 写入与具名原因到达用户面
doc_type: architecture
module: sage-shell
topic: read-failure-must-not-fabricate-facts
status: stable
created: 2026-10-23
updated: 2026-10-23
owner: self
source: ai
---

# 读取失败不得伪造事实

对应决策：[ADR-0392](../../../adr/ADR-0392.md)。

## Problem

ADR-0390 修了两个「真实原因被压平成通用码」的实例。当时只当成两个孤例。修完后做了一次
系统性扫描（4 个区域并行、41 个候选、14 个对抗性复核、9 个确认），结论是这**不是孤例，
是仓库级的模式**：把「读不出来」当成「没有内容」，再在空内容上做读-改-写。

其中四条会**销毁用户数据**，而且销毁动作由用户的正常操作触发：

1. `src/main/session-channel.ts` 的绑定表。读失败返回 `{}`，`ensureSession` 在这个空表上
   插入一条新绑定，然后整表原子覆盖。所有事项的会话绑定被抹掉。
2. `src/main/pending-inputs.ts` 的待继续队列。读失败伪造空记录，任何变更操作原子覆盖。
   用户点「停止」这个动作本身就完成销毁。
3. `src/main/preferences.ts`。读失败返回 `DEFAULTS`，下一次单字段保存整份回写，
   其余七项被默认值永久覆盖。
4. `src/product/app/desktop/settings-view.tsx` 的常用词。读失败 `null`，在其上拼新列表后
   全量替换；添加一个词，其余全部消失。

另有五条「原因到不了用户面」，用户因此做出错误的下一步动作：重试一个永远不会成功的操作，
或对可能已经发生的副作用重复提交。

共同根因只有一句：**把「未知」折叠成「空」**。空是可继续的状态，未知不是。

## Decision

六条，详见 ADR-0392。这里只记实施时最容易被下一个人改回去的四处。

### 三态必须是类型，不是约定

```ts
readState: 'absent' | 'read' | 'unreadable'
```

`absent` 是唯一的「空」。`unreadable` 必须让写路径 fail closed：拒绝写、不落盘、保留原文件。

写失败本身要作为独立结果报出。安静地返回成功会把这个修复变成新的静默失败。

### 「未确认」是独立状态，必须由类型承载

`session/create` 成功但本地没记下 → `unknown`，不是 `refused`。

用 `throw` 表达 unknown 会让「这里必须记 unknown」藏在一个异常类型里，下一个人改成
`return refused` 就静默退回双发缺陷。这条只有类型能守住。

**新增状态要沿所有消费路径检查。** 本轮实测漏了一处：`side-chats.ts` 的 `returnToMain`
把「除 accepted/deferred 外一律 refused」写死，于是新状态在侧聊回填入口被标成确定失败。

### 具名原因从产生处一路转发

`checkStep` 早就保留了步骤自带的 code。`failure()` 把它丢了。转发是一行的事；
丢掉让用户重试一个静态不可能成功的操作。

### retryable 按原因判，不按状态判

静态组（同一组事实必得同答）→ `false`。等外部条件完成后会变的 → 保留 `true`。

一个真实的反例值得留着：`policy-provider-unavailable` **保持可重试是正确的**——pristine root
上 policy 在首次登录后才写入，它确实属于「等 provisioning 完成再试」。我最初把它判成
不可重试，被自己的用例纠正。这条纠正写进 ADR 是为了防止下一个人「顺手统一成 false」。

## Alternatives considered

**A. 只告警，不 fail closed。**
拒绝。告警在数据销毁面前没有意义：用户看不到它，而下一次写入已经把原文件覆盖了。
在 Electron 里尤其如此——进程日志不在用户视野内。

**B. 读失败时返回上一次成功读取的缓存值。**
拒绝。界面会显示过期事实，且掩盖了「磁盘上这份文件坏了」这件事——而它需要被修。

**C. 用 `try/catch` + 抛具名异常表达 unknown。**
拒绝。见 D4：会绕开类型检查。且 `session-prompt-dispatch` 只把 `throw` 映射成 unknown，
不改类型就得到「有时 unknown、有时 failed」的不一致行为。

**D. 把损坏文件 `rename` 到 `*.corrupt-*` 再继续。**
拒绝。移动让原路径消失，而原路径本身就是用户数据的一部分；另一进程可能正在读它。
采用：原字节不动 + 独立 0600 副本 + 按字节去重。

**E. 一次性修完所有绑定表读取者。**
本轮拒绝。七个读取者（approvals / clarifications / model-queue / anchors / terminal /
plan-mode / history）风险同级但改动面大，混在一批会让本轮的四条销毁路径失去可验证性。
登记为后续，见 ADR-0392「未覆盖」。

## Consequences

### 正面

- 四条数据销毁路径关闭。
- 侧聊回填、扩展面板、行动项写入三处 UI 显示真实原因，用户能判断该不该重试。
- 三态读取成为后续读取者的模板；不确定写哪个状态时，`unreadable` 是安全的一侧。

### 负面 / 代价

- 界面多了一个「不可读」状态需要在三处渲染。
- `SessionSendOutcome` / `SideChatReturnOutcome` / `PreferencesSnapshot` 三个公开类型的联合
  变宽，所有消费点都要重新审视。

### 本批未覆盖（登记为独立票，不是完成）

ADR-0392 列了 8 条。其中最需要优先的是第 1 条，因为它是 D1 实现自身的漏洞：

**非法 UTF-8 数据改写。** `readFileSync(path, 'utf8')` 把非法字节替换成 U+FFFD，JSON 仍能
解析，于是被判「可读」，下一笔写入永久改写原字节。实测：

```
原始字节: 7b2261223a22 ff 227d
解码后  : {"a":"�"}          JSON.parse 成功 → 判可读
覆盖后  : 7b2261223a22 efbfbd 22   0xff 消失
```

修法：按 Buffer 读 + 往返校验（decode 后 re-encode 必须等于原字节），归档与去重也用 Buffer。
这条由独立审查发现，说明**「我实现了三态」不等于「三态是对的」**。

其余：并发 `ensureSession` 双建；create 期间外部删除绑定表；post-create 写失败映射 unknown
而 prompt 确定未发、durable attempt 却保持 active；跨进程重复创建与 `unrecordedSessions`
永不清；`read(unavailable)` 仍报 `paused:false / pending:[]`；`postPlan` 与已修的
`postActionItem` 同类（fire-and-forget）未修。

### 本批提交

| commit | 内容 |
|---|---|
| `1bbf6c55` | attempt store 打开失败保留具名原因，不再一律 `io-unavailable` |
| `ddc873e7` | 绑定表读取失败不再冒充「没有会话」，写入 fail closed 且原子 |
| `b5b72a34` | 侧聊回填的「未确认」不再被压成确定失败 |
| `5b8398fc` | 侧聊回填的「未确认」在界面上不再显示成「没有完成」 |
| `b292447d` | 扩展面板与行动项写入把真实原因送到用户面 |
