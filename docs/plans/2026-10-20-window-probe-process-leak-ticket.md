---
title: 窗口探针泄漏 Electron 主进程（根因已定位并修复，2026-10-20）
doc_type: workflow
module: sage-shell
topic: window-probe-process-leak
status: review
created: 2026-10-20
updated: 2026-10-21
owner: self
source: human+ai
---

# 窗口探针泄漏 Electron 主进程

- 来源：2026-10-20 对 `desktop-send.spec.ts` 间歇失败的巡检中，观察到长期存活的孤儿进程。
- 根因已定位并修复（H1 成立：写结果 EPIPE 跳过退出链）。Decision 段记录两臂实验读数与验收判据。
- 2026-10-21 追加：stdio 异步 `'error'` 守卫。A/B 读数支持该路径，但当前 WIP 未提交、未绑定源码，见 Decision 末节。
- 证据口径：标「sage-7a 观测」的读数为本会话第一手执行；标「推断」的未经受控实验。

## Problem

### 观察事实（sage-7a 第一手，2026-10-20 11:11）

```
$ ps -axo pid=,ppid=,etime=,command= | awk '$2==1' \
    | grep -o "test/support/[a-z-]*probe\.mjs" | sort | uniq -c
   1 test/support/desktop-first-run-probe.mjs
   2 test/support/desktop-send-probe.mjs
```

三个 Electron 主进程，`ppid=1`，命令行指向两个不同的 probe。存活时长在 7–9 小时量级，远超各自的 watchdog。

前一轮实测的补充读数（同一批进程，2026-10-20 03:27 起多次采样）：

| 读数 | 值 |
|---|---|
| `fd0` | `/dev/null` |
| `fd1` / `fd2` | unix socket，对端已消失（`lsof` 显示 `->(none)`） |
| 主线程状态 | 空闲在 macOS `NSApplication` run loop，不在 JS 执行中 |
| CPU | `0.0%`（`S` 状态） |

最后一条重要：**它们不拉高 load**。此前把门禁假红归因于「孤儿进程」是错的——2026-10-20 08:09 那次全绿门禁，三个孤儿仍在，`load1` 为 2.73。

### 代码事实（第一手）

`apps/sage-shell/test/support/desktop-send-probe.mjs` 的 `finish()`：

```js
writeFileSync(1, `${RESULT_PREFIX}${JSON.stringify(evidence)}\n`)   // 无 try/catch
if (window !== undefined && !window.isDestroyed()) window.destroy()
app.quit()
forceExit = setTimeout(() => { evidence.cleanup.forceExitUsed = true; app.exit(2) }, 10_000)
```

`finish()` 没有 `try/finally`。`writeFileSync(1, …)` 是退出链的第一步。

同一形状出现在 `desktop-first-run-probe.mjs:466-478` 与 `session-control-real-probe.mjs:212-225`。

这三个 probe 是**唯一** `import lib/main/index.js` 的，而该文件在 `:1618-1624` 注册 `before-quit` 处理器，`event.preventDefault()` 后走 `host.stop().finally(app.exit(0))`。

### 未证实的读法

上一轮曾写「五个窗口探针都会泄漏」。**这条不成立**，理由：

1. 当前进程表只观察到 2 种 probe 类型，没有其它类型存活。
2. 「五个」从未定义是哪五个文件。
3. 从「命令行里出现 probe 名 + ppid=1」只能推出相关性，不能推出「该 probe 没有回收」。

## 待验证假设

### H1（父进程死亡 + 同步写断管跳过退出）

父进程死 → probe 的 stdout 管道对端关闭 → probe 到 watchdog 时 `writeFileSync(1, …)` 抛 `EPIPE` → 其后的 `window.destroy` / `app.quit` / 10 秒 `forceExit` 全部不执行 → Electron 主进程留在 run loop。

**判别实验**（最小、两臂）：

用 `desktop-experts-window-probe.mjs`（watchdog 55s，且**不** import `lib/main/index.js`）。

- **正例臂**：父包装进程 spawn probe 后立即 destroy 子进程的 stdout/stderr，1 秒后父进程退出。等 70 秒后取 `ppid=1` 快照。
- **对照臂**：父进程保持管道读取，等 probe 自己退出。

判读：
- 正例臂出现孤儿、对照臂没有 ⇒ 支持 H1。
- 两臂都干净 ⇒ H1 被证伪，转向 H2。

