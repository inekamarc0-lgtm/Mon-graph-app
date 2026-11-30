'use strict';
/*
  server/yahoo.js – TOUT ce qui parle à Yahoo Finance : appels, lecture des réponses, agrégation 4 h, décimales.
  Expose : HttpErr, getChart(sym, tf, live), getQuote(sym), search(q).
  Si un prix, une bougie ou une recherche est faux/absent côté données : ici. Si c'est l'affichage : regarder public/js.
  Dépend de : config.js, cache.js
*/
const { BASES, UA, TFC } = require('./config');
const { cached } = require('./cache');

class HttpErr extends Error { constructor(code, msg) { super(msg); this.code = code; } }

async function yf(pq) {
  let last = null;
  for (const b of BASES) {
    try {
      const r = await fetch(b + pq, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
      if (r.status === 404) throw new HttpErr(404, 'Symbole introuvable chez Yahoo Finance');
      if (r.status === 429) { last = new HttpErr(429, 'Limite Yahoo Finance atteinte, réessayez dans un instant'); continue; }
      if (!r.ok) { last = new HttpErr(502, 'Yahoo Finance a répondu ' + r.status); continue; }
      return await r.json();
    } catch (e) {
      if (e instanceof HttpErr && e.code === 404) throw e;
      last = e instanceof HttpErr ? e : new HttpErr(502, 'Yahoo Finance injoignable');
    }
  }
  throw last || new HttpErr(502, 'Yahoo Finance injoignable');
}

function parseChart(j) {
  const c = j && j.chart;
  if (c && c.error) throw new HttpErr(404, c.error.description || 'Symbole introuvable');
  const r = c && c.result && c.result[0];
  if (!r) throw new HttpErr(502, 'Réponse Yahoo vide');
  const ts = r.timestamp || [], q = (r.indicators && r.indicators.quote && r.indicators.quote[0]) || {};
  const bars = [];
  for (let i = 0; i < ts.length; i++) {
    const o = q.open && q.open[i], h = q.high && q.high[i], l = q.low && q.low[i], cl = q.close && q.close[i];
    if ([o, h, l, cl].some(v => v == null || !isFinite(v))) continue;
    bars.push([ts[i], o, h, l, cl, (q.volume && q.volume[i]) || 0]);
  }
  return { meta: r.meta || {}, bars };
}

function aggregate(bars, sec) {
  const out = []; let cur = null;
  for (const b of bars) {
    const k = Math.floor(b[0] / sec) * sec;
    if (!cur || cur[0] !== k) { if (cur) out.push(cur); cur = [k, b[1], b[2], b[3], b[4], b[5]]; }
    else { cur[2] = Math.max(cur[2], b[2]); cur[3] = Math.min(cur[3], b[3]); cur[4] = b[4]; cur[5] += b[5]; }
  }
  if (cur) out.push(cur);
  return out;
}

function decimals(sym, price, hint) {
  if (sym.endsWith('=X') && price < 20) return 5;
  if (Number.isFinite(hint)) return hint;
  return price >= 100 ? 2 : price >= 10 ? 3 : 4;
}

function getChart(sym, tf, live) {
  const cfg = TFC[tf];
  const ttl = live ? 3000 : 20000;
  return cached('c:' + sym + '|' + tf + '|' + (live ? 1 : 0), ttl, async () => {
    const j = await yf('/v8/finance/chart/' + encodeURIComponent(sym) + '?interval=' + cfg.i + '&range=' + (live ? cfg.lr : cfg.r) + '&includePrePost=false');
    const { meta, bars } = parseChart(j);
    const out = cfg.agg ? aggregate(bars, cfg.agg) : bars;
    const last = out.length ? out[out.length - 1][4] : meta.regularMarketPrice;
    return {
      symbol: meta.symbol || sym, tf, live: !!live,
      meta: { name: meta.shortName || meta.longName || '', cur: meta.currency || '', exch: meta.exchangeName || '', dec: decimals(sym, last || 1, meta.priceHint), price: meta.regularMarketPrice },
      bars: out
    };
  });
}

function getQuote(sym) {
  return cached('q:' + sym, 10000, async () => {
    const j = await yf('/v8/finance/chart/' + encodeURIComponent(sym) + '?interval=1d&range=5d&includePrePost=false');
    const { meta, bars } = parseChart(j);
    const lastBar = bars.length ? bars[bars.length - 1][4] : null;
    const price = meta.regularMarketPrice != null ? meta.regularMarketPrice : lastBar;
    if (price == null) throw new HttpErr(404, 'Pas de cotation');
    const prev = bars.length >= 2 ? bars[bars.length - 2][4] : (meta.chartPreviousClose != null ? meta.chartPreviousClose : null);
    const chg = prev != null ? price - prev : 0;
    return { symbol: sym, name: meta.shortName || meta.longName || '', cur: meta.currency || '', price, prev, chg, pct: prev ? chg / prev * 100 : 0, dec: decimals(sym, price, meta.priceHint) };
  });
}

function search(q) {
  return cached('s:' + q.toLowerCase(), 60000, async () => {
    const j = await yf('/v1/finance/search?q=' + encodeURIComponent(q) + '&quotesCount=12&newsCount=0&listsCount=0');
    const res = [], seen = new Set();
    const fx = q.match(/^\s*([A-Za-z]{3})\s*\/\s*([A-Za-z]{3})\s*$/);
    if (fx) { const s = (fx[1] + fx[2]).toUpperCase() + '=X'; seen.add(s); res.push({ symbol: s, name: fx[1].toUpperCase() + '/' + fx[2].toUpperCase(), exch: 'Forex', type: 'Devise' }); }
    for (const x of (j.quotes || [])) {
      if (!x.symbol || seen.has(x.symbol)) continue;
      seen.add(x.symbol);
      res.push({ symbol: x.symbol, name: x.shortname || x.longname || '', exch: x.exchDisp || '', type: x.typeDisp || '' });
    }
    return { results: res };
  });
}

module.exports = { HttpErr, getChart, getQuote, search };
