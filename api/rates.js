// Serverless function: GET /api/rates
// Fetches Aboki Forex black-market rates, keeps them cached, and returns clean JSON.
// The API key lives only in the ABOKI_API_KEY environment variable, never in the page.

const BASE = "https://abokiforexpaid.uc.r.appspot.com/_ah/api/forex/v1";

// The source updates hourly and the plan allows 100 requests a day,
// so one upstream call per ~55 minutes per instance is plenty.
const FRESH_MS = 55 * 60 * 1000;
const STALE_MAX_MS = 24 * 60 * 60 * 1000;

let cache = null; // { at: number, data: object }

// Shown when ABOKI_API_KEY is unset so the page still loads. Not live market data.
const SAMPLE = {
  base: "NGN",
  source: "Sample data",
  timestamp: "2026-01-01T12:00:00.000Z",
  sample: true,
  rates: {
    USD: { buy: 1500, sell: 1520 },
    EUR: { buy: 1620, sell: 1645 },
    GBP: { buy: 1900, sell: 1930 },
    GHS: { buy: 95, sell: 102 },
    ZAR: { buy: 82, sell: 88 },
    CAD: { buy: 1080, sell: 1105 },
    AED: { buy: 405, sell: 415 },
    CNY: { buy: 205, sell: 215 },
    AUD: { buy: 980, sell: 1005 },
    XOF: { buy: 2.4, sell: 2.6 },
    XAF: { buy: 2.4, sell: 2.6 },
  },
};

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
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.status(200).json({ ...SAMPLE, stale: false });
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
