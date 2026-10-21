# Batch19 · 语音输入设备、快捷键编辑与词汇草稿

本轮跨2026-09-21至2026-09-22（Asia/Shanghai），于9月22日整理。用户明确要求使用已配置TypeSafe skill并按既定下一批顺序执行。只读Info.plist新鲜核对Qoder 0.3.4、`com.qoder.app`。模型新增0，原Qoder受控提交仍累计6/6。

## 取证条件与通道

起点已不在上批语音页；通过系统Qoder菜单→设置→语音恢复。该路径和以下三项取得匹配的AX／画面。原生深色、工具图像1228×768，应用缩放未知。原型沿既有浅色结构基准，本批不作同条件像素结论。原生图像在工具中可见，尚无可本地回读的原图包。

三项完成并清空未保存词汇后，按计划进入模型设置：新鲜AX的模型按钮点击后页面仍为语音；基于当前画面的模型坐标点击返回 `noWindowsAvailable`。重新绑定应用后系统Qoder菜单可打开，但设置菜单项点击又返回 `The element ID is no longer valid`。因此停止依赖该通道的模型采集，不再追加模型叶；不能据此断言设备锁屏、模型设置不可用或失败根因。前三项成功与后续失败分别保留。

## 三个新增叶

均归P06、page=settings；variant取状态ID去掉 `QDR.P06.settings.` 的后缀。不改写任何历史entry或旧观察身份。

| 观察 | 完整状态ID | 原生触发与结果 | 原生退出与边界 |
|---|---|---|---|
| QB19-01 | `QDR.P06.settings.voice.input-device.open` | 语音默认页“输入设备：自动”打开向下菜单，三项依次为自动（选中）、Default - MacBook Pro麦克风 (Built-in)、MacBook Pro麦克风 (Built-in)。AX与菜单画面一致。 | Escape关闭，焦点回输入设备且值仍自动。没有选择新设备或授予麦克风权限；列表只代表本机当时快照，不代表所有机器设备。 |
| QB19-02 | `QDR.P06.settings.voice.shortcut.edit` | 实时语音行铅笔打开“修改‘实时语音快捷键’快捷键”（实际中文双引号）弹窗，背景模糊，内容见下文。 | 点击取消恢复语音页；当前⌘⇧L未改变。没有录制、保存或触发实时语音；原生Escape和右上关闭未操作。 |
| QB19-03 | `QDR.P06.settings.voice.word.draft` | 常用词纠正的空输入键入 `sanbao-fixture`，添加按钮从禁用变可用，其余布局不变。AX与草稿画面一致。 | 在输入框中⌘A、Backspace清空，添加恢复禁用；复用QB18-05的默认页，只补清空边。没有点击添加，不存在本批添加成功、持久化或删除词条结论。 |

### 实时语音快捷键编辑器

标题精确为 `修改“实时语音快捷键”快捷键`。说明：“按下包含 ⌘/Ctrl、⌃ 或 Option/Alt 的新组合键。Escape 可取消修改。”当前快捷键为⌘、⇧、L键帽；全宽“按下新快捷键”按钮获得焦点；帮助文本“录制区已聚焦，直接按下新的组合键。”底部取消及禁用的保存快捷键，右上关闭。

这与QB18-04的设置命令编辑器使用相同布局，但命令身份与当前键不同，因此另记叶。只采从语音设置进入该编辑器，不推断快捷键列表中对应命令的入口路径已验。

## TypeSafe skill 的具体应用

本轮已读取项目配置的TypeSafe skill，来源为外层Sanbao项目的 `.agents/skills/typesafe-ai/SKILL.md`（本机技能，不属于此源码归档）。官方[文档索引](https://docs.typesafe.ai/llms.txt)经web工具不可达后，通过只读HTTP GET成功读取；另读取[构建指南](https://docs.typesafe.ai/concepts/how-to-build-with-system-one.md)、[引用核验示例](https://docs.typesafe.ai/cookbooks/citation_check)与[置信度说明](https://docs.typesafe.ai/confidence)。

用于本批的方法是：已知规则、精确匹配和执行保留在代码中；先验证状态ID、原文值、文件hash与断言引用，再人工核对前置条件、动作和上下文是否支持声明。菜单可打开不支持“设备选值已保存”，输入草稿可见不支持“词汇添加成功”。复用现有 `originalBehaviorStatus`／`originalEvidenceNote` 和交互边记录，不增加服务或判断层。

本批没有调用TypeSafe模型API、安装SDK、读取凭据或上传原生画面，没有TypeSafe概率结果，也不套用cookbook示例阈值。使用skill的方法与实际服务集成是不同结论。

## 原型与未完成项

本地原型复刻三态并保留URL直达；内部菜单／编辑动作保留当前词汇草稿，目录切换、刷新与显式重置恢复目标状态快照。设备菜单选择只提示并保留自动；编辑录制仅提示、保存禁用；词汇添加只提示且不写入任何服务。未知词只保留本地草稿，不扩写为新的原产品观察。

键盘导航、Escape、焦点恢复、全局搜索叠层、重置及紧凑布局是本地交互合同，须经浏览器检查后在[回执](batch19-implementation-receipt.md)记录。模型默认页仍未采，作为下一处断点；语音持久化、设备实际切换、录音／播放／权限结果仍待各自取证。原图包、像素校准、Figma、DSH Host、DMG、iOS及ZIP迁移未在本批执行。
