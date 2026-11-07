# 模型凭据与 Provider 接入 · 设计方案

- 日期：2026-11-06
- 状态：设计已定（未实施；本轮只出设计）
- 既有诊断（记忆库，2026-11-05）：DMG 首启无法 AI 对话的根因是缺 `DEEPSEEK_API_KEY`，不是模型不能选；凭据入口存在但不可发现
- 慢回合事实：[回合重试次数投影](../notes/implemented/architecture/2026-10-19-turn-retry-projection.md)、[回合挂起取证票](../plans/2026-10-19-turn-hang-investigation-ticket.md)
- 相关：[ADR-0334](../adr/ADR-0334.md)（实例凭据端口）、[ADR-0339](../adr/ADR-0339.md)（模型路由）
- 安全边界：[真实身份与 Authority 数据治理](../notes/proposed/architecture/2026-09-28-real-identity-and-authority-data-governance.md)、[ADR-0164](../adr/ADR-0164.md)

## 0. 凭证处理声明（先读这一条）

用户提供的 DeepSeek API Key **不会进入仓库**：

- 仓库 `.gitignore` 已忽略 `.env`、`.env.*`、`credentials*`。
- 本设计文档与后续实现中，凭据一律以占位符 `DEEPSEEK_API_KEY`（环境变量名）出现，**不出现字面值**。
- 实际注入只有一条受控路径：应用内「账号与设置 → 模型 → 实例 API Key 卡」写入，走 `/.sage/credentials` 端口，落 Host 凭据存储（allowlist `APP_CREDENTIAL_NAMES = ['DEEPSEEK_API_KEY']`），**值只写不可读回**（`instance-credential.ts` 注释明写 never returns / logs / caches / echoes）。
- 门禁 `sage-data-isolation` 与 secret 扫描会在提交时兜底。

**本轮不写 key、不改代码**，只出设计。

## 1. 现状取证（代码事实，非推断）

| 事实 | 证据 |
| --- | --- |
| 凭据写入端口已存在 | `route-skeleton.ts:90` `SAGE_CREDENTIALS_PATH = '/.sage/credentials'` |
| 模型路由端口已存在 | `route-skeleton.ts:92` `SAGE_MODEL_CONFIG_PATH = '/.sage/model-config'` |
| 允许写入的名字唯一 | `main/instance-credential.ts:19` `APP_CREDENTIAL_NAMES = ['DEEPSEEK_API_KEY']` |
| 值只写不可读 | `instance-credential.ts` 头注：never returns, logs, caches or echoes a secret |
| 身份门禁 | 该端口两侧都要求 identity session（signed-out 不接受也不探测密钥） |
| UI 入口已存在 | `settings-models-controls.tsx`：实例 API Key 卡是**唯一**写 `DEEPSEEK_API_KEY` 的地方 |
| 未配置提示已存在 | 模型卡文案「未配置：真实模型回合需要实例 API Key」；composer 有「模型凭据未配置 · 去设置」 |
| 供应商默认值已修 | `settings-models-pane.tsx` 默认 provider 已是 `deepseek`（旧诊断里的 aliyun 死表单已不存在） |

**结论：链路是通的，缺的是「首启发现路径」。** 这与 33 小时前那份诊断一致：「凭据入口存在但不可发现……属可发现性问题而非功能缺失」。

旧诊断列的四个可发现性缺口，逐条对照当前代码：

| 缺口 | 当前状态 |
| --- | --- |
| 首屏与发送阻断文案都不提模型设置 | **仍在**：首页只显示「模型凭据：未配置」，没有可点入口 |
| 「前往模型设置」只在模型下拉展开后出现 | **仍在** |
| 首页无模型凭证入口 | **仍在**（`onConfigureModels` 只在 composer 与 model-selector 里） |
| 空数据根没有工作区/事项时发送键禁用，解锁路径只在工作区页 | **仍在** |

## 2. 设计目标

