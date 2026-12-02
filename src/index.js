import { computed } from "vue";
import { classifyApiError, createCfsmClient } from "./cfsm/client.js";
import { createHistoryLoader } from "./cfsm/history.js";
import { buildSummaryText, normalizeServer, summarizeFleet } from "./cfsm/metrics.js";
import { createAlertMonitor } from "./domain/alerts.js";
import {
  copyToClipboard,
  initLanguage,
  invalidateHost,
  openHostPanel,
  openHostUrl,
  scheduleHost,
  sendHostNotification,
} from "./host/bridge.js";
import { createStore } from "./store.js";
import { renderPanel } from "./ui/panel/index.js";
import { buildNotch } from "./ui/surfaces/notch.js";
import { buildTray } from "./ui/surfaces/tray.js";
import { buildWidgets } from "./ui/surfaces/widgets.js";

const FLEET_HISTORY_LIMIT = 48;

let refreshVersion = 0;
let networkOnline = true;
let capsProbed = false;
let reactiveWired = false;
let copyTimer = null;

const store = createStore(() => {
  client.reset();
  history.clear();
  alertMonitor.reset();
});

const client = createCfsmClient(() => ({
  baseUrl: store.serverUrl.value,
  appPassword: store.appPasswordRef.value,
}));

const history = createHistoryLoader(client, {
  getConnectionKey: () => store.connectionKey.value,
  getActiveTarget: () => ({
    id: store.detailIdRef.value,
    period: store.historyPeriodRef.value,
  }),
  hasSystem: (id) => store.systemsRef.value.some((system) => system.id === id),
  getLang: () => store.lang.value,
  getCurrentDetail: () => store.detailRef.value,
  setDetail: (detail) => {
    store.detailRef.value = detail;
  },
  setLoading: (loading) => {
    store.detailLoadingRef.value = loading;
  },
});

const alertMonitor = createAlertMonitor({
  notify: ({ title, body, tag }) => {
    sendHostNotification(title, body, tag, () => handleNotificationTag(tag));
  },
});

function openDetail(id) {
  store.detailIdRef.value = id;
  void history.open(id, store.historyPeriodRef.value);
}

function openFromSurface({ systemId, view } = {}) {
  if (view) store.activeViewRef.value = view;
  if (systemId) {
    store.activeViewRef.value = "systems";
    openDetail(systemId);
  }
  openHostPanel();
}

function handleNotificationTag(tag) {
  if (!tag.startsWith("cfsm-sys-")) return;
  const systemId = tag.slice("cfsm-sys-".length).split(":")[0];
  if (systemId) openFromSurface({ systemId });
}

async function refresh() {
  if (store.refreshingRef.value) return;
  const run = ++refreshVersion;
  const connection = store.connectionKey.value;
  store.refreshingRef.value = true;
  store.setError("");

  if (!store.configured.value) {
    store.setError("config");
    store.refreshingRef.value = false;
    return;
  }

  try {
    const data = await client.getServers();
    if (run !== refreshVersion || connection !== store.connectionKey.value) return;

    const now = Date.now();
    const systems = (data.servers ?? []).map((raw) => normalizeServer(raw, now));
    const summary = summarizeFleet(systems);

    store.systemsRef.value = systems;
    store.sysConfigRef.value = data.sysConfig ?? {};
    store.updatedAtRef.value = now;
    store.fleetHistoryRef.value = [
      ...store.fleetHistoryRef.value.slice(-(FLEET_HISTORY_LIMIT - 1)),
      { ts: now, avgCpu: summary.avgCpu, bandwidth: summary.totalBandwidth },
    ];

    alertMonitor.process(
      systems,
      store.threshold.value,
      store.notifyEnabled.value,
      store.lang.value,
    );

    const activeDetailId = store.detailIdRef.value;
    const detailAge = Date.now() - (store.detailRef.value?.loadedAt ?? 0);
    if (activeDetailId && detailAge > 60_000) {
      void history.load(activeDetailId, store.historyPeriodRef.value, { silent: true });
    }
  } catch (error) {
    if (run !== refreshVersion || connection !== store.connectionKey.value) return;
    const { kind, detail } = classifyApiError(error);
    store.setError(kind, detail);
  } finally {
    if (run === refreshVersion) store.refreshingRef.value = false;
  }
}

