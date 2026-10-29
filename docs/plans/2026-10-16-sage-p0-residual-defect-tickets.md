---
title: Sage P0 遗留缺陷票（六条，2026-10-15 / 2026-10-17 取证登记）
doc_type: workflow
module: sage-shell
topic: p0-residual-defect-tickets
status: draft
created: 2026-10-16
updated: 2026-10-18
owner: self
source: human+ai
---

# Sage P0 遗留缺陷票（六条）

- 来源：RD-1..RD-4 来自 2026-10-15 的 P0 Phase 1 续作取证；RD-5 来自 2026-10-17 的 dmg-08 真机回合。都在取证中被第一手核实，但**都不在该会话的裁定射程内**，当时只登记未修（`tmp/outputs/tmp-p0-baseline-20261015/PHASE1-PROGRESS.md` 的「未收口的相邻缺陷」）。
- 用户裁定（2026-10-16）：**单开票**。
- 票面状态由本文件承载；执行进度以各票的验证命令输出为准，不以本文文字为准（[ADR-0009](../adr/ADR-0009.md)）。

## 票面公共约定

- 测试一律经 `pnpm --dir apps/sage-shell test`（pinned Electron 43.3.0）。
- 不修改 `vendor/`、`vendor/dsh-desktop.pin`、`.env`、凭据或 `/Applications/Sage.app`。
- 非机械改动必须附一篇 Note + 一篇 ADR（[ADR-0015](../adr/ADR-0015.md)）。
- 一条事实只有一个家：同一结论只写一处，其余位置留链接。

---

## RD-1 · ADR-0352 的 grant 计数与自身分项不符

**Owner**：policy / route writer。**依赖**：无。**Allowed files**：`docs/adr/ADR-0352.md`、`docs/adr/README.md`、`docs/notes/implemented/security/2026-10-15-fresh-root-provisioning-p0-5-t3.md`、`docs/adr/decisions.json`（重生成）。

**状态（2026-10-16）**：~~已落地~~。ADR-0352 正文、机器可读块、README 索引、decisions.json 四者当时已改为「39 条 = 29 表内 + 10 表外惰性」。

**状态（2026-10-18）**：~~历史修复已漂移；当前不通过。~~ **状态（2026-10-29）**：**已修复并由单测锁死**。自 2026-10-16 起 `ACTION_AUTHORITY_TABLE` 已增至 **31** 条 operation（`session.stop` 与 `session.resume` 由表外进入表内，见 `apps/sage-shell/src/main/action-authority-table.ts:54`、`:61`）。当前真实分项：

- 表内：**31**
- 表外非 read：**8**（`attachment.cancel`、`attachment.upload`、`session.clarification.answer`、`session.clarification.withdraw`、`session.correction`、`session.plan-mode.enter`、`actions.prepare`、`generic-action`）
- 读取 grant：**19**
- 合计：**31 + 8 + 19 = 58**

`docs/adr/ADR-0352.md`（`:19`、`:40`、`:107`、`:109`）与 `docs/notes/implemented/security/2026-10-15-fresh-root-provisioning-p0-5-t3.md`（`:22`、`:37`）已对齐为「31 表内 + 8 表外 + 19 读取 = 58」，并由 `apps/sage-shell/test/organization-policy.spec.ts` 的 `RD-1` 用例对 `ACTION_AUTHORITY_TABLE`、`PROJECTION_READ_OPERATIONS`、Note JSON 块与正文表述做零差集机器对账（`13 passed`）。以下 Red 保留为**历史读数**。

**Red**（2026-10-15 第一手核实）：

- `docs/adr/ADR-0352.md:35` 写「当前共 40 条 operation，分为 13 个家族」，但同文件 `:36-48` 的 13 个家族分项相加 = **39**（1+10+8+6+1+4+2+1+2+1+1+1+1）。
- `apps/sage-shell/src/main/action-authority-table.ts` 顶层键 = **29**（`grep -cE "^  '[^']+': Object\.freeze\(\{"`）。
- P0-5-T3 Note 的 JSON `grants` 块 = **39** 条，其中 10 条是表外 operation（`attachment.cancel`、`attachment.upload`、`session.clarification.answer`、`session.clarification.withdraw`、`session.correction`、`session.resume`、`session.stop`、`session.plan-mode.enter`、`actions.prepare`、`generic-action`）。
- 因此 ADR-0352 D2 的「与 `ACTION_AUTHORITY_TABLE` 四维**全等**」表述需要重新校准：样例是表的**超集**，不是等集。
- 同一「40」还派生到 `docs/adr/README.md:359`（索引行）、`docs/adr/decisions.json`（机器可读 D2/D4）、P0-5-T3 Note `:22` 与 `:35`。

**Green**：ADR-0352 的计数与其自身分项、`ACTION_AUTHORITY_TABLE` 实测键数、Note 的 grant 条数四者一致；「全等」改为准确的集合关系表述（超集 + 表外条目点名）；索引与账本随 ADR 正文重生成。

**验收**：给出 `python3` 解析 `ACTION_AUTHORITY_TABLE` 键数与 Note `grants` 数组长度的命令输出；`pnpm run gate` 的 `adr-index` / `adr-note-links` / `adr-agent-records` 三项绿。

**停止条件**：靠改数字让四者表面一致，而不先确定「哪些 operation 是实例级权威的一部分」这一语义问题。

**验收（2026-10-18 追加）**：必须机器对账三者，只改数字不算修复。