让一个**全新安装**的用户在不看文档的情况下，从启动到收到第一条 AI 回复，全程不需要猜。

非目标：不做计费、不做多租户 key 管理、不改 Host 凭据存储形态、不引入第二种模型供应商的接入框架。

## 3. 三种方案与取舍

### 方案 A：首启凭据引导卡（推荐）

在首页（`新任务`）检测到「未配置模型凭据」时，把当前那句静态提示换成一张**可操作**的引导卡：

```text
┌─ 让 AI 开始工作 ─────────────────────────┐
│ 还需要一个模型凭据。                       │
│ DeepSeek API Key 会保存在本机，不会被读回。 │
│ [ 填入 API Key ]      [ 稍后再说 ]        │
└───────────────────────────────────────────┘
```

「填入 API Key」直接跳到设置模型 pane 并聚焦到凭据输入框（复用现有 `navigate('账号与设置', 'models')`）。

- 改动面：`desktop-home-content.tsx` 一个分支 + `settings-view.tsx` 支持 `initialPane: 'models'` 的聚焦参数。
- 复用：现有凭据端口、现有提示文案、现有导航。
- 风险：低。不新增数据通道。

### 方案 B：阻塞式首启向导

启动后强制走三步向导（凭据 → 工作区 → 建事项），不走完不能进主界面。

- 优点：保证新用户一定配好。
- **否决理由**：用户可能只想先看看界面；强制引导会在凭据服务不可用时把应用锁死。且违反「最小改动」——要新增路由级状态机。

### 方案 C：把凭据探测结果推进 `/.sage/state`，全局显性化

在 state 投影里加 `credential: { configured, source }`，侧栏与首页都读它显示状态。

- 优点：状态单一来源，最符合 P-07。
- 代价：`/.sage/state` 已有 30+ 字段，再加一个需要新解析器 + 测试；而**现值已经在 `settingsLeaves` 与模型卡里可读**。
- 结论：**不新增字段**。凭据状态已可通过现有 `instance-credential` describe 读到；方案 A 直接复用它。

### 建议

**方案 A**，理由：改动最小（两个文件的分支），复用全部既有链路，且直接消掉旧诊断里 4 个可发现性缺口中的 3 个。

## 4. 方案 A 的详细设计

### 4.1 触发条件（三条同时成立才显示）

| 条件 | 来源 |
| --- | --- |
| 当前默认模型是 `deepseek-official` 或未设置 | 现有默认模型选择逻辑 |
| 实例凭据 describe 返回 `unconfigured` | `instance-credential` 现有 describe 半 |
| 尚未点过「稍后再说」 | 本机偏好（新增一个布尔，默认 false） |

**不显示引导的情形**：自定义兼容路由已自带凭据（现有注释已写明「custom compatible routes carry their own credential and do not require DEEPSEEK_API_KEY」）。

### 4.2 交互

1. 点「填入 API Key」→ `navigate('账号与设置', 'models')`，焦点落到凭据输入框 `autofocus`。
2. 点「稍后再说」→ 写本机偏好 `credentialPromptDismissed = true`，引导卡收起，首页恢复现有静态提示。
3. 保存成功后 → describe 变 `configured`，引导卡下次渲染自然消失（不额外写状态）。

### 4.3 保存路径（已有，不改）

```text
UI 凭据卡 → POST /.sage/credentials
  → main: admitDeviceInstanceConfig（名字 allowlist + 值语法 + 身份会话）
  → host bridge → Host 凭据存储
返回：只回 { state, name, writable }，不回值
```

### 4.4 错误分支（照抄现有纪律，不新造）

| 情形 | 显示 |
| --- | --- |
| 未登录 | 「需要先登录才能保存凭据」（端口本身拒绝，不本地判断） |
| 名字不在 allowlist | 不可能从 UI 触发（UI 只发 `DEEPSEEK_API_KEY`） |
| 值语法不合 | 端口返回具名 code，UI 原样展示 |
| 保存超时/结果未知 | 「结果未知，不自动重试」（沿用 session-control 的 unknown 纪律） |

