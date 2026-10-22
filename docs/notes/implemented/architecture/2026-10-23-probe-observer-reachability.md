---
title: 探针观察者可达性门禁的具名登记与静态边界
doc_type: architecture
module: gates
topic: probe-observer-reachability
status: stable
created: 2026-10-23
updated: 2026-10-23
owner: self
source: human+ai
---

# 探针观察者可达性门禁

对应决策：[ADR-0393](../../../adr/ADR-0393.md)。

## Problem

全页面走查曾以 `session.webRequest` 观察 `dsh-app://` 响应。实机走查时回调没有触发，路由失败列表仍为空。探针没有先断言观察器有读数，因而给出假绿。第一版静态门禁只匹配一种连写的注册语法；跨行和可选链注册不被计入，门禁本身也给出假绿。

## Decision

- 在 `apps/sage-shell/test/support/*probe*.mjs` 中扫描。先剥离注释和字符串，再计数每个 `webRequest` token。识别不了的用法拒绝，并报告文件和行号。
- 用具名 `ACTIVE_OBSERVER_FILES` 登记必须存在的观察者。已登记文件须保有带正向读数断言的注册。未登记文件不得新增注册。`onXxx(null)` 是移除监听器，不算注册。
- 正向读数必须指向回调实际写入的集合或计数。现有 caller-binding 探针的 `gateEvents.push` → `eventsFor(gateEvents, caseId)` → `requireFact(gate.length === 1)` 是已识别合同。
- 把门禁与反向自测分别列入 Sage 检查名单。移除自测检查名会触发名单测试。空文件扫描面拒绝。
- 此门禁只证明源码含已识别的正向读数自断言。它不证明 Electron 运行时会调用回调；运行时仍须以真实观察计数验活。

## Alternatives considered

- **只统计注册数**：否决。移除旧观察者并新增另一观察者时，总数可保持不变。具名登记能同时指出丢失的旧文件和未登记的新文件。
- **只匹配已知注册语法**：否决。未知写法会使注册数读成 0，正是第一版假绿的根因。未知 `webRequest` token 必须先拒绝。
- **对所有 `webRequest` 字样一律拒绝**：否决。注释和字符串是说明，不是调用；移除监听器也不建立观察。误红会鼓励绕过门禁。
- **把静态检查当成运行时验收**：否决。Electron 自定义 scheme 是否被观察到只能在真实运行时判定。

## Consequences

Sage 默认门禁增加一个主检查和一个独立自测。`gate-scope` 固定两项名称，故障总账 P-02 只指向实际存在的机制。新观察器必须改具名登记与可读的正向断言；未知语法停止合入，不能静默放行。静态门禁通过仍不足以宣称运行时响应可见。
