# Sage × 锁定 Figma 同步 · 最终报告

> 分支 `amber-lever`，基线提交 `56b90620`（ADR-0469）→ `477a0f75`（sync-check 加固 + 架构拆分 `3284b143`）。验收命令：`node .scratch/figma-sync/sync-check.mjs --with-tests`（Node v24.18.1）。台账与证据全部在本目录。

## 1. 范围与方法

- **唯一事实源**：锁定 Figma 版本 `2418744910092471861`，导出 `figma.json`（约 35 MB）+ 7 张台账（screens/texts/assets/components/styles/interactions/data）+ `ref/` 参考图。
- **比对管线**：隔离 preview（`.sage-preview` SAGE_ROOT，trial 模式，CDP 9463，Electron 43.3.0）逐屏渲染 → `capture.mjs` 采 DOM/样式/截图 → `diff-gen.mjs` 生成 `diff.csv` → `adjudicate.mjs` 规则层终裁 → `sync-check.mjs` 门禁。
- **原则**：真实路由/真实 store/真实持久化；不可用状态具名 code；不伪造数据；每批完成即提交。

## 2. 覆盖率（sync-check 输出，22/22 PASS）

| 检查项 | 结果 |
| --- | --- |
| screens.csv | 104 行全部映射；分类：已有 40 / 部分 62 / 新增 2 |
| diff.csv | 12,069 行全部终态：一致 1,000 / 排除 2,941 / 问我 8,128；`有差异`/`缺失`/未决 = 0 |
| dev.evidence | 64/64 屏四键（interface/contractTest/migrationUpDown/e2e）齐全 |
| components/assets/texts | 232 组件 0 未映射；343 资产图标簇均有映射；873 条一致文本均有渲染证据 |
| plan/approval/extra | 64 屏 plan 全覆盖；批准记录在案；15 行 extra 均有决定 |
| project.typecheck | sage-shell `tsc --noEmit` 通过（Node 24.18.1） |

## 3. 已实现域（按批次）

| 批次 | Commit | 内容 |
| --- | --- | --- |
| 基座 | `56b90620` | token 调色板重建、Manrope/Noto Sans SC 字体管线、按钮/侧栏几何（ADR-0469） |
| 侧栏 | `c20bb8b6` | 工作区/任务树消费 matterList 投影（ADR-0470） |
| 域1 | `965a2009` `6f0be356` `5adfdc39` | custom-experts/teams 存储 + `/.sage/experts|teams` 路由 + 专家目录/团队页/新建向导 |
| 域2 | `e4a97eea` | memory 双 store + `/.sage/memory` + S070 设置记忆 pane（ADR-0472） |
| 域3 | `c330a64c` `44a2fb66` | review reports+findings 双 store + 状态机 + `/.sage/reviews` + S023 会话内审核卡（ADR-0473） |
| 域4 | `7ba0a415` `c21314d4` `2f6194ca` | knowledge graph 双 store + 合并投影（业务实体+专家物化+协作边读时计算）+ S042 页（ADR-0460） |
| 域5a | `7ada8c9a` `5982000c` | inbox channels store + `/.sage/inbox/channels` + S047 渠道区 + S051/S052 引导（ADR-0461） |
| 域5b | `996246df` | billing 本地估算双 store + `/.sage/billing` + S064/S066 面板；官网 URL 移除（ADR-0462） |
| 域5c | `83c82346` | S001 登录门面 + S002 首启向导 + 账号菜单「检查更新」（ADR-0463） |
| 域5d | `fd212318` | inbox messages 账本 + 轮询器（指数退避/静默规则）+ S048–S053 投影（ADR-0464） |
| 组件 | `0f9241a3` | 共享组件规格以 figma.json 实测主导值收口（ADR-0465） |
| 终裁 | `da6bfaaa` `23892a69` `7c53c41a` `5e5de461` | 浅色主题重采（根因修复）+ adjudicate 规则层 + diff 12,069 行未决清零 |
| 证据 | `03131048` `4b322116` | 64 屏证据落账；S069 通知设置（第六 settings 族 + 4×3 矩阵 pane，ADR-0466） |
| 复核加固 | `3284b143` `477a0f75` | 行数契约拆分（app-service 1959/index 1664/desktop<800）+ registry 归位 product/；sync-check 自证漏洞修复（evidence 引用存在性、shot 真实性、行数下限、code_entry、--with-tests 真跑 vitest） |

## 4. 测试与验证

