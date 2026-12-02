import { normalizeTimestamp } from "../../cfsm/format.js";
import { PERIODS } from "../../cfsm/history.js";
import { t } from "../../host/bridge.js";
import { h, splitSeries, T } from "../kit.js";
import { cardClass, PAL, pill, statusDot } from "../theme.js";

function scaleRateUnit(maxBytes) {
  if (maxBytes >= 1024 ** 3) return { unit: "GB/s", divisor: 1024 ** 3 };
  if (maxBytes >= 1024 ** 2) return { unit: "MB/s", divisor: 1024 ** 2 };
  if (maxBytes >= 1024) return { unit: "KB/s", divisor: 1024 };
  return { unit: "B/s", divisor: 1 };
}

function buildRuns(rows, pick, labelOf) {
  const points = rows
    .map((row) => ({ x: normalizeTimestamp(row.timestamp), y: pick(row) }))
    .filter((point) => point.x > 0);
  return splitSeries(points).map((run) =>
    run.map((point) => ({ ...point, valueLabel: labelOf(point.y) })),
  );
}

function buildDualRateChart(rows, pickPair, specs) {
  let maxBytes = 0;
  for (const row of rows) {
    const [a, b] = pickPair(row);
    if (a !== null) maxBytes = Math.max(maxBytes, a);
    if (b !== null) maxBytes = Math.max(maxBytes, b);
  }
  const { unit, divisor } = scaleRateUnit(maxBytes);
  const scale = (value) =>
    value !== null && Number.isFinite(value) ? Number((value / divisor).toFixed(2)) : null;
  const format = (value) => `${value.toFixed(2)} ${unit}`;

  return {
    unitBadge: unit,
    legend: specs.map((spec) => ({ name: spec.legend, color: spec.color })),
    lines: specs.map((spec, index) => ({
      name: spec.series(unit),
      color: spec.color,
      runs: buildRuns(
        rows,
        (row) => scale(pickPair(row)[index]),
        format,
      ),
    })),
  };
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function memoryPercent(row) {
  const total = numberOrNull(row.ram_total);
  const used = numberOrNull(row.ram_used);
  if (total === null || total <= 0 || used === null) return null;
  return Math.min(100, Math.max(0, (used / total) * 100));
}

function buildChartConfig(rows, metric, lang) {
  if (metric === "cpu" || metric === "mem") {
    const isCpu = metric === "cpu";
    return {
      unitBadge: "",
      legend: [],
      lines: [
        {
          name: isCpu ? "CPU %" : t(lang, "内存 %", "Memory %"),
          color: isCpu ? PAL.blue : PAL.emerald,
          runs: buildRuns(
            rows,
            (row) =>
              isCpu ? numberOrNull(row.cpu) : memoryPercent(row),
            (value) => `${value.toFixed(1)}%`,
          ),
        },
      ],
    };
  }

  if (metric === "net") {
    return buildDualRateChart(
      rows,
      (row) => [numberOrNull(row.net_in_speed), numberOrNull(row.net_out_speed)],
      [
        {
          legend: t(lang, "下行", "In"),
          series: (unit) => t(lang, `下行 (${unit})`, `In (${unit})`),
          color: PAL.emerald,
        },
        {
          legend: t(lang, "上行", "Out"),
          series: (unit) => t(lang, `上行 (${unit})`, `Out (${unit})`),
          color: PAL.rose,
        },
      ],
    );
  }

  return buildDualRateChart(
    rows,
    (row) => [
      numberOrNull(row.disk_read_bps ?? row.disk?.read_bps),
      numberOrNull(row.disk_write_bps ?? row.disk?.write_bps),
    ],
    [
      {
        legend: t(lang, "读", "Read"),
        series: (unit) => t(lang, `读取 (${unit})`, `Read (${unit})`),
        color: PAL.blue,
      },
      {
        legend: t(lang, "写", "Write"),
        series: (unit) => t(lang, `写入 (${unit})`, `Write (${unit})`),
        color: PAL.orange,
      },
    ],
  );
}

export function chartPanel(detail, state, actions) {
  const { lang, historyMetric, historyPeriod } = state;
  const rows = detail?.rows ?? [];
  const period = PERIODS[historyPeriod];
  const now = Date.now();
  const hasDiskIo = rows.some(
    (row) =>
      numberOrNull(row.disk_read_bps ?? row.disk?.read_bps) !== null ||
      numberOrNull(row.disk_write_bps ?? row.disk?.write_bps) !== null,
  );

  const metricItems = [
    { label: "CPU", value: "cpu" },
    { label: t(lang, "内存", "MEM"), value: "mem" },
    { label: t(lang, "网络", "NET"), value: "net" },
    ...(hasDiskIo || historyMetric === "disk"
      ? [{ label: t(lang, "磁盘", "DISK"), value: "disk" }]
      : []),
  ];

  const { unitBadge, legend, lines } = buildChartConfig(rows, historyMetric, lang);
  const allRuns = lines.flatMap((line) => line.runs);
  const hasPoints = allRuns.some((run) => run.length > 0);
  const isPercent = historyMetric === "cpu" || historyMetric === "mem";

  return h(
    "Column",
    { tw: `${cardClass("p-3 gap-2")} w-full` },
    h(
      "Row",
      { tw: "items-center gap-2 w-full" },
      T(t(lang, "历史趋势", "History"), { tw: "text-[12px] font-semibold shrink-0" }),
      unitBadge ? pill(unitBadge, PAL.muted) : null,
      h("Spacer"),
      h("Segmented", {
        key: "period-picker",
        value: historyPeriod,
        items: Object.keys(PERIODS).map((value) => ({ label: value, value })),
        onChange: (value) => actions.onSetPeriod(value),
      }),
    ),
    h(
      "Row",
      { tw: "items-center gap-2 w-full" },
      h("Segmented", {
        key: "metric-picker",
        value: historyMetric,
        items: metricItems,
        onChange: (value) => actions.onSetMetric(value),
      }),
      h("Spacer"),
      ...legend.map((item) =>
        h(
          "Row",
          { tw: "items-center gap-1 shrink-0" },
          statusDot(item.color, 6),
          T(item.name, { tw: "text-[10.5px] text-textMuted" }),
        ),
      ),
    ),
    hasPoints
      ? h("Chart", {
          type: isPercent ? "area" : "line",
          xKind: "time",
          height: 98,
          curve: "monotone",
          strokeWidth: 1.75,
          grid: true,
          gridStyle: "dashed",
          legend: false,
          hover: true,
          appear: false,
          dots: allRuns.some((run) => run.length === 1),
          xDomain: [now - period.ms, now],
          ...(isPercent ? { yDomain: [0, 100] } : {}),
          yTicks: 3,
          xTicks: 4,
          series: lines.flatMap((line) =>
            line.runs.map((points) => ({
              name: line.name,
              color: line.color,
              ...(isPercent ? { fill: 0.2 } : {}),
              points,
            })),
          ),
          tw: "w-full",
        })
      : h(
          "Column",
          { tw: "h-[98px] items-center justify-center px-2" },
          T(
            detail?.error ||
              (state.detailLoading
                ? t(lang, "加载中…", "Loading…")
                : t(lang, "暂无历史数据", "No history data")),
            {
              tw: `text-[11px] text-center ${
                detail?.error ? "text-[#ef4444]" : "text-textMuted"
              }`,
            },
          ),
        ),
  );
}

