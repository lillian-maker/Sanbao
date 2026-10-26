---
name: mywork-visual-acceptance
description: QDR.P09 我的工作工作面的视觉验收记录，涵盖三态、筛选词汇、320px 降级与两处真机缺陷修复。当需要确认 P09 视觉基线或复核真机读数时使用。
---

# QDR.P09 我的工作 · 视觉验收

- 证据包：[mywork-va-readings.json](evidence/2026-10-26-mywork-va-readings.json)
- 截图目录：`assets/sage-reference/screenshots/2026-10-26-mywork-va/`
- 实现：[P09 全链路](../architecture/2026-10-26-collaboration-work-item-p09.md)
- 先例：[P07 视觉验收](2026-10-26-collaboration-visual-acceptance.md)

## 采集条件

| 项 | 值 |
| --- | --- |
| 应用 | `SAGE_TRIAL_MODE=1` |
| 数据根 | 独立 `SAGE_ROOT`（`.../opencode/sage-p09c`） |
| 驱动 | Electron + CDP `127.0.0.1:9222` |
| 截图 | `Page.captureScreenshot` |
| 320px | `Emulation.setDeviceMetricsOverride({width:320,...})` |
| 数据 | 真实写入两次新建，列表由 `/.sage/state` 重读 |

## 读数

| 状态 | 列表 sw/cw | 文档 sw/cw | 行尺寸 | 主题 | 密度 |
| --- | --- | --- | --- | --- | --- |
| empty-1440 | 740 / 740 | 1440 / 1440 | — | light | comfortable |
| draft-1440 | 740 / 740 | 1440 / 1440 | — | light | comfortable |
| list-1440 | 740 / 740 | 1440 / 1440 | 738×80 | light | comfortable |
| detail-1440 | 740 / 740 | 1440 / 1440 | — | light | comfortable |
| list-320 | 278 / 278 | 320 / 320 | 276×102 | light | comfortable |

三层宽度各自相等：列表容器、行、文档都没有横向溢出。

## 三态区分

| 状态 | 文案 |
| --- | --- |
| store 可读 + 筛选后 0 行 | 当前筛选下没有本地工作项。 |
| store 不可用 | 协作存储不可用（…） |
| 尚未读取 | 协作数据尚未读取。 |

三者各有测试与负向对照（`collaboration-page.spec.tsx`）。

## 真机发现并修复的两处缺陷

这两处在单元测试里都通过，只在真实渲染下可见。

### 1 · 上下文输入没有可见标签

截图 `02` 初版：字段填了「本周 · 取证边界」，但输入框上方只有 `placeholder`。`placeholder` 一旦被填满就消失，用户看到的是一个无名输入框。

修复：包进 `<label>`，与「种类」保持同一结构。

### 2 · 空态与计数行自相矛盾

截图 `01` 初版：筛选「动态」下显示「当前筛选下没有本地工作项。」，紧接下一行却是「本地工作项 1 条」。

那个数字是**总数**，不是筛选后的数量。两句话都真，但并排读起来像矛盾。

修复：`本地工作项 N 条` → `本地工作项共 N 条`。只改 my-work 的措辞；P07/P08 的同类文案已由 owner 签字，不在本批范围。

两处各补一条测试，把行为钉住。

## 一次采集事故（如实记录）

首轮读数全部来自**旧实例**：新实例启动时 `9222` 已被占用（日志 `bind() failed: Address already in use (48)`），CDP 连的仍是旧进程，于是页面显示旧代码。

教训：启动后必须核对 `DevTools listening` 出现且 `lsof -iTCP:9222` 的 PID 属于本次启动；只看截图会被旧窗口欺骗。

另：`dsh-app://` 窗口依旧不可 `Page.reload`（会污染 frame policy），本轮全部用重启替代。

## 请 owner 确认

1. 三种数据状态的说法是否合适。
2. 列表行信息层级（标题 / 摘要 / 种类 chip / 上下文）是否符合预期。
3. 320px 单列降级是否可接受。
4. 详情页明确写「没有处置入口」而不给按钮，这个取舍是否认可。
