import {
  ago,
  formatBytes,
  formatMemoryMb,
  formatPercent,
  formatRate,
  formatUptime,
  normalizeTimestamp,
  statusTone,
  statusWord,
} from "../../cfsm/format.js";
import { t } from "../../host/bridge.js";
import { h, splitSeries, T } from "../kit.js";
import {
  cardClass,
  ghostIconButton,
  hairline,
  metricHex,
  metricTextClass,
  PAL,
  sectionHeading,
  slimBar,
  statusDot,
  toneColorHex,
} from "../theme.js";
import { chartPanel } from "./chart.js";

function metricBox(title, value, sub, live) {
  return h(
    "Column",
    { tw: "flex-1 min-w-0 gap-1" },
    T(live ? formatPercent(value) : "—", {
      tw: `text-[20px] font-bold tabular-nums leading-none ${
        live ? metricTextClass(value) : "text-textMuted"
      }`,
    }),
    T(title, { tw: "text-[10.5px] font-medium text-textMuted" }),
    live ? slimBar(value, metricHex(value), 3.5) : null,
    sub ? T(sub, { tw: "text-[10px] text-textMuted tabular-nums truncate" }) : null,
  );
}

function detailSummaryCard(system, lang) {
  const live = system.status === "up";
  const facts = [];
  if (system.uptimeMs > 0) {
    facts.push([t(lang, "运行", "Uptime"), formatUptime(system.uptimeMs, lang)]);
  }
  if (system.load) {
    facts.push([t(lang, "负载", "Load"), system.load.map((v) => v.toFixed(2)).join(" / ")]);
  }
  if (system.cores > 0) facts.push([t(lang, "核心", "Cores"), String(system.cores)]);
  if (live) {
    facts.push([
      t(lang, "网络", "Network"),
      `↓ ${formatRate(system.netIn)} · ↑ ${formatRate(system.netOut)}`,
    ]);
  }
  if (system.os) facts.push([t(lang, "系统", "OS"), system.os]);
  if (system.kernel) facts.push([t(lang, "内核", "Kernel"), system.kernel]);
  if (system.cpuInfo) facts.push([t(lang, "处理器", "CPU"), system.cpuInfo]);
  if (system.gpus.length) {
    const peak = Math.max(...system.gpus.map((gpu) => gpu.util));
    facts.push(["GPU", formatPercent(peak), peak >= 90]);
  }
  if (system.processes > 0) {
    facts.push([t(lang, "进程", "Processes"), String(system.processes)]);
  }
  if (system.tcp > 0 || system.udp > 0) {
    facts.push(["TCP / UDP", `${system.tcp} / ${system.udp}`]);
  }
  if (system.agentVersion) {
    facts.push([t(lang, "探针", "Agent"), system.agentVersion]);
  }

  return h(
    "Column",
    { tw: `${cardClass("p-3 gap-2.5")} w-full` },
    h(
      "Row",
      { tw: "gap-3 w-full" },
      metricBox("CPU", system.cpu, "", live),
      metricBox(
        t(lang, "内存", "Memory"),
        system.mem,
        system.ramTotal > 0
          ? `${formatMemoryMb(system.ramUsed)} / ${formatMemoryMb(system.ramTotal)}`
          : "",
        live,
      ),
      metricBox(
        t(lang, "磁盘", "Disk"),
        system.disk,
        system.diskTotal > 0
          ? `${formatMemoryMb(system.diskUsed)} / ${formatMemoryMb(system.diskTotal)}`
          : "",
        live,
      ),
    ),
    facts.length ? hairline() : null,
    facts.length
      ? h(
          "Grid",
          { columns: 3, gap: 8, tw: "w-full" },
          ...facts.map(([label, value, danger]) =>
            h(
              "Column",
              { tw: "min-w-0 gap-0.5" },
              T(label, { tw: "text-[9.5px] text-textMuted" }),
              T(value, {
                tw: `text-[11px] font-medium tabular-nums truncate ${
                  danger ? "text-[#ef4444]" : "text-text"
                }`,
              }),
            ),
          ),
        )
      : null,
  );
}

function latencyChart(system, sysConfig, lang) {
  if (!system.pingHistory.length) return null;
  const definitions = [
    { key: "ct", label: sysConfig.custom_ct_name || t(lang, "电信", "Telecom"), color: PAL.blue },
    { key: "cu", label: sysConfig.custom_cu_name || t(lang, "联通", "Unicom"), color: PAL.emerald },
    { key: "cm", label: sysConfig.custom_cm_name || t(lang, "移动", "Mobile"), color: PAL.orange },
    { key: "bd", label: sysConfig.custom_bd_name || "BGP", color: PAL.purple },
  ];
  const series = [];
  for (const definition of definitions) {
    const points = system.pingHistory
      .map((point) => ({
        x: normalizeTimestamp(point.ts),
        y:
          typeof point[definition.key] === "number" && Number.isFinite(point[definition.key])
            ? point[definition.key]
            : null,
      }))
      .filter((point) => point.x > 0);
    for (const run of splitSeries(points)) {
      if (run.length > 1) {
        series.push({ name: definition.label, color: definition.color, points: run });
      }
    }
  }
  if (!series.length) return null;

  return h(
    "Column",
    { tw: `${cardClass("p-3 gap-2")} w-full` },
    h(
      "Row",
      { tw: "items-center gap-2 w-full" },
      T(t(lang, "延迟趋势", "Latency"), { tw: "text-[12px] font-semibold" }),
      h("Spacer"),
      ...definitions.map((definition) =>
        h(
          "Row",
          { tw: "items-center gap-1 shrink-0" },
          statusDot(definition.color, 5),
          T(definition.label, { tw: "text-[9.5px] text-textMuted" }),
        ),
      ),
    ),
    h("Chart", {
      type: "line",
      xKind: "time",
      height: 82,
      curve: "monotone",
      strokeWidth: 1.5,
      grid: true,
      gridStyle: "dashed",
      legend: false,
      hover: true,
      appear: false,
      yTicks: 3,
      xTicks: 4,
      series,
      tw: "w-full",
    }),
  );
}

