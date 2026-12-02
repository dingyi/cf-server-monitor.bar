import {
  clamp,
  daysUntil,
  finiteNonNeg,
  formatBytes,
  formatMemoryMb,
  formatPercent,
  formatRate,
  formatUptime,
  normalizeTimestamp,
  parseGpu,
  parseLoad,
  parseTrafficLimit,
  percent,
  statusWord,
  toNumber,
  trafficUsed,
} from "./format.js";

export const ONLINE_THRESHOLD_MS = 300_000;

export function normalizeServer(raw, now = Date.now()) {
  const lastSeen =
    normalizeTimestamp(raw?.report_timestamp) || normalizeTimestamp(raw?.last_updated);
  const online = lastSeen > 0 && now - lastSeen < ONLINE_THRESHOLD_MS;
  const status = lastSeen === 0 ? "pending" : online ? "up" : "down";

  const ramTotal = toNumber(raw?.ram_total);
  const ramUsed = toNumber(raw?.ram_used);
  const diskTotal = toNumber(raw?.disk_total);
  const diskUsed = toNumber(raw?.disk_used);
  const netIn = finiteNonNeg(raw?.net_in_speed) ?? 0;
  const netOut = finiteNonNeg(raw?.net_out_speed) ?? 0;
  const bootTime = normalizeTimestamp(raw?.boot_time);
  const trafficLimit = parseTrafficLimit(raw?.traffic_limit);
  const usedTraffic = trafficUsed(raw);
  const diskIo =
    raw?.disk && typeof raw.disk === "object" && !Array.isArray(raw.disk)
      ? {
          readBps: toNumber(raw.disk.read_bps),
          writeBps: toNumber(raw.disk.write_bps),
          readIops: toNumber(raw.disk.read_iops),
          writeIops: toNumber(raw.disk.write_iops),
          awaitMs: toNumber(raw.disk.await_ms),
          util: toNumber(raw.disk.util),
        }
      : null;

  return {
    id: String(raw?.id ?? ""),
    name: String(raw?.name || raw?.id || "Server"),
    group: String(raw?.server_group ?? ""),
    region: String(raw?.region ?? ""),
    sortOrder: toNumber(raw?.sort_order),
    status,
    online,
    lastSeen,
    cpu: clamp(toNumber(raw?.cpu), 0, 100),
    mem: percent(ramUsed, ramTotal),
    disk: percent(diskUsed, diskTotal),
    swap: percent(raw?.swap_used, raw?.swap_total),
    ramUsed,
    ramTotal,
    diskUsed,
    diskTotal,
    netIn,
    netOut,
    bandwidth: netIn + netOut,
    netRx: toNumber(raw?.net_rx),
    netTx: toNumber(raw?.net_tx),
    monthlyRx: toNumber(raw?.net_rx_monthly),
    monthlyTx: toNumber(raw?.net_tx_monthly),
    load: parseLoad(raw?.load_avg),
    cores: toNumber(raw?.cpu_cores),
    cpuInfo: String(raw?.cpu_info ?? ""),
    os: String(raw?.os ?? ""),
    kernel: String(raw?.kernel_version ?? ""),
    arch: String(raw?.arch ?? ""),
    gpus: parseGpu(raw?.gpu_info),
    processes: toNumber(raw?.processes),
    tcp: toNumber(raw?.tcp_conn),
    udp: toNumber(raw?.udp_conn),
    ping: {
      ct: raw?.ping_ct,
      cu: raw?.ping_cu,
      cm: raw?.ping_cm,
      bd: raw?.ping_bd,
      node1: raw?.ping_node_1,
      node2: raw?.ping_node_2,
      node3: raw?.ping_node_3,
      node4: raw?.ping_node_4,
    },
    loss: {
      ct: raw?.loss_ct,
      cu: raw?.loss_cu,
      cm: raw?.loss_cm,
      bd: raw?.loss_bd,
      node1: raw?.loss_node_1,
      node2: raw?.loss_node_2,
      node3: raw?.loss_node_3,
      node4: raw?.loss_node_4,
    },
    pingHistory: Array.isArray(raw?.ping) ? raw.ping : [],
    lossHistory: Array.isArray(raw?.loss) ? raw.loss : [],
    diskIo,
    bootTime,
    uptimeMs: bootTime > 0 ? Math.max(0, now - bootTime) : 0,
    trafficLimit,
    trafficUsed: usedTraffic,
    trafficPercent: trafficLimit > 0 ? percent(usedTraffic, trafficLimit) : 0,
    trafficCalcType: String(raw?.traffic_calc_type ?? "total"),
    resetDay: toNumber(raw?.reset_day),
    expireDate: String(raw?.expire_date ?? ""),
    daysLeft: daysUntil(raw?.expire_date),
    price: String(raw?.price ?? ""),
    billingCycle: String(raw?.billing_cycle ?? ""),
    currency: String(raw?.currency ?? ""),
    agentVersion: String(raw?.agent_version ?? ""),
    hidden: raw?.is_hidden === "1" || raw?.is_hidden === 1,
    raw,
  };
}

