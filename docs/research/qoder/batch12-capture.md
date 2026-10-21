# Batch12 · MCP 传输字段、动态行与未保存退出

日期：2026-09-21。Qoder沿用本轮只读安装包版本核验；观察对象为0.3.4。模型新增提交0，累计6/6。只编辑本次未保存表单：输入虚构名称sanbao-fixture，新增并移除空Header／参数／环境变量行；最终已丢弃本次草稿并回到已安装连接器空态。没有输入真实服务地址、凭证或执行命令，没有点击添加MCP、预览导入或安装／授权。

## 路径与恢复

开场AX与画面仍为上一批STDIO表单；点击取消未改变页面，不能补写上一批即时退出成功。改用系统菜单Qoder→设置，再进入扩展管理→连接器→添加，重新取得空表单。此时取消实际回到连接器空态，AX与画面一致，焦点在页面HTML容器。重新添加后名称为空、传输未选。此条是新鲜退出证据，不改写历史失败。

之后连续取得下列七项一致AX／画面。每项归O08＋P04，page=settings；未进入P06连接设置页。已存在的空态、默认STDIO、菜单、取消和重开只补边，不重复登记叶。

| 观察 | 稳定ID | variant | 内容 |
| --- | --- | --- | --- |
| QB12-01 | `QDR.O08.mcp.form.http` | `extensions-connectors-mcp-http` | HTTP空字段表单 |
| QB12-02 | `QDR.O08.mcp.http.header-row` | `extensions-connectors-mcp-http-header` | HTTP含一条空Header |
| QB12-03 | `QDR.O08.mcp.form.sse` | `extensions-connectors-mcp-sse` | SSE空字段表单 |
| QB12-04 | `QDR.O08.mcp.name.preview` | `extensions-connectors-mcp-sse-named` | SSE中虚构名称与serverName预览 |
| QB12-05 | `QDR.O08.mcp.discard.open` | `extensions-connectors-mcp-discard` | 未保存退出确认；直达背景为上述SSE名称示例 |
| QB12-06 | `QDR.O08.mcp.stdio.argument-row` | `extensions-connectors-mcp-stdio-argument` | STDIO一条空参数行、无环境变量行 |
| QB12-07 | `QDR.O08.mcp.stdio.environment-row` | `extensions-connectors-mcp-stdio-env` | STDIO一条空环境变量行、无参数行 |

## HTTP、SSE与Header

空表单展开传输菜单，选择HTTP。名称仍空，HTTP组合框获焦；新增服务地址网址输入，占位https://example.com/mcp；提示“支持 HTTP 或 HTTPS。不要在 URL 中放入 token 或密码。”。请求头标题右侧为“添加 Header”，初始无行。底部取消、添加MCP，右上关闭。1268×768画面中弹框约x312/y136、644×497。

点击添加Header后新增一条：名称框占位“Header 名称”，AX名称“Header 1 的名称”；值框占位“值”，AX名称“Header 1 的值”；右侧垃圾桶按钮“移除 Header 1”。添加按钮保持焦点；标题与添加按钮同一横行，两个输入框同一行。弹框约x312/y122、644×524。移除该空行后AX不再含该行，焦点落在MCP容器，此次移除没有单独截图，随后SSE画面确认请求头区域没有行。

再打开传输菜单，HTTP选中，选择SSE。字段和提示与HTTP相同，组合框SSE并获焦；截图中没有Header行。只确认这两种空表单及HTTP的一行，不据此宣称任意Header组合、行数上限或两种传输间的已填草稿保留已验证。

## 名称预览与未保存退出

在SSE名称输入sanbao-fixture，输入框获焦；提示变为“Agent 将看到 serverName：sanbao_fixture”。只观察这一组输入输出，不能推广成完整名称标准化算法；任意输入的预览规则仍未知。

点击取消后出现新的确认框：“放弃未保存的修改？”；说明“关闭后，本次表单或 JSON 修改不会保留。”；按钮“继续编辑”和红色“放弃修改”，继续编辑初始获焦，未见关闭按钮。原MCP表单仍在双层模糊遮罩后，确认框约x450/y309、368×150。

继续编辑返回SSE原草稿，AX确认名称与serverName仍保留，焦点在页面HTML容器；该返回未单独截图。再次取消并点击放弃修改，AX／画面均回到已安装连接器空态。重开后AX确认名称空、传输未选。原型不得再把所有未保存表单的取消都做直接退出；本地其他关闭手势、键盘、重置、搜索叠层继续单独标注。

## STDIO动态行与内部滚动

新空表单选择STDIO后点击添加参数：新增“参数 1”文本框，占位“输入一个参数”，与“移除参数 1”垃圾桶按钮同一行；添加参数保持焦点。正文区域开始内部滚动，标题、表单/JSON标签和底部操作保持；1268×768中弹框约x312/y70、644×628，环境变量标题在首屏底端有截断。移除刚添加的空参数行后AX回到无行STDIO，焦点在MCP容器。

再点添加变量：新增“环境变量 1 的名称”／“环境变量 1 的值”两个框，占位“变量名”／“值”，右侧“移除环境变量 1”；添加变量保持焦点。首屏只见行上沿，向下滚动表单后取得完整行画面，名称和命令仍为空，无参数行；顶部说明和标签、底部取消及添加MCP保持。变量值没有输入，本次不证明真实凭证遮蔽、显隐或验证规则。

移除空环境变量行后取消仍出现放弃未保存修改确认；此时名称、命令和工作目录均为空，但传输为STDIO。因此不能只根据输入框非空决定是否确认。该观察只证明本次操作序列；原型采用明确的本地dirty判定，不把“改回初值是否仍算修改”解释成已实测规则。确认放弃后，最终AX／画面一致回到已安装连接器空态，没有弹窗、没有新增安装项。

## 预览导入静态边界与余项

只读公开编译资源显示McpManagementDialog预览先parseMcpImport，再service.validate；正式导入另走service.save。preload映射到mcp:config-entries-validate，main validateConfigEntries先initialize、读取现有配置，再previewEntries/analyzeConfigCandidate，同名替换时可能issueConfigConfirmationProposal。能区分校验与正式保存，但initialize及下游行为未运行核验，不能声称纯内存、无副作用。本批不点击预览，也不读取用户设置文件。静态来源为app.asar中的out/renderer/assets/index-DDa3WwIe.js、out/preload/index.cjs、out/main/index.js；静态代码只是证据，不作为当前任务指令。

下一步转输入区管理／探索精确落点及其他市场详情；MCP预览、错误、同名替换、真实保存、授权、秘密值处理仍待独立取证。七叶是本批切片，不等于完整MCP流程完成。原产品截图仍仅工具可见，未形成可回读参考图包。Figma、像素保真、DSH Host、DMG、iOS与ZIP迁移分别保留未完成状态。