### 4.5 验收判据

| 判据 | 方法 |
| --- | --- |
| 全新数据根首启显示引导卡 | 隔离 profile 启动 + 真机截图 |
| 点「填入」落到模型 pane 且焦点在输入框 | 真机 `document.activeElement` 读 `aria-label` |
| 保存后引导卡消失 | 保存 → 重新读取 describe → 断言 `configured` |
| 「稍后再说」后不再出现 | 重启应用 → 断言引导卡不存在 |
| 值不可读回 | 断言凭据 describe 响应体不含 key 子串 |
| 自定义兼容路由下不显示 | 配一条自带凭据的路由 → 断言引导卡不存在 |

## 5. 剩余缺口（不在本轮设计范围，需单独决策）

| 缺口 | 说明 | 建议 |
| --- | --- | --- |
| 空数据根无工作区/事项 | 发送键禁用，解锁路径只在工作区页（需 goal/deliverable/responsibility 三个必填字段） | 首页空态加「创建第一个事项」直达入口；这是**第二道**门槛，凭据之后仍会撞上 |
| 阻断文案不提设置路径 | composer 的「模型凭据未配置 · 去设置」已有，但发送前的阻断提示未链接 | 与方案 A 一起做，成本极低 |
| 重启后事项上下文不恢复 | 首页发送按钮需要恢复事项上下文才可用 | 需读取 activeContext 持久化，属独立议题 |
| 计费与账单 | B2 已确认无端点 | 等 provider |

## 6. 与 B2 的关系

B2 已经把 `UsageStatus` 打通为三态投影（read / unavailable / 未读取），但 `usage` 目前没有 provider。**DeepSeek key 本身不提供用量读数**——额度信息通常来自 DeepSeek 控制台或计费服务，不在模型 API 响应里。

所以：

- 有了 key，`/v1/chat/completions` 可以走通，**AI 对话第一次真的能用**。
- 但 `usage` 仍会是 `unavailable`，除非另接计费端点或从响应头/用量字段扩展。

这一点必须在实施前说清，避免「填了 key 却还是看不到额度」被当成新 bug。

## 6.5 必须先说清的一件事：带凭据成功过，但回合可能很慢

既有读数（`docs/notes/implemented/architecture/2026-10-19-turn-retry-projection.md`）：同根、同产物、同驱动参数跑 4 轮，**3 成 1 败**。

| 轮次 | 结果 | 时长 |
| --- | --- | --- |
| 成功 | `turnEnd 248:completed`，续 1744 字符真实回复 | 176.8 s |
| 成功 | 同上 | 209.3 s |
| 成功 | 同上 | 342.7 s |
| 挂起 | 490 s 未结束 | — |

源码核实后的解释是**上游长尾延迟落在宽松的 retry 与 heartbeat 预算内**，被驱动 480 秒天花板截断——`dsh-timeout` 的定时器只在每次未完成的 `iterator.next()` 期间存在，SSE frame 与 heartbeat 都会重计时，所以「480 秒不结束」**不能证明死锁**。

**这对本设计意味着三件事：**

1. **第一次真实回合要给足够的等待预期**。设计里必须避免「30 秒没回复就报错」的假故障提示。
2. **凭据不是唯一变量**。填了 key 仍可能遇到慢回合，UI 要能把「正在执行」与「失败」分开——现有 `execution: 'executing'` 已经是这个语义，别在引导流程里新造一个超时。
3. **验证「key 可用」要用成功轮读数**，不能以「没报 MISSING_CREDENTIAL」当作可用证据。

**因此本设计的验收到此为止的边界**：凭据可写入 + AI 回合能开始。**「稳定快速回复」不在本设计范围**，它是上面那条已知的间歇性长尾问题。

## 6.6 实测读数（2026-11-06，用用户提供的 key）

### 6.6.1 Key 可用性：已证实