1. `ACTION_AUTHORITY_TABLE` 的键集：`grep -cE "^  '[^']+': Object\.freeze\(\{" apps/sage-shell/src/main/action-authority-table.ts` → **31**。
2. P0-5-T3 Note 的 grants operation 集合（`docs/notes/implemented/security/2026-10-15-fresh-root-provisioning-p0-5-t3.md`）与表内键集逐项比对：表内 **31** 全命中、表外 **8** 具名、读取 **19** 独立成组，合计 **58**。
3. ADR-0352 的分项（`:19`、`:40`、`:105`、`:107`）与上述两组一致，不得保留「29 + 10」。
4. 对账脚本必须打印三组集合的差集；差集非空即失败。仅让三方数字相同而集合不同，不算通过。

---

## RD-2 · B1-T4 的「固定版 lib」证据链缺一环

**Owner**：draft custody writer。**依赖**：无。**Allowed files**：`apps/sage-shell/test/draft-custody-dispatch.spec.ts`、`tmp/outputs/` 新证据目录。

**状态（2026-10-18）**：**已修**。`draft-custody-dispatch.spec.ts` 已改为先调用 `buildProductionLibrary()`，再以带新 cache identity 的 dynamic import（`@vite-ignore`）装载 `lib/main/draft-custody-dispatch.js`；顶层静态 import 已移除。三元组读数见本票 Green 节末。`--force` 与跨进程锁的提交链：`0b6f8e8b`（强制构建 + 锁）→ `7d72ca52`（pid 写入窗口与 release 归属）→ `5208e0d5`（空 pid 防护 + compiled-lib 用例 120s 超时）。

**Red（2026-10-15 第一手，2026-10-17 修订）**：

**原 Red 已漂移，不能照抄。** 2026-10-15 记录的是「spec `:5` 的 import 指向
`../src/main/draft-custody-dispatch.js`，**不是** `lib/`」。现行 HEAD 已不同：

- `draft-custody-dispatch.spec.ts:8` **已静态 import** `../lib/main/draft-custody-dispatch.js`；
- `:200-253` 的用例 `runs no-stale-mutation against the compiled lib for settled and failed custodian answers`
  确实对 settled / failed 两类答案执行 compiled lib；
- `git log -S` 指向 `07f75fec`（P0 收口主链）加入该 import；
- 现成输出 `tmp/outputs/p0-5-t2-20261015/rd-2-compiled-lib-no-stale-mutation-20261016.txt`
  记录了该用例通过与其时的 lib hash。

**剩余的真实缺口（三条，均第一手核实）**：

1. **`lib/` 整体被 gitignore**：`git check-ignore -v apps/sage-shell/lib/main/draft-custody-dispatch.js`
   → `.gitignore:59:apps/sage-shell/lib/`。故「用例通过」不绑定任何被提交的字节。
2. **test runner 不 build**：`pnpm --dir apps/sage-shell test` 不跑 `tsc`。
   用例跑的是**上一次 `build` 留下的** `lib/`，与当前 `src/` 可能不同代。
3. **ESM 静态 import 在 test body 之前求值**：即使用例体内调用 `buildProductionLibrary()`，
   模块早已按旧字节装载。**在 test body 里 build 不能修好这一条**。

三者叠加后，「跑了 compiled lib」只证明「跑过某个 lib」，不证明「跑过由当前 HEAD 构建的 lib」。
这就是「证据链缺一环」的准确形态。

**Green**（三条同时成立才算）：

- 先执行 `buildProductionLibrary()`，**再**以带新 cache identity 的 dynamic import 装载
  compiled module（或由独立新进程在 build 之后加载）。
- 输出绑定三元组：`HEAD` commit、`src/main/draft-custody-dispatch.ts` 的 sha256、
  构建后 `lib/main/draft-custody-dispatch.js` 的 sha256。
- 记录该命令的退出码，且该退出码来自构建之后的实际执行。

**验收**：给出完整命令与输出；输出里的 lib hash 与构建后
`shasum -a 256 apps/sage-shell/lib/main/draft-custody-dispatch.js` 逐字一致；
且能从输出证明该 hash 是**本次构建产物**而非上一次残留（例如构建先删 `lib/`，或记录构建时刻）。

**停止条件**：

- 以「摘要一致」充当「跑过 lib」。
- 在 test body 内调用 build 后继续使用顶层静态 import 的模块。
- 以 gitignored 的 `lib/` 存在为准，而不核它是否由当前 HEAD 构建。

**Green 读数（2026-10-18，P1-T48）**：

- 命令：`node scripts/test.mjs run test/draft-custody-dispatch.spec.ts`（cwd `apps/sage-shell`）→ `Test Files 1 passed (1)`、`Tests 7 passed (7)`，退出码 `0`。
- 三元组：
  - `HEAD` = `1fc389f1eeacc084ab0175cc09fbc07774386932`（`1fc389f1`）
  - `src/main/draft-custody-dispatch.ts` = `08176b470cc296b5887998a3fb186a15e8b2f7fb06778637abd5a7600aa4a046`
  - `lib/main/draft-custody-dispatch.js` = `cd28125610143b02badf3a80d32825e623f2fb603d14e92e01a713441a7841de`
