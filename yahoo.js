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
