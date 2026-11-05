---
title: 发布目标裁决与 B0 基线冻结说明
doc_type: workflow
module: sage-shell
topic: public-release-baseline
status: stable
created: 2026-11-05
updated: 2026-11-05
owner: self
source: human+ai
---

# 发布目标裁决与 B0 基线冻结说明

- 决策：[ADR-0430](../../../adr/ADR-0430.md)
- 执行与验证唯一记录：[发布阻塞治理执行回执](../../../plans/2026-11-05-release-blocking-execution-plan.md#十五执行回执表)
- 历史审查：[发布就绪审查](../acceptance/2026-11-05-release-readiness-audit.md)

## Problem

审查基线之后，其他提交收口了计划点名的源码。重复提交或回滚会破坏接手基线。八份日报改为 ignored，使普通 `git status -- reports/` 输出为空；这不能证明文件已经入库。普通门禁只验证工作树，不能排除源码未提交或缺失。

## Decision

- 发布类型与候选状态以 ADR-0430 为准。审查保持原审查时点，不回写成新的审查结论。
- B0-1 与 B0-2 核对既有提交，不重复修改六个源码文件。
- B0-3 沿用 D69 的报告纳管方式。为八个精确文件增加 `.gitignore` 白名单并入库。正文不改，文件不移动。日报仅保留历史信息，不作为本轮发布验收结果。
- B0 的新门禁复用 `gate-result` 选择器。`strictOnly` 与现有 `modes` 合取。执行集合与未覆盖集合仍由同一谓词派生。反向 fixture 使用既有 `withMutationFixture`，不改活动源码。
- B0-5 只在独立 clone 的 `apps/sage-shell` 执行 frozen install 与 build。仓根没有 build 命令。验收记录必须注明 clone 路径、冻结 commit、退出码与构建前后的干净状态。clone 放在系统临时目录，避免嵌套仓在活动仓中触发 `SNAPSHOT_SCOPE_COLLAPSED`；原始输出保留在仓内 `tmp/outputs/`。
- 后续源码或打包实现变化必须重新冻结并验收。记录冻结 SHA 的文档提交不修改构建输入，但不能冒充同一个 HEAD。

- B1 的候选身份只在执行计划 §3.2 维护。先用只读挂载读取真实包内元数据，不能用旧安装副本推断当前 DMG。锁定身份不等于验收通过。
- B1-1 复用既有 CLI、receipt/tree digest 检查与失败回执路径。新增提交比较在树核验后、应用启动前执行；默认在命令启动时取 HEAD，保留显式冻结提交参数。新字段 `expectedSourceCommit` 与 `artifact.sourceCommit` 为后续证据晋升提供来源记录。

- B1-2 复用 `assertDmgReceipt`、`readInstalledSourceCommit`、`treeDigest` 与包装路径守卫；不重写摘要协议。验证完所有输入后复制去敏摘要与截图，最后更新固定 manifest 指针；缺输入和未授权覆写均拒绝。

- B1 证据范围明确分层：晋升重算实际 DMG；仓内门禁复核已保存的摘要与证据文件；发布 artifact-head 检查必须另取实际 DMG。截图原样保留，不能称为已脱敏，真实图片入库或外发前必须审查。

- B1-3 通过 B1-2 的生产者生成合成证据并喂入消费者测试，避免只测人工捏造 DTO。门禁完整核验 evidence 文件字节、与 Git index 一致的已跟踪状态、配置内候选路径、来源祖先和三处记录 hash，不依赖 ignored staging 或实际 DMG。缺正式 manifest 时全量 gate 保持预期失败；该状态不能称为发版通过。

- A-3 锁定 `docs/product/product-manual-sage-user-guide-and-closure-roadmap-stable.md` 为唯一 sign-off 权威手册；A-4 采用方案 2 接通任务模式（编程/通用）、站点双页签（我的站点/共享给我的）与自动化三页签（自动化/模板/执行记录）的内容分化与本机草稿闭环，并将 `AutomationForm` 抽离至 `automation-form.tsx` 以保持全部 `desktop/` 文件 `< 800` 行。

- B3（B3-1 至 B3-8）在 `atomic-json-store.ts`、`action-items.ts`、`matter-projects.ts` 实施 `.corrupt-<uuid>` 隔离（含非数组 JSON 与同毫秒连续损坏读），在 13 个 store 中将写失败统一收敛为 `persistence-unavailable` 并回滚内存态，在 `oidc-adapter.ts` 的 `startLogin` 中写入 `verifiedClaims`（不含 `iat`）与 `refreshToken`。

- B2（B2-1 至 B2-12）在无会话时禁用发送键并暴露 `data-send-readiness="先接入工作区并创建事项"`、区分三支拒绝文案、通过 `generalToggleValue(label)` 统一设置面与会话面默认值、移除未接线观察页的伪 `switch`、将 `/.sage/knowledge/bases` 写入升级为 `kind` 判别联合（`base-create | note-append | install-extension`）并以 `ext-declaration` 固定回执标识替代伪造 `kb-<uuid>`。

- B1-4 在 `sage-sanbao-state-matrix.mjs` 与 `gen-sage-sanbao-state-matrix.mjs` 中接入 `readCurrentReleaseArtifactSha256`，对指向旧 `artifact.sha256` 的验证证据判 `stale-evidence-artifact-hash`；B1-7 核验 12 份旧 `*-acceptance-result.json` 全仓零引用后移入 `archive/snapshots/legacy-dmg-evidence/`。

- B4（B4-1 至 B4-6）将 `sage-frame-policy-window-probe.mjs` 与 `sage-fixture-projection-probe.mjs` 切换至 `serveDesktopDocument`，在 `all-pages-sweep` 中绑定 11 页特有锚点并修复账号菜单复合选择器与设置页返回路径，在 `theme-tokens.spec.ts` 改读 `desktop/styles.ts` 与 `desktop/styles-overhaul.ts`，更新 `pitfalls-playbook.md`（P-61/P-65/P-66/P-78）。B5-A（B5-A1 至 B5-A3）移除 `host/assets.ts`、`test/assets.spec.ts` 及 `HOST_LIB_FILES` 中的 `host/assets.js` 与 7 个 `product/*.js` 条目。

- B1-5 与 B1-6 基于重冻结提交 `29eabcd3ce329044fd4469a58d4a3c439c205d56` 完成 `produce-inputs.sh`、`assemble.sh`、`sign-local.sh`、`dmg.sh` 与 `accept-dmg.mjs` 四阶段实机验收（DMG SHA256 `f89db337c5d70512bdf2d9fd465889da2d48ebe4f0c632f4190fe99622b743c2`，`passed=true`），通过 `promote-evidence.mjs` 入库 `current-release-manifest.json` 并更新状态矩阵中 22 行的旧 DMG 引用，使 `sage-release-evidence` 与 `sage-sanbao-state-matrix` 同时转绿。

- B5-B（B5-B1 至 B5-B8）在 B1-5/B1-6 合入 `main` 后完成：移除 23 个第一代 legacy 渲染源文件与 40 个纯 legacy 测试文件、移除 `build-renderer.mjs` 的 `app-bundle.js` 分支、收敛全仓同名导出类型为 0 组、下沉 `DraftCallerScope`、在 `MatterLinkState` 透传 `code`、升级导入边界门禁覆盖 `.tsx` 与行内块注释、完成手册 SHA 链接与 section 级 `[可用]` 状态继承。

## Alternatives considered

- 复用当前 `node_modules` 与 build：不能证明干净 checkout 可重建，不采用。
- 将 ignored 日报视为完成：仅改变可见性，违反 B0-3，不采用。
- 归档并重命名八份日报：增加移动和引用迁移，本次沿用既有 reports 纳管决定。
- 普通 gate 也要求源码干净：阻断正常编辑期反馈，采用 strict-only。
- 在 B0 修改产品逻辑或内测打包配置：违反批次边界，不采用。

## Consequences

- 本次没有产品接口变更，没有用户数据变更。
- 本次增加冻结提交前的机械检查，不替代干净构建或 DMG 验收。
- 日报历史声明未重新审查。后续发布决定只能使用执行计划中的本轮证据。
- 全部命令结果与未运行项只写执行回执，不在本 Note 复制读数。
