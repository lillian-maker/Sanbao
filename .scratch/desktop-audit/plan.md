# P2 / P3 处理方案（plan.md）

按 收益/成本 排序。每项：范围 → 验收标准。根因与证据见 issues.csv。

1. **F-006 应用菜单**（收益高/成本低）：main/index.ts 用 `Menu.buildFromTemplate` 设置中文菜单（Sage/文件/编辑/显示/窗口/帮助），显示菜单含「进入全屏 ⌃⌘F」(role togglefullscreen)，去掉开发者工具项；帮助菜单指向帮助与诊断。验收：`snapshot --surface menubar` 顶层为中文 6 项；`press ctrl+cmd+f` 后窗口 bounds 变为显示器尺寸且 Esc 可退出。
2. **F-008 消息编辑按钮无障碍名**（高/低）：aria-label 改为「编辑第 N 条消息」，messageRef 进 data-message-ref。验收：snapshot 中无 `req-sage.` 出现在 name。
3. **F-004 原生 select 选项文案**（高/低）：settings-view.tsx DEVICE_PREFERENCE_OPTIONS 渲染中文标签（浅色/深色/跟随系统）；workspace 页 select 选中项有可读 name。验收：`--surface menu` 项为中文；工作区页 unnamed=0。
4. **F-009 工作区行破坏性操作**（高/中）：「移除工作区」改为次级/危险样式 + 原位确认与撤销（参考 Arc delete 行为描述）。验收：点击后出现确认，取消不改变列表；确认后出现撤销提示。
5. **F-007 事项管理卡**（中/中）：7 个按钮收成「归档 ▾ / 恢复 / 重命名」一主二次；删除工程口吻说明。验收：卡内仅 1 个主按钮；visual 单一主操作 通过。
6. **F-005 右键菜单**（中/中）：desktop-context-menu 挂到消息、事项行与专家卡；验收：right-click 后 `--surface menu` 可读且 Esc 关闭。
7. **F-013 「与 X 对话」落点**（中/中，待确认）：确认设计意图（新开事项 vs 注入当前会话）；若新开，走 quick-start 并预填主责专家。验收：从专家页发起后会话标题/主责为该专家。
8. **F-011 新建专家卡裁切**（中/低，待确认）：核对是否滚动容器；若为裁切，容器 overflow 可见或分页。验收：visual 无重叠不越界 通过。
9. **F-010 新建事项标签位置**（低/低）：标签置于输入框上方。验收：三字段标签位置一致。
10. **控件尺寸 54 格不通过**（中/低）：text-button（如「编辑」「查看详情」）命中区 <20px；给 text-button 最小 24px 点击高度。验收：visual 控件尺寸列无不通过。
11. **F-012 「取消开工」→「取消」**（P3，低/低）。
12. **F-001 残留 a11y**（P2）：启动失败框 snapshot TIMEOUT；改用 app ready 后的 `dialog.showMessageBox`（带「打开数据目录」按钮）。验收：`snapshot --surface alert` 可读出文案与按钮。
13. **阻塞项补测**（需你授权）：断网/恢复、权限降级、--headed 悬停/按下/拖放、系统外观设置、写入测试 API Key 走通一次完整回合（会话控制卡 7 类状态）。
