import test from "node:test";
import assert from "node:assert/strict";
import {
  ApiError,
  createCfsmClient,
  normalizeBaseUrl,
  originOf,
} from "../src/cfsm/client.js";

test("normalizeBaseUrl adds https, strips trailing slash, and keeps base paths", () => {
  assert.equal(normalizeBaseUrl("example.com/"), "https://example.com");
  assert.equal(normalizeBaseUrl("http://192.168.1.2:8787/"), "http://192.168.1.2:8787");
  assert.equal(normalizeBaseUrl("https://example.com/cfsm/"), "https://example.com/cfsm");
  assert.equal(normalizeBaseUrl("  "), "");
  assert.equal(originOf("example.com/path"), "https://example.com");
});

test("normalizeBaseUrl rejects unsupported protocols", () => {
  assert.throws(
    () => normalizeBaseUrl("ftp://example.com"),
    (error) => error instanceof ApiError && error.kind === "config",
  );
});

test("client sends App Password and reads the server list", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  let capturedUrl = "";
  let capturedHeaders = {};
  globalThis.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedHeaders = init.headers;
    return new Response(JSON.stringify({ servers: [], stats: {} }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const client = createCfsmClient(() => ({
    baseUrl: "https://monitor.example.com/",
    appPassword: "app-pass-0123456789",
  }));
  const data = await client.getServers();

  assert.deepEqual(data.servers, []);
  assert.equal(capturedUrl, "https://monitor.example.com/api/servers");
  assert.equal(capturedHeaders["X-App-Password"], "app-pass-0123456789");
});

test("client maps 401 to an auth error", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  globalThis.fetch = async () => new Response("{}", { status: 401 });
  const client = createCfsmClient(() => ({
    baseUrl: "https://monitor.example.com",
    appPassword: "wrong",
  }));

  await assert.rejects(
    () => client.getServers(),
    (error) => error instanceof ApiError && error.kind === "auth" && error.status === 401,
  );
});

test("client requests history with the selected window", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  let capturedUrl = "";
  globalThis.fetch = async (url) => {
    capturedUrl = String(url);
    return new Response("[]", { status: 200 });
  };

  const client = createCfsmClient(() => ({
    baseUrl: "https://monitor.example.com",
    appPassword: "",
  }));
  await client.getHistory("server-1", 168);

  assert.equal(
    capturedUrl,
    "https://monitor.example.com/api/history/all?id=server-1&hours=168",
  );
});