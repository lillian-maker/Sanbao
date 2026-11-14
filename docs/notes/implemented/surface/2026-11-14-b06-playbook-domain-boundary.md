---
title: B06 Playbook 域核销——模型/路由/存储/自动化引用已交付，执行引擎与 lanes 记能力缺口
doc_type: other
module: sage-shell
topic: playbook-domain
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

## Problem

TODO-B06 票面要求「建立 playbook {id, lanes[], steps[]} 领域模型、路由与存储，打通『验收通过后存为 Playbook → 自动化编辑选中并运行』」。核查发现 ADR-0441 / B6 已交付票面范围（计划文档 B6-1~B6-4 全标完成，含真机证据），但 `orchestration-page.tsx` 的用户可见文案仍停留在「没有 Playbook 存储」的旧世界，且票面里的 `lanes[]` 与「运行」语义需要裁决。

## Decision

**票面范围核销**：`PlaybookRecord{name, steps[{ordinal,instruction,expertRef}], savedFrom, createdAt}` + `playbooks/playbooks.json`/`runs.json` 密封存储 + `POST /.sage/playbook`（save/run/list）+ 编排页存为表单 + 自动化定义 `playbookRef` 绑定与运行入口全部在位（ADR-0441，Note `2026-11-06-playbook-object.md`）。

**本批修正在位谎言**：`orchestration-page.tsx` 顶栏注释与「还需要什么」清单仍声称无 Playbook 类型/存储——已改为如实描述现状（存储可用；缺泳道画布、步骤执行引擎、运行结果记录），测试断言同步更新为钉住新诚实文案。

**`lanes[]` 与执行语义记能力缺口，不实现**：

- `lanes[]` 并行泳道与 B04 `parallelBranches[]` 同根——无多专家并行执行运行时（automation-scheduler 规则 6：due 触发只写 `skipped`/`executor-not-wired`，从不调用模型）。步骤模型是 `ordinal` 顺序列表，`expertRef` 仅是作者钉的 lane 标记。
- 「运行 Playbook」当前产出 `PlaybookRunRecord`（runRef/playbookRef/stepCount/startedAt）——契约明示 "The run is a record, not a promise"，不逐步执行。Figma 帧 59 的「运行」语义若要求步骤级执行记录，需先有执行引擎立项。
- 「验收通过后存为 Playbook」（帧 22 的 delivery 入口）：`savedFrom:'delivery'` 在路由与存储已支持，但交付侧无步骤投影源可预填——delivery 不携带 playbook steps 事实，诚实入口只能是手工编写步骤，编排页表单已覆盖该写路径。delivery 专属入口待步骤投影源立项。

## Alternatives considered

- **给 playbook run 接执行引擎**：需要把步骤派发为真实会话/attempt 并回写结果，属新运行时能力，爆炸半径大——立项项，不在本批。
- **delivery 验收卡加「存为 Playbook」按钮**：无步骤预填投影，按钮只能打开手工表单，与编排页重复且 `savedFrom` 语义虚标——否决，待投影源。
- **把 lanes[] 加进模型但不执行**：空字段=未接线能力，违反克制原则——否决。

## Consequences

- TODO-B06 核销：票面范围（模型/路由/存储/存为/自动化引用运行）已由 ADR-0441 交付并经真机验证；本批消除页面文案与领域事实的漂移。
- 能力缺口清单新增：playbook 步骤执行引擎、运行结果记录、lanes[] 并行模型、delivery→playbook 步骤投影——与 parallelBranches、kickoff 规划投影、follow-up suggestions 同属「需先有生成侧/运行时能力」一类。
- 编排页现在如实区分「能存能引用」与「不能执行不能画泳道」。
