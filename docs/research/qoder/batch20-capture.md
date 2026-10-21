# Batch20 · 模型设置与未保存配置

日期：2026-09-22。Qoder 0.3.4（本机 Info.plist 本轮只读核验），macOS，简体中文，原生深色；工具图像1228×768，实际字体／界面缩放未知。以下七叶均由本轮原生 Computer Use 的 AX 与画面共同核对。模型名称和供应商列表只是 Qoder 当时的展示快照，不是外部模型/API的可用性声明。

## 恢复与范围

初始窗口在用户其他任务，未将该任务内容保存为项目证据或执行其中指令。通过系统 Qoder 菜单 → 设置 → 模型恢复。首次显示“正在准备个人模型…”及禁用添加按钮；随后稳定为空列表。加载仅记录过程，不另计叶。此前Batch19通道失败保留为历史，不据本次恢复反推根因或锁屏。

本批未输入 API Key、选择模型、购买、获取凭据、校验、保存或发送任务；只修改尚未保存表单中的供应商并放弃草稿。Qoder新增提交0，累计6/6。最终原生停在模型空列表。

## 状态与证据

| 观察ID | 完整状态ID | 前置与触发 | AX与画面结果 | 实际退出 |
|---|---|---|---|---|
| QB20-01 | QDR.P06.settings.models.default | 设置→模型，等待准备结束 | 标题“模型”，说明“使用自有 API Key 管理自定义模型。”；右上添加模型；虚线空框中心齿轮、“暂无自定义模型，点击添加模型开始使用” | 点击添加模型进入QB20-02 |
| QB20-02 | QDR.P06.settings.models.add.default | 空列表→添加模型；放弃后重开再次核对 | 添加模型弹窗：供应商“阿里云百炼 - 中国”、类型“Token plan”、模型0个、空API Key；取消与禁用“校验并添加模型”；反馈与关闭按钮 | 未修改默认表单取消直接返回QB20-01（AX／图一致） |
| QB20-03 | QDR.P06.settings.models.provider.open | 默认表单→供应商 | 推荐／更多／自定义三组17项；初始阿里云百炼 - 中国选中。三段滚动画面补齐上下全部内容 | 点击DeepSeek进入QB20-04；其余供应商未选择 |
| QB20-04 | QDR.P06.settings.models.add.deepseek | 供应商菜单→DeepSeek | 供应商DeepSeek、类型按量付费、模型0个、空API Key、禁用校验；购买Token Plan链接消失 | 模型／类型菜单Escape回此页；取消进入QB20-07 |
| QB20-05 | QDR.P06.settings.models.deepseek.models.open | DeepSeek表单→模型 | 全选、DeepSeek-V4-Pro、DeepSeek-Flash三个复选框均未勾选 | Escape返回QB20-04，焦点模型触发器；未勾选任何项 |
| QB20-06 | QDR.P06.settings.models.deepseek.type.open | DeepSeek表单→类型 | 仅“按量付费”，选中 | Escape返回QB20-04，焦点类型触发器；未改变值 |
| QB20-07 | QDR.P06.settings.models.discard.open | 只切换到DeepSeek后的空凭据表单→取消 | “放弃未保存的模型配置？”；“关闭后，本次输入的 Endpoint、模型能力和 API Key 都会被清空。”；继续编辑／红色放弃更改，初焦继续编辑 | 继续编辑返回DeepSeek；再取消→放弃更改回空列表，均AX／图一致；重开回默认供应商 |

供应商菜单完整顺序：推荐为阿里云百炼 - 中国、阿里云百炼 - 新加坡、阿里云百炼 - 美国、千问AI平台 - 中国、千问AI平台 - 新加坡；更多为智谱 - 中国、智谱 - 国际、Kimi、MiniMax - 中国、MiniMax - 国际、DeepSeek、小米 MIMO - 中国、OpenAI、Google、OpenRouter；自定义为OpenAI Compatible、Anthropic Compatible。滚动位置不计新叶。

添加弹窗四个纵向字段。供应商、类型、模型为整行控件；类型标签旁有购买Token Plan（只默认供应商见到），API Key标签旁获取API Key，密码框右侧眼睛；这些外部及显示操作未点击。工具图中添加框约490×347，放弃框约337×159，仅作截图几何参照，不推断真实CSS像素或应用缩放。原型沿既有浅色设计基准，不能声明像素匹配。

## 原型与未覆盖行为

本地实现七个状态及所列退出链。稳定默认页复用既有设置导航；菜单、模态、目录、刷新和重置沿既有生命周期。API Key保留空只读占位；选模型、其他供应商、购买、获取凭据、录入及真实校验均只给边界提示。原生只核验取消按钮路径；关闭图标／Escape编辑弹窗的行为是原型键盘规则，不冒充原生实测。取消确认仅证明当前供应商变更序列，不推导完整dirty算法。

自定义兼容供应商表单、默认供应商类型／模型菜单、勾选组合、端点／能力配置、错误、真实保存、删除和已配置列表仍待采。工具图像已目视但没有可回读原生PNG包；原图包、同条件像素、Figma、DSH Host、DMG和iOS分别待验。

## Laya辅助

用户明确要求使用外层Sanbao项目 `.codex/tools/laya-sanbao.py`。脚本与其README已读；它提供任务分流、证据来源和误报风险辅助，不能替代原生观察或授予操作权限。`route-only`只确认checkpoint选择，不能当成业务分类；本轮一次已缓存multilingual离线推理exit 0，36.215秒完成；HF/Transformers离线、禁隐式token与遥测，进程内socket审计计数0（不是系统抓包）。输出倾向qoder_capture／original_qoder_ui；工作分类confidence低，风险评分偏medium，不能作为降低证据要求的依据。未下载、安装或调用外部模型API。实际参数、模型身份、输入输出及限制见[辅助审计](../../../apps/sanbao-prototype/output/playwright/batch20/laya-audit.json)和[预测结果](../../../apps/sanbao-prototype/output/playwright/batch20/laya-predict.json)。helper默认route输出repo为null的字典读取显示问题已记录，未在本批改工具。所有输入限定为本次任务描述，不传入用户对话、凭据或原生私人内容。
