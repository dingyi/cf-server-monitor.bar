import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAttention,
  buildSummaryText,
  normalizeServer,
  sortSystems,
  summarizeFleet,
} from "../src/cfsm/metrics.js";

const NOW = 1_700_000_000_000;
const GiB = 1024 ** 3;

function rawServer(overrides = {}) {
  return {
    id: "s1",
    name: "HK-01",
    server_group: "HK",
    region: "HK",
    cpu: 25,
    ram_total: 8192,
    ram_used: 4096,
    disk_total: 1000,
    disk_used: 250,
    net_in_speed: 1024,
    net_out_speed: 512,
    net_rx_monthly: 100 * GiB,
    net_tx_monthly: 24 * GiB,
    traffic_limit: "1TB",
    traffic_calc_type: "total",
    load_avg: "0.10 0.20 0.30",
    boot_time: NOW - 3_600_000,
    last_updated: NOW - 1000,
    ...overrides,
  };
}

test("normalizeServer derives status, percentages, traffic, and uptime", () => {
  const server = normalizeServer(rawServer(), NOW);

  assert.equal(server.status, "up");
  assert.equal(server.online, true);
  assert.equal(server.mem, 50);
  assert.equal(server.disk, 25);
  assert.equal(server.bandwidth, 1536);
  assert.deepEqual(server.load, [0.1, 0.2, 0.3]);
  assert.equal(server.uptimeMs, 3_600_000);
  assert.equal(server.trafficUsed, 124 * GiB);
  assert.ok(Math.abs(server.trafficPercent - (124 / 1024) * 100) < 1e-9);
});

test("normalizeServer marks stale and missing reports correctly", () => {
  assert.equal(normalizeServer(rawServer({ last_updated: NOW - 300_001 }), NOW).status, "down");
  assert.equal(normalizeServer(rawServer({ last_updated: 0 }), NOW).status, "pending");
});

test("normalizeServer parses GPU JSON and disk IO", () => {
  const server = normalizeServer(
    rawServer({
      gpu_info: '[{"id":"0","name":"RTX 4090","info":55,"mem_used":1024,"mem_total":24576}]',
      disk: { read_bps: 10, write_bps: 20, read_iops: 1, write_iops: 2, await_ms: 0.5, util: 3 },
    }),
    NOW,
  );

  assert.equal(server.gpus[0].name, "RTX 4090");
  assert.equal(server.gpus[0].util, 55);
  assert.equal(server.diskIo.readBps, 10);
  assert.equal(server.diskIo.util, 3);
});

test("summarizeFleet averages only online servers", () => {
  const systems = [
    normalizeServer(rawServer({ id: "a", cpu: 20, ram_used: 4096 }), NOW),
    normalizeServer(rawServer({ id: "b", cpu: 40, ram_used: 5734.4 }), NOW),
    normalizeServer(rawServer({ id: "c", last_updated: NOW - 600_000 }), NOW),
  ];
  const summary = summarizeFleet(systems);

  assert.equal(summary.total, 3);
  assert.equal(summary.up, 2);
  assert.equal(summary.down, 1);
  assert.equal(summary.avgCpu, 30);
  assert.equal(summary.avgMem, 60);
  assert.equal(summary.totalBandwidth, 3072);
});

test("sortSystems prioritizes offline and hot servers in severity mode", () => {
  const systems = [
    normalizeServer(rawServer({ id: "normal", name: "normal", cpu: 10, ram_used: 100, disk_used: 100 }), NOW),
    normalizeServer(rawServer({ id: "hot", name: "hot", cpu: 95 }), NOW),
    normalizeServer(rawServer({ id: "down", name: "down", last_updated: NOW - 600_000 }), NOW),
    normalizeServer(rawServer({ id: "warm", name: "warm", cpu: 70 }), NOW),
  ];
  assert.deepEqual(
    sortSystems(systems, "severity", true).map((system) => system.id),
    ["down", "hot", "warm", "normal"],
  );
});

test("buildAttention includes offline, threshold, traffic, and expiry items", () => {
  const systems = [
    normalizeServer(
      rawServer({
        id: "down",
        name: "down",
        last_updated: NOW - 600_000,
        expire_date: "2023-01-01",
      }),
      NOW,
    ),
    normalizeServer(
      rawServer({
        id: "hot",
        name: "hot",
        cpu: 95,
        net_rx_monthly: 1024 * GiB,
        net_tx_monthly: 0,
      }),
      NOW,
    ),
  ];
  const items = buildAttention(systems, 90, "en");
  const ids = items.map((item) => item.id);

  assert.ok(ids.includes("offline-down"));
  assert.ok(ids.includes("threshold-hot-cpu"));
  assert.ok(ids.includes("traffic-hot"));
  assert.ok(ids.includes("expiry-down"));
  assert.equal(items.find((item) => item.id === "threshold-hot-cpu").severity, "critical");
});

test("buildSummaryText includes the key server facts", () => {
  const server = normalizeServer(rawServer(), NOW);
  const text = buildSummaryText(server, "en");

  assert.match(text, /HK-01 \(Online\)/);
  assert.match(text, /CPU 25%/);
  assert.match(text, /Memory: 4 GB \/ 8 GB/);
  assert.match(text, /Traffic: 124 GB \/ 1 TB/);
});