- 产物归属证明（不止「跑绿」，两条判据互补）：

  **订正（2026-10-18，对抗复核推翻）**：下附的初版「可复核判据」是**错的**，原文保留在判据 1 里，让读者看到订正前后。

  1. **~~可复核判据~~（作废）**：初版写「`runOrThrow` 不吞退出码 ⇒ 本 spec 通过即证明本次运行内构建执行过且成功」。**该推理不成立**：`tsc --build tsconfig.json` 不带 `--force` 时是**增量**构建，产物齐全且比输入新时输出 `is up to date` 并**不 emit**，退出码仍为 0。实测（cwd `apps/sage-shell`）：

     ```
     $ node node_modules/typescript/bin/tsc --build tsconfig.json --dry --verbose
     20:50:54 - Project 'tsconfig.json' is up to date because newest input
                'src/main/draft-custody-dispatch.ts' is older than output 'lib/protocol.js'
     ```

     隔离实验（临时项目，四步）确认 tsc 的判据是「输入 mtime vs `tsbuildinfo`」，**不看产物内容**：

     | 状态 | tsc 结论 |
     |---|---|
     | 产物存在、输入更旧 | `up to date`，不 emit |
     | 产物存在但被篡改 | `up to date`，不 emit（内容坏了也不管） |
     | 产物被删除 | `would build` |
     | 输入 mtime 更新 | `out of date`，重建 |

     所以准确表述是：**spec 通过 ⇒ 构建步骤退出码为 0**；它不证明本次 emit 过，只证明「若需要重建，重建也成功了」。

  2. **该文件的真实产物来源只有 tsc 一半**：`scripts/build-renderer.mjs:45-47` 只写 `lib/product/app-bundle.js` 与 `lib/main/desktop-bundle.js`，不产出 `lib/main/draft-custody-dispatch.js`。因此对这个文件而言，「构建成功」等价于「tsc 成功」，而 tsc 可能是 no-op。

  3. **残余缺口（已被他人修复）**：`test/support/build-production-library.ts` 已由 `0b6f8e8b` 改为 `tsc --build tsconfig.json --force`，并加跨进程目录锁。代价实测：递增 0.09s vs `--force` 4.24s（各 3 次取样一致），调用点 9 处。该锁初版的两处竞态（pid 写入窗口被判 stale、release 不核 owner）已由 `7d72ca52` 修复；空 pid 读取（`Number('') === 0` 被当成死进程）由 `5208e0d5` 补上。三处并发验证：3 个进程各跑一次强制构建 → 3× `built ok`，无锁残留。另：`--force` 使 `draft-custody-dispatch.spec.ts` 的 compiled-lib 用例超过 vitest 默认 5s 超时，已显式设为 120s。并发双 spec（draft-custody + session-control-real）→ 双绿、exit 0、无锁残留。
  4. **产物重建取证**（一次性，中间态仍在盘上可复核）：先把 `lib/main/draft-custody-dispatch.js` 移到仓库根 `tmp/scratch/tmp-rd2-prior-lib-20261018.js`，再跑同一命令。可复核命令与输出：

     ```
     $ shasum -a 256 tmp/scratch/tmp-rd2-prior-lib-20261018.js apps/sage-shell/lib/main/draft-custody-dispatch.js
     cd28125610143b02badf3a80d32825e623f2fb603d14e92e01a713441a7841de  tmp/scratch/tmp-rd2-prior-lib-20261018.js
     cd28125610143b02badf3a80d32825e623f2fb603d14e92e01a713441a7841de  apps/sage-shell/lib/main/draft-custody-dispatch.js

     $ stat -f '%Sm  %N' -t '%F %T' tmp/scratch/tmp-rd2-prior-lib-20261018.js apps/sage-shell/lib/main/draft-custody-dispatch.js
     2026-10-18 13:02:45  tmp/scratch/tmp-rd2-prior-lib-20261018.js
     2026-10-18 13:05:13  apps/sage-shell/lib/main/draft-custody-dispatch.js
     ```

     移走的那份是跑 spec 前 `lib/` 的旧字节；`lib/` 那份由 spec 重建，mtime 晚 2 分 28 秒。两者 hash 相同 ⇒ 该 hash 由当前 `src/` 决定，且本次运行确实重新构建过它。
- `npx tsc --noEmit` → 退出码 `0`。
- 一处实现细节：Vite 拒绝变量动态 import（`Unknown variable dynamic import`），需 `/* @vite-ignore */` 才能让 specifier 作为运行期值解析。

---

## RD-3 · A2-T1 的 API 面表述过窄

**Owner**：会话主链 writer。**依赖**：无。**Allowed files**：`tmp/outputs/tmp-p0-baseline-20261015/PHASE1-PROGRESS.md`、`docs/plans/2026-10-14-sage-ai-session-and-rea-p0-plan.md`、A2 相关 Note。

**状态（2026-10-18）**：**已落地**。`docs/plans/2026-10-14-sage-ai-session-and-rea-p0-plan.md:85` 现写作「pin 0.2.0-rc.2 本次可用的读路径是 `open` → `handle.read`（→ `handle.close`）；不存在 `readFrom`」，正是本票 Green 要求的表述。验收所需的方法清单输出已在 `tmp/outputs/tmp-p0-baseline-20261015/a2t1-a2t2-evidence.md:11-12`：`lib/types/index.d.ts:110/124/136/151/157` 的 `create`/`open`/`flush`/`stat`/`list` 五方法，`handle.d.ts:54-105` 的 handle 面，`rg readFrom` 零命中。

**Red**（2026-10-15 第一手核实）：

- PHASE1-PROGRESS.md 与相关文档写「pinned runtime 实证：`readFrom` 不存在（0.2.0-rc.2 只有 open/read）」。
- 第一手读 `packaging-sage/staging/installed-copy/Sage.app/Contents/Resources/sage-profile-template/profile/node_modules/@deepseek-ai/dsh-session-persistence/lib/types/`：service 面含 `create` / `open` / `flush` / `stat` / `list`；`read` / `flush` / `close` 属 `SessionHandle`（`handle.d.ts:75` / `:99` / `:105`）。
- 故「只有 open/read」若指完整 service API 则失真。

**Green**：表述改为「**本次可用的读路径**是 `open` → `handle.read`（→ `handle.close`）」，不声称整个 service API 只有两个方法；A2-T1 的核心结论（`readFrom` 不存在）保持不变。

**验收**：给出 `lib/types/index.d.ts` 与 `handle.d.ts` 的方法清单输出。

**停止条件**：把「某条路径可用」写成「API 面只有这些」。

---

## RD-4 · gate 的负载读数只在超时路径给出（P-11 声明与实现不一致）

