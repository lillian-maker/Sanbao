# 连接器市场「获取」写真实 MCP 行（W9-B-1）

- 生命周期：implemented
- 类别：surface
- 日期：2026-11-21
- ADR：[ADR-0517](../../../adr/ADR-0517.md)（D1 连接器本体、D5 市场条目须带安装载荷）
- 状态：代码与组件证据已落；真实 GitHub MCP 服务联调为后续项

## Problem

市场连接器详情「获取」走 `install-extension` 声明写：只落 `extensions/connectors.json` 的 `{id,name,version}` metadata 行与 session-window 本地条目，不产生任何运行时本体。UI 文案自承「能力本体不可用」——声明与能力脱节正是 ADR-0517 要消除的缺口。详情页同时声称「认证方式：OAuth」，而 `dsh-mcp-client` 的 streamable-http 配置只有静态 `headers`，无 OAuth 流程。

## Decision

按 ADR-0517 D1/D5 实施，全部在 renderer 侧、复用既有治理写面：

1. **GitHub 条目携带真实安装载荷**：`GITHUB_MCP_SAVE` 常量 = `{action:'save', serverName:'github', transport:'streamable-http', url:'https://api.githubcopilot.com/mcp/'}`——写出的就是 `mcp-client-github` patch 行，mount 于下次启动，工具注册后对模型可见（`mcp__github__*`）。
2. **「获取」改走 `/.sage/extensions/mcp` save**：`writeDesktopMcp`（lifecycle-actions 既有封装）直接调用；saved/refused/unavailable 三态各有具名文案；不再写 `install-extension` 声明、不再写知识库。
3. **认证引导具名**：保存成功提示「该服务需要认证——请在『添加自定义 MCP』中以同名重新保存并补充 Authorization 请求头（Bearer <token>）」。同名重存走 store 的 replace-or-append 语义（id 由 serverName 派生 `mcp-client-<name>`），是既有能力不是新路径。
4. **详情文案修正**：「传输协议：HTTP · 认证方式：OAuth」改为「Streamable HTTP · 认证方式：Authorization 请求头（Bearer token）」——与运行时真实能力一致。
5. **Context7 维持快照**：无详情、无安装载荷，按 D5 不出现「获取」入口——不是疏漏是裁定。

## Alternatives considered

- 「获取」收集 PAT 直接写 headers：被否——把密钥引入市场安装流增加凭据面；静态 header 由用户在既有 MCP 表单补充，市场条目不经手密钥。
- 「获取」跳转预填 McpForm：被否——McpForm 的 `initialName` 只预填名称，载荷仍需手工填；一键写行更符合「目录条目带载荷」语义，认证步骤在结果文案里具名。
- 连接器「获取」同时写声明回执：被否——声明层按 D3 只做回执/agents 登记；MCP 行本身就是事实，已安装→连接器页的 `McpServerGrid` 直接读 `/.sage/extensions/mcp` GET 呈现，无需第二份登记。

## Consequences

- GitHub 连接器可从市场一键安装为真实 MCP 行；已安装→连接器页的「已保存的 MCP 服务器」网格呈现 `saved`/`mounted`/`saved-no-tools` 真实状态。
- 无 Authorization 头时服务挂载但工具为空——`saved-no-tools` 如实呈现，结果文案已引导补认证。
- `install-extension` 的 connectors 分支保留（历史声明行兼容），市场不再产生新的 connectors 声明。
- 技能「获取」（深入研究详情）维持声明写路径，等 W9-B-2 技能文件包落地后同法替换。

## 验证

- `pnpm run typecheck`（tsc --noEmit）：exit 0。
- `pnpm exec vitest run test/product-app/desktop-extensions.spec.tsx`：**24 用例全绿**（新增 3 条：saved 写真实 MCP 行且无 knowledge/extensions 写、refused 具名拒绝、unavailable 具名不可用；并断言详情无 OAuth 字样、载荷逐字段相等）。
- `pnpm run gate`（quick）：见提交前实测输出。