export function summarizeFleet(systems) {
  let up = 0;
  let down = 0;
  let pending = 0;
  let cpuSum = 0;
  let memSum = 0;
  let liveCount = 0;
  let totalNetIn = 0;
  let totalNetOut = 0;

  for (const system of systems) {
    if (system.status === "up") {
      up++;
      cpuSum += system.cpu;
      memSum += system.mem;
      liveCount++;
      totalNetIn += system.netIn;
      totalNetOut += system.netOut;
    } else if (system.status === "down") {
      down++;
    } else {
      pending++;
    }
  }

  return {
    total: systems.length,
    up,
    down,
    pending,
    avgCpu: liveCount > 0 ? cpuSum / liveCount : 0,
    avgMem: liveCount > 0 ? memSum / liveCount : 0,
    totalNetIn,
    totalNetOut,
    totalBandwidth: totalNetIn + totalNetOut,
  };
}

function severityRank(system) {
  if (system.status === "up") {
    const peak = Math.max(system.cpu, system.mem, system.disk);
    if (peak >= 90) return 0.5;
    if (peak >= 65) return 1.5;
    return 2;
  }
  if (system.status === "down") return 0;
  if (system.status === "pending") return 1;
  return 3;
}

export function sortSystems(list, sortKey, descending) {
  const sorted = [...list];
  if (sortKey === "severity") {
    return sorted.sort((a, b) => {
      const rank = severityRank(a) - severityRank(b);
      if (rank !== 0) return rank;
      const peakA = a.status === "up" ? Math.max(a.cpu, a.mem, a.disk) : 0;
      const peakB = b.status === "up" ? Math.max(b.cpu, b.mem, b.disk) : 0;
      if (peakA !== peakB) return peakB - peakA;
      return a.name.localeCompare(b.name);
    });
  }

  const direction = descending ? -1 : 1;
  return sorted.sort((a, b) => {
    if (sortKey === "name") return direction * a.name.localeCompare(b.name);
    const onlineRank = Number(b.status === "up") - Number(a.status === "up");
    if (onlineRank !== 0) return onlineRank;
    const value = (system) => {
      if (system.status !== "up") return -1;
      if (sortKey === "cpu") return system.cpu;
      if (sortKey === "mem") return system.mem;
      if (sortKey === "disk") return system.disk;
      return system.bandwidth;
    };
    const diff = value(a) - value(b);
    if (diff !== 0) return direction * diff;
    return a.name.localeCompare(b.name);
  });
}

