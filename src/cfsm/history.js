import { classifyApiError } from "./client.js";

export const PERIODS = {
  "1h": { hours: 1, ms: 3_600_000, label: "1h" },
  "12h": { hours: 12, ms: 43_200_000, label: "12h" },
  "24h": { hours: 24, ms: 86_400_000, label: "24h" },
  "7d": { hours: 168, ms: 604_800_000, label: "7d" },
};

const CACHE_TTL_MS = 30_000;

export function createHistoryLoader(client, hooks) {
  const cache = new Map();
  let version = 0;
  let activeAbort = null;

  const cacheKey = (id, period) => `${hooks.getConnectionKey()}|${id}|${period}`;

  function cancel() {
    version++;
    activeAbort?.abort();
    activeAbort = null;
    hooks.setLoading(false);
  }

  function clear() {
    cancel();
    cache.clear();
  }

  async function load(id, period, { silent = false } = {}) {
    if (!hooks.hasSystem(id)) return;

    activeAbort?.abort();
    const controller = new AbortController();
    activeAbort = controller;
    const run = ++version;
    const connection = hooks.getConnectionKey();
    const key = cacheKey(id, period);
    const cached = cache.get(key);
    const current = hooks.getCurrentDetail();

    if (cached && (current?.id !== id || current.period !== period)) {
      hooks.setDetail(cached);
    }
    if (!silent && !cached) hooks.setLoading(true);

    const isCurrent = () => {
      const target = hooks.getActiveTarget();
      return (
        !controller.signal.aborted &&
        run === version &&
        id === target.id &&
        period === target.period &&
        connection === hooks.getConnectionKey()
      );
    };

    try {
      const rows = await client.getHistory(id, PERIODS[period].hours, controller.signal);
      if (!isCurrent()) return;
      const detail = { id, period, rows, loadedAt: Date.now(), error: "" };
      cache.set(key, detail);
      hooks.setDetail(detail);
    } catch (error) {
      if (!isCurrent()) return;
      const { kind, detail: errorText } = classifyApiError(error);
      const lang = hooks.getLang?.() ?? "en";
      const message =
        kind === "auth"
          ? period === "7d"
            ? lang === "zh"
              ? "7 天历史需要 App 访问口令"
              : "App Password required for 7-day history"
            : lang === "zh"
              ? "App 访问口令无效或缺失"
              : "Invalid or missing App Password"
          : errorText;
      const previous = cached ?? { id, period, rows: [], loadedAt: 0, error: "" };
      const detail = { ...previous, id, period, error: message, loadedAt: Date.now() };
      cache.set(key, detail);
      hooks.setDetail(detail);
    } finally {
      if (run === version) {
        hooks.setLoading(false);
        if (activeAbort === controller) activeAbort = null;
      }
    }
  }

  function open(id, period) {
    const cached = cache.get(cacheKey(id, period));
    if (cached) {
      hooks.setDetail(cached);
      if (Date.now() - cached.loadedAt < CACHE_TTL_MS) {
        hooks.setLoading(false);
        return Promise.resolve();
      }
      return load(id, period, { silent: true });
    }
    hooks.setDetail(null);
    return load(id, period);
  }

  return { open, load, cancel, clear };
}