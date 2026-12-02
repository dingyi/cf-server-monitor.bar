import { computed, effectScope, ref, shallowRef, watch } from "vue";
import { normalizeBaseUrl } from "./cfsm/client.js";
import { buildAttention, sortSystems, summarizeFleet } from "./cfsm/metrics.js";
import {
  DEFAULT_CAPS,
  DEFAULT_DEMAND,
  isPlusHost,
  langOf,
  probeCapabilities,
  readOutputDemand,
  readSecret,
  readStorage,
  writeStorage,
  t,
} from "./host/bridge.js";

const LAYOUT_KEY = "cfsm.layout.v1";
const WIDE_BREAKPOINT = 840;
const TRAY_FORMATS = new Set(["online", "online_rate", "cpu", "rate_spark", "cpu_spark"]);
const NOTCH_METRICS = new Set(["online", "cpu", "rate"]);
const WIDGET_MODES = new Set(["overview", "system", "alerts"]);

function enumInput(value, allowed, fallback) {
  return typeof value === "string" && allowed.has(value) ? value : fallback;
}

function sameValue(a, b) {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

export function createStore(onConnectionReset) {
  const envRef = shallowRef({ inputs: {} });
  const appPasswordRef = ref("");
  const demandRef = shallowRef(DEFAULT_DEMAND);
  const capsRef = shallowRef({ ...DEFAULT_CAPS });
  const isPlusRef = ref(false);
  const sysConfigRef = shallowRef({});

  const systemsRef = shallowRef([]);
  const fleetHistoryRef = shallowRef([]);
  const updatedAtRef = ref(0);
  const refreshingRef = ref(false);
  const errorKindRef = ref("");
  const errorDetailRef = ref("");

  const activeViewRef = ref("systems");
  const layoutOverrideRef = ref(null);
  const sortKeyRef = ref("severity");
  const sortDescRef = ref(true);
  const searchQueryRef = ref("");

  const detailIdRef = ref(null);
  const detailRef = shallowRef(null);
  const detailLoadingRef = ref(false);
  const historyMetricRef = ref("cpu");
  const historyPeriodRef = ref("1h");
  const copiedKeyRef = ref("");
  const activeNotchActivityRef = shallowRef(null);

  const lang = computed(() => langOf(envRef.value));
  const serverUrl = computed(() => {
    try {
      return normalizeBaseUrl(envRef.value.inputs.server);
    } catch {
      return "";
    }
  });
  const configured = computed(() => Boolean(serverUrl.value));
  const connectionKey = computed(() => `${serverUrl.value}|${appPasswordRef.value}`);
  const refreshIntervalMs = computed(() => {
    const value = Number(envRef.value.inputs.refreshInterval ?? 30);
    return (Number.isFinite(value) && value >= 15 && value <= 300 ? value : 30) * 1000;
  });
  const threshold = computed(() => {
    const value = Number(envRef.value.inputs.threshold ?? 90);
    return Number.isFinite(value) && value > 0 ? Math.min(100, value) : 0;
  });
  const trayFormat = computed(() =>
    enumInput(envRef.value.inputs.trayFormat, TRAY_FORMATS, "online"),
  );
  const notchMetric = computed(() =>
    enumInput(envRef.value.inputs.notchMetric, NOTCH_METRICS, "online"),
  );
  const widgetMode = computed(() =>
    enumInput(envRef.value.inputs.widgetMode, WIDGET_MODES, "overview"),
  );
  const widgetSystem = computed(() =>
    typeof envRef.value.inputs.widgetSystem === "string"
      ? envRef.value.inputs.widgetSystem.trim()
      : "",
  );
  const notifyEnabled = computed(() => envRef.value.inputs.notify === true);
  const isWide = computed(() => (envRef.value.viewport?.width ?? 0) >= WIDE_BREAKPOINT);
  const currentLayout = computed(
    () => layoutOverrideRef.value ?? (isWide.value ? "table" : "cards"),
  );
  const isInitialLoading = computed(() => refreshingRef.value && updatedAtRef.value === 0);
  const stale = computed(
    () =>
      updatedAtRef.value > 0 &&
      Date.now() - updatedAtRef.value > Math.max(120_000, refreshIntervalMs.value * 2),
  );

  const fleetSummary = computed(() => summarizeFleet(systemsRef.value));
  const sortedSystems = computed(() => {
    const query = searchQueryRef.value.trim().toLowerCase();
    const filtered = query
      ? systemsRef.value.filter((system) =>
          [system.name, system.group, system.region, system.os, system.cpuInfo]
            .join(" ")
            .toLowerCase()
            .includes(query),
        )
      : systemsRef.value;
    return sortSystems(filtered, sortKeyRef.value, sortDescRef.value);
  });
  const attentionItems = computed(() =>
    buildAttention(systemsRef.value, threshold.value, lang.value),
  );
  const selectedSystem = computed(() => {
    const id = detailIdRef.value;
    if (id) {
      const found = systemsRef.value.find((system) => system.id === id);
      if (found) return found;
    }
    return isWide.value ? (sortedSystems.value[0] ?? null) : null;
  });

  const friendlyError = computed(() => {
    const detail = errorDetailRef.value;
    if (errorKindRef.value === "config") {
      return t(lang.value, "请填写 Worker 地址", "Enter your Worker URL");
    }
    if (errorKindRef.value === "auth") {
      return t(
        lang.value,
        "App 访问口令无效或缺失",
        "Invalid or missing App Password",
      );
    }
    if (errorKindRef.value === "connect") {
      return t(lang.value, "无法连接 Worker", "Cannot connect to Worker");
    }
    return detail;
  });

  const screen = computed(() => {
    if (!configured.value) return { kind: "setup" };
    if (errorKindRef.value && systemsRef.value.length === 0) return { kind: "error" };
    if (!isWide.value && detailIdRef.value && selectedSystem.value) {
      return { kind: "detail", system: selectedSystem.value };
    }
    if (activeViewRef.value === "alerts") return { kind: "alerts" };
    return { kind: "fleet" };
  });

  const verdict = computed(() => {
    const summary = fleetSummary.value;
    if (!configured.value) {
      return { text: t(lang.value, "未连接", "Not connected"), tone: "muted" };
    }
    if (errorKindRef.value && systemsRef.value.length === 0) {
      return { text: friendlyError.value, tone: "danger" };
    }
    if (summary.down > 0) {
      return {
        text: t(lang.value, `${summary.down} 台离线`, `${summary.down} offline`),
        tone: "danger",
      };
    }
    const critical = attentionItems.value.some((item) => item.severity === "critical");
    if (attentionItems.value.length > 0) {
      return {
        text: t(
          lang.value,
          `${attentionItems.value.length} 项告警`,
          `${attentionItems.value.length} alerts`,
        ),
        tone: critical ? "danger" : "warning",
      };
    }
    if (stale.value) {
      return { text: t(lang.value, "数据已过期", "Data is stale"), tone: "warning" };
    }
    return { text: t(lang.value, "全部正常", "All clear"), tone: "success" };
  });

  const panelState = computed(() => ({
    lang: lang.value,
    screen: screen.value,
    viewportWidth: envRef.value.viewport?.width ?? 0,
    viewportHeight: envRef.value.viewport?.height ?? 0,
    isWide: isWide.value,
    currentLayout: currentLayout.value,
    configured: configured.value,
    serverUrl: serverUrl.value,
    systems: systemsRef.value,
    sortedSystems: sortedSystems.value,
    fleetSummary: fleetSummary.value,
    attentionItems: attentionItems.value,
    fleetHistory: fleetHistoryRef.value,
    updatedAt: updatedAtRef.value,
    stale: stale.value,
    isInitialLoading: isInitialLoading.value,
    refreshing: refreshingRef.value,
    errorKind: errorKindRef.value,
    errorMessage: friendlyError.value,
    errorDetail: errorDetailRef.value,
    sortKey: sortKeyRef.value,
    sortDesc: sortDescRef.value,
    searchQuery: searchQueryRef.value,
    selectedSystem: selectedSystem.value,
    detail: detailRef.value,
    detailLoading: detailLoadingRef.value,
    historyMetric: historyMetricRef.value,
    historyPeriod: historyPeriodRef.value,
    copiedKey: copiedKeyRef.value,
    sysConfig: sysConfigRef.value,
  }));

  const surfaceData = computed(() => ({
    lang: lang.value,
    configured: configured.value,
    serverUrl: serverUrl.value,
    systems: systemsRef.value,
    fleetSummary: fleetSummary.value,
    attentionItems: attentionItems.value,
    fleetHistory: fleetHistoryRef.value,
    stale: stale.value,
    errorKind: errorKindRef.value,
    errorMessage: friendlyError.value,
    verdictText: verdict.value.text,
    verdictTone: verdict.value.tone,
    trayFormat: trayFormat.value,
    notchMetric: notchMetric.value,
    widgetMode: widgetMode.value,
    widgetSystem: widgetSystem.value,
    selectedSystemId: detailIdRef.value,
    detail: detailRef.value,
    sysConfig: sysConfigRef.value,
    caps: capsRef.value,
  }));

  let hydrated = false;
  let lastConnectionKey = "";
  const scope = effectScope(true);

  function hydrateOnce() {
    if (hydrated) return;
    hydrated = true;
    const savedLayout = readStorage(LAYOUT_KEY, null);
    layoutOverrideRef.value =
      savedLayout === "cards" || savedLayout === "table" ? savedLayout : null;

    scope.run(() => {
      watch(
        connectionKey,
        (next) => {
          if (lastConnectionKey && lastConnectionKey !== next) {
            systemsRef.value = [];
            fleetHistoryRef.value = [];
            updatedAtRef.value = 0;
            detailIdRef.value = null;
            detailRef.value = null;
            detailLoadingRef.value = false;
            activeViewRef.value = "systems";
            searchQueryRef.value = "";
            errorKindRef.value = "";
            errorDetailRef.value = "";
            activeNotchActivityRef.value = null;
            onConnectionReset?.();
          }
          lastConnectionKey = next;
        },
        { flush: "sync", immediate: true },
      );

      watch(
        layoutOverrideRef,
        (next) => {
          if (next) writeStorage(LAYOUT_KEY, next);
        },
        { flush: "sync" },
      );
    });
  }

  function syncOutputs() {
    const next = readOutputDemand();
    if (!sameValue(demandRef.value, next)) demandRef.value = next;
    return demandRef.value;
  }

  function syncSubscription() {
    const plus = isPlusHost();
    if (isPlusRef.value !== plus) isPlusRef.value = plus;
  }

  async function syncCapabilities() {
    const next = await probeCapabilities(capsRef.value);
    if (!sameValue(capsRef.value, next)) capsRef.value = next;
    return capsRef.value;
  }

  function syncEnv(env) {
    hydrateOnce();
    if (
      !sameValue(envRef.value.inputs, env.inputs) ||
      envRef.value.viewport?.width !== env.viewport?.width ||
      envRef.value.viewport?.height !== env.viewport?.height
    ) {
      envRef.value = env;
    }
    const nextPassword = readSecret("appPassword");
    if (appPasswordRef.value !== nextPassword) appPasswordRef.value = nextPassword;
    syncSubscription();
  }

  function setError(kind, detail = "") {
    errorKindRef.value = kind;
    errorDetailRef.value = detail;
  }

  function watchInvalidation(onInvalidate) {
    scope.run(() => {
      watch(
        [
          systemsRef,
          fleetHistoryRef,
          updatedAtRef,
          errorKindRef,
          errorDetailRef,
          activeViewRef,
          layoutOverrideRef,
          sortKeyRef,
          sortDescRef,
          searchQueryRef,
          detailIdRef,
          detailRef,
          detailLoadingRef,
          historyMetricRef,
          historyPeriodRef,
          copiedKeyRef,
          refreshingRef,
          sysConfigRef,
          activeNotchActivityRef,
        ],
        () => onInvalidate(),
        { flush: "sync" },
      );
    });
  }

  return {
    scope,
    appPasswordRef,
    demandRef,
    capsRef,
    systemsRef,
    fleetHistoryRef,
    updatedAtRef,
    refreshingRef,
    activeViewRef,
    layoutOverrideRef,
    sortKeyRef,
    sortDescRef,
    searchQueryRef,
    detailIdRef,
    detailRef,
    detailLoadingRef,
    historyMetricRef,
    historyPeriodRef,
    copiedKeyRef,
    sysConfigRef,
    activeNotchActivityRef,
    lang,
    serverUrl,
    configured,
    connectionKey,
    refreshIntervalMs,
    threshold,
    trayFormat,
    notchMetric,
    widgetMode,
    widgetSystem,
    notifyEnabled,
    currentLayout,
    panelState,
    surfaceData,
    setError,
    syncEnv,
    syncOutputs,
    syncSubscription,
    syncCapabilities,
    watchInvalidation,
  };
}