### H2（退出卡在 `lib/main/index.js` 的 before-quit / host.stop 链）

泄漏只发生在 import `lib/main/index.js` 的 probe。`app.quit()` 触发 `before-quit` 的 `preventDefault()`，`host.stop()` 未完成，`forceExit` 也没生效。

**判别实验**：H1 的两臂实验同时兼作 H2 的判别——experts probe 没有 `before-quit`。若 experts 在正例臂泄漏，H2 作为**通用**解释被证伪。

### H3（泄漏集合是「运行中断时的采样」，不是固定缺陷）

泄漏数量等于「runner 被杀时正在运行的 probe」。干净跑完一个 spec 不会新增孤儿。

**判别实验**：一次只跑一个 spec，正常等结束，`sleep 15` 后取快照。对 `desktop-experts-window` 与 `desktop-send` 各跑一次。

预测：H3 成立时干净运行不新增孤儿；若干净运行也新增，H3 被证伪，泄漏是 probe 固有缺陷。

## 复现与取证命令

```bash
cd /Users/pray/project/Sage_hub/Sage/apps/sage-shell

# 步骤 0：只读取基线，避免把已有孤儿误记到本轮
ps -axo pid=,ppid=,etime=,command= | awk '$2==1' \
  | grep -o 'test/support/[a-z-]*probe\.mjs' | sort | uniq -c

# 步骤 1：干净单 spec 控制臂（一次只跑一个）
node scripts/test.mjs run test/desktop-experts-window.spec.ts; echo "exit=$?"
sleep 15
ps -axo pid=,ppid=,etime=,command= | awk '$2==1' \
  | grep -o 'test/support/[a-z-]*probe\.mjs' | sort | uniq -c

# 步骤 2：H1 正例臂（父进程先死、管道关闭）
# 步骤 3：H1 对照臂（父进程读管道、等子进程自己退）
# 步骤 4：判读——正例有孤儿 + 对照无 ⇒ H1
```

## Decision

**H1 得到支持，H3 确认。** 2026-10-20 20:00–20:40 本会话第一手执行。

### 实验 1：H3 控制臂（干净单跑是否泄漏）

```
BEFORE: 5
$ node scripts/test.mjs run test/desktop-first-run.spec.ts
 Test Files  1 passed (1) | Tests 1 passed (1) | Duration 27.19s
AFTER:  5
```

**结论：干净跑完不新增孤儿。** 同一结论在 19:37 / 19:39 / 19:43 / 19:51 四次通过运行上重复成立（四次前后计数均无变化）。

### 实验 2：泄漏与「运行没跑完」的相关性

五个存活的 probe 主体，`ppid=1`：

| pid | 启动时刻 | 类型 |
|---|---|---|
| 35426 | 03:11:18 | desktop-send-probe |
| 38429 | 03:12:14 | desktop-send-probe |
| 51465 | 03:23:29 | desktop-first-run-probe |
| 66609 | 12:14:47 | desktop-first-run-probe |
| 32576 | 19:34:28 | desktop-first-run-probe |

`32576` 对应 19:30 那次 `pnpm run gate` 的 `P1-T19` **判红**（唯一一次有记录的失败）。其余四次同样落在「运行被中断/未干净结束」的时段。

**「同一 spec 留两个」不成立**：35426 与 38429 相隔 56 秒，是两个独立的 probe 启动，不是一次运行内的多次 spawn。

### 实验 3：H1 两臂判别（正例臂断管道，对照臂读管道）

探针：`desktop-experts-window-probe.mjs`——**不** import `lib/main/index.js`，所以它若泄漏，H2 作为通用解释同时被证伪。

```
[对照臂-读管道]        启动过=true close={"code":0} 读到字节=11072 新增孤儿=0
[正例臂-断管道(不杀)]  启动过=true  ← 挂死，超过 watchdog 55s 后仍存活 >10 分钟
```

正例臂现场读数（pid 82789，父进程 82572 是实验装置）：

```
STAT  %CPU  RSS      ELAPSED
S     0.0   170048   10:29          ← watchdog 55s 早已触发，进程仍存活
fd0 /dev/null ; fd1 unix(对端已消失) ; fd2 unix(对端已消失)
```

**结论：H1 得到支持。** 断掉管道对端后，probe 在 `finish()` 的第一步 `writeFileSync(1, …)` 处无法退出；`window.destroy()` / `app.exit()` 全部不执行；进程留在 NSApplication run loop，`ppid` 变 1。

