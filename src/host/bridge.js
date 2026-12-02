import { ref } from "vue";

export const DEFAULT_DEMAND = {
  known: false,
  tray: true,
  panel: true,
  notch: undefined,
  widget: { known: false, families: [] },
};

export const DEFAULT_CAPS = {
  trayContent: false,
  trayContentIcon: false,
  notch: false,
  notchActivity: false,
  notchSetState: false,
  widgetChart: false,
};

const CAP_MAP = [
  ["trayContent", "render.tray.content"],
  ["trayContentIcon", "render.tray.content.icon"],
  ["notch", "render.notch"],
  ["notchActivity", "render.notch.activity"],
  ["notchSetState", "notch.setState"],
  ["widgetChart", "render.widget.chart"],
];

const appLanguage = ref("en");

function safeCall(fn, fallback) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export function t(lang, zh, en) {
  return lang === "zh" ? zh : en;
}

export function errorText(error) {
  return error instanceof Error ? error.message : String(error);
}

export function langOf(env) {
  const value = env?.inputs?.lang;
  if (value === "zh" || value === "en") return value;
  return appLanguage.value;
}

export async function initLanguage() {
  try {
    if (await $metrix.caniuse?.("app.locale")) {
      const locale = await $metrix.system("app.locale");
      appLanguage.value = /^zh(?:$|-)/i.test(locale) ? "zh" : "en";
      return;
    }
  } catch {
    // Fall through to the Worker locale snapshot.
  }
  const locale = safeCall(() => navigator.language || "en", "en");
  appLanguage.value = /^zh(?:$|-)/i.test(locale) ? "zh" : "en";
}

export function readSecret(name) {
  return safeCall(() => $metrix.secret(name), "");
}

export function readOutputDemand() {
  return safeCall(() => {
    const demand = $metrix.outputs?.();
    if (!demand) return DEFAULT_DEMAND;
    return {
      ...DEFAULT_DEMAND,
      ...demand,
      widget: { ...DEFAULT_DEMAND.widget, ...(demand.widget ?? {}) },
      known: true,
    };
  }, DEFAULT_DEMAND);
}

export function isPlusHost() {
  return safeCall(() => $metrix.subscription?.() === "plus", false);
}

export function invalidateHost() {
  safeCall(() => $metrix.invalidate(), undefined);
}

export function scheduleHost(delayMs) {
  safeCall(() => $metrix.schedule(delayMs), undefined);
}

export function toastHost(message) {
  safeCall(() => $metrix.toast?.(message), undefined);
}

export function openHostUrl(url) {
  if (!url) return;
  safeCall(() => $metrix.openURL(url), undefined);
}

export function openHostPanel() {
  safeCall(() => {
    void $metrix.panel?.open().catch(() => {});
  }, undefined);
}

export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function sendHostNotification(title, body, tag, onClick) {
  if (typeof Notification === "undefined") return false;
  return safeCall(() => {
    const notification = new Notification(title, { body, tag });
    notification.onclick = onClick;
    return true;
  }, false);
}

export function readStorage(key, fallback) {
  return safeCall(() => {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  }, fallback);
}

export function writeStorage(key, value) {
  safeCall(() => localStorage.setItem(key, JSON.stringify(value)), undefined);
}

export async function probeCapabilities(previous) {
  const check = $metrix.caniuse;
  if (typeof check !== "function") return previous;
  const results = await Promise.all(
    CAP_MAP.map(([, capability]) => check(capability).catch(() => false)),
  );
  const next = { ...previous };
  CAP_MAP.forEach(([key], index) => {
    next[key] = results[index] ?? false;
  });
  return next;
}