function networkQualityCard(system, sysConfig, lang) {
  const definitions = [
    { key: "ct", label: sysConfig.custom_ct_name || t(lang, "电信", "Telecom") },
    { key: "cu", label: sysConfig.custom_cu_name || t(lang, "联通", "Unicom") },
    { key: "cm", label: sysConfig.custom_cm_name || t(lang, "移动", "Mobile") },
    { key: "bd", label: sysConfig.custom_bd_name || "BGP" },
    { key: "node1", label: sysConfig.node_1_name || "Node 1" },
    { key: "node2", label: sysConfig.node_2_name || "Node 2" },
    { key: "node3", label: sysConfig.node_3_name || "Node 3" },
    { key: "node4", label: sysConfig.node_4_name || "Node 4" },
  ];
  const nodes = definitions.filter(({ key }) => {
    const ping = system.ping[key];
    const loss = system.loss[key];
    return ping !== false && ping !== undefined || loss !== false && loss !== undefined;
  });
  if (!nodes.length) return null;

  return h(
    "Column",
    { tw: "gap-1.5 w-full" },
    sectionHeading(t(lang, "网络质量", "Network quality")),
    h(
      "Grid",
      { columns: 2, gap: 8, tw: "w-full" },
      ...nodes.map(({ key, label }) => {
        const ping = system.ping[key];
        const loss = system.loss[key];
        const timeout = ping === null;
        const lossValue = typeof loss === "number" ? loss : null;
        const tone = timeout || lossValue === 100 ? PAL.red : lossValue > 0 ? PAL.yellow : PAL.green;
        return h(
          "Row",
          { tw: `${cardClass("px-2.5 py-2 gap-2 items-center")} w-full` },
          statusDot(tone, 6),
          h(
            "Column",
            { tw: "flex-1 min-w-0 gap-0.5" },
            T(label, { tw: "text-[10px] text-textMuted truncate" }),
            T(timeout ? t(lang, "超时", "Timeout") : typeof ping === "number" ? `${Math.round(ping)} ms` : "—", {
              tw: "text-[11.5px] font-semibold tabular-nums truncate",
            }),
          ),
          T(lossValue !== null ? `${lossValue}%` : "—", {
            tw: `text-[10px] tabular-nums shrink-0 ${lossValue > 0 ? "text-[#eab308]" : "text-textMuted"}`,
          }),
        );
      }),
    ),
  );
}

function trafficCard(system, lang) {
  const hasTraffic = system.trafficLimit > 0;
  const hasExpiry = Boolean(system.expireDate);
  const hasPrice = Boolean(system.price && system.price !== "0" && system.price !== "-1");
  if (!hasTraffic && !hasExpiry && !hasPrice) return null;

  return h(
    "Column",
    { tw: "gap-1.5 w-full" },
    sectionHeading(t(lang, "流量与到期", "Traffic & expiry")),
    h(
      "Column",
      { tw: `${cardClass("p-3 gap-2.5")} w-full` },
      hasTraffic
        ? h(
            "Column",
            { tw: "gap-1.5 w-full" },
            h(
              "Row",
              { tw: "items-center gap-2 w-full" },
              T(t(lang, "月流量", "Monthly traffic"), {
                tw: "text-[11px] font-medium text-textMuted",
              }),
              h("Spacer"),
              T(
                `${formatBytes(system.trafficUsed)} / ${formatBytes(system.trafficLimit)}`,
                { tw: "text-[11px] font-semibold tabular-nums" },
              ),
            ),
            slimBar(
              system.trafficPercent,
              system.trafficPercent >= 90
                ? PAL.red
                : system.trafficPercent >= 65
                  ? PAL.yellow
                  : PAL.emerald,
              5,
            ),
            h(
              "Row",
              { tw: "items-center gap-2 w-full" },
              T(`↓ ${formatBytes(system.monthlyRx)} · ↑ ${formatBytes(system.monthlyTx)}`, {
                tw: "text-[10px] text-textMuted tabular-nums",
              }),
              h("Spacer"),
              T(
                system.resetDay > 0
                  ? t(lang, `每月 ${system.resetDay} 日重置`, `Resets on day ${system.resetDay}`)
                  : t(lang, "不自动重置", "No reset"),
                { tw: "text-[10px] text-textMuted" },
              ),
            ),
          )
        : null,
      hasTraffic && (hasExpiry || hasPrice) ? hairline() : null,
      hasExpiry || hasPrice
        ? h(
            "Row",
            { tw: "items-start gap-3 w-full" },
            hasExpiry
              ? h(
                  "Column",
                  { tw: "flex-1 min-w-0 gap-0.5" },
                  T(t(lang, "到期日", "Expires"), {
                    tw: "text-[9.5px] text-textMuted",
                  }),
                  T(system.expireDate, { tw: "text-[11.5px] font-medium tabular-nums" }),
                  system.daysLeft !== null
                    ? T(
                        system.daysLeft <= 0
                          ? t(lang, "已到期", "Expired")
                          : t(lang, `剩余 ${system.daysLeft} 天`, `${system.daysLeft} days left`),
                        {
                          tw: `text-[10px] ${
                            system.daysLeft <= 7 ? "text-[#eab308]" : "text-textMuted"
                          }`,
                        },
                      )
                    : null,
                )
              : null,
            hasPrice
              ? h(
                  "Column",
                  { tw: "flex-1 min-w-0 gap-0.5" },
                  T(t(lang, "价格", "Price"), { tw: "text-[9.5px] text-textMuted" }),
                  T(`${system.currency}${system.price}`, {
                    tw: "text-[11.5px] font-medium tabular-nums",
                  }),
                  system.billingCycle
                    ? T(system.billingCycle, { tw: "text-[10px] text-textMuted" })
                    : null,
                )
              : null,
          )
        : null,
    ),
  );
}

