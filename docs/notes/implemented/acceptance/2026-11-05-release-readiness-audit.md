---
title: Sage 上线前深度审查报告（发布倒计时，2026-11-05）
doc_type: analysis
module: sage-shell
topic: release-readiness-audit
status: review
created: 2026-11-05
updated: 2026-11-05
owner: self
source: human+ai
name: release-readiness-audit
description: 上线前九维度 MECE 对抗式审查结果。当前不适合发布：唯一 DMG 落后 HEAD 7 个提交、两个必需源码未跟踪、验收脚本不比对 commit。含 19 条根因、结构性浪费清单、不确定性清单。当判断「能否发布」「发的是哪个 commit」或复核发布证据链时使用。
---

# Sage 上线前深度审查报告

- 审查时点：2026-11-05
- 审查基线：HEAD `d6f203e2`
- 仓根：`/Users/pray/project/Sage_hub/Sage`
- 关联方案：[发布阻塞治理方案与执行计划](../../../plans/2026-11-05-release-blocking-execution-plan.md)
- 治理主台账：[ADR-0429](../../../adr/ADR-0429.md)

## 审查方法

| 阶段 | 内容 | 规模 |
| --- | --- | --- |
| 侦查 | 九维度并行：页面 / 交互 / 闭环 / 模块 / 代码 / 测试 / 文档 / 发布 / 治理 | 9 个子审查 |
| 深挖 | 对高优先发现做定向代码核实，补齐 file:line | 26 条 |
| 证伪 | 每条发现由一个独立怀疑者尝试驳回，默认立场为「这条是错的」 | 26 次 |
| 批判 | 检查未覆盖的审查模态与互相矛盾的结论 | 1 次 |
| 汇总 | 按根因合并、去重、定级 | 1 次 |

- 原始发现 131 条，按根因归并为 19 条（R-01 至 R-19）。
- 63 个子审查全部完成，零错误。
- 本报告所有引证的行号由主控复核存在性，行号越界数为 0。
- 证据分级：`实测` 表示本机重跑确认；`材料` 表示子审查读数，主控未重跑；`推断` 表示合理推断。

## 一、发布前总判断

**结论：当前不适合公开发布。这份 DMG 也不能作为受控内测发布。**

### 1.1 三条阻塞事实（主控实测）

| # | 事实 | 证据 |
| --- | --- | --- |
| 1 | 两个必需源码文件未跟踪。`session-channel.ts:1` import `session-channel-fold.ts`；`paper-tiger-census.spec.ts:2` import `paper-tiger-waves-70-to-112.ts` | `git ls-files --error-unmatch` 两文件均 exit 1 |
| 2 | 唯一 DMG 打包自 `b72098e1`，落后 HEAD 7 个提交 | `packaging-sage/staging/installed-copy/Sage.app/Contents/Resources/sage-build.json` 的 `source.commit`=`b72098e1e33432d51fb216727ecf9c95151cfa4e`；`git rev-list --count b72098e1..HEAD`=7 |
| 3 | 验收脚本不比对 commit。验收证据强制写入 gitignored `staging/` | `grep -cE "rev-parse\|sourceCommit\|source\.commit\|git " packaging-sage/scripts/accept-dmg.mjs`=0；`accept-dmg.mjs:588` `assertFuturePathInside(stagingRoot,...)`；`packaging-sage/.gitignore:2-3` |

当前 DMG 的 SHA-256 为 `2973d84efb237c548a0bce71051cc7a7027d041af3f477149efbd09ca04ee2db`（实测）。这个值在 tracked 验收证据中不存在。

### 1.2 最大单一风险

**发布决策建立在一个不可验证的对象上。** 团队现在无法回答「发的是哪个 commit 的哪个文件，凭什么说它被验收过」。

这个风险排在其他缺陷之前，原因有三条：

1. `pnpm run gate` 的 52/52 只证明当前工作树，不证明待发布提交。
2. 旧 DMG 回执上的 `passed=true` 不绑定当前产物。
3. 两者都会被误读成发布证据。

### 1.3 最值得立刻投入的一件事

把「发布什么」变成一条可验证记录：

1. 冻结一个 commit。
2. 从该 commit 重出唯一 DMG。
3. 验收回执绑定 `source.commit` 与 SHA256。
4. 回执入库。

做完这条链，R-01 与 R-02 同时关闭。其余 17 条结论才有判定基础。

### 1.4 用户可见的最高优先修复

**R-10 首启发送。** 全新安装用户的第一条路径撞断点。发送键可点，点下去报「发送尚未接通」，首屏 footer 常驻这句话，首页没有「新建事项」入口。这是唯一一条每个新用户 100% 遇到的缺陷。

