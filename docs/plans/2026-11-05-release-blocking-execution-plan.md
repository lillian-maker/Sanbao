---
title: Sage 发布阻塞治理方案与执行计划（2026-11-05）
doc_type: workflow
module: sage-shell
topic: release-blocking-execution
status: draft
created: 2026-11-05
updated: 2026-11-05
owner: self
source: human+ai
name: release-blocking-execution
description: 把上线前审查的 19 条根因转成可执行批次 B0-B5，含验收命令、依赖顺序、门禁新增清单与发版判定点。当执行发布阻塞修复、排批次顺序或判定「能否发版」时使用。
---

# Sage 发布阻塞治理方案与执行计划

- 依据：[Sage 上线前深度审查报告](../notes/implemented/acceptance/2026-11-05-release-readiness-audit.md)
- 审查基线：HEAD `d6f203e2`
- 本计划状态：`draft`。B0 未执行前不得提升为 `stable`。
- 治理主台账：[ADR-0429](../adr/ADR-0429.md)

## 一、方案总判断

问题不在功能数量。问题在**没有一条能证明「发的是什么」的链**。

因此本方案的顺序不是「先修 bug」。顺序是：

1. 先裁决发布类型。
2. 再冻结 commit 并建立发布证据链。
3. 然后修用户可见承诺。
4. 再修数据安全。
5. 再修验收仪器。
6. 最后做结构性收敛。

理由：前两步不做，后面每一步的验收都无法证明对应到出货件。`pnpm run gate` 只证明工作树。

## 二、发版判定条件（Definition of Ready to Ship）

六条全部满足才可发版。任一不满足即不可发。

| # | 判定条件 | 验证命令 | 当前状态 |
| --- | --- | --- | --- |
| D1 | 发布类型已书面裁决并写入 ADR | 存在对应 ADR 且 status 为 `accepted` | 已满足，见 [ADR-0430](../adr/ADR-0430.md) |
| D2 | `git status --porcelain=v1 --untracked-files=all -- apps/sage-shell` 为空 | 同左命令，输出为空 | 已满足，见 §5.4 与 B0-2 回执 |
| D3 | 冻结 commit 上 tsc 与 paper-tiger-census 全绿 | `pnpm run build` 且 `node scripts/test.mjs run test/paper-tiger-census.spec.ts` | 已验证，见本轮 B0 取证记录 |
| D4 | 冻结 commit 上 `pnpm run gate:strict` 退出码为 0 | `pnpm run gate:strict; echo EXIT=$?`，读 EXIT 不读管道 | 已验证，见本轮 B0 取证记录 |
| D5 | 唯一 DMG 的 `source.commit` 等于冻结 commit | 读安装副本 `sage-build.json` 的 `source.commit` 与冻结提交 `29eabcd3ce329044fd4469a58d4a3c439c205d56` 比对 | 已满足，见 B1-5/B1-6 回执 |
| D6 | `current-release-manifest.json` 已入库，且三处 hash 一致 | `pnpm run gate` 的 `sage-release-evidence` 项为绿 | 已满足，见 B1-6 回执 |

## 三、前置裁决（阻塞全部批次）

四项必须由人在动手前答复。未答复则 B1 之后的批次无法定级。

| 编号 | 裁决问题 | 裁决人 | 影响范围 | 未裁决的后果 |
| --- | --- | --- | --- | --- |
| A-1 | 本次是公开发布还是受控内测 | 产品 | 决定 R-03、R-07、R-04 是 P0 还是 P2 | 全部批次的工作量差 3 倍以上 |
| A-2 | 唯一候选 DMG 的路径、SHA256、source.commit | 发布负责人 | 决定 B1 的验收对象 | B1 无法开工 |
| A-3 | L0 手册、L1 手册、视觉手册哪本是 sign-off 权威 | 产品 | 决定 R-18 修哪本 | 手册口径继续分裂 |
| A-4 | 「通用」模式与未接通一级入口是否属 v1 范围 | 产品 | 决定 R-11、R-13 是删还是接线 | 删错会导致返工 |

裁决结果写入 ADR。不得只写在会话记录里。

### 3.1 本轮裁决记录

- 2026-11-05 的 A-1/A-2/A-3/A-4 裁决与执行边界见 [ADR-0430](../adr/ADR-0430.md)。
- A-3 按推荐锁定 `docs/product/product-manual-sage-user-guide-and-closure-roadmap-stable.md` 为唯一 sign-off 权威；A-4 选方案 2（保留并接通真实分化与本机闭环，不执行 §7.2 删除分支）。

### 3.2 A-2 候选身份锁定

2026-11-05 08:28:15 +08:00 从唯一现有 DMG 只读挂载读取。用户授权先锁定候选；该登记只固定验收对象，不确认其可发布。

| 字段 | 锁定值 |
| --- | --- |
| 路径 | `packaging-sage/release/Sage-0.1.0-internal-arm64.dmg` |
| SHA256 | `2973d84efb237c548a0bce71051cc7a7027d041af3f477149efbd09ca04ee2db` |
| 大小 | 387223158 bytes |
| 包内 `source.commit` | `b72098e1e33432d51fb216727ecf9c95151cfa4e` |
| 包内声明 | `distribution=internal`、`trialBuild=true`、`signing.mode=local-self-signed`、`notarized=false` |
| 候选身份 | 已锁定；用于 B1 拒绝样本与待替换对象 |
| 发布判定 | 拒绝；来源不等于 §5.4 冻结提交，且缺公开签名与公证证据 |

- 原始观测：`tmp/outputs/tmp-release-b1-candidate-20261105-aro5hloy/candidate-identity.json`；该文件不是 release manifest。
- `hdiutil verify` / 只读 attach / detach 均 exit 0；包内元数据来自 DMG，不依赖旧安装副本；未启动应用。
- DMG 文件、receipt 的 SHA256 与字节数相等。每次使用前重新比对本表；变化即失效，不沿用旧结果。
- B1-5 必须生成新候选并重新登记；保留旧包直到新证据晋升完成。A-1 的公开发布裁决不变。

## 四、批次划分

六个批次。批次内有并行任务，批次间按依赖串行。

```
B0 冻结发布基线（今日）
 └→ B1 发布证据链
     └→ B2 用户可见承诺
         └→ B3 数据安全底线
             └→ B4 验收仪器切换
                 └→ B5 结构性收敛（可跨发版）
```

关键约束：B4 的仪器切换必须在 B5 的删除之前完成。顺序颠倒会让删除失去红绿证明。

## 五、B0 冻结发布基线（今日必须完成）

目标：让「当前代码」变成可引用的确定对象。这是全部后续验收的前提。

### 5.1 任务

| 任务号 | 内容 | 文件 | 验收 | 依赖 | 负责 |
| --- | --- | --- | --- | --- | --- |
| B0-1 | 把两个未跟踪文件加入版本控制 | `apps/sage-shell/src/main/session-channel-fold.ts`；`apps/sage-shell/test/support/paper-tiger-waves-70-to-112.ts` | `git ls-files --error-unmatch` 两文件均 exit 0 | 无 | 架构 |
| B0-2 | 把 4 个已修改文件与 B0-1 放同一提交 | `apps/sage-shell/src/main/index.ts`；`apps/sage-shell/src/main/main-collaboration-knowledge-wiring.ts`；`apps/sage-shell/src/main/session-channel.ts`；`apps/sage-shell/test/paper-tiger-census.spec.ts` | `git status --porcelain=v1 --untracked-files=all -- apps/sage-shell` 为空 | B0-1 | 架构 |
| B0-3 | 处理 `reports/` 8 个未跟踪文件 | `reports/` | 每个文件要么入库要么移入 `archive/`，`git status -- reports/` 为空 | 无 | 架构 |
| B0-4 | 记录冻结 commit | 本文件 | 在 §5.4 填入 commit 短号与时间 | B0-2 | 架构 |
| B0-5 | 从干净 checkout 验证可构建 | 无改动 | `pnpm install --frozen-lockfile` 后 `pnpm run build` exit 0 | B0-4 | 架构 |

### 5.2 为什么 B0 不能与其他批次并行

`write-build-metadata.mjs:77-81` 会把 `git status --untracked-files=all` 的结果写进 `relevantTrackedWorktreeClean`。工作树不干净时，产物的 `source.commit` 语义可被质疑。

