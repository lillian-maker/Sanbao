# B2 会话页四态真机验收（2026-11-16）

## Problem

B2 主体（过程折叠、失败单卡、右栏收起）已提交，但计划里留了一项未做：真实回合的四态截图验收——流式 / 审批 / 澄清 / 失败。此前只有 verify-candidate 的 real-turn 证明回合能跑通，没有任何一态的视觉证据。

## Decision

对 0.1.7 已签名 staging `Sage.app` 做一次性 CDP 走查，隔离 `SAGE_ROOT` 与 `SAGE_TRIAL_WORKSPACE`，凭证走产品设置界面录入，模型从 `deepseek-official` 目录选默认，全部回合打真实 provider。四态均由真实运行时产生并截图：

| 态 | 触发方式 | 证据 |
| --- | --- | --- |
| 失败 | 开工确认卡自动发送的首回合无凭证 | `01-failure-session.png`（会话内 `.turn-failure-note`）、`02-failure-workspace.png`（工作区页 `data-workspace-turn-failure="named"`） |
| 流式 | 长输出回合（七言律诗+解析） | `stream-burst/` 14 帧连拍；`.streaming-message`、`正在生成` 徽标、`停止生成` 按钮三者同时为真 |
| 澄清 | 模糊指令「帮我处理那个表格」 | `06-clarification.png`（`data-clarification-request` 卡片），经选项作答后回合继续 |
| 审批 | 工作区与 tmp 之外的写入（`/Users/pray/Documents`） | `13-approval.png`（`.approval-card` 沙箱升级请求），答「允许一次」后回合收敛 |

证据包：`docs/notes/implemented/packaging/evidence/2026-11-16-b2-session-states/`（6 张状态图 + 4 帧流式连拍 + `result.json`）。

## Alternatives considered

- **种子数据注入四态**：`session-demo-seed.mjs` 只种事项与草稿，不产生运行时回合状态；注入的假状态不能证明 UI 真的会在真实回合里呈现，否决。
- **复用 verify-candidate 加断言**：verify-candidate 的职责是候选发布验收（三相断言 + 证据卫生），把截图态塞进去会让发布契约为走查目的膨胀；本次以一次性探针完成，探针脚本留在 `/private/tmp/sage-b2/` 不入库。
- **等 0.1.8 映像再走查**：计划原话就是「留待发布映像前的真机走查」，但四态证据不依赖新映像；提前拿到可把 B2 彻底关掉。

## Consequences

- B2 全部完成，计划 B2 节的「未做」清零。
- 观察到的产品事实：tmp 目录在平台允许区内，删除类操作不触发审批；审批只在越出 workspace+tmp 的写入时出现。这是策略事实，不是缺陷。
- 审批答复后的文件落盘结果未独立复核（探针文件已清理）；审批卡与已接受回执本身即状态证据。
- 流式呈现依赖 provider 增量；本次 DeepSeek 目录模型确认有增量。若未来模型不流式，`.streaming-message` 不出现属预期而非回归。