## 二、MECE 问题总表

严重级别定义：

- P0：阻塞发布。不做完不能发。
- P1：阻塞上线质量。发布前必须处理，或书面接受风险。
- P2：上线后第一轮。
- P3：治理项。

### 2.1 发布与治理

| 编号 | 层面 | 问题 | 影响 | 级别 | 证据 | 建议动作 | 阻塞 | 负责 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R-01 | 发布 | 发布基线不可由 commit 重建：必需源码未跟踪 + 门禁只看工作树 + 产物落后 7 提交 | 干净 checkout 编译失败；DMG 用户缺 Wave 117-144 能力；验收只对旧 commit 成立 | P0 | 见 1.1；`packaging-sage/scripts/write-build-metadata.mjs:77-81` | 提交两文件与 4 个 modified；冻结 commit 后从干净 checkout 重跑 tsc；`accept-dmg` 增 `--expect-source-commit`；`gate:strict` 增 worktree-clean 判红 | 是 | 架构 |
| R-02 | 治理 | 验收证据结构性锁在 gitignored staging；tracked 84 份 evidence 的 22 个 hash 全为旧 DMG | 发布 sign-off 无法证明产物身份；重打包后旧证据静默失效；清 staging 即永久丢失 | P0 | `packaging-sage/scripts/accept-dmg.mjs:588,938`；`packaging-sage/.gitignore:2-3`；manifest sha=`2973d84e` | 新增 `packaging-sage/scripts/promote-evidence.mjs`；新增 `sage-release-evidence` 门禁，缺文件判红不 skip；矩阵增 stale-hash 判红 | 是 | 架构 |
| R-03 | 发布/产品 | 发布对象未裁决：唯一产物为 `distribution=internal`、`trialBuild=true` 自签包；公开链为零 | 对外发布则首屏自我否认生产安全边界、Gatekeeper 拦截、30 天不启动即锁死；内测则手册安装路径违反 ADR-0364 | P0（公开）/ P2（内测） | `packaging-sage/product.json:8-9`；`packaging-sage/scripts/lib.mjs:100-107`；`apps/sage-shell/src/main/trial-mode.ts:23,26,164` | 产品书面裁决发布类型并写 ADR；内测改安装目标并补试用说明；公开则放开 lib 校验、签名、公证、更新 feed | 是 | 产品 |
| R-04 | 发布/测试 | CI 280 次运行 0 成功；`gate.yml` 在 Linux 跑仅 macOS 可过的检查；ruleset 声明指向另一仓库 | 唯一独立验收通道 52 天零信息量；`docs/release-process.md` 与事实相反 | P1 | `gh run list` 200 次 0 success（材料）；`scripts/gates/ruleset-declaration.json:4`；`--list` 52 项 fullOnly=0 | 倒计时阶段选降级：删 full job；ruleset 声明改 Sanbao；`release-process.md` 改为「以发布机 gate:strict 退出码为准」 | 条件 | 架构 |

### 2.2 验收仪器

验收仪器失效比功能缺陷更严重。它会让缺陷在发版后保持隐形。

| 编号 | 层面 | 问题 | 影响 | 级别 | 证据 | 建议动作 | 阻塞 | 负责 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R-05 | 测试 | 两个真实窗口探针测量 legacy 文档，而生产只走 `serveDesktopDocument`；`pitfalls-playbook` P-65/P-66 把这两支探针登记为已落地机制 | 发货 UI 的首屏、11 页焦点、AX、200% zoom、CSP 在真窗层从未执行；发布后白屏时门禁仍绿 | P1 | `apps/sage-shell/src/main/index.ts:1500`；`apps/sage-shell/src/host/assets.ts:4`；`apps/sage-shell/src/main/host-process.ts:232`；`docs/pitfalls-playbook.md:1810-1822` | 探针切到 `serveDesktopDocument`，断言 `[data-sage-desktop-mounted]`；先切仪器并红绿，再删死栈 | 是（验收声明） | 测试 |
| R-17 | 测试 | `all-pages-sweep.spec.ts` 用 `badPages` 反推期望 exit code，再断言实际等于它。页面全空或全拒绝也绿 | 「全页扫描通过」不构成 UI 证据 | P2 | `apps/sage-shell/test/all-pages-sweep.spec.ts:184-185`；`apps/sage-shell/test/support/all-pages-sweep-probe.mjs:424-428`（主控复核） | 断言 `badPages=[]`；每页断言一个页面特有锚点 | 否 | 测试 |

