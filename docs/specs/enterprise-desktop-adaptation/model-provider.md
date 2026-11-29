# 企业模型 Provider 接口

所属[总体规格](../enterprise-desktop-adaptation.md)。

## 接入合同

企业包复用现有模型配置和协议适配器，注册 Provider、模型、API 格式和端点。企业鉴权作为该 Provider 的访问方式进入现有 Provider Registry，独立于具体的模型接口格式。

清单的 `providerConfig` 可指向包内现有格式的 Built-in Provider release JSON。需要逐请求鉴权的 Provider 在 `publicConfig.modelProviders` 中声明其 ID 到受信基地址的映射，由 `enterpriseHost.modelProvider.resolveRequestAuth` 实现鉴权。现有 Registry 要求 API Key Provider 的 `access.apiKey` 有值。动态鉴权配置填入占位值 `enterprise-runtime`，实际请求由适配器返回的 API Key 或请求头鉴权，执行时清除静态凭据。普通 API Key Provider 沿用现有配置。

| 操作           | 输入                                                                                       | 输出与失败                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 注册模板与模型 | 构建配置中的稳定 Provider ID、模型目录、API 格式和受信端点                                 | 现有 Provider Registry 的模板与配置。设置页和模型选择沿用原版。                                                |
| 交换模型凭据   | 同次登录传入的企业用户与授权材料。按[身份合同](./identity.md)选择 SSO 授权结果或账号密码。 | Host 私有的模型 token、有效期及可选续期 token。可选用既有 API Key 配置。                                       |
| 解析请求鉴权   | Provider ID、模型 ID、本次实际请求目标、请求尝试标识及取消信号                             | 现有 `ModelRequestAuth` 形状中的 `apiKey` 或 `headers`。端点不匹配、会话失效或无法换证时返回可识别的连接错误。 |

## 状态与时序

- Registry 持有 Provider 和模型配置，Host 持有同一企业会话及 Provider 的模型凭据。请求临近发送时，经现有 Host 到 Agent 鉴权通道读取本次所需材料。实际发送、超时、取消和流处理由现有模型 Runner 负责。
- 现有请求鉴权消息尚未包含实际目标。企业路径在同一请求中补充校验后的目标信息，Host 与 Registry 中的 Provider 端点核对。目标字段在原有严格协议中声明，企业模式缺少或不匹配时拒绝取证。
- 企业适配器负责模型 token 的缓存和续期。同一会话及 Provider 可以共享一次续期。Host 每次解析完成后再次校验会话版本，请求目标由 Host 和 Agent 各自核对。Agent 在发送或重定向前复核鉴权材料适用范围，当前凭据仅适用于已配置目标。
- 原版任务、子 Agent 和模型连通性检测走同一鉴权路径。鉴权失败沿用现有可重试条件。新一轮尝试重新取鉴权材料，已收到流式输出的请求遵循原有重试语义。

复用[请求鉴权合同](../../../apps/zcode-cli/packages/contracts/src/model/invocation-context.ts)、[共享协议校验](../../../packages/shared/src/zcode-protocol/index.ts)、[Host 鉴权通道](../../../apps/zcode-cli/packages/bootstrap/src/zcode-protocol/provider-runtime-headers.ts)与[设置连通性检测](../../../packages/services/src/model-provider/providerSettingsConnectivity.ts)。

## 验收

- 同次企业登录能取到模型 token，设置页检测、普通任务及子 Agent 的流式调用均成功。
- 并发过期只发起一次有效换证。取消及退出期间的迟到 token 不覆盖当前状态。
- 鉴权不可用时显示可处理的错误。目标重定向到未配置地址时，该地址收不到企业凭据。
