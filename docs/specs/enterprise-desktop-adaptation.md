# ZCode 桌面企业适配总体规格

## 产品规则

- 企业桌面安装包及内嵌 Agent 由同一次构建选择企业适配包。适配包单独维护，可由企业私有仓库提供。ZCode 在现有构建入口和服务工厂接收实现。官方构建选择现有官方实现。
- 复用原版欢迎页、账户菜单、模型设置、插件市场、更新与 Bot 界面。企业用户以现有 `UserInfo` 表示。企业会话有效时开放工作区和任务接纳。
- 企业包按配置选择网络目标、默认资源和功能入口。关闭官方能力时，同时关闭其入口、调用和后台加载。首版验收覆盖桌面本地工作区及内嵌 Agent。

## 接口规格

| 接口           | 接入位置                                           | 规格                                                                            |
| -------------- | -------------------------------------------------- | ------------------------------------------------------------------------------- |
| 企业身份       | Host OAuth 服务、Renderer 欢迎页                   | [企业登录](./enterprise-desktop-adaptation/identity.md)                         |
| 模型 Provider  | Host 凭据与 Provider Registry、内嵌 Agent 模型请求 | [模型 Provider](./enterprise-desktop-adaptation/model-provider.md)              |
| GitLab 市场    | 内嵌 Agent 的市场注册与取件                        | [插件市场](./enterprise-desktop-adaptation/marketplace.md)                      |
| 应用更新       | Desktop Main 清单、强更检查与下载                  | [应用更新](./enterprise-desktop-adaptation/updates.md)                          |
| SSH 运行时下载 | Window Host 的 Source Server 发布解析与安装         | [SSH 运行时下载](./enterprise-desktop-adaptation/ssh-runtime-download.md)       |
| Bot Channel    | Host Bot 服务与渠道 Worker                         | [Bot Channel](./enterprise-desktop-adaptation/bot-channel.md)                   |
| 文档入口       | Main 与 Renderer 的帮助动作                        | [产品文档](./enterprise-desktop-adaptation/documentation.md)                    |
| 问题反馈       | Main 与 Renderer 的反馈动作、Host 反馈服务         | [问题反馈](./enterprise-desktop-adaptation/feedback.md)                         |
| 企业设置       | 本机设置页、Window Host 凭据服务                    | [企业设置](./enterprise-desktop-adaptation/settings.md)                          |
| 功能与入口显隐 | Main、Host、Renderer 与内嵌 Agent 的配置           | [功能可用性与 UI 显隐](./enterprise-desktop-adaptation/feature-availability.md) |

## 构建合同

同一份发行版描述提供发行版 ID、配置版本、公开配置，以及各调用进程需要的企业适配实现。构建阶段解析一次，按目标静态装配。企业构建缺少企业身份适配器、存在重复能力 ID，或缺少已声明启用功能的进程入口时，构建失败。进程启动时校验适配器提供了该能力所需的方法。

`ZCODE_DESKTOP_ENTERPRISE_ADAPTER` 指定企业包中的 JSON 清单，支持绝对路径或相对仓库根目录的路径。未设置时选择官方构建。清单包含 `id`、`version`、`productName`、`appId`、`protocol`、`entries` 与可选的 `publicConfig`。入口相对清单目录解析，`host` 必填，`main` 和 `agent` 按需提供。入口分别命名导出 `enterpriseHost`、`enterpriseMain`、`enterpriseAgent`。公开配置随桌面产物编译，凭据由适配器在运行时取得。企业清单路径与构建缓存摘要不作为运行时配置。

| 调用进程     | 构建输入                                | 状态与职责                                                  |
| ------------ | --------------------------------------- | ----------------------------------------------------------- |
| Desktop Main | 公开配置、更新实现                      | 安装包身份、原生菜单与更新状态机                            |
| Window Host  | 公开配置、身份、模型凭据、Bot、反馈实现 | 现有 OAuth 服务与凭据记录，任务接纳与业务服务               |
| Renderer     | 可公开的发行版配置                      | 显示会话状态、公开用户资料与功能入口                        |
| 内嵌 Agent   | 公开配置中所需部分、市场取件实现        | 现有运行时与插件生命周期。经现有 stdio 链路接收模型请求鉴权 |

从仓库根目录构建，清单依赖由企业包维护。安装包打包前会核对已暂存 Agent 与当前企业清单的摘要。

```sh
export ZCODE_DESKTOP_ENTERPRISE_ADAPTER=/path/to/enterprise-adapter/zcode-desktop.json
node scripts/build-desktop-agent-cli.mjs
pnpm --dir packages/desktop build:no-runtime-assets
pnpm --dir packages/desktop bundle
```

Host 实现可用 `@zcode/services/node` 导出的 `EnterpriseHostAdapter` 检查类型。Agent 接口为 `@zcode/adapters` 的 `EnterpriseAgentAdapter`。Main 更新使用[更新接口](./enterprise-desktop-adaptation/updates.md)定义的 `EnterpriseMainAdapter` 类型。清单和入口保存在同一个企业适配包内，构建环境能解析入口使用的依赖即可。

包版本、发行版 ID 和配置摘要是所有产物的构建缓存输入。企业包通过公开契约实现适配。各服务由现有工厂注入实现。随包发布的 Skill、MCP 和视图继续使用既有内置插件清单及加载方式。需要和官方包同机部署时，企业构建选择自己的应用 ID、业务数据目录和登录回调路由。

复用入口见[桌面构建](../../packages/desktop/tsup.config.ts)、[桌面打包](../../packages/desktop/electron-builder.config.js)、[Agent 打包](../../packages/desktop/scripts/prepare-agent-node-bundle.mjs)与[内置插件目录规格](./builtin-plugin-catalog-runtime-separation.md)。

## 所有者与依赖

```mermaid
flowchart TB
    Build["构建选择企业适配包"]
    Main["Main 更新与原生动作"]
    Host["Host 登录与服务装配"]
    UI["Renderer 界面投影"]
    Agent["内嵌 Agent 推理与市场"]
    Build --> Main
    Build --> Host
    Build --> Agent
    Build --> UI
    Host -->|会话状态与用户资料| UI
    Host -->|任务接纳与请求鉴权| Agent
```

正式企业构建的扩展实现以安装包为单位升级。工作区或市场插件使用现有扩展机制。企业登录会话、市场缓存、安装进度和 Bot 消息状态继续由表中的对应服务持有。

## 验收顺序

1. 同一检出版本连续构建官方包和企业包，检查各产物选用的实现与缓存隔离，验证企业登录和原版账户界面。
2. 在全新企业包检查设置、侧栏、会话操作、命令面板、原生菜单与托盘。关闭的功能没有入口，直接执行对应动作返回功能不可用。
3. 接入本地或内网验收服务，逐项执行接口规格的正常、失败、取消与重试场景。
4. 封锁官方 ZAI、BigModel 和官方 CDN，记录 Main、Host、Renderer、Agent 在启动、空闲和业务操作中的集成请求。企业能力可用，关闭的官方能力对这些目标的请求数为零。另用官方构建冒烟验证原有登录、市场和更新。