**Owner**：门禁 writer。**依赖**：无。**Allowed files**：`scripts/lib/run-script.mjs`、`scripts/gate.mjs`、`scripts/lib/run-script.test.mjs`。

**状态（2026-10-18）**：**已落地**，走 Green 路径 1（补实现，不是改声明）。`scripts/lib/run-script.mjs:120-136` 的非超时失败分支同样附 `当时读数：${readMachineLoad()}`；`readMachineLoad` 输出 load 均值、核数与占 CPU 前 5 进程（`:44-69`），读不到时明写「取不到」。`scripts/gate.mjs:3066-3071` 的 `commandFailure` 把 `result.note` 打进取证行，`runSageShellQuality`（`:3074-3086`）经 `runScript` 拿得到它。`scripts/lib/run-script.test.mjs` 有 4 条 RD-4 用例（`:174`、`:191`、`:205`、`:214`）。故意造红的验收输出在 `tmp/outputs/p0-5-t2-20261015/rd4-deliberate-red-gate-20261016.log`：`apps/sage-shell test 失败（退出码 1；当时读数：load 8.74/5.26/3.75（8 核）；占 CPU 前 5：…）`。

**Red**（2026-10-15 第一手核实）：

`docs/pitfalls-playbook.md:333-335` 的 P-11「已落地机制」声称 `scripts/lib/run-script.mjs` 会在负载敏感判据报红时打出 load 均值、核数与占 CPU 最高的进程，使「环境假红」与「代码真红」在输出上不再同形。实测实现射程：

| 环节 | 位置 | 行为 |
|---|---|---|
| `readMachineLoad()` 唯一调用点 | `scripts/lib/run-script.mjs:112` | **仅在超时分支内**（`error.killed === true \|\| error.code === 'ETIMEDOUT'`） |
| 非超时失败路径 | `scripts/lib/run-script.mjs:114-125` | note 只有三种：maxBuffer / 被信号终止 / `undefined`。**不含负载读数** |
| `describeTestRunFailure` | `scripts/lib/run-script.mjs:150-165` | `code === 124` 时才附 `machineReadingOr(result)`；服务的是 `runNodeTestFile(s)` 的 `node --test` 路径（`gate.mjs:2770`、`:3017`） |
| `runSageShellQuality()` | `scripts/gate.mjs:3033-3045` | 每步失败走 `commandFailure()`（`:3025-3030`），只取 stdout/stderr 末 8 行 + 退出码。**不经过 `describeTestRunFailure`** |

后果：`sage-shell-quality`（Electron window probe 的宿主）在 vitest 以退出码 1 退出时，gate 报告里没有 load、没有 CPU 前几进程。

**本轮实证**：2026-10-15 共观察到 6 次该路径判红，报告末尾都只有 stack trace；负载回落后均通过。归因只能靠手工 `uptime` + 隔离单跑——那是**纪律守**，不是 P-11 声明的**机制守**。

**Green**：二者取一 ——
1. **补实现**：非超时失败路径也附机器读数（至少 `sage-shell-quality` 这一步）。注意读数应只在该步失败时取，避免给每次绿跑增加成本。
2. **修声明**：若判断「非超时失败不需要读数」，则把 P-11 的机制描述限定为「超时路径」，并同步 `pitfalls-playbook` 的恒真桩突变自测。

**验收**：给出一次**故意造红**的 `sage-shell-quality` 运行输出，其中含 load 与前几 CPU 进程（路径 1）；或 P-11 条目已限定射程且 `gate:pitfalls-playbook` 绿（路径 2）。

**停止条件**：改文档措辞而不改实现，也不改 P-11 的机制声明——那会让「声明与实现不一致」变成「两份都在说谎」。

---

## 依赖与排序

六条**互不依赖**，可并行。原建议顺序：**RD-6 → RD-4 → RD-1 → RD-2 → RD-3 → RD-5**（RD-5 与 C1 会话历史 UI 强相关，应在其前落地）。

**2026-10-29 现状**：**RD-1..RD-5 已全部落地并由单测守住；RD-6 源码修复已落地（`7f050af9`），仅剩重出 DMG 的真机首启腿**——RD-1（`organization-policy.spec.ts` 零差集机器对账 31 + 8 + 19 = 58）、RD-2（P1-T48）、RD-3、RD-4、RD-5（`5ddec07e`）、RD-6（`7f050af9`）均已落地。

- RD-1 已通过：`ADR-0352.md`、P0-5-T3 Note 与 `ACTION_AUTHORITY_TABLE` / `PROJECTION_READ_OPERATIONS` 由 `test/organization-policy.spec.ts` 做集合零差集与四维逐项机器对账。
- RD-6 三条真机验收未运行：并发写入阶段的 `accept-dmg`、重出 DMG 后的新裸根首启、整条打包链重跑。
- RD-3、RD-5 的验收证据是仓内既有读数（`tmp/outputs/` 与 spec），本票未重跑真机腿。

原排序建议 **RD-6 → RD-4 → RD-1 → RD-2 → RD-3 → RD-5** 已执行过一轮，保留作历史；RD-1 需重开验收。

- RD-6 的真机验收最优先：它是本清单里唯一阻断发行路径的缺陷——**条件性竞态**，外部 `.DS_Store`
  写入落在 artifact 树不变扫描窗口内时，新装用户首启失败。同一 dmg-08 在仓内路径的
  fresh root 上首启成功（`accept-dmg passed=true`），故不是必然失败。源码修复已落地，
  真机腿仍缺。
- RD-4 次之：它影响**所有**后续判红的可读性；负载敏感是本机（16GB）的既有环境特征。
- RD-3 最小。
- RD-2 的语义裁定（被测对象是 src 还是 lib）已由修复本身回答：两者都测——src 用于行为，
  lib 用于「编译产物与源码同代」。

---