R-17 补充：该 spec 的注释自己写明「a fresh trial root is expected to produce named refusals on most pages, and demanding 0 would demand a fixture」。这条注释承认了设计取舍。缺陷在于断言形式让「全部页面被拒」与「全部页面正常」产出同一个绿灯。

### 2.3 用户可见的承诺-实现不一致

| 编号 | 层面 | 问题 | 影响 | 级别 | 证据 | 建议动作 | 阻塞 | 负责 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R-10 | 交互/闭环 | 首启无事项：发送键可点（`disabled` 不含 `!hasSession`），点击后报「发送尚未接通」，首屏 footer 常驻此话，首页无新建事项入口 | 全部新用户第一条路径撞墙；用户理解为「产品不能发消息」；手册 FAQ 却说按钮是灰的 | P1 | `apps/sage-shell/src/product/app/desktop/page.tsx:537-538`；`apps/sage-shell/src/product/app/desktop/desktop-composer.tsx:458,600,617`；`apps/sage-shell/src/product/app/desktop/session-controller.ts:171-175`；`docs/product/product-manual-sage-user-guide-and-closure-roadmap-stable.md:282-283` | `disabled` 加 `!hasSession`；`sendBlocked` 说真因；controller 分三支；首页加新建事项按钮；3 处仪器改断言 `data-send-readiness` 而非文案 | 是 | 前端 |
| R-12 | 页面 | 设置页 64 个开关只有 5 个有消费方，却渲染成「本机保存 · 已生效」。写路径只到 `window.name`，退出即丢。语言偏好持久化但无 UI 消费方 | 安全、隐私、电脑操控组的假确认是最高信任风险。用户以为关掉了 | P1 | `apps/sage-shell/src/product/app/desktop/settings-view.tsx:273-279,299,326-339`；`apps/sage-shell/src/product/app/desktop/session-window-bag.ts:46`；`grep -rn "readGeneralToggle(" apps/sage-shell/src` 实测 5 处；`apps/sage-shell/src/product/app/desktop/preferences.ts:63` | 只对 5 个接线行渲染 switch，其余固定「未接线」；删「本机保存」；语言控件接真 i18n 或删；补负向测试 | 是 | 前端 |
| R-08 | 代码/闭环 | 知识写入用 `name` 字段承载命令：`baseId`(39) + 前缀(8) 经 `.slice(0,50)` 后正文只剩 1 个字符；连接器 `mcp:github` 按 `split(':')` 拆成 `{id:'mcp'}` 并互相覆盖；EXT 分支返回伪造成功回执 | 知识沉淀到带入到影响回答的闭环对所有用户失效；连接器行重启后消失 | P1 | `apps/sage-shell/src/product/app/desktop/observed-pages.tsx:167-172,430`；`apps/sage-shell/src/appservice/route-skeleton.ts:1038-1042`；`apps/sage-shell/src/main/main-collaboration-knowledge-wiring.ts:14-31`；`apps/sage-shell/src/main/knowledge-store.ts:199` | 改 kind 判别联合（create / append-note / install-extension）；删 `NOTE:` 与 `EXT:` 分支与两处 slice；删伪造回执；补 200 字 round-trip 测试 | 是 | 架构 |
| R-09 | 闭环 | 扩展市场「获取」只写 `window.name` 或结构化记录，仓库无装载器；发送时 prompt 注入「请严格按照该技能的标准作业程序执行」，并声称有可用工具 Schema | 模型被要求执行不存在的 SOP，在 FDA、商标、核价场景放大幻觉；已持久化条目无法从 UI 移除 | P1 | `apps/sage-shell/src/product/app/desktop/monitor-and-search-pages.tsx:164-176,216`；`apps/sage-shell/src/product/app/desktop/commerce-session-bridge.ts:101-115`；`apps/sage-shell/src/main/index.ts:547-558`；`apps/sage-shell/src/product/app/desktop/extensions-controller.ts:1-4` 自述 read-only | 发布前走「诚实化 + 删除」：删 EXT 调用与 prompt 的 SOP 指令；文案改「候选与声明，本版本不装载」；refused code 全部显示 | 是（产品承诺） | 架构 |
| R-11 | 交互/页面 | 分段控件只改高亮：编程与通用无 mode 模型（`'通用'` 与 `'新任务'` 共用同一任务面）；站点两页签渲染同一张空卡；自动化三页签同一张未接通卡；卡片与列表只写 `data-layout` 无 CSS | 首屏固定位置的假控件；测试把「点击无变化」固化成预期 | P2 | `apps/sage-shell/src/product/app/desktop/desktop-sidebar-shell.tsx:271-274`；`apps/sage-shell/src/product/app/desktop/page.tsx:341,367-390`；`apps/sage-shell/src/product/app/desktop/observed-pages.tsx:492-513,610-667` | 首选删除：删 mode-tabs 与 `'通用'` 枚举。站点与自动化补内容分支并断言文本差异，或删控件 | 是（内测可降级） | 前端 |
| R-13 | 页面 | 未接通页面作为一级入口且入口层无状态标记：首页「下载移动端」直达零动作页；快捷「安排一项自动化」直达「尚未接通」页 | 用户首周点到零动作页才发现；手册与产品两套事实 | P2 | `apps/sage-shell/src/product/app/desktop/page.tsx:363`；`apps/sage-shell/src/product/app/desktop/mobile-page.tsx:34,37,44,49`；`apps/sage-shell/src/product/app/desktop/desktop-home-content.tsx:60` | 删移动端入口与页面；改文案「新建自动化草稿」；给站点与自动化加 preview 徽标 | 否（内测）/ 是（公开） | 产品 |