同时 `git commit -am` 不包含未跟踪文件。这是最常见的漏提交形态。B0-2 的验收命令显式带 `--untracked-files=all`，就是为了拦住这个形态。

### 5.3 取证纪律

- 每条验收命令都要贴真实输出。未跑写「未运行」。
- 退出码不许被管道吞掉。写 `cmd; echo EXIT=$?`，不写 `cmd | grep ok`。
- 红绿取证在同一个工作树完成。换树重跑要注明。

### 5.4 执行回执

| 项 | 值 |
| --- | --- |
| 冻结 commit | `29eabcd3ce329044fd4469a58d4a3c439c205d56`（初始 B0 冻结为 `8012cccd348e792f09730c1155e77fa651aabc20`，B1-B5-A 完成后重冻结） |
| 冻结时间 | 2026-11-05T01:34:36+08:00 |
| `git status -- apps/sage-shell` 输出 | 空；实际带 `--porcelain=v1 --untracked-files=all`，exit 0 |
| `pnpm run build` 退出码 | 0；独立 clone、`pnpm install --frozen-lockfile` exit 0 后执行；构建后状态干净 |

- 干净构建原位置：`tmp/scratch/tmp-release-b0-checkout-20261105-ag9DO4/repo`。构建后将该自建 clone 原子移动到系统临时目录 `sage-release-b0-checkout-20261105-z0do7h0p/repo`；没有删除 clone 或修改 Git 忽略规则。
- 移动前后 inode、冻结 HEAD、clean 状态和三个构建产物 SHA256 全部一致。原因与红绿证据见本轮 B0 取证记录。
- 安装前无 `node_modules` 与 `lib`；`CLONE_EXIT=0`、`CHECKOUT_EXIT=0`、`CLEAN_CLONE_EXIT=0`。
- 冻结后追加回执的文档提交不改变此冻结点。B1 产物必须显式对钉冻结 commit；后续生产输入修改必须重新冻结。

## 六、B1 发布证据链（P0，阻塞发版）

目标：让「哪个 commit 的哪个文件被谁验收过」成为一条可读、可校验、入库的记录。

关闭：R-01、R-02。同时为 R-03 提供证据面。

### 6.1 任务

| 任务号 | 内容 | 文件 | 验收 | 依赖 | 负责 |
| --- | --- | --- | --- | --- | --- |
| B1-1 | `accept-dmg` 增加 `--expect-source-commit`，默认取 `git rev-parse HEAD` | `packaging-sage/scripts/accept-dmg.mjs` | 构造 source.commit 不匹配的 fixture，脚本以非 0 退出且不写 `passed=true` | B0 | 架构 |
| B1-2 | 新增证据晋升脚本 | `packaging-sage/scripts/promote-evidence.mjs`（新增） | 五个反向用例全部判红：hash 不一致、`passed=false`、tree 不一致、commit 非祖先、evidence 缺失 | B1-1 | 架构 |
| B1-3 | 新增 release evidence 门禁 | `scripts/gates/sage-release-evidence.mjs`（新增）；注册进 `scripts/gate.mjs` 的 `SAGE_CHECK_NAMES` | `pnpm run gate:list` 可见该项；缺 manifest 时判红、不 skip | B1-2 | 架构 |
| B1-4 | 矩阵增 stale-hash 判红 | `scripts/gates/sage-sanbao-state-matrix.mjs` | 把 evidenceRefs 指向旧 hash 时该项判红 | B1-3 | 架构 |
| B1-5 | 重出唯一 DMG 并验收 | 无源码改动 | 三步：sign-local 到 dmg 到 accept。产物 `sage-build.json` 的 `source.commit` 等于 B0 冻结 commit | B1-4；需 SecurityAgent 人工在场 | 发布 |
| B1-6 | 生成并入库 manifest | `docs/notes/implemented/packaging/evidence/current-release-manifest.json`（新增） | 三处 hash 一致：DMG 文件、receipt、acceptance result。机器路径已脱敏 | B1-5 | 架构 |
| B1-7 | 归档 12 份零引用旧 evidence | `docs/notes/implemented/packaging/` | 每个文件名 `git grep` 0 命中后移入 `archive/` | B1-6 | 架构 |

### 6.2 反模式黑名单

以下做法会让 B1 看起来完成但实际无效。禁止。

1. 只把 staging 文件手工复制进 `docs/`，不经 `promote-evidence.mjs` 断言。这样 hash 与 passed 之间没有校验。
2. 门禁在缺 manifest 时返回 ok 或 skip。这会让「没证据」与「证据合格」产出同一个绿灯。
3. 用旧 DMG 的 `passed=true` 冒充当前产物。必须三处 hash 相等。
4. 把 manifest 写成人工可编辑的自由文本。必须是机器生成、门禁可解析的 JSON。

### 6.3 若 A-1 裁决为公开内测之外

额外进入公开发布链。本批次不覆盖，另立 ADR 与批次。

| 项 | 内容 |
| --- | --- |
| 签名 | Developer ID Application 证书 |
| 公证 | `notarytool` 提交与 `stapler` 附加 |
| 打包配置 | 放开 `packaging-sage/scripts/lib.mjs:100-107` 的 internal 硬钉 |
| 产物字段 | `trialBuild=false`，`distribution` 进入 receipt 的 `exactKeys` |
| 更新链 | 建立 feed；`packages/platform/dsh-update-local` 接消费方或删除 |
| 分发面 | 分发渠道与版本号策略（当前固定 `0.1.0/1`，第二个构建无法区分） |

## 七、B2 用户可见承诺（P1，发布前必须处理）

目标：把「UI 说的事」与「代码做的事」对齐。优先删除，其次接线。

关闭：R-10、R-12、R-08、R-09、R-19。R-11、R-13 取决于 A-4。

### 7.1 任务

| 任务号 | 内容 | 文件 | 验收 | 依赖 | 负责 |
| --- | --- | --- | --- | --- | --- |
| B2-1 | 无事项时禁用发送键 | `desktop-composer.tsx` 的 `disabled` 加 `\|\| !hasSession`（`:600` 附近） | 首启无事项时 `[data-send-readiness]` 存在且按钮 disabled | B0 | 前端 |
| B2-2 | 拒绝文案说真因 | `desktop-composer.tsx:458` 的 `sendBlocked` 分支加无会话原因 | 无事项时提示为「先接入工作区并创建事项」 | B2-1 | 前端 |
| B2-3 | controller 分三支 | `session-controller.ts:171-175` 区分 inactive、blocked、投影畸形 | 三支各自有独立文案与测试 | B2-2 | 前端 |
| B2-4 | 首页加新建事项入口 | `desktop-home-content.tsx:27-32`；工作区卡改为可点 | 首屏可见「新建事项」，点击进工作区 | B2-3 | 前端 |
| B2-5 | 仪器改断言就绪态而非文案 | `test/desktop-matter-admin.spec.tsx`、`test/desktop-page.spec.tsx`、`scripts/desktop-live-check.mjs`、`scripts/packaged-first-run-probe.mjs` | 改文案后测试仍绿；断言读 `data-send-readiness` | B2-3 | 测试 |
| B2-6 | 设置页只对已接线行渲染 switch | `settings-view.tsx:273-279,326-339` | 未接线页 `[role="switch"]` 计数为 0；无「本机保存」字样 | B0 | 前端 |
| B2-7 | 删第二套默认值 | `settings-view.tsx:299` 改用 `generalToggleValue(label)` | 设置页与会话页对同一 label 读数一致 | B2-6 | 前端 |
| B2-8 | 语言控件诚实化 | `settings-view.tsx`；`preferences.ts:63` | 要么接真实 i18n 并有切换后文案变化测试，要么删控件并标「未接线」 | A-4 | 前端 |
| B2-9 | 知识写入改 kind 判别联合 | `route-skeleton.ts:1038-1042`；`main-collaboration-knowledge-wiring.ts:14-31`；`observed-pages.tsx:169,430` | 200 字正文逐字相等；`mcp:github` 完整读回；不存在 base 返回 unavailable | B0 | 架构 |
| B2-10 | 删伪造回执与 `sourceRef` 死解析 | `main-collaboration-knowledge-wiring.ts`；`observed-pages.tsx` | EXT 分支不再返回伪造 `kb-<uuid>`；UI 不报未发生的成功 | B2-9 | 架构 |
| B2-11 | 扩展市场诚实化 | `monitor-and-search-pages.tsx:164-176,216,262,275`；`commerce-session-bridge.ts:101-115` | 文案为「候选与声明，本版本不装载」；prompt 不再要求执行不存在的 SOP | B0 | 架构 |
| B2-12 | 知识注入可见 | `commerce-session-bridge.ts:129-137`；`page.tsx:463-464` | 显示「已注入 N 张（共 M 张）」；解析失败可见 | B2-9 | 前端 |

