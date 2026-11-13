# Tier E-3：vendor/dsh-desktop 保留裁决与 pin 文件契约对齐

- 日期：2026-11-14
- 类别：process（仓库剪枝收口）
- 前置：[E-2c legacy 目录退役](2026-11-14-tier-e2c-legacy-directories-retirement.md)

## Problem

剪枝最后一项裁决：`vendor/dsh-desktop/`（嵌套仓库，检出约 1.4GB）是 legacy 品牌的
壳层 fork，但 Sage runtime 并不从它构建——Sage 运行时 = `apps/sage-shell/seed` 的
npm 精确版本（0.2.0-rc.2）。需要裁决它是「必须留的参照系」还是「可删的僵尸」，
并处理 `vendor/dsh-desktop.pin` 中已失效的契约描述（文件头仍声称
`assemble.sh` 读取本文件校验——`packaging/assemble.sh` 已随 E-2c 删除）。

## Decision

**保留 `vendor/dsh-desktop/` 与 `vendor/dsh-desktop.pin`，仅修订 pin 文件注释。**

依据（第一性原理）：Sage 内嵌的 runtime 是 deepseek-harness 0.2.0-rc.2 的编译产物
（npm tgz），`vendor/dsh-desktop/deepseek-harness/` 是同一版本唯一可读的源码形态。
删除源码参照而保留二进制依赖 = 消费一个无法检视的运行时——方向颠倒。

实际依赖面（E-2c 后实测）：

- `pin-consistency` 门禁：`harness-submodule` 字段 == `deepseek-harness` 子模块
  实际 HEAD（ADR-0008），硬依赖检出存在；
- `sage-shell-pin` 门禁：读 `dsh-plugin-desktop/package.json` 做 Electron 版本
  一致性交叉核对（参照缺失时降级 note，不判红）；
- 溯源注释：`apps/sage-shell/src/product/app/desktop/workspace-mutations.ts:29`
  引用 `deepseek-harness/packages/api/workspace-controller` 源路径作依据；
- 文档：`docs/architecture.md` §0 基座参照系行、`AGENTS.md` 基座红线、ADR-0008。

pin 文件修改仅限注释：删除 `assemble.sh` 校验链描述，改写为当前真实消费者
（pin-consistency + sage-shell-pin），`harness-runtime-source` 标注为历史 provenance。
**pin 值（upstream-*/lute-*/harness-submodule）未动**，符合「改 pin 与行为变更
分开提交」的约束。

## Alternatives considered

- **删除整个 vendor/dsh-desktop**：会同时失去 (a) harness 源码参照——runtime
  内部行为（协议帧、workspace 命令）将无从核对；(b) Electron 版本交叉核对锚点；
  (c) ADR-0008 参照系契约。收益仅是省 1.4GB 本机磁盘（嵌套仓库不占 git 体积，
  跟踪面只有 2 个 pin 文件）。否决。
- **保留但把 pin-consistency 门禁一并删掉**：门禁本身是「参照系诚实」的机制，
  删参照系的守门仪器只会让 pin 文件沦为无人看的死文本。否决。
- **迁移到上游 deepseek-harness 仓直引**：vendor fork 含 lute 分支的本地提交
  （`lute-sha`），直接引上游会丢失 fork 语义；且改动面远大于收益。否决。

## Consequences

- `vendor/` 目录收口为：`dsh-desktop/`（嵌套检出）、`sanbao-prototype/`（嵌套检出）
  + 各自 `.pin` 文件；`dsh-worktable`、`worldpilot` 已在 E-2c 删除。
- pin-consistency 继续有效：注释改写后实测 `checkPinConsistency` passed=true。
- `vendor/dsh-desktop/` 内部的 AGENTS/CLAUDE 规则文件仍会被会话注入——
  它们约束的是 vendor 仓自身的开发规约，Sage 侧改动不受其约束，无需处理。
- Tier E 全部完成：仓库从「Sage + 整套 legacy 产品线」收敛为「Sage + 两个
  vendor 参照系 + 治理文档语料」。