### 2.4 代码与模块结构

| 编号 | 层面 | 问题 | 影响 | 级别 | 证据 | 建议动作 | 阻塞 | 负责 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R-07 | 代码 | 登录不写 refresh token。`signIn` 载荷无 `refreshToken` 与 `verifiedClaims`，`refreshMaterial()` 恒为 null。id_token 到期即 `identity-refresh-unavailable`，强制登出，59 条身份路由全拒 | 生产构建每个 token 周期复发一次强制登出。内测被 trial 自动登录与 30 天窗口掩盖 | P1（真实账号发布） | `apps/sage-shell/src/main/oidc-adapter.ts:203-211`；`apps/sage-shell/src/main/token-vault.ts:144-151`；`apps/sage-shell/src/main/identity-session-manager.ts:56-57`；`docs/adr/ADR-0367.md:44` 声称已接线 | 补 `refreshToken` 与 `verifiedClaims`（不要写 `iat`，该类型无此字段）；加 fake IdP 端到端测试。若本版不做刷新，则整条删除 kernel 与提示 | 是（真实账号） | 后端 |
| R-14 | 模块/代码 | 存储写契约缺失：22 处手写持久化；2 个 store 静默覆盖损坏文件；13 个 store 吞写失败。`atomic-json-store` 写返回 boolean 但唯一包装丢弃它 | 磁盘满或只读时用户看到成功回执，重启数据消失且无日志；损坏文件被覆盖且无 `.corrupt-*` 备份 | P1 | `apps/sage-shell/src/main/atomic-json-store.ts:9,11,16-33`；`grep -n "const persist = (): void" apps/sage-shell/src/main/*.ts` 实测 12 处；`apps/sage-shell/src/main/action-items.ts:127-129,131-141`；`apps/sage-shell/src/main/matter-projects.ts:66` | 先修 3 处最小：两 store 损坏先 rename 隔离；形状不符也隔离；`Date.now` 改 `randomUUID`。再统一 `writeAtomicJson0600` 返回 `{ok}`，失败返 `persistence-unavailable` | 是 | 架构 |
| R-06 | 模块 | legacy 渲染链 23 文件 10,432 行仍被构建、随包分发、host 启动静态解析。生产请求不可达 | 每 profile 多 0.82 MB；host 每次启动多解析 0.8 MB；死代码构建失败会阻断出货 | P2 | `apps/sage-shell/src/host/index.ts:48`；`apps/sage-shell/src/host/assets.ts:4`；`apps/sage-shell/src/profile/layout.ts:29-35`；`apps/sage-shell/scripts/build-renderer.mjs:62-65` | 阶段 A（发布前）：删 `host/assets.ts`，删 `host/index.ts:48` 的 import，`layout.ts` 删 7 个条目。禁止只删 `HOST_LIB_FILES` 而保留 host 导入 | 否 | 架构 |
| R-15 | 模块 | 16 组同名导出类型。`DesktopPlan` 有 4 字段显示投影与 7 字段 wire 形状；`plans.ts` 的严格 parser 产物 `outcome.plans` 无人读取且零测试；`MatterLinkState` 两处定义，其中一处无 `code` | 计划写入存在「成功被报成未完成」的条件性风险；事项与工作区错误态丢失原因码。tsc 全绿不报 | P2 | `apps/sage-shell/src/product/app/desktop/session.ts:182,458-469`；`apps/sage-shell/src/product/app/desktop/plans.ts:64,169-188`；`grep -rn "outcome.plans"`=0；`apps/sage-shell/src/appservice/contracts.ts:2050` 与 `apps/sage-shell/src/main/matter-workspace-links.ts:39` | 删 `plans.ts` 重复类型与 4 个 parser；`MatterLinkState` 加 `code` 并删副本；client 回传 code 到 UI；加 `contract-single-home` 门禁 | 否 | 架构 |
| R-16 | 治理 | 架构门禁按行字符串匹配：只收 `.ts`（49 个 `.tsx` 全不进），丢整行注释，token 是裸子串 | 当前树无越界，但「架构红线已被守住」的出货声明不成立。后续每个 UI Wave 的越界不会被拦 | P2 | `scripts/gates/sage-product-boundary.mjs:68-75,89-90`；实测注释写法 passed=true；`scripts/gates/sage-appservice-import-firewall.mjs:19-26` | collector 改 `\.(ts|tsx)$`；token 锚定 import 字面量；剥行内注释而非整行丢弃；`DraftCallerScope` 下沉消唯一上行边 | 否 | 架构 |

