import { ago, formatRate, formatUptime, statusTone, statusWord } from "../../cfsm/format.js";
import { t } from "../../host/bridge.js";
import { h, T } from "../kit.js";
import {
  cardClass,
  hairline,
  kpiTile,
  metricHex,
  metricTextClass,
  PAL,
  slimBar,
  statusDot,
  toneColorHex,
} from "../theme.js";

function fleetKpiStrip(state) {
  const { lang, fleetSummary: summary } = state;
  const cpuSpark = state.fleetHistory.map((point) => ({ x: point.ts, y: point.avgCpu }));
  const bwSpark = state.fleetHistory.map((point) => ({ x: point.ts, y: point.bandwidth }));
  const onlineTint =
    summary.down > 0 ? PAL.red : summary.pending > 0 ? PAL.yellow : PAL.green;

  return h(
    "Row",
    { tw: "w-full gap-2 px-3.5 pb-2 shrink-0 items-stretch" },
    kpiTile({
      key: "kpi-online",
      label: t(lang, "在线", "Online"),
      value: `${summary.up}/${summary.total}`,
      valueHex:
        summary.down > 0
          ? PAL.red
          : summary.total > 0 && summary.up === summary.total
            ? PAL.green
            : undefined,
      tintHex: onlineTint,
    }),
    kpiTile({
      key: "kpi-bw",
      label: t(lang, "实时带宽", "Bandwidth"),
      value: formatRate(summary.totalBandwidth, true),
      tintHex: PAL.emerald,
      sparkPoints: bwSpark,
    }),
    kpiTile({
      key: "kpi-cpu",
      label: t(lang, "平均 CPU", "Avg CPU"),
      value: summary.up > 0 ? `${Math.round(summary.avgCpu)}%` : "—",
      valueHex: summary.avgCpu >= 65 ? metricHex(summary.avgCpu) : undefined,
      tintHex: metricHex(summary.avgCpu, PAL.blue),
      sparkPoints: cpuSpark,
    }),
  );
}

function searchBar(state, actions) {
  if (state.systems.length <= 6 && !state.searchQuery) return null;
  return h(
    "Row",
    { tw: "w-full px-3.5 pb-2 shrink-0" },
    h("SearchField", {
      key: "server-search",
      value: state.searchQuery,
      placeholder: t(state.lang, "搜索主机…", "Search servers…"),
      onChange: (value) => actions.onSetSearch(value),
    }),
  );
}

function cardMetricCell(label, value) {
  return h(
    "Column",
    { tw: "flex-1 min-w-0 gap-1" },
    h(
      "Row",
      { tw: "items-center gap-1" },
      T(label, { tw: "text-[9.5px] font-medium text-textMuted shrink-0" }),
      h("Spacer"),
      T(`${Math.round(value)}%`, {
        tw: `text-[11px] font-semibold tabular-nums ${metricTextClass(value)}`,
      }),
    ),
    slimBar(value, metricHex(value), 3.5),
  );
}

function systemCard(system, lang, actions, selected) {
  const live = system.status === "up";
  const tone = statusTone(system.status);

  return h(
    "ButtonBase",
    {
      key: `server-${system.id}`,
      label: system.name,
      tooltip: t(lang, "查看详情", "View details"),
      onClick: () => actions.onOpenDetail(system.id),
      tw: `${cardClass("p-2.5 gap-2 min-w-0 flex-col items-start cursor-pointer hover:bg-surfaceHover")} ${
        selected ? "border-[#3b82f6] bg-surfaceHover" : ""
      }`,
    },
    h(
      "Row",
      { tw: "items-center gap-1.5 w-full min-w-0" },
      statusDot(toneColorHex(tone), 7),
      T(system.name, { tw: "text-[12.5px] font-semibold truncate flex-1 min-w-0" }),
      system.group
        ? T(system.group, {
            tw: "text-[9.5px] text-textMuted truncate max-w-[76px] shrink-0",
          })
        : null,
    ),
    live
      ? [
          h(
            "Row",
            { tw: "gap-2 w-full" },
            cardMetricCell("CPU", system.cpu),
            cardMetricCell(t(lang, "内存", "MEM"), system.mem),
            cardMetricCell(t(lang, "磁盘", "DSK"), system.disk),
          ),
          h(
            "Row",
            { tw: "items-center gap-1.5 w-full" },
            T(`↓ ${formatRate(system.netIn, true)} · ↑ ${formatRate(system.netOut, true)}`, {
              tw: "text-[10px] text-textMuted tabular-nums truncate",
            }),
            h("Spacer"),
            T(
              system.load
                ? `L ${system.load[0].toFixed(2)}`
                : formatUptime(system.uptimeMs, lang),
              { tw: "text-[10px] text-textMuted tabular-nums shrink-0" },
            ),
          ),
        ]
      : [
          h(
            "Column",
            { tw: "items-start gap-1 py-1.5 w-full min-w-0" },
            T(statusWord(system.status, lang), {
              tw: `text-[11.5px] font-medium text-[${toneColorHex(tone)}]`,
            }),
            T(
              system.lastSeen
                ? `${t(lang, "最后上报", "Last seen")} ${ago(system.lastSeen, lang)}`
                : t(lang, "尚无上报数据", "No reports yet"),
              { tw: "text-[10px] text-textMuted truncate" },
            ),
          ),
        ],
  );
}