```text
POST https://api.deepseek.com/chat/completions
  model: deepseek-chat  →  实际回 model: deepseek-flash
  Authorization: Bearer <DEEPSEEK_API_KEY>
→ HTTP 200
→ reply: "OK"
→ usage: { prompt_tokens: 9, completion_tokens: 1, total_tokens: 10,
           prompt_cache_hit_tokens: 0, prompt_cache_miss_tokens: 9 }
```

**结论**：key 有效、端点可达、模型可用，且**响应体自带 `usage`**。

### 6.6.2 但 key 写不进应用：`signed-out` 是硬阻断

实测路径（预览态，走真实 UI）：

1. `⌘,` → 设置 → 模型 pane，凭据输入框定位成功（`#models-instance-key`，password，label「实例 API Key 输入」）。
2. 填入 key → 点「保存实例 API Key」。
3. 结果：**「保存未完成（identity-refresh-unavailable）」**；凭据状态读取同样失败。

根因（`GET /.sage/bootstrap` 实测）：

```json
{"auth": {"status": "signed-out"}}
```

凭据端口在 main 与 host 两侧都要求 identity session；`signed-out` 时拒绝写入是**既有安全设计**，不是缺陷（`instance-credential.ts` 头注：a signed-out app must not accept or probe secrets）。

**这与 33 小时前的诊断一致**：打包版的 trial 身份是 signed-in，所以那条路径能走到「缺 API Key」；而**当前 main 分支的预览态是 signed-out**，在更早的一步就被拦住。

### 6.6.3 这改变了什么

| 原判断 | 修正后 |
| --- | --- |
| 「填了 key 就能用」 | **要先有 identity session**。signed-out 下连保存都不允许 |
| 验收路径 | 必须先在 trial 打包态或真实 OIDC 登录态下验证，预览态验证不了 |
| 本设计的可验证性 | 方案 A（引导卡）的**显示逻辑**可在预览态验证；**保存成功**必须在 signed-in 态验证 |

### 6.6.4 对 B2 用量的直接价值

DeepSeek 响应体自带 `usage`（prompt/completion/total tokens，以及 cache hit/miss）。这意味着 **`UsageStatus` 的 `read` 分支有了真实数据来源**，不必等计费服务：

- 每次回合结束后可从响应取 tokens 并累加；
- 但它给的是 **token 计量**，不是「套餐额度剩余」——两者不是一回事，不能混填进同一个 `plan` 字段；
- 建议：新增 `usage.tokenTotals` 语义，而不是把 tokens 塞进 `plan.remaining/total`。

**这一条需要新 ADR**，不在本设计范围，但它是 B2 从「不可用」走向「可用」的现实路径。

## 6.7 trial 态实测（2026-11-06 第二轮，用户选路线 1）

### 6.7.1 关键发现：不需要重新打包

`resolveTrialScope`（`src/main/trial-mode.ts:160`）对 **unpackaged** 构建直接信任环境变量：

```ts
if (!input.isPackaged) {
  return input.env[TRIAL_MODE_ENV] === '1' ? { mode: 'active', reason: 'unpackaged' } : { mode: 'off' }
}
```

`preview.mjs` 只过滤 `DSH_HOME` 与 `LUTE_SHELL_*`，其余环境变量透传。因此：

```bash
SAGE_TRIAL_MODE=1 SAGE_CDP_PORT=9463 node scripts/preview.mjs
```

启动日志证实：

```text
sage shell: trial mode active (unpackaged)
sage shell: trial banner injected
```

**结论：走 trial 态不需要先出 DMG。** 预览态 + 一个环境变量就够。

### 6.7.2 身份门禁解除：`signed-in`

```json
GET /.sage/bootstrap → {"runtime":{"status":"ready"},"auth":{"status":"signed-in"},"identityFailure":null}
```

对照 6.6.2 的 `signed-out`，同一端口在 trial 态下转为 signed-in。门禁本身没变，变的是身份来源。

### 6.7.3 凭据写入成功（真机 UI 路径）

