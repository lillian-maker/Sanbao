---
title: 会话内 Store 工作流卡片——报价、运行、交付与申诉
doc_type: surface
module: sage-shell
topic: store-workflow-conversation-cards
status: stable
created: 2026-12-08
updated: 2026-12-08
owner: self
source: human+ai
---

# 会话内 Store 工作流卡片（D5.4）

- 日期：2026-12-08
- 状态：implemented
- 来源：D5.4（D5.1–D5.3 已接通主进程 `/.sage/store` 与扩展管理 › 工作流）

## Problem

扩展管理 › 工作流的「免费试用 / 使用」只把 `[/workflow:<slug>]` 开头的草稿放进输入框。发送后会话里没有任何 Store 交互：用户不能补充输入、看不到报价与上限、不能确认扣费、看不到运行进度，也不能验收或申诉。网站 `store-run.js` 有完整流程，App 没有。

## Decision

1. 识别点放在会话主列的用户消息渲染处（`session-main-column.tsx` 的 `renderUser`）：消息开头（允许前置 `[@preset:…]`、`[/skill:…]`、`[/plugin:…]`）带 `[/workflow:<slug>]` 时，在这条消息下渲染 `StoreRunCard`。封闭的 `ConversationNode` 联合与卡片注册表不变；折叠的早期轮次不渲染卡片。
2. 渲染层新增 `extensions/store-run-client.ts`：只经 `/.sage/store` 读写（file-pick、quote、run、GET run、cancel、accept、appeal、retry），逐字段解析答复，不 import appservice 层。卡片进度按「事项 + 消息 requestId」记在内存里，同一窗口内重挂载可续上。
3. 卡片按阶段切换：补充输入（主进程对话框选图、品类必选）→ 报价（需要你确认 · 工作流报价；结果单位、预计与上限、首次免费试用写在预计消耗行、余额、30 分钟有效期；使用 / 看详情 / 不用了）→ 运行中（进度、取消运行，5 秒轮询，失败后 15 秒）→ 交付与申诉（汇总表与逐单位链接、不合格 · 未计费、已扣与申诉期限、倒计时、确认验收 / 申诉）或运行失败（退款说明、重试得到新报价）。
4. credits 不足时拦截「使用」；个人账户与企业管理员给「去充值 / 去加购」，经 `/.sage/external-link` 在系统浏览器打开 `https://sagegogo.com/pages/billing.html#credits`（英文 `billing-en.html#credits`），与网站 `store-run.js` 的 `page('billing')+'#credits'` 一致；企业成员与共享额度上限只给说明。
5. 申诉弹窗：逐单位勾选加「全部」，五个选项（结论判错 / 漏掉问题 / 依据引用错误 / 报告无法打开 / 其他），选「其他」时理由必填；其他选项理由留空时以选项文字作理由（接口要求非空）。按钮只写「提交 / 取消」，对象写在摘要行。
6. 文案放 `copy-catalog.ts` / `copy-catalog-en.ts` 的 `storeRun` 段，中英键 1:1；错误码只进 `data-reason`。

## Alternatives considered

- **在 `ConversationNode` 增加 store 节点**：要改封闭联合、装配与注册表三处，并让装配层知道 Store；收益只是位置，代价是改动面与回归面都大。
- **拦截发送，不把标记消息交给助手**：要改 `page.tsx` 的发送路径（该文件已接近 800 行上限），并且没有会话就没有挂卡位置；本批保留原发送路径，另列待确认。
- **主进程下发充值地址**：最准确（跟随 `SAGE_STORE_ORIGIN`），但要改 `store-service.ts` 与 wire 形状；本批在渲染层用默认站点常量，列为待确认。
- **卡片进度持久化到磁盘**：uiSession 持久化有密封格式与门禁，本批只做内存；重启后卡片回到补充输入，运行记录仍可在网站查看。

## Consequences

- 发送带标记的消息后，助手仍会照常回复这条消息；卡片与回复并存。
- 应用重启或消息 requestId 变化后，卡片从补充输入重新开始（已开始的运行不受影响，可在网站查看）。
- 不做企业知识库挂载，不补充申诉材料（`materials`），不附申诉图片。
- 新增用例：`test/product-app/desktop-store-run-card.spec.tsx`（16 条：标记识别、会话挂卡、主链路、首次试用文案、重挂载续上、未登录、缺图缺品类、余额不足与去充值、运行被拒转拦截与企业成员、不用了与报价被拒后重新报价、报价过期、运行失败与重试、取消运行、申诉与「其他」必填、申诉被拒、中英键对齐）。