## RD-5 · `session/page` 的 `throughSeq: -1` 使分页恒空，且掩盖 `beforeSeq` 反向 bug

**Owner**：session / history reader writer。**依赖**：无（但与 C1 会话历史 UI 强相关）。**Allowed files**：`apps/sage-shell/src/main/session-history.ts`、`session-anchors.ts`、`session-edits.ts`、`approvals.ts`、`clarifications.ts`、`model-queue.ts`、`apps/sage-shell/src/host/bridge-endpoints.ts`、对应 spec。

**状态（2026-10-18）**：**已落地**（`5ddec07e`）。`throughSeq: -1` 在 `apps/sage-shell/src/` 已清零（`grep -rn 'throughSeq: -1' apps/sage-shell/src/ | wc -l` → 0）。`throughSeq` 改为可选，省略即「最新 cut」，`host/session-page.ts:276` 用 `request.throughSeq ?? observation.cursor` 解析真实游标。六处断言已改写：三处首请改为省略 `throughSeq`，三处续页改锁解析后的真实 cut（`202` / `14` / `14`）。决策记录：[ADR-0366](../adr/ADR-0366.md) / [Note](../notes/implemented/architecture/2026-10-17-fixed-source-pagination-and-run-window.md)。**出货包 dmg-08 仍含此缺陷**（[ADR-0363](../adr/ADR-0363.md) D4）——修复未进 dmg-08。

### Red（第一手核实：源码 + 活体 + 结构性推导）

**根因 1：`throughSeq: -1` 使 `end = 0`，分页恒空。**

vendored 实现（`@deepseek-ai/dsh-api-session-controller/lib/index.js:1652-1653`）：

```js
function paginate(events, beforeSeq, maxMessages, throughSeq, turnWindow) {
  const end = SessionLogOffset(Math.min(throughSeq + 1, beforeSeq ?? throughSeq + 1));
  …
  return { events: events.slice(cut, end), hasMore: cut > 0 };
}
```

`throughSeq = -1` → `end = Math.min(0, …) = 0` → `slice(cut, 0)` 恒空。

**七处活跃调用点**（**订正 2026-10-18**：原表按行号登记，`5ddec07e` 重构后行号全部失效，改为按符号定位。原表为 2026-10-15 快照，行号仅作历史参考）：

| # | 模块 | 现在的入口符号 | 用途 | 2026-10-15 快照行号 |
|---|---|---|---|---|
| 1 | `main/session-history.ts` | `readRunList`（`./session-run-window.js`） | history `list` | `:233` |
| 2 | `main/session-history.ts` | `readTargetRun`（`./session-run-window.js`） | history `detail`（另带 `beforeSeq`） | `:267` |
| 3 | `main/session-anchors.ts` | `readRunList` / `readTargetRun`（`./session-run-window.js`） | anchors `list` + `locate` | `:76` |
| 4 | `main/session-edits.ts` | `readSessionPages`（`./session-page-chain.js`） | 编辑记录 | `:243` |
| 5 | `main/approvals.ts` | `readSessionPages` + `runWindows` | 审批记录 | `:163` |
| 6 | `main/clarifications.ts` | `readSessionPages` + `runWindows` | 澄清记录 | `:266` |
| 7 | `main/model-queue.ts` | `readSessionPages` + `runWindows` | 模型队列 | `:140` |

定位命令（不依赖行号）：`grep -rn "readSessionPages\|readRunList\|readTargetRun" apps/sage-shell/src/main/`。修复后 `throughSeq: -1` 在 `apps/sage-shell/src/` 已清零，`throughSeq` 的解析收敛到 `host/session-page.ts:276` 的 `request.throughSeq ?? observation.cursor` 与 `main/session-page-chain.ts:103` 的 `options.source?.throughSeq ?? -1`（后者是「尚无游标」的内部哨兵，不再无条件传给 vendor）。

**根因 2：`beforeSeq` 是排他上界，与本地 `seq >= runSeq` 过滤互斥（被 `-1` 掩盖）。**

`paginate` 的 `beforeSeq` 语义是「只返回 `seq < beforeSeq` 的记录」。而调用方随后在本地按
`seq >= input.runSeq` 过滤——见 `session-history.ts:293`
（`if (seq >= input.runSeq) inWindow.push(record)`），`session-anchors.ts` 的 `locate`
（`:111-118`，`readPage(sessionId, input.runSeq)` 后 `runs.find(entry => entry.runSeq === input.runSeq)`）
同模式。两个条件互斥：

```
throughSeq=-1, beforeSeq=24 → end=0  → 返回 seq<0  → 本地要 seq>=24 → 必然空
throughSeq=28, beforeSeq=24 → end=24 → 返回 seq<24 → 本地要 seq>=24 → 必然空
```

**含义：只把 `throughSeq` 改成真实值，`detail` 与 `locate` 仍然恒空。**

**活体确认（dmg-08，2026-10-17）**：同一时刻 `GET /.sage/state` 报
`lastTurnEndEdge = "28:completed"`、`sessionChannel.reply.text` 长 2、attempt `succeeded`，
而 `POST /.sage/session/history {"action":"list"}` 返
`{state:'read', runs:[], hasMore:false, nextBeforeSeq:null}`。run 明明存在。

### 约束：`-1` 在 pinned 语义里是合法值，不得改 vendor

vendor Note `2026-08-18-session-history-and-event-transport.md:176` 明文：

> Every request must carry an explicit `throughSeq`; this value comes from the corresponding
> `session.follow` generation's opening cursor and fixes the read at the same log cut.
> A tail page without `beforeSeq` must end exactly at `throughSeq`, **where `-1` denotes an empty log**.
> `beforeSeq` only selects an older page before that cut and cannot replace the synchronization cursor.