```text
⌘, → 设置 → 模型 → 填入 API Key → 点「保存实例 API Key」
→ 「已配置（来源：本机凭据文件）。」
→ 「已保存；值不回显。新值对下一次模型请求生效。」
```

落盘事实：`harness/.credentials.yaml` 161 → **223 字节**，含 `DEEPSEEK_API_KEY` 记录。

**安全边界复核**：

| 项 | 结果 |
| --- | --- |
| 凭据文件被 git 忽略 | `git check-ignore` 命中 `.gitignore:14` |
| 仓库内 key 字面值 | 全量扫描（排除 node_modules/.git/.sage-preview）**零命中** |
| 值是否可读回 | UI 与端口都只回 presence/source/writable，不回值 |
| 重启后仍已配置 | 重开设置 → 「已配置（来源：本机凭据文件）」 |

### 6.7.4 第二道门槛确认：工作区是硬前置

凭据配好后，实测 `/.sage/state`：

```json
{"activeContext":{"state":"inactive","contextGeneration":0},
 "workspaces":{"state":"read","entries":[]},
 "matterList":{"state":"read","counts":{"action":0,"inProgress":0,"acceptance":0}},
 "sessionChannel":"unavailable"}
```

`sendSessionPrompt` 的签名要求 `{ matterRef, workspaceRoot, text }`，而 `workspaceRoot` 只能来自 `trustedDefaultWorkspaceRoot(matterRef)`——一条 `isDefault` 且 `workspacePath` 非空的 matter-link。link 又需要 workspaceRef，workspace 只能经 `/.sage/workspace/adopt` 采纳，而该端点**不接受路径参数**（路径由 main 侧系统目录选择器产生）。

**这是完整的安全闭环，不应绕过。** 所以「首次 AI 回复」的验证必须有人在界面上点一次目录选择器。

### 6.7.5 由此得到的三条结论

1. **trial 态是验证凭据链路的正确入口**，且不需要打包。
2. **凭据链路端到端已证实可写、可读回、可持久**。剩下没验的只有「真实回合」。
3. **真实回合的前置是工作区采纳**，它需要一次人机交互（目录选择器），无法脚本化。

### 6.7.6 仍未验证的一项

**真实 AI 回复回合**。原因是 6.7.4 的工作区门槛，不是凭据问题。验证步骤（需人工一步）：

1. `SAGE_TRIAL_MODE=1 node scripts/preview.mjs`
2. 界面上：工作区 → 接入工作区（选一个本地目录）→ ＋新建事项（填 goal / deliverable / responsibility）
3. 回到新任务，发送一句话
4. 判据：`turnEnd` 出现且 `attemptOutcome: succeeded`（按 6.5，可能需 2–6 分钟）

## 6.8 事项创建报错 `matter-store-invalid-config` 的根因（2026-11-06 第三轮）

### 6.8.1 现象

用户在界面上走「工作区 → 接入工作区 → ＋新建事项」，填完 goal / deliverable / responsibility 后报：

```text
未完成（matter-store-invalid-config · create）：受控存储配置无效；请修复配置后再创建。
```

### 6.8.2 根因：预览态假 HOME 目录不存在

**这是本机验收环境问题，不是产品缺陷。**

`preview.mjs` 把假 HOME 放在 Sage 数据根旁边：

```js
const home = resolve(root, '..', `${basename(root)}-home`)   // → .sage-preview-home
```

但 `ensureSageDirectoriesSync` 只创建 `ownedDirectories(paths)` 列出的目录，该列表**不含 `paths.home`**：

```js
function ownedDirectories(paths) {
  return [paths.root, paths.electronDir, paths.electronUserDataDir, paths.sessionDataDir,
          paths.logsDir, paths.crashDumpsDir, paths.harnessHome, paths.profilesDir,
          paths.generationsDir, paths.stagingDir, paths.draftsDir]
}
```

受控存储要求该目录存在且能被 `realpathSync` 解析；目录缺失时它拒绝创建事项，并把原因报成 `invalid-config`。

