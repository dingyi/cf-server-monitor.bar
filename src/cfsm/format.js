export const KB = 1024;
export const MB = KB * 1024;
export const GB = MB * 1024;
export const TB = GB * 1024;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function toNumber(value, fallback = 0) {
  if (value === null || value === undefined || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function finiteNonNeg(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

export function percent(used, total) {
  const u = toNumber(used);
  const t = toNumber(total);
  return t > 0 ? clamp((u / t) * 100, 0, 100) : 0;
}

export function normalizeTimestamp(value) {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "string" && !/^\d+(\.\d+)?$/.test(value.trim())) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return number < 10_000_000_000 ? number * 1000 : number;
}

export function formatBytes(bytes, { compact = false, decimals } = {}) {
  const value = finiteNonNeg(bytes);
  if (value === null) return "—";
  if (value === 0) return "0 B";

  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  let size = value;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index++;
  }

  const digits =
    decimals !== undefined ? decimals : size >= 100 || index === 0 ? 0 : size >= 10 ? 1 : 2;
  const text = String(Number(size.toFixed(digits)));
  return compact ? `${text}${units[index]}` : `${text} ${units[index]}`;
}

export function formatShortBytes(bytes) {
  const text = formatBytes(bytes, { compact: true });
  return text === "—" ? text : text.replace(/B$/, "");
}

export function formatRate(bytesPerSecond, compact = false) {
  const value = finiteNonNeg(bytesPerSecond);
  if (value === null) return "—";
  return compact ? `${formatShortBytes(value)}/s` : `${formatBytes(value)}/s`;
}

export function formatShortRate(bytesPerSecond) {
  const value = finiteNonNeg(bytesPerSecond);
  return value === null ? "—" : formatShortBytes(value);
}

export function formatMemoryMb(mb) {
  const value = finiteNonNeg(mb);
  return value === null ? "—" : formatBytes(value * MB);
}

export function formatPercent(value, digits = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? `${number.toFixed(digits)}%` : "—";
}

export function formatUptime(ms, lang) {
  const value = Number(ms);
  if (!Number.isFinite(value) || value <= 0) return "—";
  const minutes = Math.floor(value / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return lang === "zh" ? `${days}天${hours}时` : `${days}d ${hours}h`;
  if (hours > 0) return lang === "zh" ? `${hours}时${mins}分` : `${hours}h ${mins}m`;
  if (mins > 0) return lang === "zh" ? `${mins}分` : `${mins}m`;
  return lang === "zh" ? "不到 1 分钟" : "<1m";
}

export function clock(ts) {
  if (!ts) return "—";
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function ago(ts, lang) {
  if (!ts) return lang === "zh" ? "从未" : "never";
  const seconds = Math.round((ts - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  const later = seconds > 0;
  if (abs < 45) return lang === "zh" ? "刚刚" : "just now";
  const [value, zh, en] =
    abs < 3600
      ? [Math.round(abs / 60), "分钟", "min"]
      : abs < 86_400
        ? [Math.round(abs / 3600), "小时", "hr"]
        : [Math.round(abs / 86_400), "天", "days"];
  if (lang === "zh") return `${value} ${zh}${later ? "后" : "前"}`;
  return `${value} ${en} ${later ? "from now" : "ago"}`;
}

export function parseTrafficLimit(value) {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value * GB : 0;
  }
  const raw = String(value ?? "").trim().toUpperCase();
  if (!raw) return 0;
  const number = Number.parseFloat(raw);
  if (!Number.isFinite(number) || number <= 0) return 0;
  if (raw.includes("TB")) return number * TB;
  if (raw.includes("MB")) return number * MB;
  if (raw.includes("KB")) return number * KB;
  if (raw.includes("GB")) return number * GB;
  return number * GB;
}

export function trafficUsed(server) {
  const rx = toNumber(server?.net_rx_monthly);
  const tx = toNumber(server?.net_tx_monthly);
  const type = server?.traffic_calc_type || "total";
  if (type === "dl") return rx;
  if (type === "ul") return tx;
  if (type === "max") return Math.max(rx, tx);
  return rx + tx;
}

export function trafficPercent(server) {
  const limit = parseTrafficLimit(server?.traffic_limit);
  if (limit <= 0) return 0;
  return percent(trafficUsed(server), limit);
}

export function parseLoad(value) {
  if (Array.isArray(value) && value.length >= 3) {
    const values = value.slice(0, 3).map(Number);
    return values.every(Number.isFinite) ? values : null;
  }
  if (typeof value === "string") {
    const values = value.trim().split(/\s+/).slice(0, 3).map(Number);
    return values.length === 3 && values.every(Number.isFinite) ? values : null;
  }
  return null;
}

export function parseGpu(value) {
  let list = value;
  if (typeof value === "string") {
    if (!value.trim()) return [];
    try {
      list = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => item && typeof item === "object")
    .map((item, index) => ({
      id: String(item.id ?? index),
      name: String(item.name ?? `GPU ${index + 1}`),
      util: toNumber(item.info),
      memUsed: finiteNonNeg(item.mem_used),
      memTotal: finiteNonNeg(item.mem_total),
      power: finiteNonNeg(item.power),
    }));
}

export function daysUntil(dateValue) {
  const match = String(dateValue ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const end = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(end.getTime())) return null;
  return Math.ceil((end.getTime() - Date.now()) / 86_400_000);
}

export function statusTone(status) {
  if (status === "up") return "success";
  if (status === "down") return "danger";
  if (status === "pending") return "warning";
  return "muted";
}

export function statusWord(status, lang) {
  if (status === "up") return lang === "zh" ? "在线" : "Online";
  if (status === "down") return lang === "zh" ? "离线" : "Offline";
  if (status === "pending") return lang === "zh" ? "等待上报" : "Pending";
  return lang === "zh" ? "未知" : "Unknown";
}

export function metricTone(value) {
  if (value >= 90) return "danger";
  if (value >= 65) return "warning";
  return "success";
}