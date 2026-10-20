---
title: 窗口探针泄漏 Electron 主进程（待定位，2026-10-20 登记）
doc_type: workflow
module: sage-shell
topic: window-probe-process-leak
status: draft
created: 2026-10-20
updated: 2026-10-20
owner: self
source: human+ai
---

# 窗口探针泄漏 Electron 主进程（待定位）

- 来源：2026-10-20 对 `desktop-send.spec.ts` 间歇失败的巡检中，观察到长期存活的孤儿进程。
- 本票只登记问题边界、第一手读数与定位实验设计。**Decision 段待定，不预设根因。**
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

**待定。** 待定条件：

1. H1 两臂实验完成，EPIPE 假设被证实或证伪。
2. H3 控制臂完成，确认「干净运行是否泄漏」。
3. 定位到具体 probe 与具体退出步骤。

三条齐备前不选定修复方向。不得以「探针不健壮」结案——那只是症状层。

## Alternatives considered

| 读法 | 为什么不成立为结论 |
|---|---|
| 「五个窗口探针都会泄漏」 | 当前进程表只有 2 种 probe 存活；「五个」从未定义；相关不等于因果。 |
| 「孤儿进程拖高 load，导致门禁假红」 | 2026-10-20 08:09 全绿那次，三个孤儿仍在，`load1 = 2.73`。孤儿是 `S` 状态、`0.0%` CPU。 |
| 「清理掉就行，不用开票」 | 清理不改变生成机制。下一次中断运行会重新产生。 |
| 「Electron 的已知问题，非 Sage 缺陷」 | `finish()` 把不可失败的操作放在退出链第一步且无 `try/finally`，这是 Sage 自己的代码形状。 |

## Consequences

- 本机长期驻留 3 个约 1GB RSS 的 Electron 进程，不消耗 CPU 但占内存。
- 每次中断的运行可能新增孤儿，累积。
- 清理动作未执行：需要用户点名 PID 授权（`kill` 被 auto mode 拦截两次，理由是「未被验证为会话自己创建」）。

## 未确认

1. 没有做受控实验。正例臂下 experts probe 是否真的泄漏，未知。
2. 03:11–03:23 那次运行被什么终止，仓内无记录。
3. Electron 主进程在 `EPIPE`（uncaught）后是否显示错误对话框并继续存活，需真实实验确认。
4. `sanbao-surface-probe` 与 `sage-fixture-projection-probe` 的异步 `write` + 同步 `app.exit` 能否在死管道下退出，未验证。H1 预测它们不泄漏。
5. 现场 3 个孤儿应清理还是保留取证，未决。