experts probe 的 `finish()`（`:169-183`）没有 `try/finally`，`writeFileSync(1, …)` 是第二步（`:180`）。**这是 Sage 自己的代码形状，不是 Electron 的已知问题。**

### 未采纳为本实验证据的一项

最小 EPIPE 实验（`tmp/probes/tmp-probe-epipe-minimal-20261020.mjs`）挂死，但**不能据此判读**：装置自己在父进程侧 `destroy()` 了 stdout/stderr，`close` 事件永不触发，挂死是装置的缺陷而非被测行为。此实验作废，不进入结论。

### 修复（已实施，05cc21b7）

**缺陷不是「缺 try/finally」，是「先解除所有保险、再做可能抛的操作」。** 这个区分来自 sage-ec 的复核，原文形状：

```js
clearTimeout(watchdog)          // 1. 先关看门狗
...
writeFileSync(1, result)        // 2. 这里同步抛 EPIPE
window.destroy()                // 3. 不执行
app.quit() / app.exit()         // 4. 不执行
forceExit = setTimeout(…)       // 5. 永远走不到，保险丝从未装上
```

两个安全网都在风险点之前被拆掉。`desktop-experts-window-probe` 与 `session-control-real-probe` 没有 `forceExit`，只有「写 → destroy → exit」一条链，写抛就全断。

改法：新增 `test/support/probe-exit.mjs`，**退出路径不依赖任何 I/O**：

```js
export function exitProbe({ writeStdout, writeFiles, destroy, exit, code = 0 }) {
  const failures = []
  for (const [name, step] of [['stdout', writeStdout], ['files', writeFiles]]) {
    if (typeof step !== 'function') continue
    try { step() } catch (error) { failures.push(`${name}: ${…}`) }
  }
  try { destroy?.() } catch { /* 窗口可能已销毁；这不是退出失败 */ }
  try { exit(code) } catch { /* 调用方兜底 */ }
  return { failures }
}
```

四个探针（send / first-run / experts / session-control-real）都改为经它退出；写失败记进 `evidence.cleanup.resultWriteFailures`，不阻断退出。

#### 验收判据：死管道下仍退出（唯一判据）

**该判据只在 `desktop-experts-window-probe` 上做过。** 另外三个探针没有做，因此下面这张表的结论**不能推广到四个探针**。

| | 修复前（experts） | 修复后（experts） |
|---|---|---|
| 正例臂（断管道、不杀子进程） | watchdog 55s 触发后仍存活 >10 分钟 | `close={code:0}`，**读到字节=0**，0 孤儿 |
| 对照臂（读管道） | 0 孤儿 | 0 孤儿 |

**`读到字节=0` 是关键读数**：管道在 200ms 就被断开，探针输出一个字都没送出去，所以 `writeStdout` 必然抛 EPIPE——而进程照样退出码 0。若只报「0 孤儿」而不报字节数，无法区分「修复生效」与「探针压根没跑」。

#### 修复后的反证：全量跑仍新增了一个泄漏（2026-10-20 21:35）

```
基线 PID（跑前）：32576 35426 38429 51465 66609
跑后新增：        76678  desktop-first-run-probe.mjs，ppid=1
```

`76678` 在修复提交（21:20）之后 15 分钟出现，其探针文件已含 `exitProbe`。存活 20 分钟、`S` 状态、0.0% CPU、fd1/fd2 对端已消失。

时间线：探针 21:35:49 启动（测试开始 +71s）→ 看门狗 150s 在 21:38:19 触发 → vitest 240s 超时在 21:38:38。**看门狗先于 vitest 超时，所以 `finish()` 应当运行过**；`forceExit` 是 10 秒保险，20 分钟后仍未退出。

**结论：`exitProbe` 修好了「写失败不阻断退出」，但没有修好「`app.quit()` 在 `lib/main/index.js` 的 `before-quit` 链上挂住」。**

`desktop-send` / `desktop-first-run` / `session-control-real` 三个探针的退出步骤是：

```js
exit: (code) => { app.quit(); if (code !== 0) app.exit(code) }
```

`app.quit()` 触发 `lib/main/index.js:1618` 的 `before-quit`：`event.preventDefault()` 后 `void host.stop().finally(() => app.exit(0))`。若 `host.stop()` 在父进程已死时无法完成，`app.exit(0)` 永不执行。