实测确认：

| 检查 | 修复前 | 修复后 |
| --- | --- | --- |
| `.sage-preview-home` 存在 | **否** | 是 |
| `realpathSync` 可解析 | **否** | 是 |
| 权限 | — | 0700 |

数据根 `.sage-preview` 与 `harness` 的权限本来就是 0700，不是本轮原因（早期记忆里另一例是 `mkdir -p` 建出 0755 导致，本机未复现）。

### 6.8.3 修复

```bash
mkdir -p .sage-preview-home && chmod 700 .sage-preview-home
```

一次即可，之后 `preview.mjs` 每次启动都可复用。

### 6.8.4 修复后实测（三步全通）

```text
POST /.sage/draft/create        → {"state":"unlocked", drafts:[{draftId:"draft-51c3efae..."}]}
POST /.sage/draft/update        → goal/deliverable/responsibility 写入成功
POST /.sage/draft/prepare-confirm → {"state":"prepared", card.action:{type:"create-matter"}}
POST /.sage/draft/convert       → {"state":"converted", matterRef:"matter:90f91943-..."}
```

事项出现在名册：

```json
{"items":[{"matterRef":"matter:90f91943-...","title":"验证真实回合可用性",
           "partition":"in-progress","lifecycle":"active"}],
 "counts":{"action":0,"inProgress":1,"acceptance":0}}
```

**注意**：这条读数是本轮 B1 三页的首次真实数据验证——事项进入 `in-progress` 分区，收件/进行中/成果三页与侧栏角标会据此显示。

### 6.8.5 仍未解除的门槛：工作区

同一时刻 `activeContext` 仍是 `inactive`，`matterLinks.links` 为空。`prepare-confirm` 的卡上写着：

```json
{"kind":"execution-environment","ref":null,"state":"not-selected"}
```

`sendSessionPrompt` 要求 `workspaceRoot`，而它只能来自 `trustedDefaultWorkspaceRoot(matterRef)`（一条 `isDefault` 且路径非空的 matter-link）。workspace 只能经 `/.sage/workspace/adopt` 采纳，该端点**不接受路径参数**。

**所以「首次 AI 回复」仍差一次人工点击目录选择器。**

### 6.8.6 经验条目（供 pitfalls 参考）

> 预览态/隔离根的「假 HOME」不是自动创建的。凡是报 `invalid-config` 的受控存储，先查 home 目录是否存在且 `realpathSync` 可解析，再查权限是否 0700；不要先怀疑产品逻辑。

## 6.9 端到端跑通（2026-11-06 第四轮，用户完成四步）

### 6.9.1 四步核对结果

| 步骤 | 结果 | 证据 |
| --- | --- | --- |
| 1. trial 重启 | 完成 | `auth.status: signed-in` |
| 2. 接入工作区 | 完成 | 2 个：「创业」`/Users/pray/Downloads/创业`、「LL」`/Users/pray/Downloads/LL` |
| 3. 关联并设默认 | 完成 | `matterLinks.links[0] = { workflowPath: 创业, isDefault: true }` |
| 4. 发送 | **未发生** | `activeContext: inactive`、`sessionChannel: unavailable` |

**第 4 步当时失败的原因**：「关联、设为默认并选择」只建立 link 与 default，**不激活上下文**。还需要点**事项行上的「选择事项」**按钮。这属于 UI 上的两个不同动作，措辞容易混淆——是我上一轮指令表述不清。

补点「选择事项」后：

```json
{"activeContext":{"state":"active","matterId":"matter:90f91943-...","contextGeneration":1},
 "sessionChannel":{"state":"read"}}
```

### 6.9.2 真实 AI 回合：成功

```json
{"sessionId":"session-c1163c67-2533-4aa2-acb1-3548229f7305",
 "lastTurnEnd":"completed",
 "reply":{"endKind":"completed","failed":false,"textLen":125},
 "turnProcess":{"durationMs":2752,"endedAt":1794043681658,"iterations":1,"retries":0},
 "records":15}
```

