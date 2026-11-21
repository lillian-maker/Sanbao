# 平台收件凭据 resolve 缝与飞书适配器（W9-A）

- 生命周期：implemented
- 类别：surface
- 日期：2026-11-21
- ADR：[ADR-0515](../../../adr/ADR-0515.md)
- 状态：代码与单元证据已落；真实飞书租户联调为后续项。渠道 UI 接入已由 [ADR-0516](2026-11-21-inbox-platform-channel-ui.md) 完成。

## Problem

收件平台源（`source:'platform'`）此前不可达：provider 一律 `inbox-provider-not-wired`；`channel-create` 硬编码 `file` 且无 `chatId`；平台凭据名不在 bridge 白名单，连 `credentials/set` 都被拒。底层 dsh `CredentialProvider.resolve(ref)` 读半存在，但 bridge 的窄化 `CredentialSeam` 只声明 describe/set/unset——「值不出 host」是接口收窄的结果。要接飞书/企微必须先裁决凭据读取模型。

用户裁决：选「受限 resolve 端点」——为平台传输开一条只进 main 的读取缝。

## Decision

按 ADR-0515 D1–D5 实施：

1. **host `credentials/resolve`**：`bridge-endpoints.ts` 新增端点，白名单 `PLATFORM_CREDENTIAL_NAMES = ['FEISHU_APP_CREDENTIAL','WECOM_APP_CREDENTIAL']`；`CredentialSeam` 接口补 `resolve` 声明。app/模型密钥名一律 `bridge-credential-name-refused`。
2. **凭据名扩展**：`APP_CREDENTIAL_NAMES` 在 host 与 main `instance-credential.ts` 两处镜像同步追加两个平台名；`set/describe/unset` 路径不变。
3. **main resolver 端口**：`createCredentialResolver`——同一 identity-session 准入，本地先拒非平台名（第一道墙），bridge 再拒（第二道墙）；返回 `{state:'resolved',value}` 只给调用帧。
4. **渠道 schema**：`InboxChannelRecord` 增 `chatId: string | null`（`SAFE_CHAT_ID` 文法）；`channel-create/update` 请求与 `route-skeleton` 解析器同步接受 `source`/`chatId`；store 不做跨字段语义绑定。
5. **platform provider**：`inbox-provider-platform.ts`——feishu 走 tenant_access_token（实例内缓存、按 appId 键、过期前 60s 作废）→ `im/v1/messages?container_id_type=chat`；`externalId=message_id`；非 text 消息记 `[msg_type]`；正文超 2000 截断加 `…`；api-failed 换新 token 重试一次。wecom 回 `inbox-provider-not-wired`。
6. **接线**：`main-inbox-wiring` 的 `resolveCredential` dep 注入 provider；`index.ts` 以 `host.bridgeCall` 构造 resolver。

## Alternatives considered

- Provider 移入 host / 每渠道独立 vault / 「未占用名即可 resolve」通用密库 / 企微回调先行——均被否，理由见 ADR-0515 备选方案。

## Consequences

- 飞书渠道凭据值路径：renderer 写名 → `credentials/set`（write-only）→ poller `credentialPresence`（describe）→ provider `resolve`（值只进调用帧）→ 飞书官方端点。renderer、日志、channels.json、poll record 四面均无值。
- 企微渠道记录可建（source:'platform'）但每次轮询具名 `inbox-provider-not-wired`，channel 进 `error` 态——诚实不可用，不假装已接。
- 渠道创建 UI 已由 [ADR-0516](2026-11-21-inbox-platform-channel-ui.md) 补齐（接入方式选择、chatId、平台凭据卡）；platform 渠道不再只能经 `/.sage/inbox/channels` 直写创建。
- `chatId` 随渠道读视图下发（标识符非密钥）；旧记录无字段解析为 `null`。

## 验证

- `npx tsc --noEmit`：exit 0。
- `npx vitest run`（9 个 inbox/credential spec）：**76 用例全绿**，新增 `inbox-provider-platform.spec.ts` 14 用例 + `instance-credential.spec.ts` resolver 5 用例。
- 覆盖：wecom not-wired、缺 chatId/凭据具名、resolver 拒绝透传、凭据 JSON 畸形、auth/api/http/response-invalid 各码、token 缓存与一次重试、text/非 text 映射、超长截断、密钥不出现在任何 outcome。
- `pnpm run gate`（quick）：见提交前实测输出。