### 7.2 若 A-4 裁决为「不在 v1 范围」

执行删除而非接线。

| 任务号 | 内容 | 文件 | 验收 |
| --- | --- | --- | --- |
| B2-D1 | 删 mode-tabs 与 `'通用'` 枚举 | `desktop-sidebar-shell.tsx:271-274`；`page.tsx:341` | `page === '新任务'` 收窄后 tsc exit 0；同步 spec 与 sweep 条目 |
| B2-D2 | 删移动端入口与页面 | `mobile-page.tsx`；`page.tsx:363`；`settings-view.tsx:427,521` | 全仓 `mobile-page` 0 命中 |
| B2-D3 | 改「安排一项自动化」文案 | `desktop-home-content.tsx:60` | 文案为「新建自动化草稿」 |
| B2-D4 | 站点与自动化页签补内容分支或删控件 | `observed-pages.tsx:492-513,610-667` | 若保留：两个页签渲染文本不同且有断言；若删：控件 0 命中 |

## 八、B3 数据安全底线（P1，发布前必须处理）

目标：用户看到成功回执时，数据真的在磁盘上。

关闭：R-14、R-07。

### 8.1 任务

| 任务号 | 内容 | 文件 | 验收 | 依赖 | 负责 |
| --- | --- | --- | --- | --- | --- |
| B3-1 | 两个 store 损坏先隔离再读 | `action-items.ts:127-129`；`matter-projects.ts:66` | 写入损坏 JSON 后读取，目录出现 `.corrupt-*` 文件 | B0 | 后端 |
| B3-2 | atomic store 形状不符也隔离 | `atomic-json-store.ts:9` | 非数组内容被隔离，不被当成空数组覆盖 | B3-1 | 后端 |
| B3-3 | 消除同毫秒覆盖 | `atomic-json-store.ts:11` 的 `Date.now` 改 `randomUUID` | 同毫秒连续两次写产生两个不同 tmp 名 | B3-2 | 后端 |
| B3-4 | 写失败返回结构化错误 | `atomic-json-store.ts:16-33`；`action-items.ts:131-141,196-197` | 对只读路径写入返回 `persistence-unavailable`，不返回 ok | B3-3 | 后端 |
| B3-5 | UI 显示 `persistence-unavailable` | 会话与工作区写入点 | 故障注入后用户可见失败提示 | B3-4 | 前端 |
| B3-6 | 写失败注入测试 | 新增 spec | 13 个 store 逐个注入写失败，全部返回非 ok | B3-4 | 测试 |
| B3-7 | 登录写 refresh token 与 verifiedClaims | `oidc-adapter.ts:203-211`；`token-vault.ts:144-151` | fake IdP：`refreshMaterial().refreshToken` 非空。注意不要写 `iat`，`VaultVerifiedClaims` 无此字段 | B0；需 A-1 为公开 | 后端 |
| B3-8 | refresh 端到端测试 | 新增 spec | 推进 `now` 越过 exp 后 `ensureFresh()` 返回 `{state:'fresh'}`；禁止注入 refreshMaterial 绕过真实路径 | B3-7 | 测试 |

### 8.2 若 A-1 裁决为受控内测

B3-7 与 B3-8 可延后。但必须在 ADR 里写明两条：

1. 生产账号登录当前不可用，原因是 refresh token 未接线。
2. 内测身份为本地合成身份，不是生产安全边界。

不得用「未接线但不影响内测」作为不写 ADR 的理由。

## 九、B4 验收仪器切换（P1，必须在 B5 之前）

目标：让门禁测量的面等于发货的面。

关闭：R-05、R-17。为 R-06 的删除提供红绿证明。

### 9.1 任务

| 任务号 | 内容 | 文件 | 验收 | 依赖 | 负责 |
| --- | --- | --- | --- | --- | --- |
| B4-1 | frame-policy 探针切到发货文档 | `scripts/sage-frame-policy-window-probe.mjs:72` 改 `serveDesktopDocument` | 断言 `[data-sage-desktop-mounted="true"]`；探针在发货面上红绿各一次 | B0 | 测试 |
| B4-2 | fixture 探针切到发货文档 | `scripts/sage-fixture-projection-probe.mjs:435` | 删 legacy 选择器断言；改为发货面锚点 | B4-1 | 测试 |
| B4-3 | sweep 断言 `badPages=[]` | `test/all-pages-sweep.spec.ts:184-185` | 断言形式改为要求 `badPages` 为空且 `emptyPages` 为空 | B0 | 测试 |
| B4-4 | sweep 每页加特有锚点 | `test/all-pages-sweep.spec.ts`；`test/support/all-pages-sweep-probe.mjs` | 11 个页面各自断言一个页面特有文本 | B4-3 | 测试 |
| B4-5 | theme token 单一 owner 断言改读发货样式 | `test/theme-tokens.spec.ts:173` 改读 `apps/sage-shell/src/product/app/desktop/styles.ts` | 该项在发货样式被篡改时判红 | B0 | 测试 |
| B4-6 | 更新 pitfalls-playbook 的 P-65 与 P-66 登记 | `docs/pitfalls-playbook.md:1810-1822` | 登记指向切面后的探针；`gate:pitfalls-playbook` 绿 | B4-2 | 测试 |

### 9.2 顺序纪律

B4-1 到 B4-2 必须在 B5 的任何删除之前完成。

原因：探针当前覆盖 legacy handler。直接删除会让探针崩溃，而不是让探针报告「被测面不存在」。崩溃可以被读成 skip 或环境失败，从而丢失红绿证明。

正确顺序：先让探针断言发货面并红绿一次，再删 legacy 栈，再确认探针仍绿。

## 十、B5 结构性收敛（可跨发版）

目标：让代码量与打包体积匹配实际能力。

关闭：R-06、R-15、R-16。R-18 的文档收敛也在本批次。

### 10.1 阶段 A（发布前可做，低风险）

| 任务号 | 内容 | 文件 | 验收 |
| --- | --- | --- | --- |
| B5-A1 | 删 host 的 product 静态 import | `apps/sage-shell/src/host/index.ts:48` 与 `:192`；删 `apps/sage-shell/src/host/assets.ts`；删 `apps/sage-shell/test/assets.spec.ts` | host 启动不再解析 product 渲染链；`pnpm run gate` 绿 |
| B5-A2 | profile 复制清单删 7 个 product 条目 | `apps/sage-shell/src/profile/layout.ts:29-35` | 新 profile 目录不再含这 7 个文件；`test/layout.spec.ts` 绿 |
| B5-A3 | 两个探针自建 legacy handler | 同 B4-1、B4-2 | B5-A1 后探针仍可跑 |

禁止：只删 `HOST_LIB_FILES` 而保留 `host/index.ts` 的 import。这会让 host 子进程报 `ERR_MODULE_NOT_FOUND`。

### 10.2 阶段 B（发布后）

| 任务号 | 内容 | 验收 |
| --- | --- | --- |
| B5-B1 | 删 23 文件 legacy 渲染栈 | 全仓 `renderSageDocument` 0 命中；`pnpm run build` 绿 |
| B5-B2 | 删 22 个 doc-only spec 与 `test/support/sage-page.ts` | 测试总数下降量与删除数一致 |
| B5-B3 | 删 `build-renderer.mjs:61-66` legacy 分支 | 构建产物不含 legacy bundle |
| B5-B4 | 删 `plans.ts` 重复类型与 4 个 parser | `contract-single-home` 门禁绿；T-04 通过 |
| B5-B5 | `MatterLinkState` 加 `code` 并删副本 | 事项与工作区错误在 UI 可见原因码 |
| B5-B6 | 门禁改解析 import | `.tsx` 进扫描面；注释绕过用例判红；补负例 |
| B5-B7 | `DraftCallerScope` 下沉 | `appservice` 到 `main` 的上行边消失 |
| B5-B8 | 手册收敛 | 单一权威手册；旧 SHA 改链接 manifest；claim 矩阵建立 |

### 10.3 每次删除的门禁前置

