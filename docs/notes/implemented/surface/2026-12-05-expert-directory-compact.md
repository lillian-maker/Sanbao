---
title: 专家目录紧凑化切片实施与验证记录
doc_type: note
module: sage-shell
topic: expert-directory-compact
status: stable
owner: self
source: human+ai
lifecycle: implemented
class: surface
created: 2026-12-05
updated: 2026-12-05
---

# 专家目录紧凑化切片

- 决策：[ADR-0610](../../../adr/ADR-0610.md)
- 唯一数值规范：[静态面规格 §4.1](../../../specs/2026-12-01-static-shell-uiux-mece-upgrade-spec.md#41-专家目录紧凑切片2026-12-05adr-0610)
- 方案：[增量方案](../../../plans/2026-12-01-static-shell-uiux-mece-upgrade-plan.md)；票据：[SUI-11](../../../plans/2026-12-01-static-shell-uiux-mece-upgrade-tickets.md#sui-11--专家目录紧凑化增量)。

## Problem

旧目录卡强制最小高度、重复领域标签和工作风格，降低岗位扫读密度。共享网格类与旧断点同时控制专家目录，直接修改可能影响其他区域。局部布局批准不能扩大为主题或业务重构。

## Decision

复用ExpertsPage和既有资料页。目录去掉重复标签与工作风格，运行状态移到操作行。专家网格独立计算列数，紧凑文字和间距限定于expert-card。保留搜索、分组、自建身份、操作回调、资料页和运行态来源。DESIGN仅修正已证实的规则口径并引用家族规范，不新增全局视觉值。

## Alternatives considered

固定六行、复制组件、修改全站卡片或同时换头像/字体均不采用，原因见ADR。仅靠jsdom或独立HTML原型不能证明真实CSS布局，因此复用现有Electron探针。

## Consequences

当前用户密度和主题仍有效。专家目录不再受通用网格的两列/单列断点影响。详情头像、工作风格与业务入口不变。保留九个内置分组会留下空槽，这不是固定36人的矩阵。全局主题、q72、五套头像和125帧原始设计仍属未晋升项。

## Verification

### 范围与快照

- 基线HEAD：`b2561211789af9466484b25f1a08f379a310f44f`，结果对应未提交工作树，不是新提交或发布包。
- 并行会话的`page.tsx`未被本批修改。验证前后对照SHA-256：`fef54f7a87053ef3e748d152420da8b3d96419ae792318ed3ec204fe941be46c`。该值只证明本轮取证内容，不作为出货UI锚。
- 产品改动仅`experts/experts.tsx`与`styles.ts`。没有修改图片/字体、theme-tokens、偏好、侧栏组件、Chat或vendor pin。

### Red / Green

命令均从`apps/sage-shell`执行；定向测试必须与Electron配置分开，默认配置排除窗口spec。

1. 基线：`node scripts/test.mjs run test/product-app/desktop-experts.spec.tsx test/product-app/expert-runtime-state.spec.tsx`，20/20通过。窗口另用`node scripts/test.mjs run --config vitest.electron.config.ts test/desktop-experts-window.spec.ts`，1/1通过。
2. Red：新增48px与移除重复标签断言，旧实现2失败/9通过；真实窗口也因88px≠48px失败。
3. Green：专家、运行态、design-scale、static-surface-scale、styles-session五文件合跑29/29通过；真实窗口1/1通过。
4. 扩展窗口矩阵：700/701、800、1279/1280、1440、1920的standard/wide，五可选风格×浅深×两密度，200%缩放与长文本；最后38条记录通过。每条验证列数、越界、标题、头像、操作、职责及运行态标签。详情128px与工作风格保留、键盘头像进入通过。
5. 独立审查未发现阻塞；指出长运行态缺少自动边界检查。补上scroll/client尺寸与卡内矩形断言，并在六列与200%缩放下复验通过。

证据目录：`tmp/outputs/expert-compact-{baseline,red,green,matrix,final}-20261205/`。最终JSON为`tmp/outputs/expert-compact-final-20261205/experts-window-result.json`。未连接Host/登录/模型/真实业务；窗口测试证明产品renderer在隔离展示环境的行为。

### 构建与外围回归

- `pnpm run build`通过；renderer文件3,265,987 B，低于3,600,000 B硬预算。头像内嵌305,321 B、字体802,808 B未变化。
- 既有静态回归：72个矩阵单元、864次页面检查、90次设置面板检查、6个二级页；20张工作区截图、27张静态截图；控制台错误0、加载失败0。
- 既有Chat回归：36个场景、12张截图、16项矩阵检查；控制台错误0、加载失败0。
- 使用两份既有capture脚本的隔离副本，仅重写import相对路径和输出/profile目录，分别位于`tmp/scratch/expert-compact-capture-{sui10-wsx09,cux11}-visual.mjs`。结果在`tmp/outputs/expert-compact-peripheral-{static,chat}-20261205/report.json`。未覆盖旧证据或真实用户profile。
- 静态套件仍含旧dark兼容值，6个输入值不是6套可选主题。外围回归不等于完整Figma十套目标已对齐。

### 标准门禁收口

- 首次`pnpm run gate`为64/66通过。`adr-agent-records`发现新增ADR-0610未同步派生账本，已用`node scripts/gates/adr-agent-records.mjs --write`重新生成，仅增加本ADR；单项校验通过。
- 首次`sage-gate-scope-selftest`同时失败。未修改门禁代码，单独运行`node --test scripts/gate-scope.test.mjs scripts/gates/ci-workflow.test.mjs`退出0，包含strict快照见证用例。首次失败原因未确定；单跑通过不替代整套门禁。
- 完整标准`pnpm run gate`复验通过：66/66，objects expected/discovered/checked均1404，skipped=0、failed=0，退出码0。复验期间本会话暂停仓库写入。原始输出：`tmp/outputs/expert-compact-final-20261205/standard-gate.log`。quick未覆盖的两项为`sage-release-worktree-clean`与`sage-idle-render`；不把本结果称为full/strict或发布验收。

### 尚未完成

未运行`gate:full`、真实模型/审批业务链或安装包验收。未提交、未推送。