回复原文：

> 你好！我是你的编码助手，当前工作目录是 `/Users/pray/Downloads/创业`。
> 需要我做什么吗？比如：查看、整理或分析这个目录里的文件 / 写代码、改代码、修 bug / 查资料、做调研 …

模型 `DeepSeek-V41-Flash`，工作区「创业」，**耗时 2.75 秒，0 次重试**。

### 6.9.3 这修正了 6.5 的一个预设

6.5 引用的是**打包版**读数（176.8 / 209.3 / 342.7 s 成功，1 轮 490 s 未结束），据此我写了「可能需 2–6 分钟」。

**本轮实测 2.75 秒完成。** 两者不矛盾，但说明：

- 长尾来自特定条件（打包态 / 特定 provider 路径 / 负载），**不是每轮都慢**；
- 验收指令里那句「别按几十秒判失败」对当前预览态**过严**，但对打包态仍成立；
- 结论应改为：**正常情况下秒级返回；若超过 1 分钟无 `turnEnd`，才按 6.5 的长尾路径排查**。

### 6.9.4 仍未接通的一项：用量

```json
{"usage":{"state":"unavailable","reason":"usage-provider-unavailable"}}
{"budget":{"reserved":{...unavailable},"consumed":{...unavailable},"billed":{...unavailable}}}
```

真实回合跑通后 `usage` 依旧是 `unavailable`。这证实了 6.6.4 的判断：`usage` 没有 provider，与 key 无关。

但同一份 state 里 tokens 是**有的**：

```json
{"sessionChannel":{"state":"read","contextUsage":{"pressureTokens":6335,"contextWindow":1000000}}}
```

所以缺口不是「没有 token 数据」，而是「有数据、没接出去」。**已于同日修复**（ADR-0439，见下）。

### 6.9.6 tokens 接入结果

`UsageTokensStatus` 与 `usageTokens` 字段已落地，与会话头上下文 chip **同源**（都读 `sessionChannel.contextUsage`）。真机读数：

```json
{"usageTokens":{"state":"read","pressureTokens":6335,"contextWindow":1000000,"readAt":"2026-11-07T13:28:09.265Z"},
 "sessionChannel":{"contextUsage":{"pressureTokens":6335,"contextWindow":1000000}}}
```

两处数字一致，不可能互相矛盾。

用量页渲染（真机读取 DOM）：

> **本回合消耗**
> 6335 / 1000000 tokens（上下文窗口）
> 这是模型上下文占用量，来自本机回合投影；它不等于套餐额度，也不代表账单金额。

三条诚实边界：

| 情形 | 呈现 | 禁止 |
| --- | --- | --- |
| 有读数 | 真数字 + 显式「不等于套餐额度」 | 画成百分比或进度条 |
| 缺读数 | `unavailable` + 原因码 | 显示 `0 tokens` |
| 未读取 | 「本回合消耗尚未读取」 | 与 `unavailable` 混为一谈 |

单边缺失仍算 `read`：`contextWindow: null` 时只显示 `6335`，不补零、不写「上下文窗口」。

**仍未接通**：`plan` / `resources`（套餐额度）。tokens 是**上下文占用量**，不是计费 token 数；按量计费仍需厂商账单面。二者在类型上分开（ADR-0439 D1），不得相加或相除。

### 6.9.5 验收口径更新

| 项 | 结论 |
| --- | --- |
| 凭据链路 | **端到端可用**（写入 → 持久 → 被真实请求使用） |
| 真实 AI 回合 | **已证实可用** |
| 事项生命周期（B1） | **首次真实数据验证**：事项落 `in-progress`，名册与分区一致 |
| 用量读数 | 仍不可用（无 provider） |

**残留的 UI 摩擦**（非缺陷，但值得一并改）：

