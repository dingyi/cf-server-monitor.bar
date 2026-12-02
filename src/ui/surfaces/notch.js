import { formatRate, formatShortRate } from "../../cfsm/format.js";
import { t } from "../../host/bridge.js";
import { ICONS, SERVER_SVG } from "../icons.js";
import { h, T } from "../kit.js";
import { metricHex, PAL, statusDot } from "../theme.js";

function notchKpi(key, label, value, hex, spark, valueHex = "#ffffff") {
  return h(
    "Column",
    {
      key,
      tw: "grow basis-0 min-w-0 rounded-[10px] bg-[#ffffff0b] border border-[#ffffff18] px-2.5 py-2 gap-0.5",
    },
    T(label, { tw: "text-[10px] font-medium text-[#ffffff80] truncate" }),
    T(value, {
      tw: `text-[13.5px] font-bold tabular-nums leading-tight truncate text-[${valueHex}]`,
    }),
    spark.length > 1
      ? h("Chart", {
          type: "area",
          height: 16,
          tw: "w-full h-[16px]",
          curve: "monotone",
          axes: false,
          grid: false,
          legend: false,
          hover: false,
          appear: false,
          strokeWidth: 1.5,
          series: [{ name: key, color: hex, fill: 0.2, points: spark }],
        })
      : null,
  );
}

