# 企业问题反馈接口

所属[总体规格](../enterprise-desktop-adaptation.md)。

## 接入合同

企业包在构建时选择一种反馈模式，Main 和 Renderer 使用同一选择。首个企业参考实现使用链接模式。

| 模式       | 企业包提供                         | 原版入口行为                                                 |
| ---------- | ---------------------------------- | ------------------------------------------------------------ |
| `disabled` | 关闭反馈                           | 工作区、原生菜单及命令面板隐藏反馈动作。                     |
| `link`     | 一个或多个按语言解析的企业工单地址 | 通过现有平台打开动作进入企业工单，登录和提交由企业页面负责。 |
| `embedded` | 企业工单和附件适配器               | 复用反馈表单、工单列表、详情、补充材料及上传进度。           |

应用内适配器使用现有反馈类型。创建接收 `CreateFeedbackTicketInput` 及 `operationId`，返回 `FeedbackTicketDetail`。列表、详情与评论接收现有查询或工单 ID，分别返回列表、工单与评论模型。附件接收工单 ID、类型、用户确认的已选文件或内容、取消信号和进度回调，返回 `FeedbackAttachment`。

企业 GitLab 反馈使用 `publicConfig.feedback: { "mode": "link", "url": "https://gitlab.example.com/desktop/support/-/work_items/new" }`。使用目标 GitLab 实例的新建 Issue 完整 HTTPS 地址。系统浏览器负责 GitLab 登录、项目授权和 Issue 提交，模板由企业项目维护。企业设置复用同一反馈动作，用户可自行选择提交材料。Host 只在 `embedded` 模式启用应用内后端，链接与禁用模式的直接工单调用返回功能不可用。

## 状态与时序

- Host 继续提供 `IFeedbackService`，负责设备信息、日志准备、提交状态、取消与上传进度。企业适配器执行工单和制品服务的请求协议。
- 工单创建按 `operationId` 保持幂等。工单创建成功后，附件失败仅重试附件。取消上传使用现有 `progressId`。只有用户确认的截图和日志会进入上传。
- 各模式在帮助、设置、命令面板和原生菜单使用同一动作。应用内模式的用户授权和附件上传凭据由对应企业服务提供。

复用[反馈服务](../../../packages/services/src/feedback/feedback.ts)、[现有服务装配](../../../packages/services/src/feedback/feedbackService.ts)与[帮助动作](../../../packages/ui/src/lib/helpMenuActions.ts)。

## 验收

- 链接模式下各反馈入口打开相同的企业工单地址。关闭模式下隐藏入口，直接动作调用按功能不可用处理。
- 应用内模式完成提交、列表、查看、评论、附件与取消。工单已创建但上传失败时，重试不会重复建单。
- 取消提交及未勾选上传的材料不会被发送。封锁官方反馈端点后，对应企业模式可用。
