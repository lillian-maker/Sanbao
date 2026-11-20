---
title: 首启、登录与安装启动面 W6——三步引导重排、凭证步复用与文案同源
doc_type: architecture
module: sage-shell
topic: first-run-login-dmg-copy-source
status: stable
created: 2026-11-20
updated: 2026-11-20
owner: self
source: human+ai
---

# 首启、登录与安装启动面 W6（ADR-0507）

- 日期：2026-11-20
- 状态：implemented
- 决策记录：[ADR-0507](../../../adr/ADR-0507.md)
- 关联：[优化迭代计划](../../../plans/2026-11-20-sage-desktop-uiux-deep-optimization.md) W6、[页面×状态总账](../../../specs/2026-11-20-sage-page-state-ledger.md)、[W2 壳层与首页](2026-11-20-shell-home-w2-command-recents.md)

## Problem

1. **引导步骤顺序与产品逻辑相反**：旧三步为 介绍 → 业务 picks → 主题。用户在没有 API Key、模型无法工作时先被要求做业务画像；凭证缺失要等回首页才由 CredentialGuideCard 提醒，首启路径断在最关键的一步。
2. **凭证入口两处实现风险**：引导若自建凭证表单，会与设置 › 模型的 `InstanceCredentialCard` 形成第二套凭证 UI（ADR-0334 的唯一写入口被稀释）。
3. **DMG 与应用内声明各写各的**：`打开 Sage 前请阅读.txt` 与关于页/登录页对内测版、自签名、Gatekeeper、数据本地化、诊断入口的表述是分散字面量；诊断入口在应用内就有「›」与「→」两种写法。
4. **登录页与降级**：登录页只在 signed-out 出现（已有），但引导不可用/凭证服务离线时缺少具名降级文案的统一约定。

## Decision

1. **三步重排**：`onboarding-page.tsx` 改为 欢迎（主题快选，写 device-preferences）→ 接通模型（内嵌 `InstanceCredentialCard`）→ 你的业务与第一个任务（markets/channels/categories + 常用起点）。「稍后再说」只 `goNext`，不写 `credentialPromptDismissed`——首页 CredentialGuideCard 仍是持久入口；「使用其他模型服务」走 `exitToModels`：完成引导 → `onFinished` → `onConfigureModels`（page.tsx 深链 `navigate('账号与设置','models')`）。「跳过」仅第 3 步，`finish(true)` 仍写 completed。
2. **文案同源**：新增 `apps/sage-shell/config/first-run-copy.json`（schemaVersion 1）为规范源，七个 claims + `dmgGuide` 模板；`packaging-sage/scripts/render-dmg-guide.mjs` 把模板渲染为 `dmg-window/打开 Sage 前请阅读.txt`（已重生成，内容除分隔符外不变）。应用侧新增 `product-claims.ts`（`PRODUCT_CLAIMS`），`desktop-first-run-copy.spec.ts` 逐键断言等于 `claims.*`，并断言 settings-view/login-page/reason-copy/workspace-and-matter-pages 消费常量且旧字面量不存活。
3. **分隔符统一**：`diagnosticsEntry` 取应用内既有「设置 › 帮助与诊断」，`reason-copy.ts` 与 `workspace-and-matter-pages.tsx` 的同尾句改为 `` `…「${PRODUCT_CLAIMS.diagnosticsEntry}」${PRODUCT_CLAIMS.diagnosticsAction}。` `` 模板拼接，渲染结果逐字不变。
4. **登录/降级**：登录页仅 `signed-out && !trialEntry` 渲染（不变）；试用提示改用 `PRODUCT_CLAIMS.dataLocality`；关于页构建/签名/内测提示改用 `internalChannel`/`signingDisclosure`/`gatekeeperWarning`。引导读不可用时状态行具名「引导状态不可读…仍然可以继续」，凭证卡三态文案沿用 `credentialReadLabel`。
5. **契约零破坏**：`ONBOARDING_KEYS` 与 contracts 不动；`step` 语义重排后旧持久化值仍落在 1–3 内，markets/channels/categories 随水合带回；Page 联合、导航序、FirstRunFrame DOM 不变。

## Alternatives considered

- **引导内自建简化凭证表单**：拒绝——凭证写入口必须唯一（`/.sage/credentials` describe/set），复用 `InstanceCredentialCard` 零新契约。
- **DMG txt 继续手写、靠 review 对齐**：拒绝——同一事实多个家必然漂移；改为 JSON 规范源 + 渲染器 + committed==render 断言，过期即红。
- **跳过凭证步时写 credentialPromptDismissed**：拒绝——该 flag 是首页引导卡的持久入口开关，首启跳过不等于永久关闭提醒。
- **诊断 claim 保留「→」**：拒绝——应用内既有写法是「›」，取应用约定为准，DMG 说明随源更新。

## Consequences

- 新增：`product-claims.ts`（18 行）、`apps/sage-shell/config/first-run-copy.json`、`packaging-sage/scripts/render-dmg-guide.mjs`、`desktop-first-run-copy.spec.ts`（2 用例）；`dmg-window-layout-test.mjs` 增补 guide 新鲜度与 claim 断言。
- 修改：`onboarding-page.tsx`（三步重排 + 凭证步）、`page.tsx`（OnboardingPage 接线 credential/onConfigureModels）、`login-page.tsx`、`settings-view.tsx` AboutPane、`reason-copy.ts`、`workspace-and-matter-pages.tsx`、`desktop-login-onboarding.spec.tsx`（S002 全量重写 + 门禁走查）、`desktop-live-check.mjs`（引导走查改为 下一步→下一步→跳过）、`打开 Sage 前请阅读.txt`（重渲染）。
- 验证：`desktop-login-onboarding.spec.tsx` 13 用例、`desktop-first-run-copy.spec.ts` 2 用例、`dmg-window-layout-test.mjs` PASS、`pnpm run typecheck` 通过。
- 遗留：「待新机构建验收」——全新数据根首启录屏与 DMG 窗口截图属打包验收面，本环境不可产出真实 DMG；引导走查由 jsdom spec 与 `desktop-live-check.mjs`（accept-dmg 路径）覆盖。
- 后续：W3 事项闭环页面。
