---
title: 公证 0.2.1 DMG 真实用户路径冒烟与 draft/create 缺陷立案
status: implemented
date: 2026-11-25
---

## Problem

公证链路 N1–N4 交付 `Sage-0.2.1-arm64.dmg` 后，`accept-dmg` 只覆盖 Gatekeeper 评估与干净启动冒烟，不覆盖真实用户路径（登录 → 模型配置 → composer 发消息 → 专家会话）。需要在安装态实证三件事：公证产物可用、A29 冷启动修复在 packaged 生效、composer 专家真实消息链路端到端可用。同时排查首页新建事项路径。

## Decision

以 LaunchServices（`open -n`）启动 `/Applications/Sage.app`（0.1.16 → 0.2.1 就地升级，数据根沿用 `~/Library/Application Support/Sage`），CDP `9777` 驱动真实 UI：

1. **Gatekeeper**：`spctl -a -vv` → `accepted / source=Notarized Developer ID`；`stapler validate` 通过（accept-dmg 已实证，此处复核一致）。
2. **登录与模型**：登录面 → 用户飞书登录（PrayChow）；试用向导完成；`/.sage/credentials` 写入 `DEEPSEEK_API_KEY`（`state:saved`，落盘 `harness/.credentials.yaml` `refs:` 段）；`save-provider-models`/`set-default` 后目录默认 `deepseek-official/deepseek-flash`。
3. **既有会话专家消息（通过）**：打开 10-12 走查会话「真机会话走查」，composer 已绑定专家 `agt-001`（衡远）；UI 点击发送 → 消息入列 → DeepSeek 真实回合 3s 完成，回复「冒烟测试通过。」，会话记录示 `上下文来源 1 项（expert:agt-001）`、`模型：deepseek-flash`、`缓存 73%`。这是 A29 修复与 A28 专家链路的 packaged 终验——全新 boot 后既有会话首次发送即成功。
4. **首页新建事项（失败，立案 A30）**：composer 首条消息走 `prepareQuickStart` → `/.sage/draft/create` 恒返回 `{"state":"unavailable","drafts":[]}`，UI 提示「未能生成开工确认卡：服务暂时不可用」。CDP 直发该端点跨多次重试同果。拒绝码被 `refusalStatus` 剥前缀，具名 stage 待定位。机理线索与修复方向已写入票据 A30。

冒烟后清理：`osascript` 正常退出应用、`hdiutil detach` 卸载 DMG、删除 `tmp/pkg-smoke/deepseek.key`（600 权限密件，已删）。证据：`tmp/pkg-smoke/expert-turn-done.png`、`configure-route.mjs`。

## Alternatives considered

- **只信 accept-dmg**：不采纳。accept-dmg 证明「能启动」，不证明「用户路径可用」；本次冒烟恰好暴露了 accept-dmg 射程外的 P0 缺陷（新建事项主路径全灭）。
- **dev 形态先复现 A30 再立案**：不采纳为前置。packaged 实证已足够立案；dev 复现是 A30 实施方案的第①步，不阻塞记录。

## Consequences

- A28/A29 的 packaged 终验关闭：两票排期行已回填 0.2.1 实证。
- 新增票据 **A30**（P0）：packaged 首启 quick-start `draft/create` 恒 unavailable，新建事项主路径阻断；根因与处置见下方 Follow-up。
- 凭证卫生：DeepSeek key 与 p12 导出密码 `456258` 均曾出现在会话记录中，仍建议吊销轮换；本次冒烟临时密件已删除。
- 遗留边界不变：x64 DMG、自动更新 feed、分发渠道为独立批次。

## Follow-up（2026-11-25 根因定位与修复）

**真实根因不是 frame/identity-session，而是组织策略授权漂移。** dev 对照实验证伪前两者假设：dev trial 策略下 `draft/create`→`update`→`prepare-confirm` 全链通过；真根 `organization-policy.json`（10-15 前后按 [fresh-root provisioning 样例](../security/2026-10-15-fresh-root-provisioning-p0-5-t3.md) 手工供给的旧快照）仅 35 条 grant，缺 `draft.*` 全家及 `create-matter`/`plan.*`/`session.stop`/`side-chat.*`/`preferences.save` 等 48/63 个 `ACTION_AUTHORITY_TABLE` 表内操作。`session-core-identity.ts` 对未授权 operation 返回裸 `denied` → `protected-effect-denied` → `refusalStatus` 剥码 → `{state:'unavailable'}`。

**处置**：真根 policy `grants` 重建为 86 条（63 表项字段照抄 + 21 读取 grant + 2 表外惰性），org/issuer/有效期/membership 不变，备份 `.bak-a30`。packaged 重登后实测全链通过，UI composer 生成完整开工确认卡（证据 `tmp/pkg-smoke/kickoff-card-fixed.png`）。

**产品面遗留**：漂移随每次操作注册复发，所有已供给旧 policy 的安装静默拒绝新操作。候选方向（boot reconcile / 版本化检测 / 重新供给 runbook）需 ADR 裁决，见票据 A30。
