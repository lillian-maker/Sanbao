---
title: 小收口批：事项三态、侧栏回焦与文档纠偏
doc_type: architecture
module: sage-shell
topic: small-closure-batch
status: stable
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# 小收口批：事项三态、侧栏回焦与文档纠偏

- 审计依据：[GUI-04-C4](2026-12-06-gui-04-c4-never-read-states.md)、[侧栏 S1](2026-12-06-gui-04-s1-sidebar-dialog-contract.md)、[侧栏 S2](2026-12-06-gui-04-s2-sidebar-menus.md)。
- 盘点记录：本轮遗留盘点（用户 2026-12-06 选择「先做小收口」）。
- 状态：LIM-02、LIM-03、LIM-05、LIM-06 与 UI-11 已实施。DEF-AUTH-01 未验收。
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树。

## Problem

1. 收件、进行中、成果三页仍把 `undefined` 与 `unavailable` 合并，并伪造 `matter-list-unavailable` 原因码。
2. 删除工作区或归档任务成功后来源行消失，焦点落 body。
3. 「等你处理」total 归零后整段卸载，焦点落 body。
4. 用量详情按钮的可访问名称「用量详情」与可见文案「用量与账单」不一致。
5. 部分计划与提案文档仍写侧栏未开始、S2 未批准、ADR-0619 仍 proposed。

## Decision

1. 事项三页拆三支：`undefined` 显示 `role=status` 的「任务列表尚未读取。」，无原因码、无重试、无 `StatePanel`；`unavailable` 保留真实原因码与重试；`read` 空态不变。
2. 删除工作区成功回焦侧栏「工作区」控制；归档任务成功回焦「全部任务」控制。
3. 关注区 total 归零且焦点在区内时，回焦 `[data-sidebar-attention-fallback]`，缺省为侧栏「新任务」按钮。
4. 用量详情按钮 `aria-label` 改为「用量与账单」；同步测试与 capture 脚本。
5. 文档只改状态行：计划写 S1/S2 已完成，ADR-0619 改为 accepted；C 审计与准入记录同步。

## Alternatives considered

- 事项三页保留失败句：拒绝。未读取不是读失败。
- 删除/归档后聚焦 body：拒绝。键盘用户失去位置。
- 关注区 total 归零时保留空 header：拒绝。会常驻一个 0 区段。
- 用量按钮保留旧名：拒绝。违反 Label in Name。
- 重写历史计划文档：拒绝。只改状态，不改历史记录。

## Consequences

- 三页未读取状态与 F07 一致。原因码与重试只属于读失败。
- 删除/归档成功后焦点落到稳定导航控制，不再落 body。
- 关注区归零时焦点落到「新任务」。
- UI-11 的状态矛盾已消除；历史实施记录未改。
- 视觉、导航与读取协议不变。

## Verification

### Red

本批未单独保存逐项 Red 日志。LIM-02 的旧合并分支、焦点落 body、用量旧名均在本轮盘点中有源码与既有记录反证；新增断言在实施后首次运行即绿。这里不声称完成 Red 取证。

### Green

9 个相关 spec 共 281/281 通过，退出码 0。覆盖事项三页三态、删除/归档回焦、关注区归零回退、用量名对齐与既有侧栏/页面回归。日志：`tmp/outputs/gui-04-c-20261206/small-tests-final.log`。

### Typecheck 与 build

包根 `pnpm run typecheck` 退出 0。包根 `pnpm run build` 退出 0。`desktop-bundle.js` 为 3,288,037 B，低于 3,600,000 B。日志：`tmp/outputs/gui-04-c-20261206/small-build.log`。

### 实窗

隔离实例使用本机 `tmp/outputs/gui-03-c-20261206/app-root`。实窗脚本报告 10/10 断言通过。报告：`tmp/outputs/gui-04-c-20261206/window/small-report.json`。日志：`tmp/outputs/gui-04-c-20261206/small-window-check.log`。

方法：真实 renderer 与真实轮询。包装 `fetch` 补一条 `matterList`、可控关注摘要、工作区删除与事项归档应答；随后从 `/.sage/state` 删除 `matterList` 驱动三页未读取态。

覆盖：

1. 删除工作区后焦点在「工作区」。
2. 归档任务后焦点在「全部任务」。
3. 关注区归零后焦点在「新任务」。
4. 用量详情按钮名称为「用量与账单」。
5. 收件、进行中、成果显示「任务列表尚未读取。」，无 `StatePanel`、原因码与重试。

### 标准 gate

仓根 `pnpm run gate` 为 66/66，退出码 0。objects expected/discovered/checked 均为 1412，skipped=0，failed=0。日志：`tmp/outputs/gui-04-c-20261206/small-standard-gate.log`。退出码：`tmp/outputs/gui-04-c-20261206/small-standard-gate-exit.json`。

门禁前的 11 个源码、测试与脚本哈希在门禁后复算一致。清单：`tmp/outputs/gui-04-c-20261206/small-pre-gate-hashes.txt`。

### 未运行

DEF-AUTH-01 未验收。它需要真实账号完成 OIDC 登录，并在 dev 与打包 App 两态观察 3 秒内自动进入主界面；本会话没有账号授权与打包验收条件。

`gate:full`、真实宿主与安装未运行。未提交、未推送、未打包。

## 后续

DEF-AUTH-01 需在具备账号与打包 App 的环境补验。LIM-04（任务菜单子列表方向键）仍需先定交互，不在本批。
