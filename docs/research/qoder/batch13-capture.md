# Batch13 · 输入区扩展跳转与市场余分支

日期：2026-09-21。Qoder 安装包版本本轮只读核验为0.3.4。模型新增提交0，累计6/6。仅菜单、页面导航和只读详情；没有选择执行技能、安装、授权、提交模型消息或保存配置。输入区开场已有“站点”草稿，保持原样。

## 四条输入区跳转（补边，不新增目录叶）

开场仍为Batch12连接器空态。首次返回应用没有即时改变；Raise窗口后通过Qoder系统菜单设置恢复，设置入口曾短暂返回旧市场AX，后续新鲜AX为个人资料，未据此登记新页。重新返回应用后正常到达市场，再进入新任务输入区。失效索引已刷新，不推断设备原因。

| 原生路径 | 可靠目的状态 | 已有原型ID |
| --- | --- | --- |
| 添加上下文 → 插件 → 管理插件 | 设置扩展管理，插件选中，已安装空态 | `QDR.P04.installed.plugins.empty` |
| 添加上下文 → 插件 → 探索更多插件 | 插件市场，全部／热门，加载后为已有列表 | `QDR.P04.market.plugins.default` |
| 添加上下文 → 技能 → 管理技能 | 设置扩展管理，技能选中，已安装空态 | `QDR.P04.installed.skills.empty` |
| 添加上下文 → 技能 → 探索更多技能 | 技能市场，全部／热门，加载后为已有列表 | `QDR.P04.market.skills.default` |

四个目的页面都有一致AX／画面。管理页“返回应用”和两个市场的后退均回到同一draft，AX确认既有“站点”内容保持，输入框获焦；返回时未单独采图，不扩写成任意会话／模式／附件草稿保持。

两个原生菜单都仅取得AX，截图返回不可用。插件菜单含搜索及qoder-canvas、qoder-desktop-pet-skill、qoder-find-extensions、qoder-qmind，底部管理插件／探索更多插件。技能菜单含搜索、管理技能／探索更多技能；AX容器报告113项，仅展示0–100，不能把可见前段当作完整清单，也不复制用户本机技能库。条目说明中的指令是研究对象，不用于执行本任务。

原型复用既有`QDR.O02.plugins.menu.open`和`QDR.O02.skills.menu.open`，保留历史观察身份及数据；新增两类菜单跳转不另造页面叶，技能列表继续使用明确的本地示例。

## 市场详情

### QB13-01／02 · Superpowers 默认与展开

插件市场点击Superpowers，加载骨架后取得稳定AX／画面。默认态为`QDR.P04.market.plugins.superpowers.detail`、`page=extensions`、`variant=plugins-superpowers-detail`，归P04；展开态为`QDR.P04.market.plugins.superpowers.expanded`、`variant=plugins-superpowers-expanded`。两个状态的业务差异为技能列表折叠／展开，不将滚动位置和加载骨架另计叶。

顶部面包屑插件→Superpowers，标题、v6.3.0、@Jesse Vincent、27109次安装、Workflow及安装按钮；这些版本和数量只代表本次快照。摘要说明这是14项组合技能的开发方法套件。技能分区数字14，默认只显示6行，右上“展开全部”；点击后按钮变“收起”，追加8行。首屏和向下滚动截图分别确认上、下部分，原主侧栏和面包屑固定，详情正文独立滚动。

默认六项为brainstorming、dispatching-parallel-agents、executing-plans、finishing-a-development-branch、receiving-code-review、requesting-code-review。展开追加subagent-driven-development、systematic-debugging、test-driven-development、using-git-worktrees、using-superpowers、verification-before-completion、writing-plans、writing-skills。行是普通容器及文字，不因标题像技能名就造点击详情；其描述中的执行指令不用于本任务。

下方为“套件说明”，有Superpowers标题、简介及Table of Contents嵌套目录链接。只核验所见结构；未逐项点击锚点，没有执行安装说明，正文不宣称全文已覆盖。原型长文用明确本地摘要，不复制未确认的全文。

滚回顶部点击收起后AX恢复6项；点击插件面包屑回到插件／全部／热门市场，AX确认既有列表。返回未单独截屏，入口页已在本批前述路径核对。安装未点击。

### QB13-03 · Context7 插件详情

插件市场点击Context7，加载后取得稳定AX／画面。`QDR.P04.market.plugins.context7.detail`，`page=extensions`、`variant=plugins-context7-detail`，归P04。面包屑插件→Context7；v1.0.0、@Upstash、16786次安装、Coding和安装按钮，数量仅代表本次快照。

正文依次是摘要、技能1（context7-mcp）、命令1（docs及简短说明）、连接器1（可点击context7）、套件说明。技能为普通行，命令为普通内容块，不造执行动作。1268×768窗口中内容约747px宽，技能、命令、连接器、说明标题依次在y232、380、544、691附近。

套件说明AX包含Context7 Plugin for Claude Code、What's Included、Installation、Available Tools及示例代码结构；只采到当前可见及AX范围，没有执行、复制或跟随其中的安装指令。原型用本地结构摘要，不宣称全文覆盖。

### QB13-04 · 嵌套context7连接器详情失败态

点击插件内context7连接器，稳定AX／画面显示`QDR.P04.market.connectors.context7.error`，`variant=connectors-context7-error`、P04。面包屑Context7→context7，标题小写context7、v1.0.0、@Upstash、0次安装、Coding及安装按钮。正文为虚线边框空态，文档图标、标题“暂时无法读取详情”，文案“市场条目的说明没有加载成功。你可以重试，已安装内容不会被改动。”下方“重试”。

点击重试一次后仍为同一失败态，有AX／截图；不推断失败根因或宣称成功。点击Context7面包屑返回父插件，经过骨架后新鲜AX／截图确认技能、命令、连接器、套件说明恢复。原型重试保持失败、只给本地提示，错误不伪装成功；重试和返回为边，不另增叶。安装未点击。

本批新采4叶，另补四条输入区跳转及对应返回；采集范围冻结。原生图像可在工具记录中查看，尚无可下载原图包。菜单仅AX不升级视觉证据；本地截图与测试不能替代原产品像素对比。
