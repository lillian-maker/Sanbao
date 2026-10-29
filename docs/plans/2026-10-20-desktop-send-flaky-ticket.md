---
title: desktop-send 间歇失败——bundle 占位窗口（待定位写入者，2026-10-20 登记）
doc_type: workflow
module: sage-shell
topic: desktop-send-flaky-bundle-window
status: draft
created: 2026-10-20
updated: 2026-10-20
owner: self
source: human+ai
---

# `desktop-send.spec.ts` 间歇失败：bundle 占位窗口

- 来源：2026-10-20 四次 `pnpm run gate` 中 1 次红，失败固定在 `assertDesktopBundleAvailable()`。
- 本票登记已证实的事实与**尚未取证的最后一环**。**Decision 段待定。**

## Problem

### 门禁读数（sage-7a 第一手）

| 时间 | 结果 |
|---|---|
| 08:14 | 38/38 绿 |
| 10:32 | 40/40 绿 |
| 10:50 | 39/40 红 |
| 10:58 | 40/40 绿 |

红的那次：

```
apps/sage-shell test 失败（退出码 1；load 6.22/7.75/6.13（8 核）；
fseventsd 152%、mds_stores 110%、WebKit.WebContent 29%）
❯ bootstrap src/main/index.ts:1667:2
❯ src/main/index.ts:1739:5
❯ run test/support/desktop-send-probe.mjs:240:3
❯ test/desktop-send.spec.ts:138:41
```

定向单跑该 spec：**31.43s 通过，退出码 0**。单跑不复现。

### 已证实的代码事实

**1. 断言判空。**

```ts
// src/main/desktop-document.ts
import { SAGE_DESKTOP_BUNDLE, SAGE_EXPERT_AVATARS } from './desktop-bundle.js'
export function assertDesktopBundleAvailable(): void {
  if (SAGE_DESKTOP_BUNDLE.length === 0) throw new Error('Sage desktop build is missing. Run the shell build before launch.')
}
```

静态 import ⇒ 值在 `lib/main/index.js` 被 import 时绑定。

**2. `src/main/desktop-bundle.ts` 是占位模块，导出空串。**

```ts
// The renderer build replaces this emitted module with the self-contained desktop script.
export const SAGE_DESKTOP_BUNDLE: string = ''
```

**3. tsc 会把这个占位 emit 到 `lib/main/desktop-bundle.js`，然后 build-renderer 才原子替换。**

```js
// scripts/build-renderer.mjs
const tmpFile = `${outFile}.${process.pid}.${Date.now().toString(36)}.tmp`
writeFileSync(tmpFile, payload)
renameSync(tmpFile, outFile)
```

**4. 实测该窗口存在（sage-7a 第一手复现）。**

单跑 spec 时以 20ms 间隔采样 `lib/main/desktop-bundle.js`：

```
BUNDLE ...354.096 size=879203
BUNDLE ...357.899 size=226      ← tsc 写入占位
BUNDLE ...358.505 size=879203   ← build-renderer rename 回真包
```

窗口宽 **0.606 秒**。226 字节与 tsc 对占位源码的 emit 长度一致。

**5. 每个窗口 probe spec 在 spawn 前都强制重建。**

```ts
// test/desktop-send.spec.ts:124
buildProductionLibrary()   // tsc --build --force + esbuild bundle
```

`build-production-library.ts` 用锁目录序列化**构建**：

```
const lockDir = join(shellRoot, 'lib', '.build-lock')
const LOCK_TIMEOUT_MS = 180_000
```

**6. spec 的超时清理只杀直接子进程。**

```ts
const killer = setTimeout(() => { child.kill('SIGKILL') }, 150_000)
```

没有 `SIGTERM`，没有 `-pid` 组杀。仓库里唯一用 `detached: true` + `process.kill(-pgid)` 的是 `packaged-first-run-probe.mjs`。

### 机制假说

锁保护的是**构建**，不是**读取**。spec A 已经 spawn 了 probe，probe 稍后才 `await import('../../lib/main/index.js')`。此时 spec B 拿到锁、执行 `tsc --build --force`，把 `desktop-bundle.js` 写成 226 字节占位。spec A 的 probe 恰在这一窗口内 import，`SAGE_DESKTOP_BUNDLE` 绑定为空串，bootstrap 抛错。

**最后一环未取证**：10:50 那次失败瞬间，写入者是同 run 的另一 probe spec，还是同仓另一会话的 `build`。两者都能产生同一窗口。

### 决定性实验（sage-7a 第一手，2026-10-20 11:30）

**实验一：并行两个 probe spec + 20ms 采样。**

```
BUNDLE  0.00 size=879203
BUNDLE  4.75 size=226      ← 窗口 1（0.61s）
BUNDLE  5.36 size=879203
BUNDLE  9.10 size=226      ← 窗口 2（0.59s）
BUNDLE  9.69 size=879203
两个 spec 均通过（未撞上 import）
```

**证实：并行 spec 各自触发一次占位窗口，窗口真实存在。**

**实验二：人为拉长窗口（原子写入，20 秒）。**