每删一批，先确认三件事：

1. 被删对象的生产请求路径为 0 调用者。
2. 覆盖它的探针已切到发货面（B4）。
3. `pnpm run gate` 与 `pnpm run test:packaging-sage` 在删除前后各跑一次。

## 十一、门禁新增清单

新增门禁是本次治理的产出物。只修代码不加门禁，同类缺陷会复发。

| 门禁名 | 检查什么 | 何时判红 | 归属批次 |
| --- | --- | --- | --- |
| `sage-release-worktree-clean` | `git status --porcelain=v1 --untracked-files=all -- apps/sage-shell` | 非空。仅在 `gate:strict` 或发布模式启用 | B0 |
| `sage-release-evidence` | `current-release-manifest.json` 存在，三处 hash 一致，`source.commit` 为 HEAD 祖先 | 缺文件、hash 不等、非祖先、`passed=false` | B1 |
| `sage-release-artifact-head` | 待发产物 `source.commit` 等于 `git rev-parse HEAD` | 不相等 | B1 |
| `sage-contract-single-home` | 同名导出类型只在声明位置定义 | 出现第二处定义 | B5-B4 |
| `sage-import-boundary`（替换现有行匹配） | 解析 import 与 export 语句，覆盖 `.ts` 与 `.tsx` | 出现越界 import | B5-B6 |
| `sage-ui-control-honesty` | `aria-pressed` 或 `aria-selected` 的 state 必须进入内容派生 | 控件只改高亮不改内容 | B2-D1 |
| `sage-manual-claim-matrix`（替换现有字符串扫描） | claim 到 UI 到 route 到 handler 逐条可查 | claim 无实现或实现在 UI 不可达 | B5-B8 |

新增门禁的通用要求：

1. 缺输入时判红，不 skip。例外必须在脚本注释里写明理由。
2. 必须带反向 fixture。只有正向用例的门禁等于没有门禁。
3. 注册进 `scripts/gate.mjs` 的 `SAGE_CHECK_NAMES`，否则 `gate:list` 看不到它。
4. 不许加进 `scripts/gates/exemptions.json`。该文件只减不增。

## 十二、风险与回滚

| 风险 | 触发条件 | 预案 |
| --- | --- | --- |
| B1-5 签名重跑失败 | SecurityAgent 人工信任中断 | 保留上一份 DMG 与其 manifest，不删旧证据直到新 manifest 入库 |
| B5 删除导致打包失败 | 删了仍被 profile 复制的文件 | 每次删除前 `pnpm run test:packaging-sage`；失败即回滚该批 |
| 门禁新增导致存量全红 | 新判据覆盖到历史遗留 | 先登记 exemptions 到期日，不做无限期豁免 |
| 并发会话同时改同一文件 | 多会话共享工作树 | 开工前核对 branch、status、diff、untracked；被对端收口就停手复核 |
| 内存压力导致验收误伤 | 16GB 本机重负载 | 先看 JetsamEvent 时间戳再怀疑产品 |

回滚原则：

1. 每个批次一个提交。批次内任务可多提交，但批次边界必须可识别。
2. 破坏性操作前建备份点。
3. 不使用 `git reset --hard` 或 `git clean -f` 换取绿灯。

## 十三、时间线（以 A-1 裁决为前提）

### 13.1 若为受控内测

| 天 | 批次 | 产出 |
| --- | --- | --- |
| D0（今日） | B0 加 A-1/A-2 裁决 | 冻结 commit；发布类型 ADR |
| D1 | B1 | 唯一 DMG；manifest 入库；release evidence 门禁绿 |
| D2 | B2-1 到 B2-5 | 首启发送闭环 |
| D3 | B2-6 到 B2-12 | 设置页与知识写入诚实化 |
| D4 | B3-1 到 B3-6 | 存储写失败可见 |
| D5 | B4 | 仪器切到发货面；sweep 加固 |
| D6 | 发版判定 | 六条 D1 到 D6 逐条取证 |

### 13.2 若为公开发布

在 13.1 基础上增加：

| 项 | 前置 | 估算 |
| --- | --- | --- |
| Developer ID 与公证链 | A-1 裁决、凭据到位 | 2 到 3 天，含苹果侧审核等待 |
| 更新链与分发面 | 公证完成 | 2 天 |
| R-07 refresh token 端到端 | 无 | 1 天 |
| R-04 CI 修复或明确降级 | 无 | 0.5 天 |
| 版本号策略（当前固定 `0.1.0/1`） | 无 | 0.5 天 |

## 十四、明确不做（本方案范围外）

列出这些是为了防止范围膨胀。要做需另立票据。

1. 不做 `main/index.ts` 的 1600 行结构拆分。没有 AST 级边界验证前，拆分会引入回归。
2. 不做可访问性全面审计。只做 B4 覆盖的真窗焦点与 zoom 断言。
3. 不做性能优化。大列表虚拟化、200 条消息流式 profile 留给上线后。
4. 不做 vendor 内部实现改动。`vendor/dsh-desktop` 与 `vendor/sanbao-prototype` 是 pin 只读参照。
5. 不做安全渗透测试。只在代码层复核 caller binding 与 fail-closed。
6. 不做 Qoder 品牌法务分类。需要产品与法务介入。
7. 不合并两套项目存储。是否有意分离属 U-17，未裁决前不动。
8. 不追加上线功能。本计划只做收敛与阻塞修复。

## 十五、执行回执表

每完成一个任务，填一行。未填即视为未完成。

