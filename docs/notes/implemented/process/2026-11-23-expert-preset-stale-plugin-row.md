---
title: 专家 preset 批量激活失败——0.2.2 基座退役子路径行的生成器级剔除
doc_type: other
module: sage-shell
topic: expert-preset-activation
status: implemented
created: 2026-11-23
updated: 2026-11-23
owner: self
source: ai
---

## Problem

2026-11-23 dev 运行时 CDP 走查发现：`/.sage/state` 的 `capability.agentPresets` 中 4 个内置 preset enabled，53 个专家 preset（`mgt-001..003`、`agt-*`）全部 `configured-not-enabled` / `preset-failed-to-activate`，UI 四态徽标如实显示「预设未启用」。

直接启动物化 host 入口（`sage-host/host/index.js`，与 Electron main 同路径）读取 `runtimeEffective` 原始 roster，53 条 `broken` 消息唯一：

```
tool-subagent-list-agents (@deepseek-ai/dsh-tool-subagent-control/list-agents): never started
```

根因链：

- `apps/sage-shell/config/sage-expert-presets.patch.yml` 由 `scripts/experts/build-expert-presets.mjs` 生成，插件块逐字复制自 vendor pin 的 `web-app/presets/standard.patch.yml`（只读参照，ADR-0008）。
- 该上游 preset 声明了 `tool-subagent-list-agents` 行，specifier 为 `@deepseek-ai/dsh-tool-subagent-control/list-agents`。
- 运行基座 `0.2.2-rc.5` 中 `dsh-tool-subagent-control` 的 `exports` 只剩 `.` / `./src/*` / `./package.json` / `./locale/*.json`——`./list-agents` 子路径已被移除；`list_agents`/`wait_agent`/`send_message`/`interrupt_agent` 全部改由主入口 `apply()` 内部 `registerListAgents`/`registerWaitAgent` 注册。
- 子路径不可解析 → cordis entry 的 fiber 从未创建 → `auditRows` 报 `never started` → `mountPreset` 抛错 → `record.broken` 落账 → roster 投影为 `preset-failed-to-activate`。53 个专家 preset 共享同一插件块，因此全灭；内置 preset 不经过该 patch 文件，故不受影响。
- 缺陷引入点：Wave 7 B01（`59b98894`）基座升 `0.2.2-rc.5`；A09 D20 物化 smoke（`f72829fb`）只验证 roster 可读（57 preset），未验证激活态。

## Decision

在生成器 `build-expert-presets.mjs` 增加 `RETIRED_PLUGIN_ROWS` 常量与剔除逻辑：

- 逐字匹配并移除 `tool-subagent-list-agents` 行（每个专家块一份，共 53 处）。
- 行不在上游 preset 中出现时**抛错**而非静默跳过——pin 升级后强制重新评估该清单，防止漂移。
- 重新生成输出文件（`--write`），`--check` 由 `expert-registry-bundles` 门禁持续校验生成物与生成器一致。

不改 vendor pin 文件（只读），不改生成物手工行（生成物不得手改）。

## Alternatives considered

- **只改生成物 yml**：`build-expert-presets.mjs --check` 立即判红，且下次 `--write` 回滚修复——错误层级。
- **改 vendor `standard.patch.yml`**：pin 是只读参照（ADR-0008），且属上游缺陷，应由上游修。
- **为每个 `name:` specifier 做 exports 静态校验门禁**：更彻底但需要解析 generation 内 node_modules，超出本缺陷射程；留作可选后续。
- **把行 specifier 改成主入口**：会让 `tool-subagent-control` 在同一 group 内挂载两次，语义错误。

## Consequences

- 修复后物化 host 探针实测：`enabled=57 broken=0`，53 个专家 preset 全部激活；`list_agents` 等工具仍由控制插件主入口注册，能力零损失。
- 修复随下一次世代物化生效；既有世代保留旧 patch（它们本来就全灭，无回归）。
- **packaged 形态实证（2026-11-24）**：`Sage-0.1.16-internal-arm64.dmg`（sha256 `f27bd2a3…f169`，627,432,548 B，绑定 `f507f6f6`）经 `accept-dmg.mjs` `passed=true`；对验收安装根的物化 host 直读 `runtimeEffective`：`kind=observed total=57 enabled=57 broken=0`。dev 与 packaged 同病同愈，A28 packaged 结论闭合。
- `sage-expert-presets.patch.yml` 净减 106 行（53×2）；`build-expert-presets.mjs` +16 行。
- A28 票据已回填实施记录；UI 侧无需改动——`runtime-effective` 投影与「预设未启用」徽标语义保持诚实。
