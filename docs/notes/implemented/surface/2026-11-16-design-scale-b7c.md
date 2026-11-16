# B7c 设计尺度收口：styles-overhaul 清零与圆角 token 对齐（2026-11-16）

## Problem

B7b 把字号七级、圆角四级落到 4 个样式表，但 `styles-overhaul.ts` 当时带有其他任务的未提交改动，棘轮给它留了豁免上限（字号 7、圆角 26）。同时发现一个更深的口径问题：卡片级圆角的唯一事实家 `--sage-radius` 在标准主题下是 **12px**，不在 DESIGN.md 的四级（6/10/14/999）里——棘轮只扫字面量，`var(--sage-radius)` 对它不可见，尺度在 token 层漏了。

## Decision

1. `styles-overhaul.ts` 33 处离尺度字面量全部替换，实测剩余 0；棘轮 `CEILING` 表清空，五个样式表上限统一为 0。
2. 替换按 DESIGN.md 语义分三档：卡片/行/浮层/模态 → `var(--sage-radius)`；卡片内的块（代码块、diff、折叠区、提示条）→ 10px；控件（按钮、输入、chip、菜单项、选项）→ 6px。
3. `theme-tokens.ts` 标准主题（light / dark）与 dark 样式 overlay 的 `radius` 由 12px 改为 14px，与 DESIGN.md「卡片=14」对齐。四种命名视觉样式的 overlay（新锐 18 / 时尚 3 / 舒适 12 / 极简 7）是 Figma 实测的样式身份，保持不动。
4. 字号无 token 家，离尺度值直接落到七级字面量（12.5→13、10→11、11.5→12、18→16）。

## Alternatives considered

- **token 保持 12px，卡片级写 14px 字面量**：否决。会让 `var(--sage-radius)` 与 DESIGN.md 长期漂移，且和全仓库卡片用法不一致。
- **新增字号 token（--sage-text-*）**：否决。DESIGN.md 的七级由棘轮在样式表层强制，token 化是另一层抽象，当前没有第二个消费方。
- **命名样式 overlay 一并收敛到尺度**：否决。18/3/7px 是各样式的可识别身份（大圆角/方角/小圆角），收敛会抹掉样式差异；尺度约束的是标准主题。

## Consequences

- 标准主题下所有 `var(--sage-radius)` 卡片从 12px 变 14px——视觉变化真实存在，属本批预期内的尺度对齐；命名样式下半径不变。
- `var(--sage-radius)` 同时被少量输入框/textarea 使用（既有语义模糊，token 同时承担卡片与部分控件），本批不拆分；若后续要严格「控件=6」，需要新增控件级 token，留作后续决策。
- 棘轮从此对五个样式表一视同仁，新增离尺度值直接判红。
- 验证：`desktop-design-scale.spec` + `theme-tokens.spec` 10 项通过；`test/product-app/` 57 文件 656 项通过；`tsc --noEmit` 0；`build-renderer` 1,810,214 字节（预算 5,400,000 内，`var(--sage-radius)` 比字面量略长，余量仍约 16 KB 级）。