即：**`throughSeq: -1` 是「空日志」的合法表示，不是 vendor 的 bug。**
Sage 侧无条件传 `-1` 才是错——它把一个同步游标常量成了「空」。

**因此修复必须落在 Sage bridge 与调用方**：
`host/bridge-endpoints.ts` 把 `throughSeq` 改为可选，省略时用
`ctx.get('sessionQuery').observeSession(sessionId, { projectionMode: 'none' }).cursor`
解析（`finally` 中 `dispose`），不触发 `follow` 的 cold promote。
**不得修改 pinned vendor。**

### 六处测试把 `-1` 锁死

改调用方会让这些断言红——它们锁的是错误行为。

**订正（2026-10-18）**：下表是 2026-10-15 快照。`5ddec07e` 已把六处全部改写为锁「解析出的真实 cut」，字面 `throughSeq: -1` 在这三个 spec 中已无残留。行号为历史值，不再可信；以 `grep -n 'throughSeq' apps/sage-shell/test/session-history.spec.ts apps/sage-shell/test/session-anchors.spec.ts apps/sage-shell/test/model-queue.spec.ts` 为准（当前只剩三处 `toEqual` 断言，值分别是 `202` / `14` / `14`）。

| 文件 | 行（2026-10-15 快照） | 当时锁定的 payload | 现在锁的值 |
|---|---|---|---|
| `test/session-history.spec.ts` | 89 | `{ sessionId, throughSeq: -1, maxMessages: 400 }` | `{ sessionId, maxMessages: 400 }`——首请省略 `throughSeq`（`:88`） |
| `test/session-history.spec.ts` | 116 | `{ …, throughSeq: -1, maxMessages: 400, beforeSeq: 20 }` | `{ …, throughSeq: 202, beforeSeq: 4, maxMessages: 400 }`（`:111`） |
| `test/session-history.spec.ts` | 157 | `{ …, throughSeq: -1, beforeSeq: 10, maxMessages: 400 }` | `{ …, throughSeq: 14, beforeSeq: 15, maxMessages: 400 }`（`:153`） |
| `test/session-anchors.spec.ts` | 88 | `{ sessionId, throughSeq: -1, maxMessages: 400 }` | `{ sessionId, maxMessages: 400 }`——首请省略 `throughSeq`（`:87`） |
| `test/session-anchors.spec.ts` | 122 | `{ …, throughSeq: -1, maxMessages: 400, beforeSeq: 10 }` | `{ …, throughSeq: 14, beforeSeq: 15, maxMessages: 400 }`（`:120`） |
| `test/model-queue.spec.ts` | 101 | `{ sessionId, throughSeq: -1, maxMessages: 200 }` | `{ sessionId, maxMessages: 200 }`——首请省略 `throughSeq`（`:105`） |

**Green**：这六处断言改为锁「解析出的真实 cursor」而非字面 `-1`；`detail` 与 `locate`
在真实 session 上返回非空；`list` 返回实际 runs。

**验收**：
- 在真实 root 上 `POST /.sage/session/history {action:'list'}` 返回 `runs.length > 0`（当前恒 0）。
- `detail` 返回目标 run 的内容而非 `history-run-not-in-page`。
- 六处 spec 更新后 `pnpm --dir apps/sage-shell test` 全绿。
- **positive control**：先证明仪器能看见非空页（例如对一条已知有内容的 session 断言 `runs.length > 0` 失败 → 修后通过），否则「改绿」可能只是断言放宽。

**停止条件**：
- 用 `throughSeq: 0` 或 `Number.MAX_SAFE_INTEGER` 之类的常量替换 `-1` —— 那只是换一个错常量，
  没有解析真实 cursor。
- 修改 `vendor/` 或 `vendor/dsh-desktop.pin` 来让 paginate 容忍 `-1`。
- 只改断言文本使其通过，而不改调用方。
- 只修 `throughSeq` 而不改 `detail`/`locate` 的分页方向。

---

## RD-6 · 裸 fresh root 首启的条件性失败：`.DS_Store` 写入落在 artifact 树不变扫描窗口内

**Owner**：profile / runtime-artifact-attestation writer。**依赖**：无。**Allowed files**：`apps/sage-shell/src/profile/runtime-artifact-attestation.ts`、`bundled-profile.ts`、对应 spec。

**状态（2026-10-18）**：**已落地**（`7f050af9`），但**验收未完成**。修复把 ambient macOS metadata 移出 artifact subject：`runtime-artifact-attestation.ts:45` 新增 `AMBIENT_METADATA_NAMES`（当前仅 `.DS_Store`），`:696-701` 只容忍 regular file，同名的目录或 symlink 仍 fail closed。决策记录：[ADR-0167](../adr/ADR-0167.md) D7 与 [Note](../notes/implemented/architecture/2026-10-17-ambient-metadata-artifact-subject.md)。dmg-08（`source.commit = 0f888b92`，clean）在本机两次首启均失败；**出货包 dmg-08 含此缺陷**。

**验收未完成（三条，均未运行）**：

1. `accept-dmg` 的并发写入阶段未跑——需要 scan 窗口内注入写入者的真机回合。
2. 未重新产出 DMG 并在新裸根上做首启——当前无包含 `7f050af9` 的安装副本。
3. 整条打包链未重跑（`produce-inputs` → `validate-inputs` → `dmg`）。

修复对 spec 层已验证；真机腿仍缺。不得以源码中的容忍分支替代上述三条读数。

### Red（第一手核实：真机两次 + 受控复现）

**真机读数**（新根 `~/sage-p0-freshroot-20261017`，`mkdir -m 700`，首启前 `ls -A` 计数 = 0，路径无 symlink）：