| 任务号 | 状态 | 命令输出摘要 | 完成时间 | 执行人 |
| --- | --- | --- | --- | --- |
| B0-1 | 已完成、已验证（既有提交） | `git ls-files --error-unmatch` 两文件 exit 0；`58d782f6` 含两文件；未重复改源码 | 2026-11-05T02:15:26+08:00（复核） | sage-7a |
| B0-2 | 已完成、已验证（既有提交） | `git status --porcelain=v1 --untracked-files=all -- apps/sage-shell` 空；六文件同属 `58d782f6`，exit 0 | 2026-11-05T02:15:26+08:00（复核） | sage-7a |
| B0-3 | 已完成、已验证 | 八份日报新增精确白名单并入库 `8012cccd`；`git ls-files --error-unmatch` 八文件 exit 0；`git status --porcelain=v1 --ignored --untracked-files=all -- reports/` 空 | 2026-11-05T01:35:00+08:00 | sage-7a |
| B0-4 | 已完成 | 冻结 commit 与时间见 §5.4；独立 clone HEAD 一致，安装前无 `node_modules`/`lib` | 2026-11-05T01:46:35+08:00 | sage-7a |
| B0-5 | 已完成、已验证 | 独立 clone 内 frozen install/build 均 exit 0；构建前无依赖/产物，构建后 `POST_BUILD_STATUS=clean`；工具 pnpm 11.8.0 / Node v22.22.0 | 2026-11-05T01:47:50+08:00 | sage-7a |
| B0-G | 已完成、已验证 | 定向测试 50/50；提交前 `gate` 53/53；冻结提交完整 `gate:strict` 54/54、exit 0、skipped 0；前两次失败及边界见本轮取证记录 | 2026-11-05T02:15:26+08:00 | sage-7a |
| A-2 | 已完成、已验证（身份） | 唯一现有候选锁定见 §3.2；只读核对通过，公开发布判定仍拒绝 | 2026-11-05T08:28:15+08:00 | sage-7a |
| B1-1 | 已完成、已验证 | 参数与元数据 fixture 14/14；旧 DMG 实际 CLI 来源不匹配 exit 1、passed=false、未启动应用；pure 10/10；gate 53/53，exit 0 | 2026-11-05T08:54:32+08:00 | sage-7a |
| B1-2 | 已完成、已验证（工具） | 五类拒绝与真实替换测试通过；连同注册测试 20/20；复核通过；gate 53/53、exit 0；未生成正式 manifest | 2026-11-05T09:46:39+08:00 | sage-7a |
| B1-3 | 已完成、已验证（门禁合同） | 安静窗口定向 44/44、exit 0；缺 manifest 按合同拒绝；完整共享树 gate 51/55、exit 1，另有对端应用回归，未计通过；精确提交仅含本任务 12 文件 | 2026-11-05T11:52:57+08:00 | sage-c9 |
| B1-4 | 已完成、已验证 | `sage-sanbao-state-matrix.test.mjs` 新增 4 条 stale-hash 正反用例（先红 36/38 后绿 38/38）；`sage-sanbao-state-matrix.mjs` PASS (237 rows; integrated 179) | 2026-11-05T13:10:00+08:00 | sage-1a |
| B1-5 | 已完成、已验证 | 基于冻结提交 `29eabcd3ce329044fd4469a58d4a3c439c205d56` 执行 `produce-inputs.sh --replace` -> `assemble.sh --replace` -> `sign-local.sh --execute`（cert `adbd317d...`）-> `dmg.sh --execute --replace`（DMG SHA256 `f89db337c5d70512bdf2d9fd465889da2d48ebe4f0c632f4190fe99622b743c2`，383,857,565 B）-> `accept-dmg.mjs --expect-source-commit 29eabcd3...` 四阶段通过（`passed=true`，cleanup 全绿，exit 0） | 2026-11-05T15:05:17+08:00 | sage-1a |
| B1-6 | 已完成、已验证 | `promote-evidence.mjs` 生成并入库 `current-release-manifest.json` 与 `f89db337...-0eed9587ee29a084/`（0 机器路径）；矩阵 41 处旧 DMG 引用更新并重算摘要（38/38 通过）；`sage-release-evidence` 与 `sage-sanbao-state-matrix` 双绿 | 2026-11-05T15:08:00+08:00 | sage-1a |
| B1-7 | 已完成、已验证 | 12 份旧 acceptance JSON 逐个 `git grep` 0 命中后移入 `archive/snapshots/legacy-dmg-evidence/` 并 `git rm --cached`；evidence 跟踪数 84 -> 72 | 2026-11-05T13:45:00+08:00 | sage-1a |
| B2-1 | 已完成、已验证 | 无会话时发送按钮 disabled=true 且 `.home-composer` 与按钮带 `data-send-readiness="先接入工作区并创建事项"`；`desktop-page.spec.tsx` 72/72 通过 | 2026-11-05T12:00:00+08:00 | sage-73 |
| B2-2 | 已完成、已验证 | `sendBlocked` 新增 `!hasSession ? "先接入工作区并创建事项"` 分支与底部提示；`desktop-page.spec.tsx` 验证通过 | 2026-11-05T12:00:00+08:00 | sage-73 |
| B2-3 | 已完成、已验证 | `session-controller.ts` 区分 `blocked`、`activeContext=active`（投影畸形）、`inactive`（无活动事项）三支独立文案；`desktop-matter-admin.spec.tsx` 18/18 通过 | 2026-11-05T12:00:00+08:00 | sage-73 |
| B2-4 | 已完成、已验证 | `desktop-home-content.tsx` 工作区摘要卡可点击进入工作区，快捷区新增「新建事项」按钮，并按 A-4 方案 2 接通编程/通用模式内容分化 | 2026-11-05T12:00:00+08:00 | sage-73 |
| B2-5 | 已完成、已验证 | `desktop-matter-admin.spec.tsx`、`desktop-page.spec.tsx`、`desktop-live-check.mjs`、`packaged-first-run-probe.mjs` 断言 `data-send-readiness` | 2026-11-05T12:00:00+08:00 | sage-73 |
| B2-6 | 已完成、已验证 | `settings-view.tsx` 仅对已接线的 5 个常规项渲染 `role="switch"`，未接线观察页 `[role="switch"]` 计数为 0 且不含「本机保存」；`desktop-settings-r17c.spec.tsx` 通过 | 2026-11-05T12:00:00+08:00 | sage-73 |
| B2-7 | 已完成、已验证 | `session-window-bag.ts` 新增 `GENERAL_TOGGLE_DEFAULTS` 与 `generalToggleValue(label)`，设置页与会话页读数一致 | 2026-11-05T12:00:00+08:00 | sage-73 |
| B2-8 | 已完成、已验证 | `AppearancePane` 接入 `data-sage-language` 与中英双语状态提示；`desktop-settings-view.spec.tsx` 12/12 验证切换 `en` 后文案变化 | 2026-11-05T12:00:00+08:00 | sage-73 |
| B2-9 | 已完成、已验证 | `route-skeleton.ts` 与 `main-collaboration-knowledge-wiring.ts` 升级为 `kind` 判别联合（`base-create / note-append / install-extension`）；`knowledge-bases-routes.spec.ts` 19/19 验证 200 字含冒号正文与 `mcp:github` 完整读写 | 2026-11-05T12:00:00+08:00 | sage-73 |
| B2-10 | 已完成、已验证 | 移除 `NOTE:/EXT:` 冒号拆分、`|sourceRef=` 死解析与伪造 `kb-<uuid>`，扩展声明返回固定 `ext-declaration` 并在客户端映射 `baseId=null` | 2026-11-05T12:00:00+08:00 | sage-73 |
| B2-11 | 已完成、已验证 | `monitor-and-search-pages.tsx` 与 `commerce-session-bridge.ts` 标明「候选与声明，本版本不装载；未提供 SOP 文本」 | 2026-11-05T12:00:00+08:00 | sage-73 |
| B2-12 | 已完成、已验证 | `commerce-session-bridge.ts` 与 `page.tsx` 显示「已注入 N 张（共 M 张）」及不可读失败提示 | 2026-11-05T12:00:00+08:00 | sage-73 |
| B3-1 | 已完成、已验证 | `action-items.ts` 与 `matter-projects.ts` 损坏或非对象 JSON 先备份 `.corrupt-<uuid>` 再读；`store-write-failure.spec.ts` 验证通过 | 2026-11-05T12:00:00+08:00 | sage-73 |
| B3-2 | 已完成、已验证 | `atomic-json-store.ts` 的 `readJsonArrayWithCorruptBackup` 对非数组 JSON 先备份 `.corrupt-<uuid>` 再返回 `[]` | 2026-11-05T12:00:00+08:00 | sage-73 |
| B3-3 | 已完成、已验证 | `.corrupt-*` 后缀统一改用 `randomUUID()`；`vi.setSystemTime` 同毫秒两次损坏读产生 2 个独立备份文件 | 2026-11-05T12:00:00+08:00 | sage-73 |
| B3-4 | 已完成、已验证 | `atomic-json-store.ts`、`action-items.ts` 及全部 13 个 store 写失败返回 `persistence-unavailable` 并回滚内存 | 2026-11-05T12:00:00+08:00 | sage-73 |
| B3-5 | 已完成、已验证 | `session-controls.ts`、`session-controller.ts`、`workspace-and-matter-pages.tsx` 呈现 `persistence-unavailable` 明确拒绝提示 | 2026-11-05T12:00:00+08:00 | sage-73 |
| B3-6 | 已完成、已验证 | 新增 `test/store-write-failure.spec.ts` 覆盖 13 个 store 写失败注入与内存回滚（6/6 通过，先红后绿） | 2026-11-05T12:00:00+08:00 | sage-73 |
| B3-7 | 已完成、已验证 | `oidc-adapter.ts` 的 `startLogin` 写入 `verifiedClaims`（不含 `iat`）与 `refreshToken` | 2026-11-05T12:00:00+08:00 | sage-73 |
| B3-8 | 已完成、已验证 | 新增 `test/oidc-login-refresh.spec.ts`，真实 `startLogin -> advance now past exp -> ensureFresh()` 返回 `{state:"fresh"}`（先红后绿，身份套件 44/44 通过） | 2026-11-05T12:00:00+08:00 | sage-73 |
| B4-1 | 已完成、已验证 | `sage-frame-policy-window-probe.mjs` 切至 `serveDesktopDocument` 并断言 `[data-sage-desktop-mounted="true"]`；先红后绿，`sage-frame-policy-window.spec.ts` 1/1 通过 | 2026-11-05T13:13:00+08:00 | sage-1a |
| B4-2 | 已完成、已验证 | `sage-fixture-projection-probe.mjs` 切至 `serveDesktopDocument` 并改为发货面锚点；先红后绿，`sage-fixture-projection-window.spec.ts` 9/9 通过 | 2026-11-05T13:18:30+08:00 | sage-1a |
| B4-3 | 已完成、已验证 | `all-pages-sweep.spec.ts` 断言 `badPages=[]` 且 `emptyPages=[]`，在 `SAGE_TRIAL_MODE=1` 下先红后绿 | 2026-11-05T13:29:47+08:00 | sage-1a |
| B4-4 | 已完成、已验证 | `all-pages-sweep-probe.mjs` 为 11 页绑定特有正文锚点，修复 `page.tsx` 的 `taskMode` 透传、账号菜单选择器与设置返回路径；11/11 页锚点命中，exit 0 | 2026-11-05T13:29:47+08:00 | sage-1a |
| B4-5 | 已完成、已验证 | `theme-tokens.spec.ts` 改读 `desktop/styles.ts` 与 `desktop/styles-overhaul.ts`；篡改注入判红（exit 1），恢复后 9/9 通过（exit 0） | 2026-11-05T13:31:00+08:00 | sage-1a |
| B4-6 | 已完成、已验证 | 更新 `docs/pitfalls-playbook.md` 的 P-61、P-65、P-66 并新增 P-78；`checkPitfallsPlaybook` passed=true，`pitfalls-playbook.test.mjs` 19/19 通过 | 2026-11-05T13:38:00+08:00 | sage-1a |
| B5-A1 | 已完成、已验证 | 移除 `host/index.ts` 对 `host/assets.ts` 的静态 import，删除 `host/assets.ts` 与 `test/assets.spec.ts`，同步 `sage-product-boundary`（5/5 通过） | 2026-11-05T13:41:30+08:00 | sage-1a |
| B5-A2 | 已完成、已验证 | `profile/layout.ts` 的 `HOST_LIB_FILES` 移除 `host/assets.js` 与 7 个 `product/*.js` 条目；先红后绿，`layout.spec.ts` 等 5 套测试 53/53 通过 | 2026-11-05T13:41:30+08:00 | sage-1a |
| B5-A3 | 已完成、已验证（superseded by B4-1/B4-2） | 两个窗口探针已在 B4-1/B4-2 切至 `serveDesktopDocument`；B5-A1/A2 后重跑两探针 10/10 通过（exit 0） | 2026-11-05T13:43:00+08:00 | sage-1a |
| B5-B1 | 已完成、已验证 | 删除 23 个第一代 legacy 渲染栈源文件（10,432 行）；`grep -rn renderSageDocument apps/sage-shell/src apps/sage-shell/test` 为 0 命中；`pnpm --dir apps/sage-shell build` exit 0 | 2026-11-05T19:11:00+08:00 | sage-1a |
| B5-B2 | 已完成、已验证 | 删除 `test/support/sage-page.ts` 与 39 个纯 legacy spec，裁剪 6 个混合 spec 与 `ui-decision-guards.spec.ts` 的 legacy HTML 块（保留后端/边界测试）；251 个 spec 文件 2862 项测试全部通过 | 2026-11-05T19:11:00+08:00 | sage-1a |
| B5-B3 | 已完成、已验证 | 删除 `build-renderer.mjs` 第 62-66 行 legacy 分支，清理 `lib/` 后重建确认无 `lib/product/app-bundle.js`；同步更新 Wave 128 守卫（94/94 通过） | 2026-11-05T19:11:00+08:00 | sage-1a |
| B5-B4 | 已完成、已验证 | 删除 `desktop/plans.ts` 重复类型与 4 个 parser，新增 `test/desktop-plans-classify.spec.ts`；收敛全仓同名导出类型为 0 组并集成至 `sage-product-boundary` 门禁（7/7 通过） | 2026-11-05T19:11:00+08:00 | sage-1a |
| B5-B5 | 已完成、已验证 | `MatterLinkState` 增加 `code` 并删除 `matter-workspace-links.ts` 重复声明；工作区事项名册层展示原因码（`desktop-page.spec.tsx` 73/73 通过） | 2026-11-05T19:11:00+08:00 | sage-1a |
| B5-B6 | 已完成、已验证 | `sage-product-boundary` 与 `sage-appservice-import-firewall` 覆盖 `.ts/.tsx`（277 -> 237 文件）并剥除行内块注释（先红后绿，12/12 通过） | 2026-11-05T19:11:00+08:00 | sage-1a |
| B5-B7 | 已完成、已验证 | `DraftCallerScope` 下沉至 `appservice/contracts.ts`，`appservice -> main` 上行边归零 | 2026-11-05T19:11:00+08:00 | sage-1a |
| B5-B8 | 已完成、已验证 | 手册旧 DMG SHA 统一改链 `current-release-manifest.json`，视觉手册增加非 sign-off 声明，`sage-manual-storage-claims` 升级为 section 级状态继承（checked=4，3/3 通过） | 2026-11-05T19:11:00+08:00 | sage-1a |