用 `cp → mv` 原子替换，每 50ms 重写一次占位模块，持续 20 秒，其间跑该 spec：

```
D_EXIT=1
probe stderr: sage shell: Error: Sage desktop build is missing. Run the shell build before launch.
              at bootstrap (lib/main/index.js:1642:5)
Tests 1 failed
```

**这条报错与 10:50 门禁失败是同一条。** 机制已证实。

（第一次用非原子 `printf >` 重做时得到 `SyntaxError: Missing initializer in const declaration`——那是截断到一半的模块，不是本缺陷；原子重做后得到的是正确的判空错误。）

实验后 bundle 已还原为 879203 字节，spec 复跑通过。

**仍缺的一环**：10:50 那次真实失败的写入者身份。机制成立不等于那一次的成因已被归因；它可能是同 run 的另一 spec，也可能是跨会话的 `build`。两者的窗口形状相同。

### 附带发现（独立的取样面问题，已于 ADR-0412 修复）

`orphanLines` 取 `ps -axo pid=,command=` 后按 `line.includes(root)` 过滤。原孤儿根进程的命令行只有 `Electron …/desktop-send-probe.mjs`，**不含 root 路径**；含 root 路径的是它的子进程（host、GPU/renderer helper 的 `--user-data-dir=`）。

**修复（2026-10-29，[ADR-0412](../adr/ADR-0412.md) D3）**：`test/desktop-send.spec.ts`、`test/desktop-first-run.spec.ts`、`test/session-control-real.spec.ts` 在 `spawn` argv 中显式传入 `--sage-probe-root=${root}`，使根 Electron 探针进程自身命令行携带 `root`，并由 `test/probe-exit.spec.ts` 断言钉住。

## 复现与取证命令

```bash
cd /Users/pray/project/Sage_hub/Sage/apps/sage-shell

# 单跑（应通过，用于确认不是必现）
node scripts/test.mjs run test/desktop-send.spec.ts; echo "exit=$?"

# 采样占位窗口大小变化（另开窗口）
python3 -I -c '
import os, time
p = "lib/main/desktop-bundle.js"
last = None
while True:
    try: s = os.stat(p).st_size
    except FileNotFoundError: s = -1
    if s != last:
        print("BUNDLE %.3f size=%d" % (time.time(), s), flush=True)
        last = s
    time.sleep(0.05)
'

# 候选并发复现（待执行，本票只登记设计）
#   同一命令并行跑两个窗口 probe spec，同时每 20ms 采样 bundle 大小；
#   或 probe spawn 后 1s 在同仓执行一次 pnpm run build。
```

失败特征：`spec:138 expect(result.fatal).toBeNull()` 失败，probe stderr 含
`desktop-document.ts:6` / `bootstrap src/main/index.ts:1667` / `desktop-send-probe.mjs:240`。

## Decision

**状态（2026-10-21）**：**已修复并验证**（`a40b2641`）。

- 删除 `src/main/desktop-bundle.ts`，改为 `src/main/desktop-bundle.d.ts`（类型契约，`tsc` 不 emit）+ `src/main/desktop-bundle.js`（源态占位，`tsconfig` 不含 `.js` 且未开 `allowJs`）。
- `scripts/build-renderer.mjs` 新增 `seedDesktopBundlePlaceholder()`：仅在 `lib/main/desktop-bundle.js` 不存在时原子写入占位，已存在时不触碰，随后 esbuild 产物原子 `rename` 覆盖。
- 效果：`tsc --build --force` 不再覆盖 `lib/main/desktop-bundle.js`，0.6s 空串占位窗口消除（20ms 采样 3 轮 0 次 `size=226`，三探针 3 轮全绿）。

## Alternatives considered

| 读法 | 为什么不成立为结论 |
|---|---|
| 「环境负载导致超时」 | 失败是 `fatal` 非空（断言失败），不是超时。三次绿里的负载同样有高有低。 |
| 「测试 flaky，重跑就好」 | 重跑是掩盖。占位窗口是构建链的真实性质，谁在窗口内读谁就失败。 |
| 「锁已经解决了并发」 | 锁序列化**构建**，不保护**读取**。锁持有期间另一个 spec 的 probe 正在 import。 |
| 「把断言去掉」 | 断言是对的：空 bundle 必须拒绝启动。问题在构建与读取的时序。 |

## Consequences

- `pnpm run gate` 从现在起有不确定的失败率，同一份代码可能绿可能红。
- 任何以「gate 绿」为依据的验收，在命中该窗口时失效。
- 跨会话并行工作时风险更高：两个会话各自跑测试就会互相制造窗口。

## 未确认

1. 10:50 那次失败瞬间的写入者身份。
2. probe 从 spawn 到 `import lib/main/index.js` 的精确时延，未测。
3. 03:11/03:12 留下的两棵孤儿进程树是否影响后续运行的负载读数（它们 CPU 0.0%，倾向不影响，未验证）。
4. `finish()` 写 RESULT 遇 `EPIPE` 后跳过 `app.quit`/`forceExit` 的完整链路是推断，未在真实失败进程上验证。
