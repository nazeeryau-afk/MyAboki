// Serverless function: GET /api/rates
// Fetches official market rates from the free ExchangeRate-API open endpoint,
// converts each listed currency to Naira, caches the result, and returns clean JSON.
// No API key is required.

const UPSTREAM = "https://open.er-api.com/v6/latest/USD";
const CODES = ["USD", "EUR", "GBP", "GHS", "ZAR", "CAD", "AED", "CNY", "AUD", "XOF", "XAF"];

// The source updates once a day, so one upstream call every few hours is plenty.
const FRESH_MS = 6 * 60 * 60 * 1000;
const STALE_MAX_MS = 48 * 60 * 60 * 1000;

let cache = null; // { at: number, data: object }

function normalize(raw) {
  if (!raw || raw.result !== "success") throw new Error("Upstream did not return success");
  const source = raw.rates && typeof raw.rates === "object" ? raw.rates : {};
  const ngn = Number(source.NGN);
  if (!Number.isFinite(ngn) || ngn <= 0) throw new Error("No usable NGN rate in upstream response");

  const rates = {};
  for (const code of CODES) {
    const perUsd = Number(source[code]);
    if (!Number.isFinite(perUsd) || perUsd <= 0) continue;
    const naira = ngn / perUsd;
    if (!Number.isFinite(naira) || naira <= 0) continue;
    rates[code] = { buy: naira, sell: naira };
  }
  if (!Object.keys(rates).length) throw new Error("No usable rates in upstream response");

  const updatedUnix = Number(raw.time_last_update_unix);
  const timestamp = Number.isFinite(updatedUnix) && updatedUnix > 0
    ? new Date(updatedUnix * 1000).toISOString()
    : new Date().toISOString();

  return {
    base: "NGN",
    source: "ExchangeRate-API (official/market rates)",
    timestamp,
    sample: false,
    rates,
  };
}

function send(res, data, stale) {
  // Lets Vercel's CDN absorb most page loads so they never reach this function.
  res.setHeader("Cache-Control", "public, s-maxage=10800, stale-while-revalidate=3600");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  return res.status(200).json({ ...data, stale: Boolean(stale) });
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const now = Date.now();
  if (cache && now - cache.at < FRESH_MS) return send(res, cache.data, false);

  try {
    const upstream = await fetch(UPSTREAM, { headers: { Accept: "application/json" } });
    if (!upstream.ok) throw new Error(`Upstream responded ${upstream.status}`);
    const data = normalize(await upstream.json());
    cache = { at: now, data };
    return send(res, data, false);
  } catch (err) {
    // Source is down: keep serving the last good rates, flagged as stale.
    if (cache && now - cache.at < STALE_MAX_MS) return send(res, cache.data, true);
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "Rates are unavailable right now" });
  }
};

module.exports._normalize = normalize;