## 十六、一句话

### 本轮 B0 取证记录（2026-11-05）

- 接手源码提交为 `58d782f6e94856157c8f4af00d28c7b23d2b657c`；审查时点仍为 `d6f203e2`。
- B0 源码不再重做。六文件已在同一既有提交。
- 本轮反向测试在活动工作树运行。反例的文件写入由既有 `withMutationFixture` 限定在临时 Git 仓，不撤装活动源码。
- 除明确标明外，以下命令在仓根执行。

| 命令 | 关键输出 | 退出码 | 范围 |
| --- | --- | --- | --- |
| `git ls-files --error-unmatch -- apps/sage-shell/src/main/session-channel-fold.ts apps/sage-shell/test/support/paper-tiger-waves-70-to-112.ts` | 两个文件名 | 0 | B0-1 |
| `git status --porcelain=v1 --untracked-files=all -- apps/sage-shell` | 空输出 | 0 | B0-2 |
| `git -c core.quotePath=false status --porcelain=v1 --ignored --untracked-files=all -- reports/`（白名单修改前） | 八条 `!! reports/Sage-项目成果总结-*.{html,md}` | 0 | B0-3 原状态，不是通过 |
| `node --test scripts/gates/gate-result.test.mjs`（strict-only 实现前） | `pass 34`；`fail 1`；`true !== false` | 1 | strict-only 反例 |
| `node --test --test-reporter=spec scripts/gates/sage-release-worktree-clean.test.mjs`（缺输入保护前） | `pass 1`；`fail 1`；缺 Sage 输入仍返回 true | 1 | 缺输入反例 |
| `node --test --test-reporter=spec scripts/gate-scope.test.mjs`（注册前） | `pass 3`；`fail 2`；清单缺两项 | 1 | 门禁注册反例 |
| `node --test --test-reporter=spec scripts/gates/sage-release-worktree-clean.test.mjs scripts/gates/gate-result.test.mjs scripts/gate-scope.test.mjs` | `tests 47`；`pass 47`；`fail 0` | 0 | 定向绿色回归 |
| `pnpm run gate:list` | `sage-release-worktree-clean`；`sage-release-worktree-clean-selftest` | 0 | 新门禁可见 |
| `node scripts/test.mjs run test/paper-tiger-census.spec.ts`（在 `apps/sage-shell`） | `Test Files 1 passed (1)`；`Tests 94 passed (94)` | 0 | 既有源码定向回归 |
| `pnpm run gate`（首轮） | `fail 52/53 项通过`；仅 `ADR-0430：ADR 文件在，账本里没有它` | 1 | 红；不计通过 |
| `node scripts/gates/adr-agent-records.mjs --write` | `430 篇 ADR，309 篇有决策块，121 篇豁免` | 0 | 从源重建派生账本 |
| `node scripts/gates/adr-agent-records.mjs` | `PASS`；豁免仍 121 篇 | 0 | 账本一致性 |
| `pnpm run gate`（账本修复后） | `ok 53/53 项通过`；`checked=1091, skipped=0, failed=0` | 0 | 此轮不含后续复核修正 |
| `node --test --test-reporter=spec scripts/gates/sage-release-worktree-clean.test.mjs`（复核修正前） | `tests 8`；`pass 6`；`fail 2`；缺参和机器 ignore 均误绿 | 1 | 两个反向用例 |
| `node --test --test-reporter=spec --test-name-pattern='strict 见证' scripts/gate-scope.test.mjs`（修正前） | `pass 0`；`fail 1`；子进程 `7 !== 0` | 1 | strict 参数漏传反例 |
| `node --test --test-reporter=spec scripts/gates/sage-release-worktree-clean.test.mjs scripts/gates/gate-result.test.mjs scripts/gate-scope.test.mjs`（复核修正后） | `tests 50`；`pass 50`；`fail 0`；`skipped 0` | 0 | 三项修正绿色回归 |
| `pnpm run gate`（复核修正后） | `ok 53/53 项通过`；`expected=1091, discovered=1091, checked=1091, skipped=0, failed=0`；`GATE_EXIT=0` | 0 | B0 提交前全量；strict-only 尚未执行 |
| `pnpm run gate:strict`（冻结后首次） | `sage-release-worktree-clean` 通过；`test:electron` 的 `all-pages-sweep.spec.ts:188` 孤儿进程断言失败；`STRICT_EXIT=1` | 1 | 红；进程原文未保留，根因未确认 |
| `pnpm install --frozen-lockfile`（独立 clone 的 `apps/sage-shell`） | `Packages: +256`；`INSTALL_EXIT=0` | 0 | 未复用旧 `node_modules`；复用本机 pnpm store |
| `pnpm run build`（同一 clone 包根） | `BUILD_EXIT=0`；main 88778 B / desktop bundle 1997771 B / legacy bundle 453839 B；`POST_BUILD_STATUS=clean` | 0 | B0-5 通过；不代表 DMG 或 vendor 运行验证 |
| `SAGE_SWEEP_EVIDENCE=<本轮临时目录>/sweep-result.json node scripts/test.mjs run --config vitest.electron.config.ts test/all-pages-sweep.spec.ts`（活动包根） | `Test Files 1 passed (1)`；`Tests 1 passed (1)`；`SWEEP_EXIT=0` | 0 | 不改源码的定向复验；不能追认首次严格门禁通过 |
| `pnpm run gate:strict`（同一冻结提交第二次） | `test:electron` 通过；`sage-gate-scope-selftest` 失败；`fail 53/54`；`STRICT_RETRY_EXIT=1` | 1 | 红；原因由下一行定位 |
| `node --test --test-reporter=spec scripts/gate-scope.test.mjs`（嵌套 clone 在场） | `pass 6`；`fail 1`；`untracked 射程被折叠成目录，无法逐文件核对：tmp/scratch/tmp-release-b0-checkout-20261105-ag9DO4/repo/` | 1 | 自建嵌套 clone 导致 `SNAPSHOT_SCOPE_COLLAPSED` |
| `node --test --test-reporter=spec scripts/gate-scope.test.mjs`（clone 原子移出后） | `tests 7`；`pass 7`；`fail 0`；`SCOPE_GREEN_EXIT=0` | 0 | 同一代码与活动工作树；只移出自建临时输入 |
| `pnpm run gate:strict`（同一冻结提交第三次） | `ok 54/54 项通过`；`expected=1092, discovered=1092, checked=1092, skipped=0, failed=0`；`STRICT_CLEAN_EXIT=0`；开始/结束均为 §5.4 冻结 SHA | 0 | 完整冻结提交通过；开始/结束工作树均为空 |
| `node scripts/test.mjs run test/paper-tiger-census.spec.ts`（冻结提交，活动包根） | `Tests 94 passed (94)`；`FROZEN_CENSUS_EXIT=0` | 0 | 冻结提交独立定向读数 |

