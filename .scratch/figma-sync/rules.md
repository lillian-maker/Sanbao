# Figma 台账生成规则（待用户确认）

版本锁定：Figma file `dnmr3E1NLP19pX3X3ZSRxo` · version `2418744910092471861`（created 2026-11-06T13:39:31Z，lastModified 2026-11-06T13:44:30Z）。
唯一数据源：`.scratch/figma-sync/figma.json`（35,122,432 bytes）。此后不再请求未锁定版本。
生成器：`.scratch/figma-sync/gen-ledger.mjs`（可重跑，输出确定性）。

## 1. 屏幕口径（screens.csv · 104 行）

- 设计帧 = SECTION 的直接子级 `FRAME`，且名称不以「备注」开头。共 104 个。
- 备注帧（名称以「备注 ·」开头，104 个）**不进 screens.csv**。其内容已拆入：
  - `interactions.csv`：每帧固定三行「入口 / 去向 / 相关」；
  - `texts.csv`：`scope=note` 行，`screen_id` 归到被注释的设计屏。
  - 备注帧本身是设计注释，不是产品界面。**此条待确认（规则 R1）。**
- frame_kind：
  - `base`：Section 01–18 的常规屏（83 个）；
  - `theme-variant`：Section 19「风格与深色整页」15 个；
  - `viewport-variant`：Section 20「窄窗口整页」6 个。
- variant_of：变体帧名最后一个「·」之后的段名，等于某个 base 屏去掉「NN 」序号前缀后的名字。21/21 全部解析成功，无未解析项。
- 隐藏图层实测 0 个；零透明度节点 0 个；Figma 无「草稿」标记概念，未发现草稿帧。
- `page_key` / `code_entry` / `category` 三列留空，第 2 步映射时填写；`mapping_status=待映射`。

## 2. 文字口径（texts.csv · 8,787 行）

- 收录所有 `characters` 去空白后非空的 `TEXT` 节点：design 8,579 + note 208，与节点普查一致。
- 纯空白 TEXT 节点不产生行（无可见文字）。**规则 R2，待确认。**
- `characters` 保留原文（含换行、标点、空格），CSV 按标准转义。
- `parent_chain` = 从屏幕帧到该文本节点的祖先名（末 4 级，`>` 连接），用于定位元素。
- `override_ranges` = `characterStyleOverrides` 数量；该节点内被局部覆盖的字符段数。
- `screen_id` 对 note 行归到被注释屏（scope=note 区分）。

## 3. 资产口径（assets.csv · 343 行）

Figma 文件 `components`/`componentSets` 均为 0，且 REST 文档不含 vector path geometry，故「按主组件去重」以**视觉签名去重**为等价口径。**规则 R3，待确认。**

- `image-fill`（118 行）：节点 fills 中 `type=IMAGE` 的 `imageRef` 为签名。同一 imageRef 的所有使用合并为一行（例：同一头像照片跨 25 屏 40 次 → 1 行）。
- `icon` / `vector-art`（225 行）：满足「FRAME 子树含 VECTOR、不含 TEXT、不含 IMAGE 填充、直接子级 ≤40」的帧整体作为一个图标/插画资产。签名 = 子树类型分布 + 全部填充/描边颜色签名（含渐变色标）+ 宽高比。`max(宽,高) ≤ 96px` 归 `icon`，否则归 `vector-art`。
- `vector`（0 行）：不在上述帧内的孤立 VECTOR。本批结果为 0——所有矢量都被「Image」类帧包裹。
- 已知限制：同一图标若宽高比不同（如 16×16 与 16×20）会拆成两行，视为不同资产；步骤 3/6 复核时可合并判定。
- `canonical_name` 取出现次数最多的节点名（多为导入生成的 `Image`，仅供参考）。

## 4. 组件口径（components.csv · 232 行）

同样因无原生组件，按**结构签名聚类**：

- 对每个设计帧内的 `FRAME` 节点计算签名：`layoutMode | 子级数桶 | 子级类别序列(T/V/I/F/x) | 文本叶数桶 | 含矢量 | 圆角桶 | 有无填充`。
- 保留条件：跨 ≥2 屏 且 出现 ≥3 次，且（含可见内容 或 名称非泛型）。
- 泛型名（不视为语义组件）：`Container / Text / Image / Italic Text / Group / Main Content` 及其 `:margin/:align` 变体、`Small / Bold Text` 等排版包装名。
- `kind_guess` 为启发式（sidebar/table/definition-list/list/heading/link/nav-item-button/card/widget），第 2 步映射时逐簇定性校正。
- 头部簇为原子模式：单文本块（4,482 次/104 屏）、图标包装（1,433 次/99 屏）、侧栏导航行（nav-item/button 43 簇）。布局容器与业务组件混排，属预期——本台账是「重复模式清单」，不是「组件库」。**规则 R4，待确认。**

## 5. 样式口径（styles.csv · 482 行）

文件 `styles` 映射为空、节点无 `styles` 引用 → 无命名样式，按**取值派生**：

