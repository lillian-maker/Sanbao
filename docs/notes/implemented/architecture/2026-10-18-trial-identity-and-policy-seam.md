---
title: SAGE_TRIAL_MODE——试用身份与试用策略供给 seam 的实现记录
doc_type: architecture
module: main
topic: trial-identity-and-policy-seam
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: human+ai
---

# SAGE_TRIAL_MODE 的实现记录（ADR-0371）

## Problem

Sage 的产品主链（首个事项 → 工作区 → send）在开发机上需要两样拿不到的东西：真实 OIDC 登录
（每次重启重登、窗口 60–82 分钟过期、需人工在浏览器完成）与手写的
`organization-policy.json`（没有它，任何受保护效果停在 `policy-provider-unavailable`）。

结果是「验证一条产品路径」的成本主要是登录与手写 policy，不是验证本身。P1-T0 就因此被阻塞。

同时必须证明替代物**不会进入生产构建**。

## Decision

用户逐字授权了六条约束。实现按下表落位：

| 约束 | 落点 |
|---|---|
| 1 本地操作员身份替代 OIDC | `index.ts` 在 `trialScope.mode === 'active'` 时对既有 vault 执行 `beginPending()` → `signIn(合成 session)` |
| 2 自动生成的 trial policy | `provisionTrialPolicy` 写 `$SAGE_ROOT/organization-policy.json`，模板 `apps/sage-shell/config/trial-organization-policy.template.json` |
| 3 生产构建拒绝启动 | `bootstrap()` 第一行 `resolveTrialScope`，`refused` → `app.exit(2)`，先于任何路径解析与磁盘写入 |
| 4 窗口常驻横幅 | `TRIAL_BANNER_SCRIPT`，由 main 在 `loadTrustedUrl` 后注入 |
| 5 凭据不落盘 | 合成 session 的 `accessToken`/`idToken` 为空串，`refreshToken` 为 null；`token-vault.ts` 零改动 |
| 6 不放开四项 | caller binding / frame policy / `/plugins` / renderer 路由边界**零改动** |

### 关键设计取舍：不实现平行的 `TrialIdentitySessionManager`

实测 12 个 vault 读取者只需要 `TokenVault` 接口，而该接口在构造上无法持久化（session 在闭包里）。
所以复用同一个 `createTokenVault`，启动时自动 `signIn`。

**`identity-route-gate` 一个字没改。** 它只消费 `ensureFresh()` 的 `state`/`code`；trial 会话走同一条
判定，同样受 `[authenticatedAt, expiresAt)` 窗口约束。`expiresAt` 是远期但**有限**（30 天）——
永不过期会让窗口判定在 trial 下从不执行，等于隐式削弱。

### 横幅为什么由 main 注入

窗口用 `contextIsolation: true` + `sandbox: true` 且**没有 preload**，没有桥可以挂 React 组件；
bootstrap DTO 又是 exact-key 校验（多一个键就 invalid）。main 侧注入是唯一不碰渲染端源码、
不改 DTO、不放宽 webPreferences 形态的路子。横幅 `pointer-events: none`，不可关闭、不挡操作。

### 模板落点

初版放在仓库根 `configs/`，被 `.gitignore:14` 的 `*` 吞掉，干净克隆上不存在。改为
`apps/sage-shell/config/`——该目录已被跟踪（`shell.cordis.patch.yml` 就在那里），且
`!apps/**` 白名单覆盖。

### 打包

`assemble.sh` 增加一行 `ditto`，把模板复制到 `Contents/Resources/trial-organization-policy.template.json`。
生产包永不到达该读取路径（bootstrap 已拒绝 `SAGE_TRIAL_MODE`），但 `SAGE_TRIAL_BUILD=1` 的包需要它存在。

### grant 集合

用户在本会话显式选定「最小集」。模板由源码解析生成，不手写，共 **31 条**：

| effectClass | 条数 | 内容 |
|---|---|---|
| external-write | 2 | `create-matter`、`session.send` |
| local-write | 10 | `draft.{create,update,prepare-confirm,convert}`、`matter.link.{add,remove,default.set,default.clear}`、`session.prepare`、`workspace.adopt` |
| local-read | 19 | 18 个 `PROJECTION_READ_OPERATIONS` + `matter.read` |

**未授予**：`session.stop`/`resume`、`start-attempt`、`matter.admin.*`、`matter.groups.*`、
`session.approval.*`、`session.pending.*`、`session.queue.*`、`draft.cancel`/`reconcile`。