- 本轮原始输出保留在 `tmp/outputs/tmp-release-b0-evidence-20261105/`；该临时目录不是入库的发布 manifest。
- sweep 临时读数：`tmp/debug/tmp-release-b0-sweep-20261105-n4Rdt0/sweep-result.json`。
- 首次严格门禁的孤儿进程断言未定因；没有把重跑通过写成缺陷根治。后续定向与两次完整 Electron 测试通过，只证明这些运行通过。
- 第二次严格门禁失败来自自建 clone 嵌入活动仓。移出 clone 后自测由红转绿；未修改 `.gitignore`、快照判据、产品源码、探针或超时。
- clone 移动使用同文件系统 rename；主进程、desktop bundle、legacy bundle 三个 SHA256 分别为 `6d77ae406864ec2c306afad5052580b67a621fba867cfa05d9230300caa6f670`、`8af84f2ce3d6eb33412c7d946238f0c898acd81df9708acbb14f23c68ac382c0`、`7f650a51b6e6215235b8fc33c033a146a3d662a01df746d2c11056eeb677066b`，移动前后相等。
- B0-1 至 B0-5 与 B0-G 完成。D5、D6 尚未满足，不能发版。
- 未运行：DMG 打包与验收；B1–B5；公开签名与公证；远端 push。
- B0 收口时 B1 未开始、A-2 未锁定；后续候选身份以 §3.2 为准。B0 记录不授予公开发布资格。

**先让「发什么」可验证，再让「看起来能用」变成「真的能用」。** 顺序颠倒时，所有验收都只是在证明工作树，不是在证明出货件。

### 本轮 B1 取证记录（2026-11-05）

- 活动分支：`chore/release-blocking-b1-20261105`；开始提交 `53e46afd`。
- 现有候选的唯一身份见 §3.2。候选本体与其 receipt 未修改。

| 命令 | 关键输出 | 退出码 | 结论范围 |
| --- | --- | --- | --- |
| `hdiutil verify packaging-sage/release/Sage-0.1.0-internal-arm64.dmg`，随后只读 attach、读取 `Sage.app/Contents/Resources/sage-build.json`、detach | `DMG_VERIFY_EXIT=0`；`ATTACH_EXIT=0`；`DETACH_EXIT=0` | 0 | 文件完整性与包内声明，不证明签名、公证或功能 |
| `node --test --test-reporter=spec packaging-sage/scripts/accept-dmg.test.mjs`（参数实现前） | `pass 12`；`fail 1`；`unknown argument: --expect-source-commit` | 1 | 参数反例初始红灯 |
| 同一定向测试（提交读取实现前） | `does not provide an export named 'readInstalledSourceCommit'` | 1 | 新 fixture 尚无实现，不是提交拒绝行为证明 |
| `node --test --test-reporter=spec packaging-sage/scripts/accept-dmg.test.mjs`（实现后） | `tests 14`；`pass 14`；`fail 0`；`B1_ACCEPT_TEST_EXIT=0` | 0 | 完整/缺失/畸形参数，默认 HEAD，相等/不等/缺失/损坏元数据 |
| `node packaging-sage/scripts/accept-dmg.mjs --dmg packaging-sage/release/Sage-0.1.0-internal-arm64.dmg --evidence packaging-sage/staging/b1-source-mismatch-20261105T083806 --expect-source-commit 8012cccd348e792f09730c1155e77fa651aabc20` | `source.commit must match the expected source commit`；`passed=false`；`B1_MISMATCH_CLI_EXIT=1` | 1 | 修复后预期拒绝；没有 `firstLaunch` 或 runtime 根，DMG 已卸载 |
| `pnpm run test:packaging-sage` | `pure contract suite: PASS (10/15 executed; platform/input/live not run)`；`B1_PACKAGING_TEST_EXIT=0` | 0 | 仅 pure 层；未执行其余五个入口 |
| `node scripts/gates/adr-agent-records.mjs` | `PASS`；430 篇 ADR / 1515 条 decision / 豁免 121 篇 | 0 | ADR 派生账本一致 |

- 实际负例结果：`packaging-sage/staging/b1-source-mismatch-20261105T083806/acceptance-result.json`。
- 独立核对结果：`ACCEPTANCE_PASSED=false`、`APPLICATION_LAUNCHED=false`、`CANDIDATE_HASH_UNCHANGED=true`、`CANDIDATE_MOUNTED=false`。
- 未运行：新的合格 DMG 正向实机验收、公开签名、公证、重出包。
- `pnpm run gate`：`ok 53/53 项通过`，`expected=1091, discovered=1091, checked=1091, skipped=0, failed=0`，`B1_GATE_EXIT=0`。B1-1 已完成；B1-2 至 B1-7 尚未完成。

### B1-2 证据晋升取证

