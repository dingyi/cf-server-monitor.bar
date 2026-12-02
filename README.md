# CF Server Monitor for Metrix.Bar

[![Check](https://github.com/dingyi/cf-server-monitor.bar/actions/workflows/check.yml/badge.svg)](https://github.com/dingyi/cf-server-monitor.bar/actions/workflows/check.yml)

把 CF-Server-Monitor 放进 macOS / Windows 的菜单栏、刘海和桌面小组件。插件只读访问现有 Worker API，不需要修改服务端，也不会下发任何 Agent 命令。

## 功能

- 菜单栏：在线数、离线数、平均 CPU、实时带宽，macOS 支持迷你趋势图。
- 弹出面板：集群 KPI、服务器卡片/表格、搜索、排序、单机详情。
- 历史趋势：CPU、内存、上下行带宽、磁盘 IO，支持 1 小时、12 小时、24 小时、7 天。
- 网络质量：电信、联通、移动、BGP 和自定义节点的延迟、丢包与延迟趋势。
- 流量与到期：月流量、流量上限、重置日、到期日和价格。
- 告警：离线、恢复、CPU/内存/磁盘超阈值、月流量超阈值、即将到期。
- 桌面小组件：集群总览、单台主机、告警。
- 中英文界面，跟随 Metrix.Bar 语言。

## 安装

1. 安装 [Metrix.Bar](https://metrix.bar/) 0.3.0 或更高版本。
2. 下载 [`dist/cf-server-monitor.bar`](dist/cf-server-monitor.bar)。
3. 在 Metrix.Bar 中选择 **Import .bar…** 并导入。
4. 打开插件设置，填写：
   - **Worker URL**：你的 CF-Server-Monitor 地址，例如 `https://monitor.example.com`。
   - **App Password**：公开站点可留空；私有站点、隐藏服务器、7 天历史需要填写。
5. 按需调整刷新间隔、菜单栏格式、告警阈值和通知。

App 访问口令在 CF-Server-Monitor 后台的 **安全设置 → App 访问口令** 中创建，长度为 16–32 位。插件只把它放进 `X-App-Password` 请求头，Metrix.Bar 会将它保存在系统凭据库中。

## 使用的 API

| 接口 | 用途 |
| --- | --- |
| `GET /api/servers` | 服务器列表、最新指标、聚合状态、三网延迟窗口 |
| `GET /api/server?id=` | 单台服务器详情 |
| `GET /api/history/all?id=&hours=` | 历史图表 |

插件不调用 `/admin/api`，不修改服务器、设置或 Agent。超过 24 小时的历史需要 App 访问口令。

## 开发

在仓库根目录执行：

```bash
npm install
npm run build   # 生成 dist/cf-server-monitor.bar
npm test        # 运行插件单元测试与渲染测试
```

在 CF-Server-Monitor 主仓库中开发时，也可以使用根目录的 `npm run build:bar` 和 `npm run test:bar`。

源码结构：

```text
cf-server-monitor.bar/
├── manifest.js          # .bar 元数据、输入项、权限与 XML 生成
├── vite.config.js       # 单文件 Worker 构建
├── src/
│   ├── index.js         # scheduled / render / event 入口
│   ├── store.js         # Vue 响应式状态
│   ├── cfsm/            # API 客户端、字段归一化、历史加载
│   ├── domain/          # 告警状态机
│   ├── host/            # $metrix 宿主能力封装
│   └── ui/              # 面板、菜单栏、刘海、小组件
└── test/                # Node 测试
```

## 已知边界

- CF-Server-Monitor 没有开放 Docker、systemd、S.M.A.R.T. 和告警历史接口，因此插件不展示这些内容。
- 第一版使用轮询，不依赖 WebSocket。这样可以避免浏览器式 WebSocket 无法携带 `X-App-Password` 请求头的问题。
- 如果 Cloudflare 安全规则拦截了 Metrix.Bar 的请求，需要为插件请求放行；App 访问口令不能替代 Cloudflare WAF 规则。
- 刘海、部分小组件能力和独立 App 入口取决于 Metrix.Bar 的版本与订阅。
- Vue 已打进 `.bar` 文件，运行时不需要访问第三方 CDN；唯一网络权限是用户填写的 Worker 地址。

## 许可证

本插件按 [Apache-2.0](LICENSE) 发布。界面架构与部分工具模式参考了 [beszel.bar](https://github.com/miantiao-me/beszel.bar)，第三方声明见 [NOTICE.md](NOTICE.md)。