function gpuSection(system, lang) {
  if (!system.gpus.length) return null;
  return h(
    "Column",
    { tw: "gap-1.5 w-full" },
    sectionHeading(`GPU · ${system.gpus.length}`),
    h(
      "Column",
      { tw: `${cardClass("overflow-hidden")} w-full` },
      ...system.gpus.flatMap((gpu, index) => [
        index > 0 ? hairline() : null,
        h(
          "Column",
          { tw: "px-3 py-2 gap-1.5 w-full" },
          h(
            "Row",
            { tw: "items-center gap-2 w-full" },
            T(gpu.name, { tw: "text-[11.5px] font-medium flex-1 min-w-0 truncate" }),
            T(formatPercent(gpu.util), {
              tw: `text-[11px] font-semibold tabular-nums shrink-0 ${metricTextClass(gpu.util)}`,
            }),
          ),
          slimBar(gpu.util, metricHex(gpu.util, PAL.purple), 3.5),
          gpu.memTotal
            ? T(
                `${formatMemoryMb(gpu.memUsed)} / ${formatMemoryMb(gpu.memTotal)}${
                  gpu.power !== null ? ` · ${gpu.power} W` : ""
                }`,
                { tw: "text-[10px] text-textMuted tabular-nums" },
              )
            : null,
        ),
      ]),
    ),
  );
}

export function detailContent(system, state, actions, showBack) {
  const { lang } = state;
  const tone = statusTone(system.status);
  const copied = state.copiedKey === `sys:${system.id}`;

  return [
    h(
      "Row",
      { tw: "items-center gap-2 w-full px-3.5 pt-3 pb-2 shrink-0" },
      showBack
        ? ghostIconButton("back", actions.onCloseDetail, {
            key: "detail-back",
            tooltip: t(lang, "返回", "Back"),
          })
        : null,
      statusDot(toneColorHex(tone), 8),
      h(
        "Column",
        { tw: "flex-1 min-w-0 gap-0.5" },
        T(system.name, { tw: "text-[13.5px] font-semibold truncate" }),
        T(
          [
            system.group,
            system.region,
            statusWord(system.status, lang),
            system.lastSeen ? ago(system.lastSeen, lang) : "",
          ]
            .filter(Boolean)
            .join(" · "),
          {
            tw: `text-[11px] truncate ${
              system.status === "up" ? "text-textMuted" : `text-[${toneColorHex(tone)}]`
            }`,
          },
        ),
      ),
      ghostIconButton("clipboard", () => actions.onCopySummary(system), {
        key: "detail-copy",
        tooltip: copied ? t(lang, "已复制", "Copied") : t(lang, "复制摘要", "Copy summary"),
        color: copied ? PAL.green : "textMuted",
      }),
      state.serverUrl
        ? ghostIconButton("external", () => actions.onOpenWeb(system.id), {
            key: "detail-open",
            tooltip: t(lang, "打开监控面板", "Open dashboard"),
          })
        : null,
    ),
    h(
      "Scroll",
      { tw: "flex-1 min-h-0" },
      h(
        "Column",
        { tw: "px-3.5 pb-3.5 gap-2.5" },
        detailSummaryCard(system, lang),
        chartPanel(state.detail?.id === system.id ? state.detail : null, state, actions),
        latencyChart(system, state.sysConfig, lang),
        networkQualityCard(system, state.sysConfig, lang),
        trafficCard(system, lang),
        gpuSection(system, lang),
      ),
    ),
  ];
}

