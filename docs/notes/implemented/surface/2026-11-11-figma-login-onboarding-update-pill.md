---
title: 登录门面 + 首次引导门禁 + 侧栏检查更新——S001 登录页、S002 引导族、诚实更新项
doc_type: architecture
module: sage-shell
topic: figma-login-onboarding-update-pill
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# 登录门面 + 首次引导门禁 + 侧栏检查更新——S001 登录页、S002 引导族、诚实更新项

对应 [ADR-0463](../../../adr/ADR-0463.md)。

## Problem

锁定 Figma 版本补齐三个生命周期面：

- **S001 登录（663:2）**：应用只有 OIDC 外部授权流，没有应用内登录面；未登录用户直接进入壳层，账号菜单里藏着「登录」动作——与锁定帧「登录 Sage」整页门面不符。
- **S002 首次引导（664:2）**：三步向导（业务市场/渠道/品类 → 主题风格）需要持久化与门禁语义；引导状态此前没有任何存储载体。
- **侧栏「检查更新」**：Figma 账号菜单有更新入口；本机没有更新源，任何「检查中/有新版本」都是伪造。

已批准决策：应用内登录 UI；保留既有首启引导行为；凭证不落仓库；不伪造任何状态。

## Decision

1. **S001 门面**：`accountRead.kind === 'read' && auth === 'signed-out'` 且本会话未试用进入时，整页渲染 `LoginPage`（无侧栏，与锁定帧一致）。`loading`/`unavailable` 的 bootstrap 读保持壳层——账号读失败不得伪装成未登录把用户困在登录页。登录 CTA 复用既有 `actOnAccount('login')`：GET `/.sage/login` → OIDC 授权流 → bootstrap 2s/150 次收敛轮询，渲染端不加 5s 超时，具名拒绝码（HTTP 200 + code）经 notice 呈现。「以本机试用身份进入」只对本会话解除门面，下次冷启动仍询问——与 Figma 入口规则一致。
2. **S001 方法收敛（如实偏差）**：Figma 画 Google / 企业 SSO / 邮箱验证码三个入口；应用只有一个 auth act，provider 选择发生在 OIDC 流打开的 Logto 登录页。三个按钮发同一请求是假选择，故布局保留、方法收敛为单个真实 CTA「使用账号登录」。偏差记入 S001 evidence 与本 ADR。
3. **S002 引导族**：settings 文档第五族 `onboarding`——`{completed, step(1–3), markets, channels, categories}`，选项集封闭（`ONBOARDING_MARKETS/CHANNELS/CATEGORIES` 与 S002 帧一致），写语法 `{family:'onboarding', patch}` 走既有 `/.sage/settings` 路由与 sealed store；旧文档缺族读为「未完成」（首启真相）。
4. **S002 门禁**：`OnboardingGateStatus`（仅 `{state, completed}`）作为**可选槽**骑 `/.sage/state` 轮询——无额外请求。只有确认 `completed:false` 才换 `OnboardingPage`；槽缺席/`unavailable` 保持壳层（无法持久化的引导不得阻塞产品）。`onboardingFinished` 本会话锁存，陈旧轮询不会在保存后重开向导。
5. **S002 向导**：三步壳复用同一卡片布局；第 2 步为锁定帧（文案逐字、chips 多选）；第 1/3 步无锁定帧，如实用欢迎语 + 真实主题偏好（浅色/深色/跟随系统 → `/.sage/preferences`，不进 settings 族）。每次跳转经 `saveOnboarding` 保存-重读纪律；保存被拒时状态行具名说明但流程继续；`completed:true` 只在 store 确认后声称。
6. **检查更新**：账号菜单「检查更新」→ 诚实提示「当前版本不包含应用内更新；新版本请通过分发渠道获取。」不发任何请求，不显示「检查中/已是最新」伪状态。

## Alternatives considered

- **三个独立登录按钮各发同一 OIDC 请求**：伪造客户端不存在的选择，否决。
- **登录做成壳层内弹层**：锁定帧是整页无侧栏门面，弹层保留侧栏与壳层状态，否决。
- **引导状态放 device-preferences**：markets/channels/categories 是推荐专家与交办示例的画像数据，属个人资料语义；device-preferences 是显示偏好（主题/密度/字号），族错位，否决——走 settings 族。
- **引导门禁用独立路由/接口**：`{completed}` 单事实骑既有状态轮询即可，新增路由只为一个布尔值不值得；可选槽保证无 provider 的 composition 不受影响。
- **更新项接一个版本源/静态清单**：本机没有已批准的更新分发源；造一个只会伪造连通性，否决——菜单项回答诚实现状。

## Consequences

- 契约：`SettingsWriteRequest`/`SETTINGS_FAMILIES`/`SettingsFamilies` 加 `onboarding`；`parseOnboardingPatch` 封闭语法（五键、step∈[1,3]、选项集成员校验）；`SageServiceState.onboarding?` 可选槽；`OnboardingGateStatus` 进 composition/app-service 选项链。
- 路由：`/.sage/settings` POST 分派第五族；receipt 校验接受 `onboarding`；未新增 `/.sage` 路径，identity-route-gate 豁免集不变。
- 测试：desktop-login-onboarding 12 例（S001 渲染/动作/busy/notice、S002 水合/全流程/跳过/上一步/拒存/不可读、门禁三态、更新项诚实态）；settings-routes +5 例（往返/合并/封闭语法/跨族保留/旧文档回落）；desktop-page 9 例 signed-out 断言改经试用入口（产品语义变化的正当更新）；identity-route-gate 钉值修正（billing/inbox/graph 加入后排序未更新的既有陈旧钉值）。
- 遗留：S001 的 Google/SSO/邮箱三入口待真实多 provider 能力；S002 第 1/3 步无锁定帧，待 Figma 补帧后对齐；「检查更新」待批准更新源后接真实查询。
