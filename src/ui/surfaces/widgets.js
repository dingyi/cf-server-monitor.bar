import { clamp, formatRate, formatUptime, statusTone, statusWord } from "../../cfsm/format.js";
import { t } from "../../host/bridge.js";
import { SERVER_SVG } from "../icons.js";
import { h } from "../kit.js";
import { PAL } from "../theme.js";

const TONE_COLOR = {
  success: "success",
  warning: "warning",
  danger: "error",
  accent: "accent",
  muted: "secondary",
};

const wText = (text, props = {}) => h("Text", { text: String(text), maxLines: 1, ...props });
const wColor = (tone) => TONE_COLOR[tone] ?? "secondary";
const pct = (value) => `${Math.round(value)}%`;

function wRow(left, right, gap = 8) {
  return h("Row", { gap, alignItems: "center" }, left, h("Spacer"), right);
}

function wHeader(title, trailing) {
  return h(
    "Row",
    { gap: 6, alignItems: "center" },
    h("Icon", { svg: SERVER_SVG, size: 14, color: "primary" }),
    wText(title, { fontSize: 13, fontWeight: 600 }),
    h("Spacer"),
    trailing ?? null,
  );
}

function wNote(header, message, detail) {
  return h(
    "Column",
    { gap: 6 },
    header,
    h("Spacer"),
    wText(message, { fontSize: 13, fontWeight: 600, maxLines: 2 }),
    detail ? wText(detail, { fontSize: 11, color: "secondary", maxLines: 3 }) : null,
    h("Spacer"),
  );
}

function wBar(label, value) {
  return h(
    "Column",
    { gap: 4 },
    wRow(
      wText(label, { fontSize: 12 }),
      wText(pct(value), { fontSize: 12, fontWeight: 600 }),
      6,
    ),
    h("Progress", {
      value: clamp(value / 100, 0, 1),
      color: value >= 90 ? "error" : value >= 65 ? "warning" : "success",
    }),
  );
}

function metricBarsGrid(system, lang) {
  return h(
    "Grid",
    { columns: 3, gap: 10 },
    wBar("CPU", system.cpu),
    wBar(t(lang, "内存", "MEM"), system.mem),
    wBar(t(lang, "磁盘", "DISK"), system.disk),
  );
}

function resolveWidgetSystem(ctx) {
  const { systems, widgetSystem, selectedSystemId } = ctx;
  const query = widgetSystem.trim();
  if (query) {
    const byId = systems.find((system) => system.id === query);
    if (byId) return byId;
    const matches = systems.filter(
      (system) => system.name.toLowerCase() === query.toLowerCase(),
    );
    if (matches.length === 1) return matches[0];
  }
  return (
    (selectedSystemId && systems.find((system) => system.id === selectedSystemId)) ||
    systems[0]
  );
}

function overviewWidget(ctx, family) {
  const { lang, systems, fleetSummary: summary } = ctx;
  const color = wColor(ctx.verdictTone);
  const header = wHeader(
    "CFSM",
    family === "small" || !systems.length
      ? null
      : wText(ctx.verdictText, { fontSize: 11, fontWeight: 600, color }),
  );

  if (!ctx.configured) {
    return wNote(
      header,
      t(lang, "未连接", "Not connected"),
      t(lang, "在设置中填写 Worker 地址", "Enter the Worker URL in settings"),
    );
  }
  if (!systems.length) return wNote(header, ctx.verdictText);

  if (family === "small") {
    return h(
      "Column",
      { gap: 4 },
      header,
      h("Spacer"),
      h(
        "Row",
        { gap: 4, alignItems: "end" },
        wText(String(summary.up), {
          fontSize: 30,
          fontWeight: 700,
          color: summary.up === summary.total ? "primary" : color,
        }),
        wText(`/ ${summary.total} ${t(lang, "在线", "up")}`, {
          fontSize: 12,
          color: "secondary",
        }),
      ),
      wText(ctx.verdictText, { fontSize: 11, color, maxLines: 2 }),
    );
  }

  if (family === "medium") {
    return h(
      "Column",
      { gap: 7 },
      header,
      h("Spacer"),
      ...systems.slice(0, 4).map((system) => {
        const live = system.status === "up";
        return wRow(
          wText(system.name, {
            fontSize: 12,
            fontWeight: 500,
            color: live ? "primary" : wColor(statusTone(system.status)),
          }),
          live
            ? wText(
                `CPU ${pct(system.cpu)} · ${t(lang, "内存", "MEM")} ${pct(system.mem)} · ${t(lang, "磁盘", "DISK")} ${pct(system.disk)}`,
                {
                  fontSize: 11,
                  color:
                    Math.max(system.cpu, system.mem, system.disk) >= 65
                      ? wColor(
                          Math.max(system.cpu, system.mem, system.disk) >= 90
                            ? "danger"
                            : "warning",
                        )
                      : "secondary",
                },
              )
            : wText(statusWord(system.status, lang), {
                fontSize: 11,
                color: wColor(statusTone(system.status)),
              }),
        );
      }),
      h("Spacer"),
    );
  }

  const cpuSpark = ctx.fleetHistory.map((point) => point.avgCpu).slice(-32);
  return h(
    "Column",
    { gap: 8 },
    header,
    ctx.caps.widgetChart && cpuSpark.length > 1
      ? h("Chart", {
          type: "line",
          height: 36,
          yDomain: [0, 100],
          strokeWidth: 1.5,
          series: [{ color: PAL.blue, points: cpuSpark }],
        })
      : null,
    ...systems.slice(0, 5).flatMap((system, index) => [
      index ? h("Divider") : null,
      h(
        "Column",
        { gap: 4 },
        wRow(
          wText(system.name, { fontSize: 12, fontWeight: 600 }),
          wText(
            system.status === "up"
              ? formatUptime(system.uptimeMs, lang)
              : statusWord(system.status, lang),
            {
              fontSize: 11,
              color:
                system.status === "up"
                  ? "secondary"
                  : wColor(statusTone(system.status)),
            },
          ),
          6,
        ),
        system.status === "up" ? metricBarsGrid(system, lang) : null,
      ),
    ]),
    systems.length > 5
      ? wText(t(lang, `另 ${systems.length - 5} 台`, `${systems.length - 5} more`), {
          fontSize: 11,
          color: "secondary",
        })
      : null,
    h("Spacer"),
  );
}

