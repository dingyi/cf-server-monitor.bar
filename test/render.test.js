import test from "node:test";
import assert from "node:assert/strict";

const NOW = Date.now();

function serverPayload() {
  return {
    servers: [
      {
        id: "s1",
        name: "HK-01",
        server_group: "HK",
        region: "HK",
        sort_order: 0,
        cpu: 42.5,
        ram_total: 8192,
        ram_used: 4096,
        disk_total: 102400,
        disk_used: 51200,
        net_in_speed: 1048576,
        net_out_speed: 524288,
        net_rx_monthly: 1073741824,
        net_tx_monthly: 536870912,
        traffic_limit: "1TB",
        traffic_calc_type: "total",
        load_avg: "0.1 0.2 0.3",
        last_updated: NOW - 5000,
        boot_time: NOW - 86400000,
        ping_ct: 20,
        loss_ct: 0,
        ping_cu: null,
        loss_cu: 100,
        expire_date: "2026-12-31",
        cpu_cores: 4,
        os: "Ubuntu",
        kernel_version: "6.8",
      },
      {
        id: "s2",
        name: "US-01",
        server_group: "US",
        region: "US",
        sort_order: 1,
        cpu: 95,
        ram_total: 4096,
        ram_used: 3800,
        disk_total: 51200,
        disk_used: 10240,
        net_in_speed: 0,
        net_out_speed: 0,
        last_updated: NOW - 600000,
      },
    ],
    sysConfig: { show_tf: true, show_expire: true, custom_ct_name: "Telecom" },
  };
}

function historyPayload() {
  return Array.from({ length: 20 }, (_, index) => ({
    timestamp: NOW - (20 - index) * 60_000,
    cpu: 20 + index,
    ram_total: 8192,
    ram_used: 3000 + index * 10,
    disk_total: 102400,
    disk_used: 51200,
    net_in_speed: 1000 + index,
    net_out_speed: 500 + index,
    disk_read_bps: 100 + index,
    disk_write_bps: 50 + index,
  }));
}

function walk(node, visit) {
  if (node === null || node === undefined) return;
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit);
    return;
  }
  if (typeof node !== "object") return;
  visit(node);
  if (node.children) walk(node.children, visit);
}

function collectText(node, output = []) {
  walk(node, (current) => {
    if (current.type === "Text" && typeof current.props?.text === "string") {
      output.push(current.props.text);
    }
  });
  return output;
}

function assertNoBrokenText(node) {
  walk(node, (current) => {
    if (current.type !== "Text" || !current.props || !("text" in current.props)) return;
    assert.equal(typeof current.props.text, "string");
    assert.notEqual(current.props.text, "undefined");
    assert.notEqual(current.props.text, "NaN");
  });
}

test("plugin renders tray, panel, notch, and widgets from the read-only API", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalMetrix = globalThis.$metrix;
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const originalNotification = globalThis.Notification;
  const storage = new Map();

  t.after(() => {
    globalThis.fetch = originalFetch;
    globalThis.$metrix = originalMetrix;
    if (originalLocalStorage) {
      Object.defineProperty(globalThis, "localStorage", originalLocalStorage);
    } else {
      delete globalThis.localStorage;
    }
    globalThis.Notification = originalNotification;
  });

  globalThis.fetch = async (url) => {
    const target = String(url);
    const body = target.includes("/api/history/all") ? historyPayload() : serverPayload();
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    writable: true,
    value: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  });
  globalThis.Notification = class {
    close() {}
  };
  globalThis.$metrix = {
    secret: () => "",
    outputs: () => ({
      tray: true,
      panel: true,
      notch: "expanded",
      widget: { known: true, families: ["small", "medium", "large"] },
    }),
    caniuse: async () => true,
    system: async () => "en-US",
    schedule: () => {},
    invalidate: () => {},
    openURL: () => {},
    panel: { open: async () => ({}) },
    subscription: () => "plus",
    toast: () => {},
  };

  const mod = await import("../src/index.js");
  const env = {
    inputs: {
      server: "https://monitor.example.com",
      lang: "en",
      refreshInterval: "30",
      trayFormat: "online",
      notchMetric: "online",
      widgetMode: "overview",
      threshold: 90,
      notify: false,
    },
    viewport: { width: 460, height: 580, titleBar: { height: 0, left: 0, right: 0 } },
  };

  await mod.scheduled(env);
  const view = mod.render(env);

  assert.equal(view.tray.title, "1 down");
  assert.equal(view.panel.type, "Column");
  assert.deepEqual(Object.keys(view.widget), ["small", "medium", "large"]);
  assert.equal(view.notch.compact.trailing.props.text, "1↓");
  assertNoBrokenText(view.panel);

  await mod.event("system", { type: "notification.click", tag: "cfsm-sys-s1" });
  await new Promise((resolve) => setTimeout(resolve, 20));
  const detailView = mod.render(env);
  const text = collectText(detailView.panel);

  assert.ok(text.includes("HK-01"));
  assert.ok(text.includes("History"));
  assert.ok(text.includes("Network quality"));
  assertNoBrokenText(detailView.panel);
});