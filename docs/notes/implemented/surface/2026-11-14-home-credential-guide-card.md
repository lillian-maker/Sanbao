# TODO-A03：首页未配置凭据时 API Key 引导卡

## Problem

Sage 首页在内置 DeepSeek 路由缺少 `DEEPSEEK_API_KEY` 时没有任何前置提示。用户输入任务、发送后才在会话内收到 `MISSING_CREDENTIAL` 失败——首因反馈滞后一整回合。TODO-A03 要求在确认缺失时给出可操作引导卡，同时不违反「诚实投影」红线：未读不得断言为缺失，不得虚构凭据状态。

## Decision

新增 `useHomeGuideFacts`（`home-guide.ts`），把首页模型就绪事实收进一个 hook：

- 复用既有 catalog 预读（P7-O4），同时记录 `catalog.default.provider`。
- 引导卡只在三条腿全部确认时渲染：默认路由为 `deepseek-official` 或未设置（同一内置路由服务）；`/.sage/credentials` describe 返回 `configured:false`；onboarding 族未保存 `credentialPromptDismissed`。
- 「稍后再说」写 `onboarding.credentialPromptDismissed=true`——settings 文档是唯一已接线的设备本地持久通道；general 族写路径已按 ADR-0474 下线，不新开路由（设计 spec §8）。
- 「填入 API Key」走既有 `navigate('账号与设置','models')`，凭据输入框本有 `autoFocus`。
- settings GET 只在另两条腿已证明适用后才发起；自定义路由默认时凭据 describe 根本不发。

## Alternatives considered

- **composer 局部 chip（ADR-0448 原状）**：被 Figma 终版否决——首屏需要可操作卡，不是状态 chip。
- **general 族存 dismissal**：写路径已死，只能读不能写，否决。
- **新专用路由/存储**：设计 spec §8 明确不加新路由；onboarding 族「首程引导状态」语义可容纳。
- **凭据缺失时禁用发送**：发送门禁由 admission 层裁决，会话内 `MISSING_CREDENTIAL` 失败路径已存在；首页卡是引导不是门禁，保持职责分离。

## Consequences

- `OnboardingSettingsValues` 增加 `credentialPromptDismissed`（默认 false，非布尔拒绝）。
- 引导卡出现在 `HomeContent` 顶部（问候语之后、开工确认卡之前）；文案避开「模型凭据」禁用词。
- 凭据 describe 与 settings GET 均为按需读：已配置用户、未登录、自定义路由用户不产生额外请求。
- `page.tsx` 维持 <800 行门禁（792）；目录预读逻辑迁入 hook，行为不变。
- ADR-0448 Q2-A 收窄而非废除：chip 仍不回来，引导卡是唯一显式例外。