### D7 · 工作区路径可由启动进程的环境提供（P1-T16）

试用模式下 `SAGE_TRIAL_WORKSPACE` 替代原生 picker。替换范围因此从「身份 + policy」扩到三项。

- 只在 `trialScope.mode === 'active'` 生效；否则 `not-trial`，仍开 `dialog.showOpenDialog`。
- 值从 `process.env` 读，`readTrialWorkspace` 只返回 `string | undefined`，不做路径求值。
  该 env 不出现在 HTTP 处理、renderer bridge 或 Host 协议。
- 拒绝该路径等于 `SAGE_ROOT` 自身或其祖先 → `trial-workspace-overlaps-root`。
- 形状校验（`isAbsolute` / `\u0000` / 4096 / `trim`）全部留在 `workspace-adoption.ts` 原处，
  不在此短路——路径形状只有一个判定点。
- `workspace.adopt` 的 grant 判定与 frame/session 一致性检查原样跑在该路径上。

**为什么这不破 plan:283**：红线禁止的是 renderer / 回执自报的 path 成为 trusted root。
这里的来源是启动进程的 OS 环境，由启动 Sage 的人提供，不经页面、不经 HTTP body、不经 Host 回执。

**拒绝通道的形态**：`pickDirectory` 的端口类型从 `Promise<string | null>` 改为
`Promise<PickedDirectory>`（`{ state: 'picked', path } | { state: 'refused', code }`）。
若沿用 `string | null` 把拒绝原因当路径返回，下游 `isAbsolute` 会判成畸形路径并报
`bridge-path-invalid`，真实原因丢失。让拒绝成为类型事实，是唯一不靠约定维持的写法。
代价：`workspace-adoption.spec.ts` 里 17 处 picker 桩需要同步改形。

**symlink 限制与处理**：重叠判定做两次——先 lexical（不碰文件系统，路径尚不存在时也成立），
再在 `realpath` 可用时比较物理路径。原因：本机 `/tmp` 解析到 `/private/tmp`，纯 lexical
比较会把 `/tmp` 判成与 `/private/tmp/sage-root` 无关。候选无法 realpath 时不在本 seam 拒绝，
交给既有的 `workspace-directory-unavailable`。

## Alternatives considered

- **平行 `TrialIdentitySessionManager`**：否决。需要与真实 manager 同步 single-flight / epoch /
  CAS / invalidation 四套语义，等于维护第二份实现；而 vault 已能表达同一事实。
- **在 gate 里加 `if (trial) return fresh`**：否决。直接绕过 `identity-route-gate`，与约束 6 冲突。
- **横幅改 `page.tsx` 或 bootstrap DTO**：否决。`page.tsx` 属并行会话写集；DTO 是 exact-key，
  加键要同时改两处校验与渲染端类型，侵入面远大于 main 侧注入。
- **`expiresAt` 设永不过期**：否决。窗口判定会从不执行。
- **模板留仓库根 `configs/`**：否决。`.gitignore` 的 `*` 吞掉它，干净克隆上没有这个文件——
  spec 在本地绿、在 CI 红。
- **trial policy 跳过加载器直接放行**：否决。trial 与生产的授权语义一旦分叉，
  trial 上能跑的东西在生产上未必能跑，验证价值下降。

## Consequences

正面：

- 开发机上不再需要人工 OIDC 与手写 policy。
- 生产构建有可判据证明的拒绝路径（退出码 2）。
- 身份与策略都走既有加载器与判定，没有平行的第二套语义。

负面 / 显式记账：

- **（P1-T18 修订）构建身份改为产物标记。** 原实现在打包态只看
  `env[SAGE_TRIAL_BUILD] === '1'`。环境变量不是二进制的属性：任何生产 `.app` 带两个变量
  启动就会变成 trial 实例，这个 seam 因此在启动时可被任意移除。现在打包态要求
  `sage-build.json` 的 `product.trialBuild === true` **且** 环境设了 `SAGE_TRIAL_BUILD=1`；
  元数据读不到时 `refused / artifact-not-a-trial-build`（fail closed）。
  **但打包链还没有写这个字段的步骤**，所以今天没有任何包会被判为 trial build ——
  这是有意的 fail-closed 默认，`SAGE_TRIAL_BUILD` 包真正可用前必须先补写入与门禁。