export function buildNotch(ctx, mode) {
  if (!mode && !ctx.caps.notch) return undefined;
  const { lang, systems, fleetSummary: summary, attentionItems, notchMetric } = ctx;

  const leading = h("Icon", {
    svg: SERVER_SVG,
    width: 14,
    height: 14,
    fontSize: 14,
    textColor: "#ffffff",
  });

  let trailingText = "—";
  if (systems.length > 0) {
    if (summary.down > 0) trailingText = `${summary.down}↓`;
    else if (notchMetric === "cpu") trailingText = `${Math.round(summary.avgCpu)}%`;
    else if (notchMetric === "rate") trailingText = formatShortRate(summary.totalBandwidth);
    else trailingText = `${summary.up}/${summary.total}`;
  }

  const result = {
    compact: {
      leading,
      trailing: T(trailingText, {
        fontSize: 11.5,
        fontWeight: 600,
        fontFeatures: "tnum",
        textColor: summary.down > 0 ? PAL.red : "#ffffff",
      }),
    },
    minimal: h("Icon", {
      svg: SERVER_SVG,
      width: 13,
      height: 13,
      fontSize: 13,
      textColor: "#ffffff",
    }),
  };

  if (mode !== "expanded" && mode !== undefined) return result;

  const cpuSpark = ctx.fleetHistory.map((point) => ({ x: point.ts, y: point.avgCpu }));
  const bwSpark = ctx.fleetHistory.map((point) => ({ x: point.ts, y: point.bandwidth }));
  const hotNodes = [...systems]
    .filter((system) => system.status === "up")
    .sort(
      (a, b) =>
        Math.max(b.cpu, b.mem, b.disk) - Math.max(a.cpu, a.mem, a.disk),
    )
    .slice(0, 3);
  const divider = () => h("Box", { tw: "w-full h-px bg-[#ffffff14] shrink-0" });

  const rows = attentionItems.length
    ? attentionItems.slice(0, 3).flatMap((item, index) => [
        index > 0 ? divider() : null,
        h(
          "ButtonBase",
          {
            key: `notch-alert-${item.id}`,
            label: item.title,
            onClick: () => ctx.onOpenSystem(item.systemId),
            tw: "flex-row items-center gap-2 px-2.5 py-2 cursor-pointer hover:bg-[#ffffff14] w-full",
          },
          statusDot(item.severity === "critical" ? PAL.red : PAL.yellow, 6),
          T(item.title, {
            tw: "text-[11.5px] font-semibold text-[#ffffff] truncate flex-1 min-w-0",
          }),
          T(item.detail, {
            tw: "text-[10px] text-[#ffffff80] truncate shrink-0",
          }),
        ),
      ])
    : hotNodes.length
      ? hotNodes.flatMap((system, index) => [
          index > 0 ? divider() : null,
          h(
            "ButtonBase",
            {
              key: `notch-server-${system.id}`,
              label: system.name,
              onClick: () => ctx.onOpenSystem(system.id),
              tw: "flex-row items-center gap-2 px-2.5 py-1.5 cursor-pointer hover:bg-[#ffffff14] w-full",
            },
            statusDot(PAL.green, 6),
            T(system.name, {
              tw: "text-[11.5px] font-medium text-[#ffffff] truncate flex-1 min-w-0",
            }),
            T(`CPU ${Math.round(system.cpu)}%`, {
              tw: `text-[10.5px] font-semibold tabular-nums w-[52px] text-right shrink-0 text-[${
                system.cpu >= 65 ? metricHex(system.cpu) : "#ffffff"
              }]`,
            }),
            T(`MEM ${Math.round(system.mem)}%`, {
              tw: "text-[10px] tabular-nums text-[#ffffff80] w-[54px] text-right shrink-0",
            }),
            T(formatShortRate(system.bandwidth), {
              tw: "text-[10px] tabular-nums text-[#ffffff70] w-[42px] text-right shrink-0",
            }),
          ),
        ])
      : [
          h(
            "Row",
            { tw: "px-2.5 py-2 w-full" },
            T(
              ctx.configured
                ? t(lang, "暂无在线主机", "No online servers")
                : t(lang, "请在设置中连接", "Connect in settings"),
              { tw: "text-[11px] text-[#ffffff80]" },
            ),
          ),
        ];

  result.expanded = h(
    "Column",
    { width: 420, tw: "gap-2.5" },
    h(
      "Row",
      { tw: "items-center gap-2 w-full" },
      h(
        "Row",
        {
          tw: `items-center gap-1.5 px-2 py-0.5 rounded-full shrink-0 ${
            summary.down ? "bg-[#ef444428]" : "bg-[#3db86624]"
          }`,
        },
        statusDot(summary.down ? PAL.red : PAL.green, 5),
        T(ctx.verdictText, {
          tw: `text-[10.5px] font-semibold tabular-nums ${
            summary.down ? "text-[#fca5a5]" : "text-[#86efac]"
          }`,
        }),
      ),
      h("Spacer"),
      h(
        "ButtonBase",
        {
          key: "notch-refresh",
          label: t(lang, "刷新", "Refresh"),
          onClick: ctx.onRefresh,
          tw: "w-6 h-6 rounded-md items-center justify-center cursor-pointer hover:bg-[#ffffff18]",
        },
        h("Icon", {
          svg: ICONS.refresh,
          width: 13,
          height: 13,
          textColor: "#ffffffa0",
        }),
      ),
    ),
    h(
      "Row",
      { tw: "items-stretch gap-2 w-full" },
      notchKpi(
        "notch-online",
        t(lang, "在线", "Online"),
        `${summary.up}/${summary.total}`,
        summary.down ? PAL.red : PAL.green,
        [],
        summary.down ? PAL.red : "#ffffff",
      ),
      notchKpi(
        "notch-bw",
        t(lang, "实时带宽", "Bandwidth"),
        formatRate(summary.totalBandwidth, true),
        PAL.emerald,
        bwSpark,
      ),
      notchKpi(
        "notch-cpu",
        t(lang, "平均 CPU", "Avg CPU"),
        summary.up > 0 ? `${Math.round(summary.avgCpu)}%` : "—",
        metricHex(summary.avgCpu, PAL.blue),
        cpuSpark,
        summary.avgCpu >= 65 ? metricHex(summary.avgCpu) : "#ffffff",
      ),
    ),
    h(
      "Column",
      { tw: "gap-1 w-full" },
      h(
        "Row",
        { tw: "items-center w-full px-0.5" },
        T(
          attentionItems.length
            ? t(lang, "当前异常", "Active alerts")
            : t(lang, "负载排行", "Top servers"),
          {
            tw: `text-[10px] font-semibold ${
              attentionItems.length ? "text-[#eab308]" : "text-[#ffffff73]"
            }`,
          },
        ),
        h("Spacer"),
        T(
          attentionItems.length
            ? t(lang, `${attentionItems.length} 项告警`, `${attentionItems.length} alerts`)
            : t(lang, "全部正常", "All clear"),
          { tw: "text-[10px] tabular-nums text-[#ffffff66]" },
        ),
      ),
      h(
        "Column",
        { tw: "w-full rounded-[10px] bg-[#ffffff0a] border border-[#ffffff16] overflow-hidden" },
        ...rows,
      ),
    ),
  );

  return result;
}