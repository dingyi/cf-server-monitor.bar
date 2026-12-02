import test from "node:test";
import assert from "node:assert/strict";
import {
  ago,
  formatBytes,
  formatRate,
  formatShortRate,
  formatUptime,
  parseGpu,
  parseLoad,
  parseTrafficLimit,
  trafficPercent,
  trafficUsed,
} from "../src/cfsm/format.js";

test("formatBytes uses binary units and trims trailing zeros", () => {
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(1024), "1 KB");
  assert.equal(formatBytes(1536), "1.5 KB");
  assert.equal(formatBytes(5 * 1024 ** 3), "5 GB");
  assert.equal(formatBytes(1536, { compact: true }), "1.5KB");
});

test("formatRate and formatShortRate handle empty values", () => {
  assert.equal(formatRate(1536), "1.5 KB/s");
  assert.equal(formatRate(null), "—");
  assert.equal(formatShortRate(5 * 1024 ** 2), "5M");
});

test("formatUptime formats days, hours, and minutes", () => {
  assert.equal(formatUptime(2 * 86_400_000 + 3 * 3_600_000, "en"), "2d 3h");
  assert.equal(formatUptime(3 * 3_600_000 + 4 * 60_000, "zh"), "3时4分");
  assert.equal(formatUptime(0, "en"), "—");
});

test("parseLoad accepts arrays and whitespace-delimited strings", () => {
  assert.deepEqual(parseLoad("0.1 0.2 0.3"), [0.1, 0.2, 0.3]);
  assert.deepEqual(parseLoad([1, 2, 3]), [1, 2, 3]);
  assert.equal(parseLoad("bad"), null);
});

test("parseTrafficLimit defaults bare numbers to GB", () => {
  assert.equal(parseTrafficLimit("1TB"), 1024 ** 4);
  assert.equal(parseTrafficLimit("512GB"), 512 * 1024 ** 3);
  assert.equal(parseTrafficLimit("100"), 100 * 1024 ** 3);
  assert.equal(parseTrafficLimit(""), 0);
});

test("trafficUsed honors the configured calculation mode", () => {
  const GiB = 1024 ** 3;
  const base = { net_rx_monthly: 10 * GiB, net_tx_monthly: 4 * GiB };
  assert.equal(trafficUsed({ ...base, traffic_calc_type: "total" }), 14 * GiB);
  assert.equal(trafficUsed({ ...base, traffic_calc_type: "dl" }), 10 * GiB);
  assert.equal(trafficUsed({ ...base, traffic_calc_type: "ul" }), 4 * GiB);
  assert.equal(trafficUsed({ ...base, traffic_calc_type: "max" }), 10 * GiB);
  assert.equal(trafficPercent({ ...base, traffic_limit: "14GB" }), 100);
});

test("parseGpu handles JSON strings and arrays", () => {
  const fromString = parseGpu('[{"id":"0","name":"GPU","info":42}]');
  const fromArray = parseGpu([{ name: "GPU", info: 42 }]);
  assert.equal(fromString[0].util, 42);
  assert.equal(fromArray[0].name, "GPU");
  assert.deepEqual(parseGpu("not json"), []);
});

test("ago handles past and future timestamps", () => {
  const now = Date.now();
  assert.equal(ago(now - 10_000, "en"), "just now");
  assert.match(ago(now - 5 * 60_000, "en"), /min ago/);
  assert.match(ago(now + 5 * 60_000, "zh"), /后/);
});