- **（P1-T18 修订）窗口是滚动的；过期不续期。** 原实现的缺口不在「重写」，而在缺少过期判据：
  identity 相同的已有 policy 一律重写，连已过期的也照写，于是任何根都永远有效。现在按三种情形：
  非本 seam 所写 → `foreign-policy-present`；本 seam 所写且**仍在窗口内 → 重写**
  （`validFrom` 取本次 `now`，长期开发根跨重启保持可用）；
  **本 seam 所写但已过期 → `trial-policy-expired`，不续期**。重开试用必须清空该根。
  窗口约束的是「被弃用超过 30 天的根」，不是「使用时长上限」。
- **trial policy 给 `role:owner` 2 条 external-write**（`create-matter`、`session.send`）。
  它不改变代码里的保护，但改变了运行时可走的路径。
- **`SAGE_TRIAL_BUILD=1` 的包若被误发**，设了 `SAGE_TRIAL_MODE=1` 仍会进试用模式。
  本方案不解决误发——那是打包门禁的职责，**尚未加断言**。
- **横幅未在任何真实窗口里验证过**。`executeJavaScript` 的注入点与时机只经类型检查。
- **实机验收未跑通**（见下）。

## 未运行 / 未证明

| 项 | 状态 |
|---|---|
| 全新根启动 → `/.sage/state` 200 → `auth.status='signed-in'` → `activeContext.state='active'` | **未运行**。`preview.mjs` 物化全新根时被并行会话的 `COMPOSED_PACKAGES` 改动阻断：`layout.ts:58` 已非空（`dsh-my-quotes`），seed 的 `pnpm-lock.yaml` 未同步，`pnpm install --frozen-lockfile` 报 `ERR_PNPM_OUTDATED_LOCKFILE` |
| 无 OIDC 弹窗 | **未运行**（同上） |
| 生产构建以 `SAGE_TRIAL_MODE=1` 启动退出码非 0 | **未运行**。需要先有一个打包产物；本仓库当前无 `SAGE_TRIAL_BUILD` 的包 |
| 横幅在窗口可见 | **未运行**（同上） |
| `assemble.sh` 新增的 ditto 行 | **未运行**。未跑打包链 |
| 打包门禁断言「build metadata 无 trial 标志」 | **未实现** |

已运行：

- `npx tsc --noEmit` → 对 `src/` 零错误。
- `node scripts/test.mjs run test/trial-mode.spec.ts test/workspace-adoption.spec.ts`
  → **69 passed**（P1-T16 后；trial-mode 35 条 + workspace-adoption 34 条）。
- `node scripts/test.mjs run test/trial-mode.spec.ts` → **26 passed**（P1-T18 后）。
  覆盖：构建身份（off / unpackaged / trial-build / 两种 refused）、非 `1` 的值不算开启、
  产物标记三态（true / 非布尔 / 元数据缺失）、session facts 的有限窗口、policy 的窗口与
  0600 落盘、外来 policy 拒绝（含不可解析）、**过期 policy 拒绝续期**、
  **产物标记缺失时 fail closed**、模板无自带时间窗、external-write 恰为两条、
  未授予项的负向断言、无重复三元组、模板路径两态与存在性、横幅文案。
- P1-T16 新增覆盖：trial 未启用时不生效、env 有值返回、空串视为未提供、
  等于 `SAGE_ROOT` 拒绝、祖先拒绝、相对路径留给既有校验、**物理路径重叠（/tmp → /private/tmp）**、
  非重叠兄弟目录接受。反证：把重叠检查移除后，等于 root 与祖先两条均返回 `accepted` 而非 `refused`。
- 反证：把 `da8539b5` 的旧 `resolveTrialScope` 逐字复刻后跑新断言，两条均判红
  （旧版把「生产产物 + 两个 env」判为 `active`，新版本要求 `refused`）；
  旧版 `provisionTrialPolicy` 中 `trial-policy-expired` 计数为 0，过期续期用例在旧版上必红。
- 测试口径：一律 `node scripts/test.mjs run`（官方 runner，Electron 43.3.0）。
  plain `vitest run` 对引用 `ELECTRON_RUN_AS_NODE` 的 spec 会假红。

## References

- [ADR-0371](../../../adr/ADR-0371.md)（proposed）
- [ADR-0167](../../../adr/ADR-0167.md)（attestation，不相关但同属 profile 边界）
- `apps/sage-shell/src/main/trial-mode.ts`、`src/main/index.ts`
- `config/trial-organization-policy.template.json`