const actions = {
  onRefresh: () => void refresh(),
  onOpenWeb: () => openHostUrl(store.serverUrl.value),
  onSetView: (view) => {
    store.activeViewRef.value = view;
  },
  onToggleLayout: () => {
    store.layoutOverrideRef.value = store.currentLayout.value === "cards" ? "table" : "cards";
  },
  onSetSort: (next) => {
    if (store.sortKeyRef.value === next && next !== "severity") {
      store.sortDescRef.value = !store.sortDescRef.value;
    } else {
      store.sortKeyRef.value = next;
      store.sortDescRef.value = next !== "name";
    }
  },
  onSetSearch: (query) => {
    store.searchQueryRef.value = query;
  },
  onOpenDetail: openDetail,
  onCloseDetail: () => {
    history.cancel();
    store.detailIdRef.value = null;
    store.detailRef.value = null;
  },
  onSetMetric: (metric) => {
    store.historyMetricRef.value = metric;
  },
  onSetPeriod: (period) => {
    if (store.historyPeriodRef.value === period) return;
    store.historyPeriodRef.value = period;
    if (store.detailIdRef.value) {
      void history.open(store.detailIdRef.value, period);
    }
  },
  onCopySummary: (system) => {
    void copyToClipboard(buildSummaryText(system, store.lang.value)).then((ok) => {
      if (!ok) return;
      const key = `sys:${system.id}`;
      store.copiedKeyRef.value = key;
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        if (store.copiedKeyRef.value === key) store.copiedKeyRef.value = "";
      }, 1800);
    });
  },
};

const panelView = computed(() => renderPanel(store.panelState.value, actions));
const surfaceContext = computed(() => ({
  ...store.surfaceData.value,
  onRefresh: actions.onRefresh,
  onOpenWeb: actions.onOpenWeb,
  onOpenPanel: () => openHostPanel(),
  onOpenSystem: (id) => openFromSurface({ systemId: id }),
}));
const trayView = computed(() => buildTray(surfaceContext.value));
const notchView = computed(() =>
  buildNotch(surfaceContext.value, store.demandRef.value.notch),
);
const widgetViews = computed(() => {
  const demand = store.demandRef.value;
  const widget = demand.widget ?? { known: false, families: [] };
  return buildWidgets(
    surfaceContext.value,
    widget.known && widget.families.length === 0,
  );
});

function connectReactiveOutputs() {
  if (reactiveWired) return;
  reactiveWired = true;
  store.watchInvalidation(invalidateHost);
}

export async function scheduled(env) {
  store.syncEnv(env);
  store.syncOutputs();
  connectReactiveOutputs();
  scheduleHost(store.refreshIntervalMs.value);
  if (!capsProbed) {
    await store.syncCapabilities();
    capsProbed = true;
  }
  await initLanguage();
  await refresh();
}

export function render(env) {
  store.syncEnv(env);
  const demand = store.syncOutputs();
  connectReactiveOutputs();

  const view = { panel: panelView.value };
  if (!demand.known || demand.tray) view.tray = trayView.value;
  const widgets = widgetViews.value;
  if (widgets) view.widget = widgets;
  if (demand.notch) {
    const notch = notchView.value;
    if (notch) view.notch = notch;
  }
  return view;
}

export async function event(name, payload) {
  if (name === "lifecycle" && payload?.type === "start") {
    await initLanguage();
  }
  connectReactiveOutputs();

  if (name === "lifecycle" && payload?.type === "expand") {
    if (
      store.configured.value &&
      Date.now() - store.updatedAtRef.value >
        Math.max(20_000, store.refreshIntervalMs.value)
    ) {
      void refresh();
    }
    return;
  }

  if (name === "outputs") {
    const demand = store.syncOutputs();
    void store.syncCapabilities().then(() => {
      capsProbed = true;
    });
    if (
      (demand.panel || demand.notch === "expanded") &&
      store.configured.value &&
      !store.refreshingRef.value &&
      Date.now() - store.updatedAtRef.value > 20_000
    ) {
      void refresh();
    }
    return;
  }

  if (name === "subscription") {
    store.syncSubscription();
    void store.syncCapabilities().then(() => {
      capsProbed = true;
    });
    return;
  }

  if (name === "system" && payload) {
    if (payload.type === "network.change") {
      const wasOffline = !networkOnline;
      networkOnline = payload.online !== false;
      if (
        networkOnline &&
        store.configured.value &&
        (wasOffline || Date.now() - store.updatedAtRef.value > 10_000)
      ) {
        void refresh();
      }
      return;
    }
    if (payload.type === "notification.click") {
      handleNotificationTag(payload.tag || payload.id || "");
    }
  }
}

export default { scheduled, render, event };