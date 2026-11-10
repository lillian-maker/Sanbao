# 第 1 批分析 · texts 缺失分类 + 组件规格提取

日期：2026-11-10。输入：diff.csv（重采后）、styles.csv、theme-tokens.ts 当前值。

## texts 缺失 1,817 行分解

| 类别 | 行数 | 说明 |
|---|---|---|
| 共享侧栏块 | 613 | 20 条文案 × 25–28 屏：更新 pill、置顶、展开显示 · 另 3 个、任务树条目（德国市场进入等 12 个任务名）、未关联工作区、L/Lillian Li、徽标 9/6 |
| 屏内独立内容 | ~1,204 | 各屏页面数据与屏内文案，随域开发逐屏消化 |

结论：侧栏工作区任务树是单一最大缺口。补齐后一次消掉约 613 行 diff + 全部 30 屏视觉差的公共区域。

## styles 缺失-token 复核（对当前 theme-tokens.ts）

129 个 color 签名中 37 个已命中 token。92 个未命中分解：

| 类别 | 数量 | 处置 |
|---|---|---|
| macOS 窗口 chrome（#ff5f57/#febc2e/#28c840，92 屏） | 3 | 排除：mockup 标题栏红绿灯，非产品 UI |
| 主题矩阵/变体屏内容色（S080/S081/S084–S098） | ~85 | 内容数据色（主题预览色板），非 UI token；随主题矩阵屏开发以数据形式提供 |
| 中性/强调长尾（#000/#fafafa/#525252/#6b6b6b/#aec8e2/#0f1926 等） | ~4 | 逐屏判定，多为图片占位/特定组件 |

字体 251 行「缺失-字体」：Manrope + Noto Sans SC 已加载，styles.csv mapping_status 为第 2 步旧值，待 diff 复核确认命中。
圆角 31 档、效果 49 个：屏级核对项。

## 组件层修改清单（第 2 批输入）

1. 侧栏工作区任务树：置顶分组、未关联工作区分组、任务条目、展开显示 · 另 N 个、更新 pill、账户行。数据源 = BusinessMatter/Workspace 既有实体 + 徽标计数。
2. 共享组件规格（styles.csv 高频值）：卡片、输入框、composer、图标按钮、badge、chip。
3. `.workspace-create` 等 `control-min-height` 控件：comfortable 40px vs Figma 32px，屏级裁决。

## 产物

- 本文件：`.scratch/figma-sync/batch1-analysis.md`
- diff-gen.mjs：visual 比对改为 mockup 内嵌区 (80,112,1440,900) 固定裁剪（Q-X3）。