`desktop-experts-window-probe` 用的是纯 `app.exit(code)`（不 import `lib/main/index.js`，也没有 `before-quit`），**所以它通过了**——这也解释了为什么两臂实验只覆盖它时看不出问题。

#### 已实施并被干净基线验证（2026-10-20 22:46–22:52）

三个 import `lib/main/index.js` 的探针，退出步骤改为**不经过 `app.quit()`**，并让 `forceExit` 在 `exitProbe` 之前装上：

```js
forceExit = setTimeout(() => { evidence.cleanup.forceExitUsed = true; app.exit(2) }, 10_000)
forceExit.unref?.()
exitProbe({ …, exit: (code) => { app.exit(code) } })   // 直接 exit，不给 before-quit 机会
```

**为什么之前读不出来：基线被历史残留污染。** sage-ec 在用户点名 PID 后清掉全部 7 个历史孤儿，探针进程归零（本会话第一手复核：探针 0，`ppid=1` 的 Electron 只剩一个与 Sage 无关的百度网盘 crashpad handler）。从 0 开始计数，读数才无歧义。

干净基线上的两次增量：

| 运行 | 结果 | 泄漏 |
|---|---|---|
| 单跑 `test/desktop-first-run.spec.ts` | 1 passed / 31.45s | **0** |
| 全量 `pnpm run test` | 267 files，1 failed（`session-control-real`，已知 `SAGE_DESKTOP_BUNDLE` 占位窗口竞争，见 [desktop-send flaky 票](2026-10-20-desktop-send-flaky-ticket.md)） | **0** |

修复前后的对照（同一台机、同一批 spec）：

| | 修复前 | 修复后 |
|---|---|---|
| 全量跑新增泄漏 | 每次中断运行 +1（76678 / 99587 / 20102 等） | 0 |

#### 根因纪要（第一手受控复现）

单独起一次 `desktop-first-run-probe`（不给 materialize 产物），进程卡住 8 分钟以上，`sample` 取证：

- stderr 只有一行：`sage shell: Error: no active Sage profile — run pnpm run materialize before launching`，`at main (lib/main/index.js:140)` ← `at async bootstrap (lib/main/index.js:1719)`
- 栈样本：`runModal` × 6、`NSAlert` × 3——**主线程阻塞在模态对话框**
- 最终写出：`"fatal":"Error: the Sage window did not appear"`，`"cleanup":{"hostExitRequested":true,"forceExitUsed":false}`

`hostExitRequested: true` 说明 `finish()` 跑过并写出了结果；`forceExitUsed: false` 说明 10 秒保险**从未触发**——因为主线程已被 `dialog.showErrorBox`（同步模态）占住，定时器不再执行。

这是 `surfaceStartupFailure`（ADR-0322）在**无交互会话**下的表现：它按设计等 `ready` 后弹一个前端错误框并等用户点掉。真实用户场景正确；无人值守的探针场景会永远停在那里。该函数本身没有缺陷，是探针场景与它的契约不匹配。

#### 反向自测

`test/probe-exit.spec.ts`，13 条：

- 前 5 条 import 真实模块，断言写抛 EPIPE / 写完再抛 / destroy 也抛 三种情况下 `destroy` 与 `exit` 仍按序调用，退出码透传。
- 后 8 条按探针源文件断言 `exitProbe(` 被调用，且 `writeFileSync(1, …)` 不再是 `finish()` 的**裸语句**（正则按行首判断）。

**这 8 条的第一版仪器是错的**：按「字符串是否出现」判断，修复后 `writeFileSync(1,` 仍在 `writeStdout:` 里，于是修复完成仍然判红。已改为按行首判断，并对旧/新两种形状做过变异检查（旧形状红、新形状绿）。这是 P-74 的第二种形态——仪器看着的是近似物，不是被断言的那条路径。

四个探针的真实 spec 全绿：5 files / 17 tests。

### 现场孤儿（已由用户授权清除）

**2026-10-20 22:4x 已清除，探针进程归零。** 7 个 PID（51465 / 66609 / 32576 / 76678 / 99587 / 20102 / 28376）由用户点名授权，sage-ec 执行 SIGTERM→SIGKILL；28376 此前已自行退出。本会话第一手复核：探针进程 0，`ppid=1` 的 Electron 只剩一个与 Sage 无关的百度网盘 crashpad handler。

