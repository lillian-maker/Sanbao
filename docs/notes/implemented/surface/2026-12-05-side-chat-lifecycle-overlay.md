---
title: 侧聊内存生命周期与右栏非模态覆层实施记录
doc_type: architecture
module: sage-shell
topic: side-chat-lifecycle-overlay
status: stable
created: 2026-12-05
updated: 2026-12-05
owner: self
source: human+ai
---

# 侧聊内存生命周期与右栏非模态覆层

- 决策：[ADR-0612](../../../adr/ADR-0612.md)
- 规范：[Chat 规格 §3.2.2](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#322-gui-06-a-侧聊生命周期与覆层增量2026-12-05)
- 票据：[GUI-06-A](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-06-a--侧聊生命周期与非模态覆层)
- 状态：核心已实施，定向测试、构建及标准gate通过。早期预览共存阻塞现由[PREVIEW-01-F正向原生验收及收口](2026-12-05-preview-workface-geometry.md#标准-gate)解除；本记录旧矩阵保留历史失败，不回写为通过。真实宿主与安装验收仍未做。

## Problem

抽屉及右栏卸载会丢失侧聊草稿、busy、回看与诊断。accepted 无条件清空输入，无法区分提交版本与后续编辑。回复新建入口的迟到回执也可能影响新事项。原侧聊处于右栏普通流；关闭没有稳定焦点返回点。

## Decision

实现细则只由规格维护。本次将本地状态提升到现有会话 view，保留各事项内存桶和编辑版本。四动作沿用原 API。侧聊覆在右栏内；底层局部 inert、内容独立滚动；菜单/右栏入口记录实际元素，IME Esc 不关闭，重复打开仍移入焦点。

不新增磁盘草稿、全局 store、服务协议、主题值或模态系统。父 view 卸载后不承诺恢复。保留左侧导航、前序 SUI-11/GUI-05-A/B 与对端 `page.tsx`。

## Alternatives considered

- 只提升 drafts：拒绝。隐藏后丢 busy 会允许重复请求。
- 使用文本比较清稿：拒绝。修改后改回相同文本也是新编辑。
- 关闭时清理所有事项：拒绝。已批准同一 view 内切回旧事项可恢复。
- 保留隐藏的完整右栏或使用全局 modal：拒绝。扩大 DOM 和焦点范围。
- 放宽实窗断言或顺手修改预览宽度：拒绝。零面积不能算通过，预览几何不在本片授权内。

## Consequences

- 展示关闭不取消或重放请求。迟到回执保留原事项归属，不抢新事项焦点或刷新新事项。
- 状态仅保留到 view 卸载；内存随访问事项和回看内容增长，不承诺跨登录或重启恢复。
- 非模态窄窗右栏可能覆盖父内容。必须能关闭展示并恢复父操作；不宣称父输入舱始终无遮挡。
- [DEF-GUI06-PREVIEW-01](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#def-gui06-preview-01--预览共存的既有布局阻塞) 阻塞部分预览组合。标准门禁通过也不能覆盖实窗阻塞。
- 回退只处理本片 owner、入口、覆层、测试与对应记录，不删除业务记录或覆盖其他会话。

## Verification

### 基线与 Red

- 基线 HEAD：`b2561211789af9466484b25f1a08f379a310f44f`。本片取证对象为共享未提交工作树，不把该 HEAD 称为已包含实现的 commit。
- 改前备份与受保护哈希：[baseline.json](../../../../tmp/outputs/gui06a-20261205-113104-487660/baseline.json)。
- 包根 `node scripts/test.mjs run test/product-app/session-rail-and-sidechat.spec.tsx test/product-app/desktop-side-chats.spec.tsx test/product-app/desktop-session.spec.tsx test/product-app/desktop-p2-gaps.spec.tsx`：4 文件、73 项通过。
- 新 `side-chat-lifecycle.spec.tsx`：改前 5 项失败，复现隐藏丢草稿/busy、旧回执刷新新事项、打开未移入焦点。
- 独立复核补出 IME Esc 与已打开时第二入口焦点遗漏；新增用例先失败后修正。
- 实窗长列表不滚动：既有 `.side-chats-section { flex-shrink: 0 }` 阻止收缩。侧聊专属规则改为可收缩内容，标题/关闭控件保持可达；这是产品修复，不是探针假红。

### 已完成的独立验证

- 包根 `node scripts/test.mjs run test/product-app/side-chat-lifecycle.spec.tsx test/product-app/desktop-side-chats.spec.tsx test/product-app/session-rail-and-sidechat.spec.tsx test/product-app/cux-phase-b-main-column.spec.tsx test/product-app/desktop-session-view.spec.tsx test/product-app/desktop-session-scroll-ownership.spec.tsx`：6 文件、72 项通过。
- 包根 `pnpm run build`：退出 0；renderer `3,269,315 B`，低于 [ADR-0608](../../../adr/ADR-0608.md) 的 `3,600,000 B` 硬预算。
- 隔离 `gui06a-window-v6`：退出 0；现行 Chat 呈现 93 次检查、56 个分层组合、36 个场景，console error/failed load 均 0。此轮侧聊几何断言漏检 1101px 零面积，不以它声称全侧聊通过。
- 有效改前/当前对照：[before-verified2](../../../../tmp/outputs/gui06a-diagnostic-before-verified2/diagnostic.json)、[current-verified2](../../../../tmp/outputs/gui06a-diagnostic-current-verified2/diagnostic.json)。改前 drawer 为 relative、当前为 absolute。1101px+预览时两者主列均宽33px/高0px，证实是既有问题；它仍阻塞本片组合验收。
- 最终隔离采集 `env -u ELECTRON_RUN_AS_NODE pnpm exec electron ../../tmp/scratch/gui06a-capture-v8.mjs`（包根）：退出 0，[report.json](../../../../tmp/outputs/gui06a-window-v8/report.json) 明确标为 `partial-blocked`。七种窗口宽度 × 预览开闭共 14 个组合，13 个通过可用面积、关闭控件、操作可滚动到达、非模态焦点和页签不变检查；1101px+预览只核验已知失败签名，不算通过。
- 真实 200% 页面缩放视口为 640×450；侧聊内容可滚动，关闭控件在视口内，Tab/Shift+Tab 可离开非模态层且不会进入被覆盖的底层。长列表滚动量 4650px，可滚余量 4651px；父阅读流未随之滚动。
- 同一最终采集的现行 Chat 呈现 93 次检查、56 个分层组合、36 个场景；console error/failed load 均 0。分层组合不称全轴笛卡尔积；截图与 fixture 不证明真实宿主侧聊业务执行。
- 受保护文件本轮比对无漂移。旧 baseline 替换失败/未实际命中的诊断不作为改前证据。

### 仪器故障与修正

- 包根相对命令误在仓根运行导致 `MODULE_NOT_FOUND`；在正确包根重跑，未改变产品。
- 右栏当前在预览 Tab 时程序化点隐藏入口，焦点无法恢复；探针先选择可见进度 Tab。
- 几何过渡未稳定时严格比较失败；探针等待连续稳定矩形，不放宽产品尺寸要求。
- 200% 缩放触发现有窄窗自动收栏；通过真实侧栏入口重开，再验证，而不修改该既有行为。
- 缩放检查后未恢复设备视口，后续截图尺寸错误；恢复原采集视口。
- 改前 bundle 替换遇到 JavaScript replacement 字符串语义且前置失败后命令继续；改用函数替换和匹配断言，检查产物存在，只有 verified2 作为对照。
- 无预览只有5个真实 Tab；不能硬断言6个。改为打开前后相等且不超过6个，既有预览满6个场景仍独立验证。

### 待收口与未运行

- 仓根 `pnpm run gate`：66/66 通过，退出码 0；`expected/discovered/checked=1407`、`skipped=0`、`failed=0`。[原始输出](../../../../tmp/outputs/gui06a-20261205-113104-487660/standard-gate.log)。此为 quick，不含 `sage-release-worktree-clean`、`sage-idle-render`；不能替代预览共存或真实业务验收。
- 门禁前文档与保护边界校验：6 份文档、190 条链接、22 个锚点通过。门禁后只更新本 Note 与票据的验收状态；11 个源码/测试文件哈希与门禁前一致，未声称最终记录更新后重跑整套门禁。
- 没有验证真实宿主侧聊执行/在途服务器处理、真实 IME 平台组合、安装包或全量新 Figma 色板。
- 未运行 `gate:full`；未提交、未推送、未打包。
- GUI-06-B、GUI-07-S、主题、头像、125帧原稿仍独立；不因侧聊核心实现完成而关闭。
