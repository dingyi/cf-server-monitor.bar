import { SERVER_ICON_DATA_URI } from "./src/ui/icons.js";

export const languageInput = {
  name: "lang",
  type: "select",
  label: "Language",
  zh: { label: "语言" },
  default: "auto",
  options: [
    { value: "auto", label: "Follow Metrix.Bar", zh: "跟随 Metrix.Bar" },
    { value: "en", label: "English" },
    { value: "zh", label: "简体中文" },
  ],
};

export const manifest = {
  id: "cf-server-monitor",
  title: "CF Server Monitor",
  version: "0.1.0",
  minAppVersion: "0.3.0",
  description: "Watch your CF-Server-Monitor fleet from the menu bar, notch, and desktop widgets.",
  locales: {
    "zh-Hans": {
      title: "CF Server Monitor",
      description: "在菜单栏、刘海与桌面小组件中查看 CF-Server-Monitor 服务器状态。",
    },
  },
  icon: SERVER_ICON_DATA_URI,
  category: "monitor",
  refresh: "1m",
  material: "solid",
  placements: "menubar",
  openMode: "flyout",
  windowStyle: "standard",
  widget: true,
  notch: true,
  homepage: "https://github.com/dingyi/cf-server-monitor.bar",
  license: "Apache-2.0",
  permissions: {
    network: [{ origin: "{{ inputs.server }}", fromUrl: true, allowHttp: true }],
  },
  inputs: [
    languageInput,
    {
      name: "server",
      type: "string",
      label: "Worker URL",
      default: "https://status.example.com",
      placeholder: "https://monitor.example.com",
      help: "Your CF-Server-Monitor Worker address. HTTP is allowed for LAN or local development.",
      required: true,
      zh: {
        label: "Worker 地址",
        help: "CF-Server-Monitor 的 Worker 地址，内网或本地开发可使用 HTTP。",
      },
    },
    {
      name: "appPassword",
      type: "secret",
      label: "App Password",
      help: "Optional for public sites. Required for private sites, hidden servers, and history longer than 24 hours. Create it in Admin → Security → App Password.",
      zh: {
        label: "App 访问口令",
        help: "公开站点可留空；私有站点、隐藏服务器和超过 24 小时的历史需要填写。在后台 → 安全设置 → App 访问口令 中创建。",
      },
    },
    {
      name: "refreshInterval",
      type: "select",
      label: "Refresh Interval",
      default: "30",
      help: "How often to poll the Worker while Metrix.Bar is running.",
      zh: { label: "刷新间隔", help: "Metrix.Bar 运行时轮询 Worker 的频率。" },
      options: [
        { value: "15", label: "15s", zh: "15 秒" },
        { value: "30", label: "30s", zh: "30 秒" },
        { value: "60", label: "60s", zh: "60 秒" },
        { value: "120", label: "2m", zh: "2 分钟" },
        { value: "300", label: "5m", zh: "5 分钟" },
      ],
    },
    {
      name: "trayFormat",
      type: "select",
      label: "Menu Bar",
      default: "online",
      help: "What to show in the menu bar.",
      zh: { label: "菜单栏显示", help: "菜单栏显示的内容。" },
      options: [
        { value: "online", label: "Online (4/5)", zh: "在线数 (4/5)" },
        { value: "online_rate", label: "Online + Bandwidth", zh: "在线数与带宽" },
        { value: "cpu", label: "Average CPU", zh: "平均 CPU" },
        { value: "rate_spark", label: "Bandwidth Sparkline (macOS)", zh: "带宽迷你图 (macOS)" },
        { value: "cpu_spark", label: "CPU Sparkline (macOS)", zh: "CPU 迷你图 (macOS)" },
      ],
    },
    {
      name: "notchMetric",
      type: "select",
      label: "Notch Metric",
      default: "online",
      help: "Metric shown in the screen notch (Plus).",
      zh: { label: "刘海屏指标", help: "刘海屏显示的数值（Plus）。" },
      options: [
        { value: "online", label: "Online (4/5)", zh: "在线数 (4/5)" },
        { value: "cpu", label: "Average CPU", zh: "平均 CPU" },
        { value: "rate", label: "Bandwidth", zh: "实时带宽" },
      ],
    },
    {
      name: "widgetMode",
      type: "select",
      label: "Desktop Widget",
      default: "overview",
      help: "What desktop widgets display.",
      zh: { label: "桌面小组件", help: "桌面小组件显示的内容。" },
      options: [
        { value: "overview", label: "Overview", zh: "集群总览" },
        { value: "system", label: "Single Server", zh: "单台主机" },
        { value: "alerts", label: "Alerts", zh: "告警" },
      ],
    },
    {
      name: "widgetSystem",
      type: "string",
      label: "Widget Server",
      help: "Single Server widget only. Enter a server ID or exact name; leave blank to follow the selected server.",
      zh: {
        label: "小组件主机",
        help: "仅单台主机小组件生效。填写服务器 ID 或准确名称；留空跟随当前选中主机。",
      },
    },
    {
      name: "notify",
      type: "bool",
      label: "Notifications",
      default: false,
      help: "Notify when a server goes offline, recovers, or crosses the alert threshold.",
      zh: { label: "桌面通知", help: "主机离线、恢复或资源超过阈值时提醒。" },
    },
    {
      name: "threshold",
      type: "integer",
      label: "Alert Threshold %",
      default: 90,
      help: "Alert when CPU, memory, disk, or monthly traffic reaches this percentage (0 disables).",
      zh: {
        label: "告警阈值 %",
        help: "CPU、内存、磁盘或月流量达到该百分比时提醒，0 为关闭。",
      },
    },
  ],
  apis: ["app", "intl", "shell", "localStorage", "notification", "clipboard", "match-media"],
  docs: `Read-only CF-Server-Monitor dashboard for Metrix.Bar.

Quick Start
1. Enter your Worker URL, for example https://monitor.example.com.
2. Public sites can leave App Password empty. For private sites, hidden servers, or 7-day history, create a 16–32 character App Password in CF-Server-Monitor Admin → Security and paste it here.
3. Choose a refresh interval and menu bar format.

Notes
- The plugin only calls read-only APIs: /api/servers, /api/server, and /api/history/all.
- It never changes servers, settings, or agents.
- Docker, systemd, and S.M.A.R.T. data are not exposed by CF-Server-Monitor and are not shown.`,
  docsLocales: {
    "zh-Hans": `只读的 CF-Server-Monitor Metrix.Bar 看板。

快速开始
1. 填写 Worker 地址，例如 https://monitor.example.com。
2. 公开站点可留空 App 访问口令。私有站点、隐藏服务器或 7 天历史需要先在 CF-Server-Monitor 后台 → 安全设置 中创建 16–32 位 App 访问口令，再粘贴到这里。
3. 选择刷新间隔和菜单栏显示格式。

说明
- 插件只调用只读接口：/api/servers、/api/server、/api/history/all。
- 不会修改服务器、设置或 Agent。
- CF-Server-Monitor 未开放 Docker、systemd 和 S.M.A.R.T. 数据，因此不展示这些内容。`,
  },
};