### 2.5 文档与闭环反馈

| 编号 | 层面 | 问题 | 影响 | 级别 | 证据 | 建议动作 | 阻塞 | 负责 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R-18 | 文档/测试 | 手册 50 条 `[可用]` 中只有 2 行被门禁扫描，这 2 行是门禁自己的规则说明与 fixture 且被显式跳过，真实受检 claim=0。手册自身标 UG-08 与 UG-09 未通，视觉手册却指导使用。两份手册至少 7 个不同 DMG hash | 手册不能作为发布 sign-off 依据；按 SHA 核对得 7 个值 | P2（随包则 P1） | `grep -c "\[可用\]" docs/product/product-manual-sage-user-guide-and-closure-roadmap-stable.md`=50；其中含 `$SAGE_ROOT/` 的 2 行在 `:1231,1247`；`scripts/gates/sage-manual-storage-claims.mjs:25-26` 显式跳过；实跑 exit 0（主控复核） | 定唯一权威手册；建 claim 到 UI 到 route 到 handler 矩阵；旧 SHA 改链接 `current-release-manifest.json`；删重复手册 | 条件 | 测试/产品 |
| R-19 | 闭环 | 知识「带入会话」静默降级：`entries.slice(-5)` 不告知；`?? []` 把解析失败吞成空注入；点击即报「已带入」 | 注入被截断或为空时用户看到成功；模型只看到部分卡片 | P2 | `apps/sage-shell/src/product/app/desktop/page.tsx:463-464`；`apps/sage-shell/src/product/app/desktop/commerce-session-bridge.ts:129-137`；`apps/sage-shell/src/product/app/desktop/observed-pages.tsx:61-63` | 发送后显示「已注入 N 张（共 M 张）」；解析失败可见；草稿去绝对路径 | 否 | 前端 |

## 三、结构性浪费清单

### 3.1 删除

| 目标 | 体积 | 依据 |
| --- | --- | --- |
| 23 文件 legacy 渲染栈（`renderer.ts`、`component-renderer.ts`、`app-bundle.ts`、`app/main.tsx`、17 个 `*-view.tsx`） | 10,432 行，816 KB 随包分发 | R-06 |
| `apps/sage-shell/src/host/assets.ts` 与 `apps/sage-shell/test/assets.spec.ts` | 32 行，切断 host 到 product 唯一静态边 | R-06 |
| 22 个 doc-only spec 与 `apps/sage-shell/test/support/sage-page.ts` | 只测不发货的面 | R-05、R-06 |
| `apps/sage-shell/scripts/build-renderer.mjs:61-66` | 唯一产物是无请求的 428,191 字符 bundle | R-06 |
| `apps/sage-shell/src/profile/layout.ts:29-35` 的 7 个 `product/*.js` | 每 profile 816 KB | R-06 |
| `apps/sage-shell/src/product/app/desktop/mobile-page.tsx` 与 `page.tsx:363` 与 `settings-view.tsx:427,521` | 零动作页与两个入口 | R-13 |
| `packages/platform/dsh-update-local/` | 零消费者，`git grep` 只命中自身 | R-03 |
| 12 份零引用旧 DMG evidence | 178,751 B | R-02 |
| `main-collaboration-knowledge-wiring.ts:14-31` 的 `NOTE:` 与 `EXT:` 分支与 `sourceRef` 解析；`observed-pages.tsx:169,430` 的 slice 与默认正文句 | name 命令通道根因 | R-08 |
| `apps/sage-shell/src/product/app/desktop/plans.ts:57-94` 重复类型与 `:153-221` 4 个 parser 与死 `outcome.plans` | 第二套 wire parser | R-15 |
| `desktop-sidebar-shell.tsx:271-274` mode-tabs 与 `Page` 联合里的 `'通用'` | 无 mode 模型的别名 | R-11 |
| `HostProcess.fetch`、`pumpRequest`、`HostFetchCommand`、routeRequest 的 assets 分支 | 0 真实调用者 | R-06 |
| `apps/sage-shell/src/product/app/desktop/styles.ts:415-442` 的 700/520/480 断点 | 死 CSS，主窗 minWidth 880 永远到不了 | 结构性浪费 |
| `reports/` 8 个未跟踪文件 | 日报，按 D69 决定 add 或 archive | R-01 |