function singleSystemWidget(ctx, family) {
  const { lang } = ctx;
  const system = resolveWidgetSystem(ctx);
  const header = wHeader(
    system?.name || "CFSM",
    system
      ? wText(statusWord(system.status, lang), {
          fontSize: 11,
          fontWeight: 600,
          color: wColor(statusTone(system.status)),
        })
      : null,
  );

  if (!system) return wNote(header, t(lang, "暂无主机", "No servers yet"));
  if (system.status !== "up") {
    return wNote(
      header,
      statusWord(system.status, lang),
      system.lastSeen
        ? `${t(lang, "最后上报", "Last seen")} ${new Date(system.lastSeen).toLocaleString()}`
        : "",
    );
  }

  if (family === "small") {
    return h(
      "Column",
      { gap: 6 },
      header,
      h("Spacer"),
      wBar("CPU", system.cpu),
      wBar(t(lang, "内存", "MEM"), system.mem),
      wBar(t(lang, "磁盘", "DISK"), system.disk),
    );
  }

  const bars = metricBarsGrid(system, lang);
  if (family === "medium") {
    return h(
      "Column",
      { gap: 8 },
      header,
      h("Spacer"),
      bars,
      wRow(
        wText(formatUptime(system.uptimeMs, lang), { fontSize: 11, color: "secondary" }),
        wText(formatRate(system.bandwidth, true), { fontSize: 11, color: "secondary" }),
      ),
    );
  }

  const rows = ctx.detail?.id === system.id ? ctx.detail.rows : [];
  const cpuPoints = rows
    .map((row) => Number(row.cpu))
    .filter(Number.isFinite)
    .slice(-48);
  const memPoints = rows
    .map((row) => {
      const total = Number(row.ram_total);
      const used = Number(row.ram_used);
      return total > 0 && Number.isFinite(used) ? (used / total) * 100 : null;
    })
    .filter((value) => value !== null)
    .slice(-48);

  return h(
    "Column",
    { gap: 10 },
    header,
    bars,
    ctx.caps.widgetChart && (cpuPoints.length > 1 || memPoints.length > 1)
      ? h("Chart", {
          type: "line",
          height: 86,
          yDomain: [0, 100],
          strokeWidth: 1.5,
          series: [
            ...(cpuPoints.length > 1 ? [{ color: PAL.blue, points: cpuPoints }] : []),
            ...(memPoints.length > 1 ? [{ color: PAL.emerald, points: memPoints }] : []),
          ],
        })
      : null,
    h("Divider"),
    wRow(
      wText(t(lang, "运行", "Uptime"), { fontSize: 11, color: "secondary" }),
      wText(formatUptime(system.uptimeMs, lang), { fontSize: 11 }),
    ),
    wRow(
      wText(t(lang, "网络", "Network"), { fontSize: 11, color: "secondary" }),
      wText(formatRate(system.bandwidth), { fontSize: 11 }),
    ),
    h("Spacer"),
  );
}

function alertsWidget(ctx, family) {
  const { lang, systems, attentionItems } = ctx;
  const total = attentionItems.length;
  const header = wHeader(
    "CFSM",
    family === "small"
      ? null
      : wText(
          total
            ? t(lang, `${total} 项告警`, `${total} alerts`)
            : t(lang, "全部正常", "All clear"),
          { fontSize: 11, fontWeight: 600, color: total ? "warning" : "success" },
        ),
  );

  if (total === 0) {
    return wNote(
      header,
      t(lang, "全部正常", "All clear"),
      t(lang, `${systems.length} 台主机运行平稳`, `${systems.length} servers healthy`),
    );
  }

  if (family === "small") {
    return h(
      "Column",
      { gap: 4 },
      header,
      h("Spacer"),
      wText(String(total), { fontSize: 30, fontWeight: 700, color: "error" }),
      wText(attentionItems[0]?.title || "", {
        fontSize: 11,
        color: "secondary",
        maxLines: 2,
      }),
    );
  }

  const items = attentionItems.slice(0, family === "medium" ? 3 : 6);
  return h(
    "Column",
    { gap: 8 },
    header,
    ...items.map((item) =>
      wRow(
        wText(item.title, {
          fontSize: 12,
          fontWeight: 600,
          color: item.severity === "critical" ? "error" : "warning",
        }),
        wText(item.detail, { fontSize: 11, color: "secondary" }),
      ),
    ),
    h("Spacer"),
  );
}

export function buildWidgets(ctx, knownEmpty) {
  if (knownEmpty) return undefined;
  const render = (family) => {
    if (!ctx.configured) return overviewWidget(ctx, family);
    if (ctx.widgetMode === "system") return singleSystemWidget(ctx, family);
    if (ctx.widgetMode === "alerts") return alertsWidget(ctx, family);
    return overviewWidget(ctx, family);
  };
  return { small: render("small"), medium: render("medium"), large: render("large") };
}