function escapeAttr(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function cdata(value) {
  return String(value).replaceAll("]]>", "]]]]><![CDATA[>");
}

export function renderBar(definition, script) {
  const attributes = [
    ["protocol-version", "0"],
    ["min-app-version", definition.minAppVersion],
    ["id", definition.id],
    ["title", definition.title],
    ["version", definition.version],
    ["description", definition.description],
    ["icon", definition.icon],
    ["category", definition.category],
    ["refresh", definition.refresh],
    ["material", definition.material],
    ["placements", definition.placements],
    ["open-mode", definition.openMode],
    ["window-style", definition.windowStyle],
    ["widget", definition.widget ? "true" : undefined],
    ["notch", definition.notch ? "true" : undefined],
    ["homepage", definition.homepage],
    ["license", definition.license],
  ];

  const root = attributes
    .filter((entry) => entry[1] !== undefined && entry[1] !== "")
    .map(([name, value]) => `${name}="${escapeAttr(value)}"`)
    .join(" ");

  const sections = [`<bar ${root}>`];

  for (const [lang, locale] of Object.entries(definition.locales ?? {})) {
    const attrs = [
      `lang="${escapeAttr(lang)}"`,
      locale.title ? `title="${escapeAttr(locale.title)}"` : "",
      locale.description ? `description="${escapeAttr(locale.description)}"` : "",
    ]
      .filter(Boolean)
      .join(" ");
    sections.push(`  <locale ${attrs} />`);
  }

  const network = definition.permissions?.network ?? [];
  if (network.length) {
    sections.push("  <permissions>");
    for (const rule of network) {
      if (typeof rule === "string") {
        sections.push(`    <network origin="${escapeAttr(rule)}" />`);
      } else {
        const attrs = [
          `origin="${escapeAttr(rule.origin)}"`,
          rule.fromUrl ? 'from-url="true"' : "",
          rule.allowHttp ? 'allow-http="true"' : "",
        ]
          .filter(Boolean)
          .join(" ");
        sections.push(`    <network ${attrs} />`);
      }
    }
    sections.push("  </permissions>");
  }

  if (definition.inputs?.length) {
    sections.push("  <inputs>");
    for (const input of definition.inputs) {
      const attrs = [
        `name="${escapeAttr(input.name)}"`,
        `type="${escapeAttr(input.type)}"`,
        input.label ? `label="${escapeAttr(input.label)}"` : "",
        input.default === undefined ? "" : `default="${escapeAttr(input.default)}"`,
        input.placeholder ? `placeholder="${escapeAttr(input.placeholder)}"` : "",
        input.help ? `help="${escapeAttr(input.help)}"` : "",
        input.required ? 'required="true"' : "",
      ]
        .filter(Boolean)
        .join(" ");

      const locale = Object.entries(input.zh ?? {})
        .map(([key, value]) => `${key}="${escapeAttr(value)}"`)
        .join(" ");
      const options = (input.options ?? []).map((option) => {
        const base = `value="${escapeAttr(option.value)}" label="${escapeAttr(option.label)}"`;
        return option.zh
          ? `      <option ${base}><locale lang="zh-Hans" label="${escapeAttr(option.zh)}" /></option>`
          : `      <option ${base} />`;
      });

      if (!locale && options.length === 0) {
        sections.push(`    <input ${attrs} />`);
      } else {
        sections.push(`    <input ${attrs}>`);
        if (locale) sections.push(`      <locale lang="zh-Hans" ${locale} />`);
        sections.push(...options, "    </input>");
      }
    }
    sections.push("  </inputs>");
  }

  if (definition.docs) {
    const locales = Object.entries(definition.docsLocales ?? {}).map(
      ([lang, text]) =>
        `    <locale lang="${escapeAttr(lang)}"><![CDATA[${cdata(text)}]]></locale>`,
    );
    sections.push(
      ...(locales.length
        ? [`  <docs><![CDATA[${cdata(definition.docs)}]]>`, ...locales, "  </docs>"]
        : [`  <docs><![CDATA[${cdata(definition.docs)}]]></docs>`]),
    );
  }

  const apis = definition.apis?.length ? ` apis="${escapeAttr(definition.apis.join(" "))}"` : "";
  sections.push(`  <script${apis}><![CDATA[${cdata(script)}]]></script>`);
  sections.push("</bar>", "");
  return sections.join("\n");
}