function tableHeaderCell(label, sortKey, state, actions, widthClass, alignEnd = true) {
  const active = state.sortKey === sortKey;
  const arrow = active ? (state.sortDesc ? " ↓" : " ↑") : "";
  return h(
    "ButtonBase",
    {
      label,
      onClick: () => actions.onSetSort(sortKey),
      tw: `${widthClass} cursor-pointer rounded px-1 py-0.5 hover:bg-surfaceHover ${
        alignEnd ? "justify-end" : "justify-start"
      }`,
    },
    T(`${label}${arrow}`, {
      tw: `text-[10.5px] tabular-nums ${
        active ? "font-semibold text-text" : "font-medium text-textMuted"
      }`,
    }),
  );
}

function systemTable(list, state, actions, selectedId) {
  const { lang } = state;
  return h(
    "Column",
    { tw: `${cardClass("overflow-hidden")} w-full` },
    h(
      "Row",
      { tw: "items-center gap-1.5 px-2.5 py-1.5 w-full" },
      tableHeaderCell(t(lang, "主机", "Server"), "name", state, actions, "flex-1 min-w-0", false),
      tableHeaderCell("CPU", "cpu", state, actions, "w-[44px] shrink-0"),
      tableHeaderCell(t(lang, "内存", "MEM"), "mem", state, actions, "w-[44px] shrink-0"),
      tableHeaderCell(t(lang, "磁盘", "DSK"), "disk", state, actions, "w-[44px] shrink-0"),
      tableHeaderCell(t(lang, "网速", "Net"), "net", state, actions, "w-[68px] shrink-0"),
    ),
    hairline(),
    ...list.flatMap((system, index) => {
      const live = system.status === "up";
      const tone = statusTone(system.status);
      return [
        index > 0 ? hairline() : null,
        h(
          "ButtonBase",
          {
            key: `server-${system.id}`,
            label: system.name,
            tooltip: t(lang, "查看详情", "View details"),
            onClick: () => actions.onOpenDetail(system.id),
            tw: `flex-row items-center gap-1.5 px-2.5 py-2 w-full min-w-0 cursor-pointer hover:bg-surfaceHover ${
              selectedId === system.id ? "bg-surfaceHover" : ""
            }`,
          },
          statusDot(toneColorHex(tone), 6),
          T(system.name, { tw: "flex-1 min-w-0 text-[12px] font-medium truncate" }),
          live
            ? [
                T(`${Math.round(system.cpu)}%`, {
                  tw: `w-[44px] text-right text-[11.5px] font-medium tabular-nums shrink-0 ${metricTextClass(system.cpu)}`,
                }),
                T(`${Math.round(system.mem)}%`, {
                  tw: `w-[44px] text-right text-[11.5px] font-medium tabular-nums shrink-0 ${metricTextClass(system.mem)}`,
                }),
                T(`${Math.round(system.disk)}%`, {
                  tw: `w-[44px] text-right text-[11.5px] font-medium tabular-nums shrink-0 ${metricTextClass(system.disk)}`,
                }),
                T(formatRate(system.bandwidth, true), {
                  tw: "w-[68px] text-right text-[11px] text-textMuted tabular-nums shrink-0",
                }),
              ]
            : T(statusWord(system.status, lang), {
                tw: `text-[11px] font-medium text-right shrink-0 text-[${toneColorHex(tone)}]`,
              }),
        ),
      ];
    }),
  );
}

export function fleetListPane(state, actions) {
  const { lang, isWide, currentLayout, sortedSystems, selectedSystem } = state;
  const listContent = sortedSystems.length
    ? currentLayout === "cards"
      ? h(
          "Grid",
          { columns: 2, gap: 8, tw: "w-full" },
          ...sortedSystems.map((system) =>
            systemCard(system, lang, actions, selectedSystem?.id === system.id),
          ),
        )
      : systemTable(sortedSystems, state, actions, selectedSystem?.id ?? null)
    : h(
        "Column",
        { tw: `${cardClass("p-4 items-center")} w-full` },
        T(
          state.systems.length
            ? t(lang, "无匹配主机", "No matching servers")
            : state.isInitialLoading
              ? t(lang, "加载中…", "Loading…")
              : t(lang, "暂无主机", "No servers yet"),
          { tw: "text-[11.5px] text-textMuted" },
        ),
      );

  return h(
    "Column",
    {
      ...(isWide ? { fillHeight: true } : {}),
      tw: isWide ? "w-[440px] shrink-0 min-h-0" : "flex-1 min-w-0 min-h-0",
    },
    fleetKpiStrip(state),
    searchBar(state, actions),
    h(
      "Scroll",
      { tw: "flex-1 min-h-0" },
      h("Column", { tw: "px-3.5 pb-3.5 gap-2" }, listContent),
    ),
  );
}