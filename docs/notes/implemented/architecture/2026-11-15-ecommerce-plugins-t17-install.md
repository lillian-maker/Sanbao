---
title: T8 电商插件经世代管线实装——nexscope + BrowserSkill 装通与真实选品试跑上限
doc_type: architecture
module: sage-shell
topic: ecommerce-plugins-t17-install
status: stable
created: 2026-11-15
updated: 2026-11-15
owner: self
source: human+ai
---

# T8 电商插件经世代管线实装

对应决策登记：[ADR-0488](../../../adr/ADR-0488.md)。
前置裁决：[ADR-0486](../../../adr/ADR-0486.md)（世代级安装管线）、
[ADR-0479](../../../adr/ADR-0479.md)（封印冲突定论）、
[ADR-0477](../../../adr/ADR-0477.md)（插件市场 registry）。

## Problem

任务队列 T8（§16/§17 决策：nexscope 付费账号 + BrowserSkill bsk CLI 已获用户同意）
要求经 T17 世代管线真实安装两个电商插件并跑一次真实选品调研。此前管线只有
`dsh-read-url` 一例端到端证据；两个目标插件都带外部运行依赖——
`@nexscope/dsh-nexscope` 需付费账号 OAuth 交互授权（无静态 key 通路），
`@wxg-prc-cpg/browser-skill-dsh-plugin` 需本机 bsk CLI + 浏览器扩展。
需要回答三个问题：管线对真实第三方包是否端到端成立；装通后工具是否模型可见；
业务任务能跑到哪一步，凭据缺口是否具名。

## Decision

1. **安装请求与卡片同构**：`POST /.sage/extensions/install` 携带
   `{name: <包名>, spec: <installSpec 原文>, mountId: <条目 id>, peerRange: <卡片声明值>}`
   ——即市场卡片 `installWriter` 的实发载荷。两次事务串行执行
   （第二请求撞上 running 会得到 `plugin-install-busy`，故顺序提交）。
2. **registry 只翻仓内可证事实，不记设备态**：`peerRange` 按**已解析 manifest**
   更正——nexscope `>=0.2.0-rc.2` → `>=0.2.0-rc.2 <0.3.0`（engines.dsh 原值，
   卡片漏上界）；browser-skill `^0.1.5-rc.3 || >=0.2.0-rc.1` →
   `^0.1.5-rc.3 || ^0.2.0-rc.1`（无 engines.dsh，全部 dsh-* peer 原值，卡片误写
   `>=`）。`peerNote` 记录安装激活实证。设备安装态不写 registry——
   真相在设备本地 `plugin-installs.json` 账本，往共享目录写 installed 标志
   是状态放错家。
3. **lazyTools 激活语义如实记录**：browser-skill `lazyTools` 默认 true，
   六个 `bsk_*` 工具不随加载注册，`browser-skill` skill 被模型调用后才武装——
   初始 schema 缺席是插件设计而非装挂失败，registry 与记录都如实标注。
4. **业务试跑到具名拒绝为止**：真实选品 prompt 进真实 session 管线；
   模型路由 `deepseek-official` 无 `DEEPSEEK_API_KEY` → `MISSING_CREDENTIAL`；
   即便模型通，nexscope 侧无 `nexscope/oauth` grant（需 `nexscope_sign_in`
   OAuth 交互授权）、bsk 侧 `spawn bsk ENOENT`（CLI 不在 PATH）——
   三级缺口全部具名，不伪造调用成功。

## Alternatives considered

- **seed 预装两插件**：否决——那正是 T17 要取代的构建期路径，且把第三方包
  钉进 seed 会让所有用户世代背上未授权的付费/本机依赖。
- **cordis.local.patch.yml 只写挂载行当安装**：否决——ADR-0479 已裁定
  声明层写入不下载包、不改 lockfile，loader 会报找不到包，是伪造成功。
- **registry 增加 `installed` 字段**：否决——registry 是随仓派发的策划事实
  （对全部用户/全部 root 同一份），安装态是 per-root 设备事实；
  卡片安装态已由 install GET 的 ledger 活读驱动，不需要重复真相。
- **编假凭据跑「成功」**：否决——红线；缺什么就具名报什么。

## Consequences

实证清单（隔离 root `/private/tmp/sage-t8-poc`，dev lineage，trial 模式）：

- `POST /.sage/extensions/install` ×2 均 `accepted → phase:installed`：
  nexscope → 世代 `027fd97c`，browser-skill → 世代 `c31aa7cb`（全账本重放，
  两插件同代）。`plugin-installs.json` 两行、`cordis.local.patch.yml`
  两条挂载行、`profile-current.json` 指针落 `c31aa7cb`；两次 `pairDrift:true`
  （ADR-0326 重发是既定修复路径，非阻塞）。
- 新世代内 `extensions/plugin-inventory` 203 行：`include:nexscope` 与
  `include:browser-skill` 均 `enabled:true, fiberPhase:active`，
  无 preflight 兼容拒绝。auto-install-peers 把缺失 dsh-* peer 全部去重到
  0.2.1-rc.5（无 0.2.2 混装），可选 peer（react 等）按声明跳过。
- 模型可见性：`session/prompt` 真实请求的 `request/header` 共 40 个工具，
  8 个 `nexscope_*` 全部在列；310 条 skill 目录含 `nexscope` 与
  `browser-skill` 两卡；`bsk_*` 六工具按 lazyTools 设计未在初始 schema。
- 业务试跑上限（具名）：turn/end `MISSING_CREDENTIAL`——
  `llm-deepseek: no API key for provider route "deepseek-official"`；
  `credentials/describe DEEPSEEK_API_KEY` → `configured:false`；
  `.credentials.yaml` 无 `nexscope/oauth` grant；
  host stderr `[browser-skill] bsk probe failed (spawn bsk ENOENT)`，
  `which bsk` 缺席。真实选品需三者之一先补：DEEPSEEK_API_KEY、
  Nexscope 账号完成 OAuth、安装 bsk CLI+浏览器扩展。
- registry 翻牌已入库并重新生成投影；相关 spec 55/55、`pnpm run gate` 61/61 绿。

遗留：真实 OAuth/账号齐备后复跑选品闭环；bsk CLI+扩展安装后复跑
browser_* 链路（skill 调用 → bsk_* 武装 → bsk_session start）；
pairDrift 的 ADR-0326 重发编排仍是 T17 既有遗留；卸载事务未实现；
`credentials/describe` 桥只受理 app 声明的 env 形凭据名
（`nexscope/oauth` 被拒是桥策略，插件自查凭据不经过桥）。
