# 退役默认桌面首页 hero 文案（P1-T7）

- 日期：2026-10-18
- 状态：implemented locally；真机截图未跑
- 对应决策：[ADR-0373](../../../adr/ADR-0373.md)
- 范围：`apps/sage-shell/src/product/app/desktop/page.tsx`、`apps/sage-shell/test/product-app/desktop-page.spec.tsx`

## Problem

默认桌面 `HomeContent` 硬编码 `<h1>不止于编程</h1>` 与“你好，欢迎来到 Sage。”（`page.tsx:1259`），与两条产品事实冲突：

1. 状态矩阵 `QDR.P01.home.workspace` 的 `sageSurface` 是“经营事项工作台入口”，disposition 为 `adapt`——首屏主对象应是经营事项，不是品牌口号。
2. [ADR-0259](../../../adr/ADR-0259.md) 引用的冻结语气是 `dense + calm + evidence-first + operational`，明确不使用大面积 hero、不把功能说明写进页面代替清晰控件。

同时 ADR-0259 Decision 1 的字面射程是**旧 workbench 的 Overview 面板**（`sage-hero*` / `sage-network*` / `sage-matter-layout`），`test/ui-shell-visual.spec.ts` 断言的是 `renderSageDocument()`，并不覆盖默认 desktop。因此本票必须给出独立判定，不能引用 ADR-0259 当作直接授权。

文案出处：`assets/qoder-reference/screenshots-index.json:536` 记录它是 Qoder 新任务页的品牌区；`docs/notes/implemented/architecture/2026-10-05-sanbao-default-desktop-t01.md:48` 记录了同一观察。文案有出处，但出处是“原产品品牌区”，不是 Sage 的事项工作台语义。

## Decision

- 判定：矩阵的 adapt 语义 + ADR-0259 引用的冻结语气共同要求默认桌面不以品牌 hero 为主对象。ADR-0259 的字面射程不覆盖此处，但它的语气约束覆盖；本票按“没有 Sage 语义来源票据”处理，删除 hero 文案。
- 删除 `<h1>不止于编程</h1>` 与“你好，欢迎来到 Sage。”；保留 `.welcome-heading` 容器与 `TreeStamp`，不重排首页布局。
- `desktop-page.spec.tsx` 的两条正向断言改为负向断言，并新增独立负向用例（标题不存在、两句文案不出现、TreeStamp 容器仍在）。
- 不在 `ui-shell-visual.spec.ts` 增加该断言：它渲染的是旧 `renderSageDocument()`，从未包含这两句，在那里断言会是恒绿假证据（P-02）。
- 不在 `styles.ts` 改动：`.welcome-heading` 样式仍被 TreeStamp 使用，本票只删文案。

## Alternatives considered

- 保留文案并在 Note 记录出处：拒绝。出处是原产品品牌区；Sage 的矩阵语义是事项入口，保留会让首屏继续以宣传语为主对象。
- 用新文案替换（如“经营事项工作台”）：拒绝。本票禁止自创文案；事项入口的正式文案应随 QDR.P01.home.workspace 的纵向实现另行定义。
- 把断言加进 `ui-shell-visual.spec.ts`：拒绝。该 spec 的对象是旧 renderer，不会触达默认 desktop，属假绿。

## Consequences

- 默认桌面首屏不再出现“不止于编程”与问候语；TreeStamp 保留。
- 首屏的“主对象”问题尚未解决：事项入口的正式呈现仍待 QDR.P01.home.workspace 的实现票。
- 旧 renderer 的 hero 退役事实不受影响。

## Verification

- `pnpm --dir apps/sage-shell test ui-shell-visual product-app/desktop-page`：2 files / 58 passed。
- `pnpm --dir apps/sage-shell exec tsc --noEmit`：exit 0，无输出。
- 未证明：真机截图未跑；真实 Electron computed 布局未跑；首页视觉密度与原型对照未做。