### 3.2 合并

| 目标 | 合并到 | 依据 |
| --- | --- | --- |
| 12 个 `const persist = (): void` 与 qoder 9 处 append 与 `loadPersistedArray`/`savePersistedArray` | `writeAtomicJson0600` / `appendBoundedJsonArray0600` / `readJsonArrayWithCorruptBackup` | R-14 |
| `settings-view.tsx:299` 与 `readGeneralToggle` 的两套默认值 | `generalToggleValue(label)` | R-12，同一次安装里状态相反 |
| `page.tsx:57` 与 `desktop-home-content.tsx:6` 两份 `Page` 联合 | 一份导出 | R-11 |
| staging 读数、release manifest、DMG receipt、矩阵 evidenceRefs | `current-release-manifest.json` | R-02 |
| L0 手册、L1 手册、视觉手册、ADR 里的 hash | 一份权威手册加 manifest 链接 | R-18 |
| `gate (quick)` 与 `gate (full)` 两个 CI job | 一个 job | R-04，fullOnly=0 |
| `distribution` 的 4 份副本 | 一份事实，或纳入 gate 判据 | R-03 |

### 3.3 抽象

| 目标 | 内容 | 依据 |
| --- | --- | --- |
| 发布门禁 | `sage-release-evidence`、`sage-release-artifact-head`、worktree-clean 共用「发布模式才启用、无产物 skip 而非 ok」契约 | R-01、R-02 |
| 存储失败契约 | `{ok:false, code:'persistence-unavailable'}`；读路径区分 ENOENT 与其他 errno 与 JSON 损坏 | R-14 |
| 扩展安装 | typed install request 与自己的 receipt，禁止伪造 `kb-<uuid>` | R-08、R-09 |
| import 边界检查器 | 解析 import 与 export 语句，不按行 token 匹配 | R-16 |
| 仪表断言 | 探针输出「取样面 + 断言面 + 失败原因」，门禁要求 `badPages=[]` | R-17 |

### 3.4 下沉

| 目标 | 下沉到 | 依据 |
| --- | --- | --- |
| `DraftCallerScope`（`apps/sage-shell/src/main/edit-drafts.ts:101`） | `apps/sage-shell/src/appservice/contracts.ts`，删 `apps/sage-shell/src/appservice/composition.ts:17` 上行边 | R-16 |
| `loadPersistedArray` 与 `savePersistedArray`（`apps/sage-shell/src/main/action-items.ts:288-317`） | `apps/sage-shell/src/main/atomic-json-store.ts` | R-14 |
| 发布证据晋升 | `packaging-sage/scripts/promote-evidence.mjs` 加门禁 | R-02 |
| 手册 claim 校验 | claim 到 route 到 handler 矩阵加负向 fixture | R-18 |

### 3.5 拆分

| 目标 | 拆分为 | 依据 |
| --- | --- | --- |
| `plans.ts`（424 行） | 显示视图留 renderer，wire parser 删或改 contracts | R-15 |
| `settings-view.tsx` 的 `ObservedGroupsPane` | 已接线行与未接线行两个渲染分支 | R-12 |
| `monitor-and-search-pages.tsx` 的扩展安装与市场展示 | 安装动作走 typed route，展示走只读 | R-09 |
| `desktop-sidebar-shell.tsx` 的导航 | 导航数据加 `status` 字段，与页面体分离 | R-13 |

## 四、补测试、补文档、补 eval

