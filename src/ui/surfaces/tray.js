import { formatRate, formatShortRate } from "../../cfsm/format.js";
import { t } from "../../host/bridge.js";
import { SERVER_ICON_DATA_URI, SERVER_SVG } from "../icons.js";
import { h, T } from "../kit.js";

function buildTrayTitle(ctx) {
  const { lang, systems, fleetSummary: summary, configured, errorKind, trayFormat } = ctx;
  if (!configured) return "—";
  if (!systems.length) return errorKind ? "—" : "0";
  if (summary.down > 0 && trayFormat !== "cpu" && trayFormat !== "cpu_spark") {
    return t(lang, `${summary.down} 离线`, `${summary.down} down`);
  }
  if (trayFormat === "online") return `${summary.up}/${summary.total}`;
  if (trayFormat === "cpu" || trayFormat === "cpu_spark") {
    return summary.up > 0 ? `CPU ${Math.round(summary.avgCpu)}%` : `${summary.up}/${summary.total}`;
  }
  const rate = formatShortRate(summary.totalBandwidth);
  return summary.totalBandwidth > 0
    ? `${summary.up}/${summary.total} · ${rate}/s`
    : `${summary.up}/${summary.total}`;
}

function buildTrayContent(ctx, fallbackTitle) {
  if (!ctx.caps.trayContent) return undefined;
  const { trayFormat, fleetHistory, systems, fleetSummary: summary } = ctx;
  if (
    (trayFormat !== "rate_spark" && trayFormat !== "cpu_spark") ||
    !systems.length
  ) {
    return undefined;
  }

  const isCpu = trayFormat === "cpu_spark";
  const points = fleetHistory.slice(-24).map((sample, index) => ({
    x: index,
    y: isCpu ? Math.round(sample.avgCpu) : Math.round(sample.bandwidth / 1024),
  }));
  const icon = ctx.caps.trayContentIcon
    ? h("Icon", { svg: SERVER_SVG, width: 15, height: 15, fontSize: 15 })
    : null;
  const label = isCpu
    ? summary.up > 0
      ? `${Math.round(summary.avgCpu)}%`
      : fallbackTitle
    : summary.down > 0
      ? `${summary.down}↓`
      : formatShortRate(summary.totalBandwidth);
  const spark =
    points.length > 1
      ? h("Chart", {
          type: "line",
          width: 36,
          height: 18,
          strokeWidth: 1.4,
          series: [{ name: isCpu ? "cpu" : "bandwidth", points }],
        })
      : null;
  const width = Math.min(220, (icon ? 20 : 0) + 46 + (spark ? 40 : 0));

  return h(
    "Row",
    { width, height: 22, gap: 4, alignItems: "center" },
    icon,
    h("Text", { text: label, fontSize: 12, fontWeight: 500 }),
    spark,
  );
}

export function buildTray(ctx) {
  const { lang, fleetSummary: summary, configured, errorKind, errorMessage, stale } = ctx;
  const title = buildTrayTitle(ctx);
  const menu = [];
  if (configured) {
    menu.push(
      { label: t(lang, "打开面板", "Open panel"), onClick: ctx.onOpenPanel },
      { label: t(lang, "立即刷新", "Refresh now"), onClick: ctx.onRefresh },
      { label: t(lang, "打开监控面板", "Open dashboard"), onClick: ctx.onOpenWeb },
    );
  }

  const tooltip = summary.total
    ? t(
        lang,
        `CFSM · ${summary.up}/${summary.total} 在线${summary.down ? `（${summary.down} 离线）` : ""} · CPU ${Math.round(summary.avgCpu)}% · ${formatRate(summary.totalBandwidth, true)}${stale ? " · 已过期" : ""}`,
        `CFSM · ${summary.up}/${summary.total} up${summary.down ? ` (${summary.down} down)` : ""} · CPU ${Math.round(summary.avgCpu)}% · ${formatRate(summary.totalBandwidth, true)}${stale ? " · stale" : ""}`,
      )
    : errorMessage ||
      (configured
        ? t(lang, "CFSM · 暂无主机", "CFSM · no servers")
        : t(lang, "CFSM · 未连接", "CFSM · not connected"));

  const tray = {
    icon: SERVER_ICON_DATA_URI,
    iconTemplate: true,
    error:
      errorKind && errorKind !== "config"
        ? errorMessage
        : stale
          ? t(lang, "数据已过期", "Data is stale")
          : "",
    title,
    tooltip,
    ...(menu.length ? { menu } : {}),
  };

  const content = buildTrayContent(ctx, title);
  if (content) tray.content = content;
  return tray;
}