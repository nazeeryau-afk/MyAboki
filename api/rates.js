// Serverless function: GET /api/rates
// Fetches Aboki Forex black-market rates, keeps them cached, and returns clean JSON.
// The API key lives only in the ABOKI_API_KEY environment variable, never in the page.

const BASE = "https://abokiforexpaid.uc.r.appspot.com/_ah/api/forex/v1";

// The source updates hourly and the plan allows 100 requests a day,
// so one upstream call per ~55 minutes per instance is plenty.
const FRESH_MS = 55 * 60 * 1000;
const STALE_MAX_MS = 24 * 60 * 60 * 1000;

let cache = null; // { at: number, data: object }

function normalize(raw) {
  const rates = {};
  const source = raw && raw.rates && typeof raw.rates === "object" ? raw.rates : {};
  for (const [key, value] of Object.entries(source)) {
    const code = String(key).toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) continue;
    const buy = Number(value && value.buy);
    const sell = Number(value && value.sell);
    if (!Number.isFinite(buy) || !Number.isFinite(sell) || buy <= 0 || sell <= 0) continue;
    rates[code] = { buy, sell };
  }
  if (!Object.keys(rates).length) throw new Error("No usable rates in upstream response");
  return {
    base: "NGN",
    source: "Aboki Forex",
    timestamp: (raw && raw.timestamp) || new Date().toISOString(),
    rates,
  };
}

function send(res, data, stale) {
  // Lets Vercel's CDN absorb most page loads so they never reach this function.
  res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=300");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  return res.status(200).json({ ...data, stale: Boolean(stale) });
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const key = process.env.ABOKI_API_KEY;
  if (!key) {
    return res.status(500).json({ error: "ABOKI_API_KEY is not set on the server" });
  }

  const now = Date.now();
  if (cache && now - cache.at < FRESH_MS) return send(res, cache.data, false);

  try {
    const upstream = await fetch(`${BASE}/rates`, {
      headers: { "X-API-Key": key, Accept: "application/json" },
    });
    if (!upstream.ok) throw new Error(`Upstream responded ${upstream.status}`);
    const data = normalize(await upstream.json());
    cache = { at: now, data };
    return send(res, data, false);
  } catch (err) {
    // Out of quota or the source is down: keep serving the last good rates, flagged as stale.
    if (cache && now - cache.at < STALE_MAX_MS) return send(res, cache.data, true);
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "Rates are unavailable right now" });
  }
};

module.exports._normalize = normalize;