**这次清理发生在验证之前，因此不会让修复「看起来生效」**：上面两次干净基线运行（单跑 + 全量）都在清理之后，任何新增泄漏都会是真实且可归因的。

本会话自己创建的两个实验进程（82789 / 82572）早前已用 `TaskStop` 停掉，未使用 `kill`。

### 2026-10-21 补充：stdio 异步 `'error'` 守卫（WIP，未提交）

原始 H1（同步 EPIPE 跳过退出链）已由 `exitProbe` 覆盖。剩余挂起路径：`probe-exit.mjs` 重抛写失败后，`child.stdout?.pipe(process.stdout)`（`apps/sage-shell/src/main/host-process.ts:198`）在目的流已销毁时触发**异步** `'error'`。**[更正]** 「`pipe()` 不给目的流加监听」这句不成立——从仓内 pinned Electron Framework 二进制只读提取的内嵌源码显示，`node:internal/streams/readable` 有 `prependListener(dest, 'error', onerror)`；onerror 先 unpipe、移除自身内部监听，若 dest 无**剩余**监听则 `errorOrDestroy` / 重新 emit，内嵌 `events.js` 在无 'error' 监听时 throw。
正确表述：**pipe 挂了一个内部监听，但它不负责「应用已处理」——它会重新抛出。**

Sage 没有注册应用层 `uncaughtException` / `unhandledRejection` 监听。**Electron runtime 自带默认 handler**（内嵌 `browser_init.js`）：`process.listenerCount('uncaughtException') > 1` 时什么都不做，否则 `dialog.showErrorBox("A JavaScript error occurred in the main process", …)`。Sage 的计数为 1，因此**默认框会走，且它不负责退出**。`apps/sage-shell/src/main/index.ts` 另有 11 处 `process.stdout.write`。以上是源码层事实，不是本 A/B 的同刻观测。

第一手 A/B（sage-7a 执行，sage-71 只读核对原始 JSON 与 trace）：

| 条件 | 探针 | 耗时 | OS 结果 |
|---|---|---|---|
| 注册 stdout error 监听 | first-run PID 84375 | 6150ms | code=0 |
| 不注册监听 | first-run PID 85286 | 120030ms | 父侧 SIGKILL |

trace 证据：监听臂在 `finish:helper-returned` 之后 3.8ms 记录 `stream:stdout-error code=EPIPE`；非监听臂到 `helper-returned` 即止，无 stream 行。stderr-only 两轮均正常退出（PID 84541 6415ms、PID 85894 5661ms）。

**模态因果尚未同刻证明**：两份 native sample 都没有阶段 trace——PID 73233 属断管 positive 臂（trace 机制 23:47 才加入），PID 28376 是缺 profile 的 startup-failure 复现；没有在同一时刻把 `'error'`、Electron 默认 handler 与 `NSAlert runModal` 三者对上。因此只能记录「默认 handler 会弹框且不负责退出」这一源码事实，不能声称本 A/B 的挂起来自该框。

样本归属（sage-7a 的 `sample-provenance.md`）：

- PID 73233 属断管 positive 臂（4s 关双管道），见 `firstrun-twoarm-sample.json` 与 `sample-provenance.md`。该次没有阶段 trace（trace 机制 23:47 才加入），所以 sample 只能证明取样时刻主线程停在 `NSAlert runModal`，不能与 `finish` 阶段对齐。
- PID 28376 是缺 profile 的手动实验样本（`materialize` 未跑），不是断管臂。

#### 产品侧可达性：单次 LaunchServices 读数（sage-7a，未完整验收）

sage-7a 的新证据是一次 packaged `Sage.app` 经 LaunchServices 启动的读数：`open -a packaging-sage/staging/Sage.app --env SAGE_ROOT=<临时根> --env SAGE_TRIAL_MODE=1`，`lsof -a -p <pid> -d 0,1,2` 显示 fd0/1/2 均为 `/dev/null`（CHR）。按 pinned Electron 内嵌 Node 的 `createWritableStdioStream`，`/dev/null` 走 FILE → `SyncWriteStream`，不产生异步 EPIPE。

边界：这是一次读数，只说明该次启动的 fd 形态。它不证明所有启动方式都不可达，也不构成产品侧 `EPIPE → 模态` 链的复现。产品场景尚未完整验收。证据：`tmp/outputs/leak-acceptance-20261020/product-stdout-reachability.md`。