- `color`（129）：fills/strokes 中 SOLID 颜色，含 alpha。
- `gradient`（22）：渐变填充按 `类型|色标列表` 签名。
- `font`（251）：TEXT 节点 `style`（族/字重/字号/行高/字距/对齐）+ `styleOverrideTable` 中每个覆盖样式各计一次（覆盖表无字号，用该节点 base 字号）。
- `effect`（49）：`effects` 可见项按 `类型|位移|半径|扩散|颜色` 签名。
- `radius`（31）：`cornerRadius` 与 `rectangleCornerRadii` 取值。
- `theme_scope`：base / theme-variant / viewport-variant / mixed（按使用屏的 frame_kind 集合）。
- `code_token` 留空，第 3 步映射到 `theme-tokens` 等代码 token。

## 6. 交互口径（interactions.csv · 500 行）

- 备注帧解析：每帧固定 `入口 / 去向 / 相关` 三行 → 312 行（104×3）。`related` 是引用关系，不是可点交互；sync-check 按「引用可解析到屏幕」处理。**规则 R5，待确认。**
- 快捷键：扫描 design 帧内含 `⌘⌃⌥⇧` 的 TEXT，按屏去重 → 188 行。元素上下文记入 `detail`。
- 屏幕级「入口/去向」是设计稿给出的页面流转契约。
- **元素级点击交互**：Figma JSON 无原型数据（`interactions` 全空、`transitionCount=0`），静态稿推不出。第 3 步比对时按「代码实际行为 + E2E 测试」补登。**规则 R6，待确认。**

## 7. 数据口径（data.csv · 909 行）

- 候选级启发式：TEXT 命中模式（contact/currency/percent/datetime/status/count/bytes/version）→ 909 行；其中 413 行落在疑似列表结构内。
- 疑似列表结构：同一父级下 ≥3 个同结构签名的 FRAME 兄弟 → `list_structure_id`（LS-###）。仅表示「像列表」，不等于已确认实体。
- 已知噪声：状态词表与导航/筛选文案重叠（如侧栏「进行中」既是导航也是状态词），`parent_chain` 保留上下文供第 2 步甄别；映射时逐行定实体字段或标「排除-静态文案」。**台账行不删。**
- `candidate_entity` / `candidate_field` 留空，第 2 步映射。

## 8. 参考图口径（ref/ · 104 PNG + manifest.json）

- 来源：主仓 `assets/figma-reference/2026-11-06-final/`（119 个 PNG，15 组同序号重名）。
- 版本一致性核对：入库权威清单 `docs/specs/2026-11-06-figma-final-frame-inventory.json` 的 104 帧 nodeId+name+size 与锁定 `figma.json` **104/104 全等**，且该清单钉死的版本号与本次锁定版本相同 → 判定 PNG 与锁定版本一致，复制入 `ref/`。
- 命名：`NNN-<帧名空格转下划线>.png`；重名组取含「·」的规范名（与其余帧转义规则一致）。
- `manifest.json` 记录每屏 node_id、文件名、sha256，供 sync-check 校验完整性。

## 9. 排除/待决规则候选（用户已确认 2026-11-10）

| # | 规则 | 影响 | 决定 |
| --- | --- | --- | --- |
| R1 | 备注帧不作为屏幕；内容走 interactions+texts(scope=note) | screens.csv 104 行而非 208 | ✅ 同意 |
| R2 | 纯空白 TEXT 节点不入 texts.csv | texts.csv 少量节点不计 | ✅ 同意 |
| R3 | 无原生组件 → 资产/组件按签名去重 | assets/components 口径 | ✅ 接受 |
| R3b | **新增**：需要新增或替换组件时，以 Arc（github.com/kuratlielia/arc-library）免费组件为准 | 第 5 步开发约束 | ✅ 已记录 |
| R4 | 组件簇含原子排版/图标包装模式 | components.csv 232 行含非业务组件 | ✅ 接受 |
| R5 | interactions 的 related 行按引用处理，不要求 E2E | sync-check 口径 | ✅ 同意 |
| R6 | 元素级交互第 3 步补登（静态稿无 prototype） | interactions.csv 第 1 步不含 | ✅ 可接受 |
| R7 | Section 19/20 变体帧保留为独立行，但映射到同一代码页的主题/视口状态，不单独建路由 | screens.csv 21 行 variant | ✅ 同意 |
| R8 | data.csv 为候选级，chrome 误报在映射阶段标「排除-静态文案」 | data.csv 909 行 | ✅ 同意 |
| R9 | 帧 42「知识图谱」按屏幕实现（不排除） | screens.csv S042 → 新增/部分屏 | ✅ 按屏幕实现 |
| R10 | vector-art 插画类资产作为图片资源打包引用，不逐像素重绘 | assets.csv 89 行 | ✅ 打包引用 |

## 10. 台账完整性自检（gen-ledger.mjs 末尾内置）

- 每次重跑输出 7 张 CSV 的真实行数（含引号换行解析校验）。
- 当前读数：screens 104 / texts 8,787（design 8,579 + note 208）/ assets 343 / components 232 / styles 482 / interactions 500 / data 909。
- variants_unresolved = 0；ref_missing = 0。
