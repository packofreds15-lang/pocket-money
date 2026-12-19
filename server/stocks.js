// Real-company price history and yearly financials for the Research page.
//
// Data source: Yahoo Finance's public chart and fundamentals endpoints (no key needed).
// These aren't an official, licensed API: they're fine for testing with a small group,
// but before a big public launch switch to a licensed data provider. Only this file needs changing.
//
// The five-year figures can be delayed with PRICE_LAG_DAYS (0–60, default 0). SEBI's rule for
// investor-education platforms (from 1 July 2026) is not to use price data from the preceding 30 days:
// set PRICE_LAG_DAYS to 30 if you want this part to follow it. Live charts come from TradingView widgets.

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const HOUR = 3600;

async function cachedFetchJson(url, ttl, ctx) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const key = new Request(url);
  if (cache) {
    const hit = await cache.match(key).catch(() => null);
    if (hit) return hit.json();
  }
  const r = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" } });
  if (!r.ok) throw Object.assign(new Error(`upstream ${r.status}`), { upstream: r.status });
  const data = await r.json();
  if (cache) {
    const res = new Response(JSON.stringify(data), { headers: { "content-type": "application/json", "cache-control": `public, max-age=${ttl}` } });
    const p = cache.put(key, res).catch(() => {});
    ctx?.waitUntil ? ctx.waitUntil(p) : await p;
  }
  return data;
}

const round = (v) => (v == null || !isFinite(v) ? null : Number(v.toPrecision(6)));

export function parseChart(data, lagDays, nowSec = Date.now() / 1000) {
  const res = data?.chart?.result?.[0];
  if (!res || !Array.isArray(res.timestamp)) return null;
  const closes = res.indicators?.adjclose?.[0]?.adjclose || res.indicators?.quote?.[0]?.close || [];
  const cutoff = nowSec - lagDays * 86400;
  const points = [];
  res.timestamp.forEach((t, i) => {
    const c = closes[i];
    if (t <= cutoff && c != null && isFinite(c) && c > 0) points.push([t, round(c)]);
  });
  return {
    currency: res.meta?.currency || "",
    exchange: res.meta?.fullExchangeName || res.meta?.exchangeName || "",
    points,
    lagDays,
    asOf: points.length ? new Date(points[points.length - 1][0] * 1000).toISOString().slice(0, 10) : null,
  };
}

export async function getPrices(symbol, env, ctx) {
  const lag = Math.min(60, Math.max(0, Math.floor(Number(env.PRICE_LAG_DAYS || 0)) || 0));
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5y&interval=1wk&includePrePost=false&events=div%2Csplit`;
  try {
    const parsed = parseChart(await cachedFetchJson(url, 12 * HOUR, ctx), lag);
    if (!parsed || parsed.points.length < 2) return { ok: false, reason: "no_data" };
    return { ok: true, ...parsed };
  } catch (e) {
    return { ok: false, reason: "unavailable" };
  }
}

export function parseFinancials(data) {
  const results = data?.timeseries?.result || [];
  const years = {};
  let currency = "";
  for (const r of results) {
    const type = r?.meta?.type?.[0];
    const field = type === "annualTotalRevenue" ? "revenue" : type === "annualNetIncome" ? "netIncome" : null;
    if (!field) continue;
    for (const item of r[type] || []) {
      if (!item?.asOfDate || item.reportedValue?.raw == null) continue;
      const y = item.asOfDate.slice(0, 10);
      (years[y] ||= { periodEnd: y })[field] = item.reportedValue.raw;
      currency ||= item.currencyCode || "";
    }
  }
  const list = Object.values(years).filter((y) => y.revenue != null || y.netIncome != null)
    .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).slice(-4);
  return { currency, years: list };
}

export async function getFinancials(symbol, env, ctx) {
  const p2 = Math.floor(Date.now() / 1000);
  const url = `https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(symbol)}` +
    `?symbol=${encodeURIComponent(symbol)}&type=annualTotalRevenue,annualNetIncome&period1=1420070400&period2=${p2}`;
  try {
    const f = parseFinancials(await cachedFetchJson(url, 24 * HOUR, ctx));
    if (!f.years.length) return { ok: false, reason: "no_data" };
    return { ok: true, ...f };
  } catch (e) {
    return { ok: false, reason: "unavailable" };
  }
}

// ---------- latest prices for the real-stock challenge (US-listed companies only) ----------
// Indian exchange data isn't used for pretend trading: NSE's data policy doesn't allow it.
export function parseQuote(data) {
  const m = data?.chart?.result?.[0]?.meta;
  if (!m || !(m.regularMarketPrice > 0)) return null;
  return {
    price: round(m.regularMarketPrice),
    prevClose: round(m.chartPreviousClose || m.previousClose || m.regularMarketPrice),
    currency: m.currency || "USD",
    asOf: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null,
  };
}
export function parseStooq(csv) {
  // Symbol,Date,Time,Close
  const line = String(csv).trim().split("\n")[1];
  if (!line) return null;
  const [, date, time, close] = line.split(",");
  const price = Number(close);
  if (!(price > 0)) return null;
  return { price: round(price), prevClose: round(price), currency: "USD", asOf: `${date}T${time || "00:00:00"}Z` };
}
async function quoteOne(symbol, ctx) {
  try {
    const q = parseQuote(await cachedFetchJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`, 600, ctx));
    if (q) return q;
  } catch {}
  try { // backup source
    const r = await fetch(`https://stooq.com/q/l/?s=${encodeURIComponent(symbol.toLowerCase().replace(/\./g, "-"))}.us&f=sd2t2c&h&e=csv`, { headers: { "user-agent": UA } });
    if (r.ok) return parseStooq(await r.text());
  } catch {}
  return null;
}
export async function getQuotes(symbols, ctx) {
  const list = [...new Set(symbols)].filter((s) => /^[A-Z][A-Z0-9.\-]{0,9}$/.test(s) && !s.endsWith(".NS")).slice(0, 20);
  const out = {};
  await Promise.all(list.map(async (s) => { const q = await quoteOne(s, ctx); if (q) out[s] = q; }));
  return { quotes: out };
}