| 类型 | 编号 | 内容 | 依据 |
| --- | --- | --- | --- |
| 测试 | T-01 | sign-in 到 refresh 端到端，fake IdP，禁止注入 refreshMaterial | R-07 |
| 测试 | T-02 | knowledge append 200 字与 `mcp:github` round-trip | R-08 |
| 测试 | T-03 | 13 个 store 写失败注入与损坏文件隔离 | R-14 |
| 测试 | T-04 | `plans.ts` 三个 classifier 缺 `createdAt` 仍判 ok | R-15 |
| 测试 | T-05 | 分段控件点击后内容文本变化 | R-11 |
| 测试 | T-06 | 未接线设置页无 switch、无「本机保存」 | R-12 |
| 测试 | T-07 | `all-pages-sweep` 要求 `badPages=[]` 加每页特有锚点 | R-17 |
| 测试 | T-08 | `.tsx` 越界与注释绕过负例 | R-16 |
| 测试 | T-09 | release evidence 5 个反向用例：hash、passed、tree、非祖先、缺失 | R-02 |
| 测试 | T-10 | 干净 Mac packaged first-run，安装到首条消息 | 本轮未覆盖 |
| 文档 | DOC-01 | 发布类型裁决 ADR | R-03 |
| 文档 | DOC-02 | `docs/release-process.md` 改成事实 | R-04 |
| 文档 | DOC-03 | 手册安装路径与 ADR-0364 对齐 | R-03 |
| 文档 | DOC-04 | 手册 hash 改链接 manifest | R-18 |
| 文档 | DOC-05 | ADR-0429 D49、D56、D63 与实现对齐 | R-08、R-14 |
| eval | E-01 | 技能 SOP 不存在时，模型不得声称已执行 SOP | R-09 |
| eval | E-02 | 知识空注入或截断注入时，回答不得假装知识生效 | R-19 |

## 五、不确定性清单

### 5.1 决定「发或不发」的关键未知

| 编号 | 不确定内容 | 为何重要 | 验证方式 | 当前判断 |
| --- | --- | --- | --- | --- |
| U-01 | 本次「上线」是公开发布还是受控内测 | 决定 R-03、R-07、R-04 是 P0 还是 P2 | 产品书面裁决并写 ADR | 未定。仓库证据偏向内测，任务描述为「上线发布」 |
| U-02 | 唯一候选产物是哪一个 | 没有 tracked 文档写当前 `2973d84e` | 发布负责人给出路径、SHA256、source.commit | 本机只有 1 个 DMG |
| U-03 | L0 手册、L1 手册、视觉手册，哪本是 sign-off 权威 | 决定 R-18 修哪本 | 产品裁决 | 未定 |
| U-04 | 手册是否随 DMG 交付 | 决定 R-18 是发布级还是内部漂移 | 读 `packaging-sage/assemble.sh` | 倾向不随包，未复制 docs |
| U-05 | Logto id_token TTL 与是否实际下发 refresh_token | 决定 R-07 触发频率与修复前提 | Logto 控制台 | 仓内无证据 |
| U-06 | Developer ID 凭据是否可用 | 决定公开发布缺的是实现还是采购 | `security find-identity -v -p codesigning` | 未确认 |
| U-07 | 2 天自签证书过期后 macOS 的具体行为 | 决定发布窗口内是否必须重签 | 用过期旧 DMG 在干净 Mac 跑 `codesign --verify` 与 `spctl` | 未验证 |
| U-08 | `window.name` 在打包版完全退出后是否必然清空 | 决定「本机保存」是假保存还是仅会话内保存 | 打包版改开关后完全退出再重启 | 代码只写 `window.name`，未真机验证 |
| U-09 | legacy renderer 在打包版是否收到任何请求 | 决定 R-06 是纯死代码还是隐藏 fallback | 抓 `dsh-app://` 请求 | 代码路径不可达，未 trace |
| U-10 | harness 是否消费 `extensions/*.json` 与 `cordis.local.patch.yml` | 决定 R-09 是 prompt 层还是运行时能力问题 | 读 vendor 消费端，在会话里调用自定义 MCP | 未验证 |
| U-11 | 飞书或浏览器下载后是否保留 `com.apple.quarantine` | 决定内测用户是否必须 `xattr -cr` | 两种渠道各下载一次，`xattr -l`，双击 | 未验证 |
| U-12 | 默认数据根在干净 Mac 的 0700 与可写性 | 决定首启是否直接失败 | 干净 Mac 双击启动 | accept-dmg 用 `SAGE_ROOT` 覆盖，未验真实路径 |
| U-13 | 重跑 sign-local 到 dmg 到 accept 后是否自动绑定新 commit | 决定 R-02 修复是否还需代码 | 三步实测 | 未执行，需 SecurityAgent 人工信任 |
| U-14 | 30 天 trial 过期后真实启动失败的症状 | 决定 R-03 的用户影响描述 | 构造过期 root 或改时钟 | 代码路径明确，未真机复现 |
| U-15 | 产品是否接受「诚实未接通」的一级导航作为 v1 范围 | 决定 R-13 是隐藏入口还是保留 | 查首发范围记录，问产品 | 未定 |
| U-16 | 设置观察页与「通用」模式是否有产品豁免或排期 | 决定 R-12、R-11 是删还是接线 | 查 ADR 与任务台账 | 未定 |
| U-17 | 两套项目存储（`matters/projects.json` 与 `collaboration/index.json`）是否有意分离 | 决定是否合并 | 架构确认边界 | 未定 |
| U-18 | Qoder 与 QQQ 字样哪些是合理迁移入口、哪些是品牌泄漏 | 公开发布的品牌与法律风险 | 产品与法务逐条审阅用户可见字符串 | 未分类 |
| U-19 | 并发写、崩溃恢复、升级迁移、性能、时区、代理、多显示器 | 决定上线后第一轮治理范围 | 见第六节未覆盖清单 | 未验证 |
| U-20 | 提交后冻结 commit 上 gate 是否仍 52/52 | 发布证据前提 | 提交后独占跑 `pnpm run gate; echo EXIT=$?`，不用管道 | 脏工作树跑过 52/52，冻结后未跑 |

