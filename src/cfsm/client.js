const REQUEST_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  constructor(kind, detail, status = 0) {
    super(detail || kind);
    this.name = "ApiError";
    this.kind = kind;
    this.detail = detail || "";
    this.status = status;
  }
}

export function normalizeBaseUrl(value) {
  let text = String(value ?? "").trim();
  if (!text) return "";
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) && !/^https?:\/\//i.test(text)) {
    throw new ApiError("config", "Worker URL must use HTTP or HTTPS");
  }
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;

  let url;
  try {
    url = new URL(text);
  } catch {
    throw new ApiError("config", "Invalid Worker URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ApiError("config", "Worker URL must use HTTP or HTTPS");
  }

  url.username = "";
  url.password = "";
  url.search = "";
  url.hash = "";
  url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString().replace(/\/+$/, "");
}

export function originOf(value) {
  const normalized = normalizeBaseUrl(value);
  return normalized ? new URL(normalized).origin : "";
}

function joinUrl(baseUrl, path) {
  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

async function fetchJson(url, { headers = {}, signal, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  signal?.throwIfAborted();
  signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { headers, signal: controller.signal });
    if (!response.ok) {
      const status = response.status;
      void response.body?.cancel?.().catch(() => {});
      if (status === 401) {
        throw new ApiError("auth", "Unauthorized", status);
      }
      if (status === 403) {
        throw new ApiError("http", "HTTP 403 · check Cloudflare or Turnstile rules", status);
      }
      if (status === 409) {
        throw new ApiError("http", "Server database upgrade required", status);
      }
      throw new ApiError("http", `HTTP ${status}`, status);
    }

    try {
      return await response.json();
    } catch {
      throw new ApiError("http", "Invalid JSON response", response.status);
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (signal?.aborted) throw error;
    throw new ApiError("connect", error instanceof Error ? error.message : String(error));
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

export function classifyApiError(error) {
  if (error instanceof ApiError) return { kind: error.kind, detail: error.detail };
  return {
    kind: "connect",
    detail: error instanceof Error ? error.message : String(error),
  };
}

export function createCfsmClient(getConfig) {
  function requestHeaders() {
    const { appPassword } = getConfig();
    const headers = { Accept: "application/json" };
    if (appPassword) headers["X-App-Password"] = appPassword;
    return headers;
  }

  function baseUrl() {
    const { baseUrl: value } = getConfig();
    const normalized = normalizeBaseUrl(value);
    if (!normalized) throw new ApiError("config", "Worker URL is required");
    return normalized;
  }

  async function getServers(signal) {
    const data = await fetchJson(joinUrl(baseUrl(), "/api/servers"), {
      headers: requestHeaders(),
      signal,
    });
    if (!data || !Array.isArray(data.servers)) {
      throw new ApiError("http", "Unexpected /api/servers response");
    }
    return data;
  }

  async function getServer(id, signal) {
    if (!id) throw new ApiError("config", "Server ID is required");
    return fetchJson(
      `${joinUrl(baseUrl(), "/api/server")}?id=${encodeURIComponent(id)}`,
      { headers: requestHeaders(), signal },
    );
  }

  async function getHistory(id, hours, signal) {
    if (!id) throw new ApiError("config", "Server ID is required");
    const data = await fetchJson(
      `${joinUrl(baseUrl(), "/api/history/all")}?id=${encodeURIComponent(id)}&hours=${encodeURIComponent(hours)}`,
      { headers: requestHeaders(), signal },
    );
    if (!Array.isArray(data)) {
      throw new ApiError("http", "Unexpected /api/history/all response");
    }
    return data;
  }

  return {
    getServers,
    getServer,
    getHistory,
    reset() {},
  };
}