1. 「关联、设为默认并选择」与「选择事项」是两个动作，措辞让人以为前者已包含后者。
2. 事项行「选择事项」按钮的 `aria-label` 带事项名（`选择事项 验证真实回合可用性`），但可见文本只有「选择事项」，两者不一致时自动化难以定位。

## 7. 实施顺序建议

1. **先做方案 A**（可发现性），因为它不改数据通道、风险最低，且能立刻验证 key 是否可用。
2. 用真实 key 跑通一条回合，确认真实 AI 回复。**预期耗时可能 2–6 分钟**（见 6.5），不要用短超时判失败；判据是 `turnEnd` 出现且 `attemptOutcome` 为 `succeeded`，不是「几秒内有字」。
3. 再决定是否做空数据根的事项直达入口。
4. 计费/用量等 provider。

## 8. 明确不做

- 不在仓库任何位置写入 key 字面值。
- 不新增 `/.sage/*` 路由（现有两条已够）。
- 不在 `/.sage/state` 增加凭据字段。
- 不做阻塞式向导。
- 不改 Host 凭据存储形态。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 方案 A 首启引导卡 | **推荐** | 改动最小、复用现有链路、消掉 3 个可发现性缺口 |
| 方案 B 阻塞向导 | 否决 | 凭据服务不可用时会锁死应用；新增状态机超出最小改动 |
| 方案 C 状态投影加字段 | 否决（本轮） | 状态已可从现有 describe 读到；加字段要新解析器 + 测试，收益重复 |
| 直接把 key 写进配置文件 | **严禁** | 违反凭证不落仓库红线；且值只写不可读是既有安全设计 |
| 先做空数据根事项直达 | 延后 | 它是第二道门槛，先解决第一道才能验证 key |

## Consequences

- 正面：新用户一次点击就能到达凭据输入框，不需要先展开模型下拉。
- 正面：不新增数据通道、不新增路由、不改安全边界。
- 负面/代价：仍需一次真实 key 才能验证端到端；缺 key 时引导卡会一直出现（除用户主动「稍后再说」）。
- 负面/代价：空数据根的第二道门槛（工作区 + 事项三必填）仍在，用户配好 key 后还会撞上一次。
- 未决：真实 AI 回复在**打包版**上成功过 3 次（176.8/209.3/342.7 s），但从未在**当前 main 分支的预览态**验证成功过。这是本设计最需要实测的一项。
- 未决：回合长尾（490 s 未结束）是既有间歇问题，与本设计无关但会影响验收观感；验收须按 6.5 的读数口径判，不按墙钟时间判。
- 已证实：DeepSeek 响应体自带 `usage`（tokens），可作为 B2 用量读数的真实来源；但它不是套餐额度，需新 ADR 定义 `tokenTotals` 语义，不能塞进 `plan.remaining/total`。
- 已证实：signed-out 时凭据写入被拒（`identity-refresh-unavailable`）。方案 A 的显示逻辑可在预览态验证，**保存成功必须在 signed-in 态验证**。
- 已证实（6.7）：trial 态无需打包即可激活（`SAGE_TRIAL_MODE=1` + unpackaged），身份转 signed-in，凭据可写、可读回、可持久，且 key 未进仓库。
- 已证实（6.8）：`matter-store-invalid-config` 的根因是预览态假 HOME 目录缺失（`ownedDirectories` 不含 `paths.home`）。修复后 draft create/update/prepare-confirm/convert 四步全通，事项真实进入名册（`in-progress` 分区）。
- **已证实（6.9）：真实 AI 回合跑通**——`lastTurnEnd: completed`、`endKind: completed`、125 字符真实回复、2.75 秒、0 重试。凭据链路端到端可用。
- 已修正：6.5「可能需 2–6 分钟」是打包态读数；当前预览态实测 2.75 秒。超过 1 分钟无 `turnEnd` 才按长尾路径排查。
- 未决：`usage` 仍为 `unavailable`（无 provider）。回合已有真实 tokens，接进投影是下一步最值得做的事。
- 未决：套餐额度（非 token）仍无 provider。