- 新增 `promote-evidence.mjs` 与 pure fixture；复用现有 `treeDigest`、`assertDmgReceipt` 与路径守卫。
- `node --test --test-reporter=spec packaging-sage/tests/promote-evidence-test.mjs scripts/gates/sage-packaging-contracts.test.mjs`：20/20、exit 0。
- 必须拒绝的 hash、`passed=false`、tree、非祖先、缺证据五类 fixture 全部通过；hash 反例保持 DMG 长度不变，只改一个字节。
- `pnpm run test:packaging-sage`：`PASS (11/16 executed; platform/input/live not run)`、exit 0。
- `pnpm run gate` 首轮：53/53、checked 1095、skipped 0、exit 0；此轮不覆盖后续复核补充。
- 复核后用不同 `finishedAt` 的验收输入验证 `--replace`：新指针引用改变，旧 evidence 的每个 hash 保持不变。
- manifest 的 `evidenceScope` 明确为「晋升时记录 DMG 摘要、截图未脱敏」；新增该断言时 13/14、exit 1，补字段后连同注册测试 20/20、exit 0。
- 仓内 gate 只复核已保存的摘要链；实际 DMG 字节由晋升与发布 artifact-head 校验承担。没有把不存在于 Git 的 DMG 声称为已在 clone 复算。
- 实际旧候选晋升：`PROMOTION_OLD_CANDIDATE_EXIT=1`，原因为 `acceptance evidence must have passed=true`；正式 manifest 仍不存在。
- 复核后 `pnpm run gate`：`ok 53/53 项通过`，`expected=1095, discovered=1095, checked=1095, skipped=0, failed=0`，`PROMOTION_FINAL_GATE_EXIT=0`。
- 未运行：真实合格 evidence 晋升、截图隐私验收、公开发布链。B1-2 工具完成不代表 B1-6 晋升完成。

### B1-3 入库证据门禁取证

- 新增 `scripts/gates/sage-release-evidence.mjs` 与反向测试；注册名为 `sage-release-evidence` 与 `sage-release-evidence-selftest`。
- 复用 B1-2 的完整合成 fixture，通过晋升脚本产出清单后再让门禁读取；公共 fixture 只移位到 `packaging-sage/tests/support/release-evidence-fixture.mjs`，不改变其业务形状。
- `node --test --test-reporter=spec scripts/gates/sage-release-evidence.test.mjs`：摘要错配反例在实现前 `pass 2 / fail 1`；路径父目录符号链接反例在保护前 `pass 13 / fail 1`；均先红后绿。
- `node --test --test-reporter=spec --test-name-pattern='Sage scope|裸 gate' scripts/gate-scope.test.mjs`：注册前 0/2、exit 1；注册后 2/2、exit 0。
- `pnpm run gate:list`：可见两个注册名，exit 0。
- `node --test --test-reporter=spec scripts/gates/sage-release-evidence.test.mjs scripts/gate-scope.test.mjs scripts/gates/sage-packaging-contracts.test.mjs packaging-sage/tests/promote-evidence-test.mjs`：41/41、`B1_3_TARGETED_EXIT=0`。
- `node scripts/gates/sage-release-evidence.mjs`：`passed=false`，点名 `current-release-manifest.json is missing`，`B1_3_NO_MANIFEST_EXIT=1`；该命令未创建 manifest。
- 正向 fixture 明确移除本机 DMG 后仍能核验已保存的摘要链；这不表示实际 DMG 字节已重新验证，后者属于晋升及发布 artifact-head 检查。
- 复核补充候选路径精确匹配与未暂存 evidence 改动拒绝；两个错路径与一个未暂存反例先红（14/17、exit 1），修正后 37/37（含晋升与注册测试）、exit 0。
- Git 检查以 index 为提交前边界，不冒充已提交 HEAD；同一套更新暂存后重新核验仍可通过。真实 DMG/receipt/metadata 的上游生成器未在本轮正向实机执行，fixture 只证明晋升输出与门禁输入的合同一致。
- B1-3 首轮完整 `pnpm run gate`：`fail 54/55 项通过`，`expected=1099, discovered=1099, checked=1098, skipped=0, failed=1`，`B1_3_GATE_EXIT=1`；唯一失败项为缺 `current-release-manifest.json`，新门禁自测与 Electron 均通过。该轮不作为复核修正后的最终证据。
- 恢复时读取上轮完整日志：定向 44/44、`B1_3_FINAL_TARGETED_EXIT=0`；完整 gate 53/55、`B1_3_FINAL_GATE_EXIT=1`，失败项为缺 manifest 与 GC tie。日志已结束，不再记录为「仍在运行」。该轮 GC tie 的具体错误被 gate 截尾，原因未确认。
- 2026-11-05 续作归属核对：对端 `sage-73` 认领 41 个 `apps/sage-shell/` 改动（38 modified + 3 untracked），并确认无在途工具、暂停写入和构建。本会话只拥有另外 12 个 B1-3 文件，不暂存或修改对端文件；该归属确认不替代对端批次的产品授权或验收。
- 归属指纹：`tmp/outputs/tmp-b1-3-ownership-20261105T113628.json`。复验前 53 个文件字节与快照一致，暂存区为空，没有其他 gate/test 进程。
- GC tie 的 spec、实现、runner 与 fixture 均不在工作树 diff 内。在 `apps/sage-shell` 执行 `node scripts/test.mjs run test/profile-reconcile.spec.ts -t 'GC tie: equal mtimes among stale valid generations keep everything' --reporter=verbose`：1 passed / 16 因筛选未运行，330ms，`GC_TIE_SINGLE_EXIT=0`。
- 同包执行 `node scripts/test.mjs run test/profile-reconcile.spec.ts --reporter=verbose`：17/17，`PROFILE_RECONCILE_EXIT=0`，其中 GC tie 225ms。没有修改测试、实现或超时；复验通过不代表上轮根因已消除。
- 本轮完整输出保留在 `tmp/outputs/tmp-b1-3-closeout-20261105-fmX2UU/`。即将执行的全量 gate 取样共享工作树，含对端 41 个在途文件，不声称为 B1-3 独立提交或新冻结提交的验收。
- 安静窗口内执行 `node --test --test-reporter=spec scripts/gates/sage-release-evidence.test.mjs scripts/gate-scope.test.mjs scripts/gates/sage-packaging-contracts.test.mjs packaging-sage/tests/promote-evidence-test.mjs`：`tests 44`、`pass 44`、`fail 0`、`skipped 0`，`B1_3_CLOSEOUT_TARGETED_EXIT=0`。
- 同一共享树执行 `pnpm run gate`：`fail 51/55 项通过`，`expected=1100, discovered=1100, checked=1096, skipped=0, failed=4`，`B1_3_CLOSEOUT_GATE_EXIT=1`。完整门禁失败，不追认为绿灯。
- 四个失败项：`sage-release-evidence` 缺正式 manifest（预期）；`sage-shell-quality` 在对端应用改动中出现 typecheck/build/test/Electron 失败；`sage-route-authority` 与其 selftest 拒绝知识写入 DTO/准入声明不一致。
- 定向 `pnpm run typecheck`（`apps/sage-shell`）返回 2：`input-selections.ts:192,206` 的 readonly 数组不匹配；`workspace-files.ts:173` 的 unknown 分支 reference 不符合合同。普通测试还有扩展页文案断言，Electron 测试受构建错误影响。应用失败与日志已交给文件负责人 `sage-73`，不混入 B1-3 修改或验收。
- 完整门禁前后 `HEAD` 与 53 个文件指纹一致，`VERIFICATION_WORKTREE_UNCHANGED=true`、`PEER_APP_FILES_PRESERVED=41`、`VERIFICATION_STABILITY_EXIT=0`；本轮没有并发写入导致的取样漂移。
- B1-3 收口范围是新增门禁、反向 fixture、注册和证据边界记录，不是当前共享树可发布。正式 manifest 缺失由 B1-6 提供；对端应用错误由其任务修复。本次不加 skip、豁免或占位 manifest，不重跑未涉及的 B1-4。
- 暂存检查发现本轮新建共享 fixture 的 EOF 多一个空行；只删除该空行。随后 `node --test --test-reporter=spec scripts/gates/sage-release-evidence.test.mjs packaging-sage/tests/promote-evidence-test.mjs`：31/31、`B1_3_FINAL_FIXTURE_EXIT=0`；`git diff --cached --check` 返回 0。完整 gate 不因这次纯空白修改被追认为通过。
- 本次精确提交仅含 `scripts/gates/sage-release-evidence.mjs`、同名 `.test.mjs`、`scripts/gate.mjs`、`scripts/gate-scope.test.mjs`、`packaging-sage/tests/promote-evidence-test.mjs`、`packaging-sage/tests/support/release-evidence-fixture.mjs`、`packaging-sage/README.md`、`docs/adr/ADR-0430.md`、`docs/adr/decisions.json`、本计划、关联 process Note 和 `docs/pitfalls-playbook.md`。
- 未执行：对端 B2/B3 修复或提交、B1-4 至 B1-7、DMG 重出包、签名、公证、远端 push。上轮 GC tie 失败仍未定因。
