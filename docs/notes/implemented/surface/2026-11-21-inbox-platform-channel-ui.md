# 收件渠道平台接入 UI（W9-A2）

- 生命周期：implemented
- 类别：surface
- 日期：2026-11-21
- ADR：[ADR-0516](../../../adr/ADR-0516.md)
- 状态：代码与组件证据已落；真实飞书租户联调为后续项

## Problem

ADR-0515 落地后 platform 渠道能力存在但用户不可达：渠道表单无 source/chatId 项，「凭据名称」自由文本框对平台无意义（白名单封闭两名）；`FEISHU_APP_CREDENTIAL` 值没有任何 UI 录入面，只能手工构造 `/.sage/credentials` 请求。

## Decision

按 ADR-0516 D1–D4 实施，全部在 renderer 侧、复用既有路由：

1. **`inbox-platform-credential.ts`（新）**：`/.sage/credentials` 的平台名封装——`platformCredentialNameFor(type)` 派生凭据名；`describePlatformCredential` 读 presence/source/writable；`saveFeishuAppCredential` 把 App ID/App Secret 组成 `{"appId","appSecret"}` JSON 走 `action:'set'`。值只发一次，不回读、不缓存。
2. **渠道表单**：新增「接入方式」选择（文件投放默认 / 平台接入）；platform 分支显示「会话 ID（chatId）」必填项与派生凭据名只读提示；wecom+platform 显示具名不可用文案；原「凭据名称」自由输入框移除（file 不读凭据、platform 名字派生）。
3. **平台凭据卡**：渠道分区头部下方常驻卡片——describe 三态徽标（未配置/已配置/读取失败具名码）+ 展开表单（App ID、App Secret）+ 保存后回读 describe。企微不提供录入卡。
4. **渠道卡**：platform 渠道展示 `会话：<chatId>`（标识符非密钥）；头部与空态文案更新为「飞书可真实轮询，企业微信暂未开放」。
5. **样式**：`styles-lifecycle.ts` 增 `.inbox-platform-credential` 两条规则（卡片容器 + 头行 + notice 占满行），全部复用既有 token 与尺度。

## Alternatives considered

- 凭据名自由文本 / 凭据卡放设置页 / 企微也给凭据卡——均被否，理由见 ADR-0516 备选方案。

## Consequences

- 飞书平台渠道 UI 全链路可达：表单 → `credentials/set` → `channel-create` → poller → provider → 台账。
- 企微平台渠道可创建但 UI 明示不可用——诚实降级，与 provider 具名码一致。
- `credentialsRef` 不再可由 UI 自由指定；历史已存渠道的任意值仍按读视图原样下发。
- platform 创建缺 chatId 时保存禁用——避免造出必回 `inbox-channel-config-incomplete` 的渠道。

## 验证

- `npx tsc --noEmit`：exit 0。
- `node scripts/test.mjs run desktop-inbox-channels desktop-inbox-messages inbox-channel`：**38 用例全绿**（channels spec 13 用例，新增 5 条：platform 创建带 source/chatId/派生凭据名、缺 chatId 禁用、wecom 具名提示、凭据卡写 JSON 回读、渠道卡 chatId 展示）。
- `pnpm run gate`（quick）：见提交前实测输出。
