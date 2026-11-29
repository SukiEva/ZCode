# 企业 SSH 运行时下载

企业可在 `publicConfig.remoteRuntimeReleaseRoot` 指定 HTTPS 发行根，公开源沿用既有下载方式。需要静态 token 时，`publicConfig.remoteRuntimeAuth` 声明 `{ tokenSettingId, header?, origins? }`。`tokenSettingId` 必须指向[企业设置](./settings.md)中的 `secret` 字段。默认使用 `Authorization: Bearer <token>`，指定 `header` 时直接写入该请求头，便于对接制品仓库。`origins` 声明额外受信的 HTTPS 来源。静态 token 仅自动发往发行根同源请求，其它受信来源可由企业适配器为本次请求单独签发授权。

Window Host 的发布解析器在清单和安装包实际发起请求前分别调用 `EnterpriseHostAdapter.remoteRuntime.resolveRequestAuth`（可选）。输入包含资源类型、版本、目标平台与架构、目标 URL、已配置的 token（仅发行根同源）和取消信号。返回本次目标的请求头或者签名 URL。配置了静态 token 且没有自定义适配方法时采用上述默认鉴权。下载器逐跳校验目标并重新取鉴权，签名 URL 和请求头只留在请求作用域。带凭据的 URL 不进入安装描述、缓存或日志。

配置 `remoteRuntimeAuth` 的 SSH 安装使用本机下载再上传。若存量连接选择了目标机直接下载，安装需要下载时提示在连接配置中切换为本机下载再上传。直接下载只适用于目标机可访问且无需客户端注入凭据的制品。连接到已安装的相同运行时沿用现有连接探测与复用流程。

```mermaid
sequenceDiagram
    participant H as Window Host
    participant A as 企业适配器
    participant C as 制品源
    participant S as SSH 目标机
    H->>A: 解析当前清单请求的鉴权
    H->>C: 取发布清单
    H->>A: 解析当前安装包请求的鉴权
    H->>C: 流式下载安装包
    H->>H: 校验版本、体积与 SHA-256 后发布缓存
    H->>S: 上传校验后的安装包并安装
```

取消沿用连接尝试的信号，清理临时文件。缺少 token、服务拒绝鉴权和目标未受信时，以现有下载错误通道返回可展示原因。源地址缺省时继续关闭企业远程制品下载。官方安装、已接纳会话和远端连接身份沿用现有合同。

## 验收

| 场景       | 操作与断言                                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------------------------- |
| ENT-SSH-01 | 隔离制品探针校验清单和归档均使用保存的 token。旋转 token 后重试读取新值。归档 SHA-256 校验成功后才上传。   |
| ENT-SSH-02 | 验证未配置 token、目标机直下、跨源重定向、取消、错误摘要。错误目标收不到鉴权，失败或取消不发布未校验归档。 |
