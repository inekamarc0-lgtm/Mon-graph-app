'use strict';
/*
  server/twelvedata.js – TOUT ce qui parle à Twelve Data : cotations, bougies, recherche.
  Remplace l'ancien yahoo.js. Expose : HttpErr, getChart(sym, tf, live), getQuote(sym), search(q).
  Clé API : variable d'environnement TWELVE_DATA_KEY (à définir sur Render, jamais dans le code).
  Les symboles gardent le format de l'application (EURUSD=X, BTC-USD, ^GSPC…) : la conversion
  vers le format Twelve Data (EUR/USD, BTC/USD, SPX…) se fait ici, dans tdSymbol().
  Crédits gratuits Twelve Data : 8 requêtes/minute. Les caches ci-dessous limitent les appels.
  Dépend de : config.js, cache.js
*/
const { TD_BASE, TD_KEY, TFC } = require('./config');
const { cached } = require('./cache');

class HttpErr extends Error { constructor(code, msg) { super(msg); this.code = code; } }

/* Correspondances explicites (indices, matières premières) — tout le reste est converti par tdSymbol() */
const MAP = {
  '^GSPC': 'SPX', '^DJI': 'DJI', '^IXIC': 'IXIC', '^RUT': 'RUT', '^FTSE': 'FTSE', '^GDAXI': 'DAX', '^N225': 'N225',
  'GC=F': 'XAU/USD', 'SI=F': 'XAG/USD', 'CL=F': 'WTI/USD'
};

function tdSymbol(sym) {
  if (MAP[sym]) return MAP[sym];
  if (sym.includes('/')) return sym;                                   // déjà au format Twelve Data (EUR/USD)
  let m = sym.match(/^([A-Z]{3})([A-Z]{3})=X$/);                        // devise : EURUSD=X → EUR/USD
  if (m) return m[1] + '/' + m[2];
  m = sym.match(/^([A-Z]{2,5})-(USD|EUR|GBP|JPY)$/);                    // crypto : BTC-USD → BTC/USD
  if (m) return m[1] + '/' + m[2];
  if (sym.startsWith('^')) return sym.slice(1);
  return sym;
}

/* Format Twelve Data (EUR/USD) → symbole interne de l'application (EURUSD=X) */
function appSymbol(tdSym, type) {
  if (/^[A-Z]{3}\/[A-Z]{3}$/.test(tdSym) && /forex|currency|physical/i.test(type || '')) return tdSym.replace('/', '') + '=X';
  return tdSym.replace('/', '-');
}

const INTERVAL = { '1 min': '1min', '5 min': '5min', '15 min': '15min', '30 min': '30min', '1 h': '1h', '4 h': '4h', '1 j': '1day', '1 sem': '1week' };
/* nombre de bougies demandées à Twelve Data (max 5000 par requête) */
const OUTPUT = { '1 min': 2500, '5 min': 4000, '15 min': 3000, '30 min': 2000, '1 h': 1500, '4 h': 1000, '1 j': 1500, '1 sem': 600 };

async function td(path, params) {
  if (!TD_KEY) throw new HttpErr(500, 'Clé Twelve Data absente (variable TWELVE_DATA_KEY sur le serveur)');
  const qs = new URLSearchParams(Object.assign({}, params, { apikey: TD_KEY })).toString();
  let r;
  try { r = await fetch(TD_BASE + path + '?' + qs, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) }); }
  catch (e) { throw new HttpErr(502, 'Twelve Data injoignable'); }
  let j = null; try { j = await r.json(); } catch (e) {}
  /* Twelve Data renvoie souvent HTTP 200 avec {status:'error', code, message} */
  if (j && j.status === 'error') {
    if (j.code === 429) throw new HttpErr(429, 'Limite Twelve Data atteinte, réessayez dans une minute');
    if (j.code === 401 || j.code === 403) throw new HttpErr(500, 'Clé Twelve Data refusée : ' + (j.message || ''));
    if (j.code === 404 || j.code === 400) throw new HttpErr(404, 'Symbole introuvable chez Twelve Data');
    throw new HttpErr(502, 'Twelve Data : ' + (j.message || 'erreur'));
  }
  if (r.status === 429) throw new HttpErr(429, 'Limite Twelve Data atteinte, réessayez dans une minute');
  if (!r.ok || !j) throw new HttpErr(502, 'Twelve Data a répondu ' + r.status);
  return j;
}

function decimals(sym, price, hint) {
  if (sym.endsWith('=X') && price < 20) return 5;
  if (Number.isFinite(hint)) return hint;
  return price >= 100 ? 2 : price >= 10 ? 3 : 4;
}

/* date Twelve Data (timezone=UTC, « 2026-11-30 14:00:00 ») → secondes epoch */
const toSec = s => Math.floor(Date.parse(s.replace(' ', 'T') + 'Z') / 1000);

function getChart(sym, tf, live) {
  const cfg = INTERVAL[tf];
  /* TTL longs : plusieurs navigateurs partagent le même cache serveur → peu de crédits consommés */
  const ttl = live ? 60000 : 120000;
  return cached('c:' + sym + '|' + tf + '|' + (live ? 1 : 0), ttl, async () => {
    const j = await td('/time_series', {
      symbol: tdSymbol(sym), interval: cfg, timezone: 'UTC', order: 'ASC',
      outputsize: live ? 5 : OUTPUT[tf]
    });
    const bars = (j.values || []).map(v => [toSec(v.datetime), +v.open, +v.high, +v.low, +v.close, +v.volume || 0])
      .filter(b => [b[1], b[2], b[3], b[4]].every(Number.isFinite))
      .sort((x, y) => x[0] - y[0])
      .filter((b, i, arr) => i === 0 || b[0] !== arr[i - 1][0]);     // ordre croissant, sans doublon
    const m = j.meta || {};
    const last = bars.length ? bars[bars.length - 1][4] : null;
    return {
      symbol: sym, tf, live: !!live,
      meta: { name: '', cur: m.currency || '', exch: m.exchange || '', dec: decimals(sym, last || 1), price: last },
      bars
    };
  });
}

function getQuote(sym) {
  return cached('q:' + sym, 60000, async () => {
    const j = await td('/quote', { symbol: tdSymbol(sym) });
    const price = parseFloat(j.close);
    if (!Number.isFinite(price)) throw new HttpErr(404, 'Pas de cotation');
    const prev = parseFloat(j.previous_close);
    const chg = Number.isFinite(parseFloat(j.change)) ? parseFloat(j.change) : price - (prev || price);
    const pct = Number.isFinite(parseFloat(j.percent_change)) ? parseFloat(j.percent_change) : (prev ? chg / prev * 100 : 0);
    return {
      symbol: sym, name: j.name || '', cur: j.currency || '', price,
      prev: Number.isFinite(prev) ? prev : null, chg, pct, dec: decimals(sym, price)
    };
  });
}

function search(q) {
  return cached('s:' + q.toLowerCase(), 300000, async () => {
    const j = await td('/symbol_search', { symbol: q, outputsize: 12 });
    const res = [], seen = new Set();
    for (const x of (j.data || [])) {
      if (!x.symbol) continue;
      const sym = appSymbol(x.symbol, x.instrument_type);
      if (seen.has(sym)) continue;
      seen.add(sym);
      res.push({ symbol: sym, name: x.instrument_name || '', exch: x.exchange || '', type: x.instrument_type || '' });
    }
    return { results: res };
  });
}

module.exports = { HttpErr, getChart, getQuote, search, tdSymbol };