export function buildAttention(systems, threshold, lang) {
  const items = [];
  const add = (item) => items.push(item);

  for (const system of systems) {
    if (system.status === "down") {
      add({
        id: `offline-${system.id}`,
        kind: "offline",
        severity: "critical",
        title: system.name,
        detail: lang === "zh" ? "离线" : "Offline",
        systemId: system.id,
      });
    }

    if (threshold > 0 && system.status === "up") {
      const metrics = [
        { key: "cpu", label: "CPU", value: system.cpu },
        { key: "mem", label: lang === "zh" ? "内存" : "Memory", value: system.mem },
        { key: "disk", label: lang === "zh" ? "磁盘" : "Disk", value: system.disk },
      ];
      for (const metric of metrics) {
        if (metric.value < threshold) continue;
        add({
          id: `threshold-${system.id}-${metric.key}`,
          kind: "threshold",
          severity: metric.value >= 90 ? "critical" : "warning",
          title: `${system.name} · ${metric.label}`,
          detail: formatPercent(metric.value),
          systemId: system.id,
        });
      }

      if (system.trafficLimit > 0 && system.trafficPercent >= threshold) {
        add({
          id: `traffic-${system.id}`,
          kind: "traffic",
          severity: system.trafficPercent >= 100 ? "critical" : "warning",
          title: `${system.name} · ${lang === "zh" ? "月流量" : "Traffic"}`,
          detail: formatPercent(system.trafficPercent),
          systemId: system.id,
        });
      }
    }

    if (system.daysLeft !== null && system.daysLeft <= 7) {
      add({
        id: `expiry-${system.id}`,
        kind: "expiry",
        severity: system.daysLeft <= 0 ? "critical" : "warning",
        title: `${system.name} · ${lang === "zh" ? "到期" : "Expiry"}`,
        detail:
          system.daysLeft <= 0
            ? lang === "zh"
              ? "已到期"
              : "Expired"
            : lang === "zh"
              ? `${system.daysLeft} 天`
              : `${system.daysLeft}d`,
        systemId: system.id,
      });
    }
  }

  const rank = { critical: 0, warning: 1 };
  return items.sort(
    (a, b) => rank[a.severity] - rank[b.severity] || a.title.localeCompare(b.title),
  );
}

export function buildSummaryText(system, lang) {
  const lines = [
    `${system.name} (${statusWord(system.status, lang)})`,
    system.status === "up"
      ? `CPU ${formatPercent(system.cpu)} | ${lang === "zh" ? "内存" : "MEM"} ${formatPercent(system.mem)} | ${lang === "zh" ? "磁盘" : "DISK"} ${formatPercent(system.disk)}`
      : "",
    system.status === "up"
      ? `${lang === "zh" ? "网络" : "Net"}: ↓ ${formatRate(system.netIn)} · ↑ ${formatRate(system.netOut)}`
      : "",
    system.load ? `Load: ${system.load.map((value) => value.toFixed(2)).join(" / ")}` : "",
    system.uptimeMs > 0
      ? `${lang === "zh" ? "运行" : "Uptime"}: ${formatUptime(system.uptimeMs, lang)}`
      : "",
    system.os || system.kernel
      ? `OS: ${[system.os, system.kernel].filter(Boolean).join(" · ")}`
      : "",
    system.ramTotal > 0
      ? `${lang === "zh" ? "内存" : "Memory"}: ${formatMemoryMb(system.ramUsed)} / ${formatMemoryMb(system.ramTotal)}`
      : "",
    system.diskTotal > 0
      ? `${lang === "zh" ? "磁盘" : "Disk"}: ${formatMemoryMb(system.diskUsed)} / ${formatMemoryMb(system.diskTotal)}`
      : "",
    system.trafficLimit > 0
      ? `${lang === "zh" ? "月流量" : "Traffic"}: ${formatBytes(system.trafficUsed)} / ${formatBytes(system.trafficLimit)} (${formatPercent(system.trafficPercent)})`
      : "",
    system.expireDate
      ? `${lang === "zh" ? "到期" : "Expires"}: ${system.expireDate}`
      : "",
  ];
  return lines.filter(Boolean).join("\n");
}