### 5.2 已证伪的误报

这六条经对抗证伪，不要再当问题处理。

| 项 | 事实 |
| --- | --- |
| 「gate 50/52 红」 | 并发争用下的预算假红。独占 52/52、exit 0 |
| 「reports/ 全部未入库」 | `d6f203e2` 已纳入 6 个 20261103 报告，剩 8 个未跟踪 |
| 「legacy 文档从不发货」 | 准确说法是随包分发但生产请求不可达 |
| 「首启发送是死路」 | 草稿保留，工作区页有新建入口。缺陷是按钮不拦加文案误报 |
| 「`product/contracts.ts` 跨层 import 是反向依赖」 | 不是。ADR-0390 与 ADR-0300 指定它是公开合同唯一家。不要下沉 |
| 「`distribution=internal` 是漏填」 | 不是。ADR-0271 与 `packaging-sage/scripts/lib.mjs:101,106` 硬钉。改成 production 会在打包第一步抛错 |

另有两条补充排除：

| 项 | 事实 |
| --- | --- |
| 「required check `gate (full)` 因 if 跳过而永不满足」 | 不成立。GitHub 把 job 级 `if` 跳过记为 skipped，不阻塞合并 |
| 「`git tag` 无 v0.1.0」 | 有，但它是 LUTE 基线 tag，不含 `packaging-sage` |

## 六、本次审查未覆盖的部分

这份清单本身就是结论的一部分。不要把本报告理解为全覆盖。

1. 未运行完整 `pnpm run gate`。本轮只读。提交后的冻结 commit 未跑（U-20）。
2. 未启动真实 Electron 与 packaged app。真窗的键盘、AX、200% zoom、CSP 本轮无读数。
3. 未在干净 Mac 双击 DMG。Gatekeeper、quarantine、真实数据根权限、首启错误框均未验。
4. 未重跑 sign-local 到 dmg 到 accept。R-02 修复只有设计，没有执行验证。
5. 未验 Logto tenant、Developer ID、2 天自签证书过期行为。
6. 未验 harness 消费端：`extensions/*.json`、`cordis.local.patch.yml`、自定义 MCP 是否真正装载。
7. 未做性能、并发写、崩溃恢复、升级迁移、时区、本地化、代理、多显示器验证。
8. 未做可访问性审计。无 axe、WCAG、对比度、读屏门禁。
9. 未逐条验证手册 50 条 `[可用]`。只做了门禁覆盖统计与抽样矛盾核实。
10. 未审 vendor 内部实现。`vendor/dsh-desktop` 与 `vendor/sanbao-prototype` 是 pin 只读参照。
11. 未审其他 legacy 插件。除 `dsh-update-local` 零消费者外未进入射程。
12. 未做安全渗透。身份路由、CSP、caller binding 只在代码层读。
13. 未审 `apps/sage-shell/src/main/index.ts` 的 1600 行结构拆分。建议未做 AST 验证。

## 七、最终结论

**当前项目距离「可放心发布」还差一条可验证的发布基线。** 先裁决发布类型，再冻结一个 commit，从它重出唯一 DMG，把验收回执绑定该 commit 并入库。在此之前，52/52 全绿和任何旧 DMG 的 `passed=true` 都不能作为发布依据。

执行方案见：[发布阻塞治理方案与执行计划](../../../plans/2026-11-05-release-blocking-execution-plan.md)。
