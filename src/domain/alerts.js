import { buildAttention } from "../cfsm/metrics.js";

export function createAlertMonitor({ notify }) {
  let baseline = new Map();
  let activeAlerts = new Set();
  let started = false;

  function reset() {
    baseline = new Map();
    activeAlerts = new Set();
    started = false;
  }

  function process(systems, threshold, enabled, lang) {
    const currentStatus = new Map(systems.map((system) => [system.id, system.status]));
    const currentAlerts = new Set(
      buildAttention(systems, threshold, lang)
        .filter((item) => item.kind === "threshold" || item.kind === "traffic")
        .map((item) => item.id),
    );

    if (started && enabled) {
      for (const system of systems) {
        const previous = baseline.get(system.id);
        if (previous === "up" && system.status === "down") {
          notify({
            title: lang === "zh" ? "主机离线" : "Server offline",
            body: system.name,
            tag: `cfsm-sys-${system.id}`,
          });
        } else if (previous === "down" && system.status === "up") {
          notify({
            title: lang === "zh" ? "主机已恢复" : "Server recovered",
            body: system.name,
            tag: `cfsm-sys-${system.id}`,
          });
        }
      }

      const attention = buildAttention(systems, threshold, lang);
      for (const item of attention) {
        if (item.kind !== "threshold" && item.kind !== "traffic") continue;
        if (activeAlerts.has(item.id)) continue;
        notify({
          title: item.title,
          body: item.detail,
          tag: `cfsm-sys-${item.systemId}`,
        });
      }
    }

    baseline = currentStatus;
    activeAlerts = currentAlerts;
    started = true;
  }

  return { process, reset };
}