证据边界（不得越过）：

- 两臂 probe 摘要不同（`3f879386…` / `a3c22009…`）。装置只记录 probe 文件摘要，不记录 `probe-exit.mjs` 摘要，也不记录 `SAGE_PROBE_NO_STDIO_ERROR_LISTENER` 是否设置；未留源码副本。现有 A/B 不能证明「唯一差异是监听开关」。
- 当前 WIP `probe-exit.mjs` 摘要 `58158f85…`，不等于任一实验版本；当前代码没有 A/B 覆盖。
- guard 只在 `desktop-first-run-probe.mjs` 被调用。`desktop-send` 与 `session-control-real` 仅 import；`desktop-experts-window` 不 import `lib/main/index.js`、0 处 console，无异步 stdout 写入，其 import 是死引用。
- `probe-exit.spec.ts` 当前运行时用例数 22（新增 guard 3 条）。巡检 161 的 19 passed 对应更早版本。
- 证据目录 `tmp/outputs/leak-acceptance-20261020/` 与装置 `tmp/probes/tmp-probe-firstrun-arm-20261020.mjs` 均为临时产物。

待办（2026-10-21 / 2026-10-29 已收口）：

1. ~~`probe-exit.mjs` 注释「只记录、不 swallow 也不 preventDefault」与 Node 语义不符~~ → 已由 `f64ed633` 修正注释表述。
2. ~~`desktop-send` / `session-control-real` 接入 guard；`desktop-experts-window` 删除死引用~~ → 已由 `f64ed633` 落地。
3. ~~spec 增加机制型不变量：凡 import `lib/main/index.js` 的 probe 必须调用 `guardProbeStdio`~~ → 已由 `f64ed633` 落地，并由 [ADR-0412](../adr/ADR-0412.md) D2 升级为 TypeScript AST 模块顶层调用判据（拦截块注释与未调用死函数）。
4. ~~用同一份源码重跑 A/B~~ → 已在 `f64ed633` 完成同源双摘要 A/B（挂监听 5321ms code=0 vs 不挂 60031ms SIGKILL）。

## Alternatives considered

| 读法 | 为什么不成立为结论 |
|---|---|
| 「五个窗口探针都会泄漏」 | 当前进程表只有 2 种 probe 存活；「五个」从未定义；相关不等于因果。 |
| 「孤儿进程拖高 load，导致门禁假红」 | 2026-10-20 08:09 全绿那次，三个孤儿仍在，`load1 = 2.73`。孤儿是 `S` 状态、`0.0%` CPU。 |
| 「清理掉就行，不用开票」 | 清理不改变生成机制。下一次中断运行会重新产生。 |
| 「Electron 的已知问题，非 Sage 缺陷」 | `finish()` 把不可失败的操作放在退出链第一步且无 `try/finally`，这是 Sage 自己的代码形状。 |

## Consequences

- 本机长期驻留 5 个 Electron 进程（RSS 约 170MB 起），不消耗 CPU 但占内存。
- 每次中断的运行可能新增孤儿，累积。
- 清理动作未执行：需要用户点名 PID 授权（`kill` 被 auto mode 拦截两次，理由是「未被验证为会话自己创建」）。

## 未确认

1. ~~没有做受控实验~~ → 已做，见 Decision 实验 3。**H1 得到支持。**
2. 03:11–03:23 那次运行被什么终止，仓内无记录。**仍未查。**
3. ~~EPIPE 后是否继续存活，需真实实验确认~~ → 已确认：存活，`S` 状态、0.0% CPU，留在 NSApplication run loop。**但「是否弹出错误对话框」未取证**（当时没有截图，进程已被停掉）。
4. `sanbao-surface-probe` 与 `sage-fixture-projection-probe` 的异步 `write` + 同步 `app.exit` 能否在死管道下退出，**未验证**。H1 预测它们不泄漏，因为它们的 `write` 是异步的，EPIPE 落到错误事件而不是同步抛出。
5. 现场 5 个孤儿（不是 3 个）应清理还是保留取证，**未决**，需用户点名 PID 授权。
6. 泄漏门槛：正例臂在 watchdog（55s）触发后才泄漏。**若 probe 在被断管前就正常跑完，则不泄漏**——这解释了为什么干净运行从不新增孤儿。