| 次数 | port | 错误 | 阶段 |
|---|---|---|---|
| 1 | 59210 | `RuntimeArtifactAttestationError: installed runtime artifact set no longer matches its attestation`（`artifact-set-digest-mismatch`） | `runtime-artifact-attestation.js:695` ← `bundled-profile.js:224` |
| 2 | 59211 | `ENOTEMPTY: directory not empty, rmdir '.../bundled-568c77fa-.../node_modules/@mixmark-io'` | `stageTemplateGeneration` 的 `finally` 清理块 |

两次均未出主窗，`GET /json/list` 返回 `[]`，`.sage-generations` 始终为空。

**根因定位（三步，唯一自变量）**：

1. **模板源本身合法**：用应用自身 `inspectInstalledArtifactSet` 直扫
   `Contents/Resources/sage-profile-template/profile`，得
   `artifactSetDigest = sha256:09c1ae99…`、`installerMetadataDigest = sha256:30c8d278…`，
   与 `runtime-artifact-attestation.json` 声明**逐位相等**。失败不在源。

2. **复制后副本不合法**：用与 `bundled-profile.js:224` 完全相同的
   `cp(source, stage, {recursive:true, errorOnExist:true, verbatimSymlinks:true})` 复制，
   源模板 `.DS_Store` 计数 **0**，副本 **4**。删除后 6 秒内又生成 2 个
   （`birth 17:34:18`）。含这 4 个文件时 `artifactSetDigest = sha256:6a458299…`，与声明不符。

3. **它是竞态，不是脏文件**：`scanPaths` 在 `visit()` 里对每个目录取
   `before`/`after` 两次 `lstat` 并比对 `readdir` 结果（`runtime-artifact-attestation.ts:692-700`，
   `sameSnapshot` 比 `mtimeNs`/`ctimeNs`，`:373-377`）。macOS 在新建目录里写 `.DS_Store`
   （目录 `birth 17:30:04` → `.DS_Store` `birth 17:30:04~17:30:16`）落在该窗口内时，
   触发 `artifact-tree-changed`；若写完再扫，则 `.DS_Store` 被哈希进 `entries`，
   与 attestation 不符 → `artifact-set-digest-mismatch`（`:937-941`）。
   第 2 次的 `ENOTEMPTY` 是同一写入者在 `rm -r` 期间重新落文件。

**一处机制更正（2026-10-17 审计）**：本节原写「`inspectInstalledArtifactSetInternal`
再跑两次 `scanOnce` 比对」——**该双扫描只在测试路径**。`inspectInstalledArtifactSet`
（`:779` 定义、`:781` 内部调用）**无生产调用方**，只有 spec 用。
所有生产入口走的都是 `inspectInstalledArtifactSetOnce`（`:760` 定义，`:826` 建、
`:936` 验），单次扫描。**竞态在单次扫描内部的 `visit()` 窗口就成立**，不依赖双扫描。

**为什么既有根没事**：`~/sage-p0-turn2-20261016` 的 generation 内也有 2 个 `.DS_Store`，
但那份 profile 是更早激活的，attestation 覆盖的是写入后的稳定树。新根每次激活都重跑同一竞态。

### 影响面（2026-10-17 独立审计，逐条经对抗验证）

原文只写「首启」。实际同一条校验被 **7 个入口**调用，全部受影响：

| # | 入口 | 位置 | 用户可见后果 | 级 |
|---|---|---|---|---|
| 1 | 打包版首启（fresh install） | `bundled-profile.ts:212` → `:262` verify | 白屏，启动失败 | high |
| 2 | 升级激活（template manifest 不同） | `bundled-profile.ts:197` → `upgradeBundledProfile:296` → `:262` | 启动失败；旧树未换位（verify 在 swap 之前就抛） | high |
| 3 | 事务清理 `finally` 的 `rm` | `bundled-profile.ts:226`（升级同形在 `:321`） | `force` 只压 ENOENT 不压 ENOTEMPTY；**清理抛错会覆盖主错误，也会让成功安装 reject** | high |
| 4 | 打包生产 `produce-inputs` | `produce-inputs.mjs:513` 复制 → `:527` 删 `.DS_Store` | **删除发生在 digest 封印之后**；封印时刻若已有 `.DS_Store`，产物 digest 天然含它 | medium |
| 5 | 打包门禁 `validate-inputs` | `validate-inputs.mjs:318` | 扫描期间落文件 → 打包构建失败 | medium |
| 6 | 启动期 reconcile 采纳 | `profile-reconcile.ts:114` → `verifyAdoptable` | 吞异常后拒绝采纳，孤儿世代无法自动恢复 | medium |
| 7 | 启动期 runtime inventory | `runtime-inventory.ts:405` | 每次读都验一次；`.DS_Store` 在激活面内 → `artifact-attestation-invalid` | medium |

另：`materialize.ts:401`（dev 物化，low）与各 spec（low，不属用户可见流程）。

**不受影响的三处**（已核实，避免误伤）：
- `assertBundledProfileAdmissibleSync`（`bundled-profile.ts:147`）按名容忍 `.DS_Store`
  （`TOLERATED_JUNK_NAMES`，`:111`）—— pristine admission 本身没问题，缺陷在其后的 attestation 扫描。
- `dmg.sh` 无 `.DS_Store` 处理，也不在这里。
- `INSTALLER_METADATA_PATHS`（`:34-37`）已特判两条 `node_modules` 元数据路径，
  是**同一行走访里按名分流的既有先例**——修法可以照此扩，但要注意它分流进
  `installerMetadataDigest` 而非 `entries`，语义不同。

### Green

**行为判据**：

- 在新裸根上（`mkdir -m 700`、pristine、无 symlink）首启出主窗，`.sage-generations` 出现
  `sage-0-1-0-build-1-arm64`，`profile reconcile` 报 `installed` 或 `existing`。
- 同一前提下连续两次首启均成功（证明不是偶发）。
- **positive control**：先在旧版（当前 HEAD）上复现失败，再在同一 root 上验成功；
  不得只凭「新版起来了」宣称修好。