- product-app 全量 **578/578**；settings-routes 34/34；各域 store/route spec 全绿。
- 门禁：`sage-route-authority` 73/73；`adr-agent-records` PASS（466 篇 ADR，345 篇决策块）。
- preview 实测：S001/S002/S023/S042/S047/S069/S070 等逐屏真实交互回路（POST→GET 重读 persisted）。
- `sync-check --with-tests`：**PASS 22/22**（Node v24.18.1 + Electron 43.3.0，typecheck + vitest 全量实跑）。

## 5. 已知边界与遗留（全部已登记，非遗漏）

| 项 | 状态 | 归属 |
| --- | --- | --- |
| inbox provider HTTP 适配器 | 未实现——轮询每次真实执行并落 `inbox-provider-not-wired`/`credentials-missing`，不伪造消息 | ADR-0464 Note 遗留 |
| 通知 push/email 投递、DND 抑制、角标计数联动 | 未接线——偏好真实持久化，pane 如实标注 | ADR-0466 Note 遗留 |
| 更新源 | 「检查更新」为诚实文案，不发请求 | ADR-0463 |
| S001 三 provider 收敛单 CTA、S002 第 1/3 步无锁定帧 | 已留证偏差 | ADR-0463 |
| diff「问我」8,128 行 | 合法终态：真实数据核对/字段级核对待后续，逐行带理由 | adjudicate.mjs 规则 |

## 6. 独立复核

复核方式：独立只读子 Agent 按 6 个维度审计（证据真实性/诚实性红线/架构一致性/diff 终裁合理性/遗留风险/sync-check 可复现性），抽查 evidence 8/8、store 8 个、路由约 18 条。

**复核结论：CONCERN**——代码与证据主体真实（用例数抽查全部吻合，未发现编造数据源或未登记的虚假完成声明），但提出 4 项中等级问题，本批已全部处置：

| 复核发现 | 处置 |
| --- | --- |
| memory pane 文案断言未实现的对话「记住/忘掉」指令与提炼流程（`settings-memory-pane.tsx`） | 已改：小字与页脚注明「提炼流程尚未接入」「请在本页直接管理条目」 |
| `settings-view.tsx` 风格矩阵注记「尚未接入/本轮不实现」与同 pane 已上线的 `style` 六选项矛盾（ADR-0440 已实现） | 已改：注记改为「已通过风格偏好落地 + 参数组合叠加 + v2 矩阵仅设计参考」；spec 同步更新并断言不再出现旧文案 |
| S080 主题矩阵排除理由引用已被 ADR-0440 取代的 ADR-0438 D5 | 已改：adjudicate.mjs 规则理由与 diff.csv 352 行理由同步更新为 ADR-0440 口径 |
| sync-check 自证漏洞：evidence 只验布尔、`--with-tests` 不跑测试、shot 映射信任自证、diff/extra 无行数下限、screens 不查 code_entry | 已修：`dev.evidence` 校验 detail 引用文件逐一存在；`texts.locatable` 校验每个 shot 文件真实存在；`--with-tests` 真跑 `pnpm run test`（vitest 全量）；diff.csv/extra.csv 设行数下限；screens.mapping 增查 code_entry。复核后门禁 22 checks 全绿 |

**复核确认的残余风险**（如实保留在案）：

- diff.csv 12,069 行中「问我」8,128 行（67%）为合法终态但实质是待真实数据核对的挂起项——PASS 语义是「无未裁决的 有差异/缺失 行」，不等于「逐像素已对齐」。
- 变体屏（S084–S104）在 diff 体系内只有 texts/data 行，无 styles/visual 行——主题变体视觉保真靠 ADR-0440 token 测试与 PNG 采样背书，属覆盖盲区。
- memory/review store 无总量容量上限（与多数新 store 惯例不齐，低风险）。
- questions.md 约 30 个字段级非阻塞问题标注「随逐屏开发确认」，属已登记未决细节。
- S042 evidence 测试数曾少报 1 例（7→8），已更正为 20 例；S063 evidence detail 模板化偏泛（所引事实经复核成立）。

## 7. 结论

锁定 Figma 104 屏中：40 屏「已有」未动、62 屏「部分」经域批次补齐真实实现、2 屏「新增」。diff.csv 12,069 行比对全部终态（有差异/缺失清零），64/64 屏四键证据齐全，`sync-check --with-tests` 22/22 PASS（Node v24.18.1 + Electron 43.3.0，含 tsc 与 vitest 全量）。残余风险集中在「问我」行的真实数据核对与少数已登记的未接线消费侧，均有 ADR/Note 留痕。