**测试覆盖（2026-10-17 审计实测的缺口）**：

| 现状事实 | 位置 |
|---|---|
| ~~全套 test 中没有任何 spec 在 artifact scan 期间注入并发写入者~~ **2026-10-29 已补齐**：`runtime-artifact-attestation.spec.ts` 与 `bundled-profile.spec.ts` 均注入 1ms 并发写入者 | `bundled-profile.spec.ts` / `runtime-artifact-attestation.spec.ts:427` |
| 相关测试根**全部建在系统 tmpdir 下**，没有 `$HOME` 下的测试根 —— Finder/Spotlight/iCloud 写入者根本不在测试树里 | `test/support/profile-fixtures.ts:21` |
| ~~全套唯一写真实 `.DS_Store` 的用例只验 pristine admission，不验 artifact scan~~ **2026-10-29 已补齐** | `bundled-profile.spec.ts:85`、`:163` |
| ~~没有任何 spec 覆盖事务清理期间的并发写入（真机第 2 次失败正是 `ENOTEMPTY`）~~ **2026-10-29 已补齐**：`bundled-profile.spec.ts` 在 `installBundledProfileTemplate` 全周期向 `bundled-*` 持续写 `.DS_Store` | `bundled-profile.ts:226` / `bundled-profile.spec.ts:163` |
| 没有任何 spec 用 packaged template 或 `app.isPackaged` 真启动；bootstrap 顺序只有字符串下标断言 | `desktop-entry.spec.ts:112` |
| ~~drift 用例只断言泛化 reject，**不锁错误码**；`artifact-*` 错误码在 test 目录零命中~~ **2026-10-29 已补齐**：7 条 drift、4 条 unsafe symlink、伪装目录/软链、非 ambient 新增与特殊节点全部锁定具名 `code` | `runtime-artifact-attestation.spec.ts:306` |
| 有真实 fresh root + 真实 activation（函数级），但 template 是合成的、树规模远小于真实 pnpm 树 | `bundled-profile.spec.ts:20` / `profile-fixtures.ts:65` |

**因此回归测试必须满足**（缺一条即不算修好）：

1. 让写入**落在 scan 窗口内**。窗口结构由 `scanPaths` 的 `readdir` before/after 比较确定
   （`runtime-artifact-attestation.ts:658`、`:692`）。
2. 同时断言：安装成功、pointer/generation 可读、安装后 verify 通过、
   以及**持续写入下 cleanup 不抛 ENOTEMPTY**（`bundled-profile.ts:262`、`:226`）。
3. **保留 tamper 围栏**：scan 期间出现的**非 junk** 新文件仍须 fail closed（`:692`）。

**回归测试不得这样做**（这三种都属于把假绿包装成修复）：

- 只在 attestation 生成**之前**放 `.DS_Store`。今天的 verify 会通过 —— 这是假绿陷阱
  （`runtime-artifact-attestation.ts:671`）。
- 只在 scan 之前**静态**预置 `.DS_Store`。今天会失败，但只加名字忽略名单就能把它变绿，
  而**竞态仍未覆盖**（本清单 :293 的反例）。
- mock 掉 verify/scan，或用「删 `.DS_Store`」「关 Spotlight」的方式取证（:291）。

**一条既有先例可参考**：`packaging-sage/scripts/macos-metadata.mjs:1` 在**打包期**按名删除
`.DS_Store`，证明该写入者在本机 iCloud/Finder 域内是已知问题；运行期 scan **没有复用**该归一化。

### 停止条件

- 用「先手删 `.DS_Store`」或「关掉 Spotlight/Finder 写入」当作修复 —— 那是掩盖，不是修复；
  下一次写入者仍会撞上。
- 把 `.DS_Store` 加进忽略名单后仍保留「两次扫描必须完全相同」的强断言而不处理写入竞态 ——
  只治了症状的一种形态。
- 用 `chmod`/`chflags` 改用户根目录权限来阻止写入。
- 修改 `vendor/` 或 pin 来绕过。

### 与 P0 主线的关系

**这是本清单唯一的发行阻塞项**。它阻断 `P0-5-T4`（需裸根）以及任何需要新根的真机腿。

**但它是条件性的，不是必然失败**：同一份 dmg-08 在 `accept-dmg` 的 fresh root 首启上
`passed = true`（`freshBeforeFirstLaunch = true`，2026-10-17 07:21–07:22 CST），
那个 root 里现在有 6 个 `.DS_Store` 且激活成功 —— 它们落在**已激活的 generation 内**，
是激活之后才被写入的。失败根里的 7 个落在 `.sage-staging/bundled-<uuid>/` 内，
是**事务进行中**写入的。差别在写入落在哪个时间窗，不在 `.DS_Store` 是否存在。

## 与 P0 主线的关系

RD-1 至 RD-5 都**不是** P0 的阻塞项（P0 阻塞项是 [P0-5-T2a/T2b](2026-10-15-sage-p0-closure-execution-plan.md) 与 [P7-O2/O3/O4](../adr/ADR-0354.md)）；**RD-6 是**。它们的共同性质是「**已声明的机制/事实与实测不符**」——按 `pitfalls-playbook` 的分类，这类不做就会成为下一个人踩的坑。

## References

- [P0 收口执行计划](2026-10-15-sage-p0-closure-execution-plan.md)
- [P0 tickets](2026-10-14-sage-ai-session-and-rea-p0-tickets.md)
- [复发故障总账](../pitfalls-playbook.md)
- [ADR-0353](../adr/ADR-0353.md)、[ADR-0354](../adr/ADR-0354.md)
- 取证原始读数：`tmp/outputs/tmp-p0-baseline-20261015/PHASE1-PROGRESS.md` 的「未收口的相邻缺陷」
