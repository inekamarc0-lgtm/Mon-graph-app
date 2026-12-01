'use strict';
/*
  server/routes-api.js – ROUTES /api/* : /api/health, /api/chart, /api/quotes, /api/search + envoi des réponses JSON.
  Expose : send(res, code, obj), handleApi(req, res, url).
  Si une route renvoie une mauvaise erreur / un mauvais code HTTP : ici. Ajouter une route = ajouter un bloc dans handleApi.
  Dépend de : config.js, ratelimit.js, twelvedata.js
*/
const { SYM, TFC } = require('./config');
const { limited } = require('./ratelimit');
const { getChart, getQuote, search } = require('./twelvedata');

function send(res, code, obj) {
  const b = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(b);
}

async function handleApi(req, res, u) {
  const p = u.pathname;
  const ip = ((req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket.remoteAddress || '').trim();
  if (limited(ip)) return send(res, 429, { error: 'Trop de requêtes, patientez une minute' });

  if (p === '/api/health') return send(res, 200, { ok: true });
  if (p === '/api/chart') {
    const s = u.searchParams.get('symbol') || '', tf = u.searchParams.get('tf') || '1 h';
    if (!SYM.test(s)) return send(res, 400, { error: 'Symbole invalide' });
    if (!TFC[tf]) return send(res, 400, { error: 'Intervalle invalide' });
    return send(res, 200, await getChart(s, tf, u.searchParams.get('live') === '1'));
  }
  if (p === '/api/quotes') {
    const list = (u.searchParams.get('symbols') || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 40);
    if (!list.length || list.some(x => !SYM.test(x))) return send(res, 400, { error: 'Symboles invalides' });
    const quotes = [], errors = [];
    for (let i = 0; i < list.length; i += 6) {
      const r = await Promise.allSettled(list.slice(i, i + 6).map(getQuote));
      r.forEach((x, k) => x.status === 'fulfilled' ? quotes.push(x.value) : errors.push({ symbol: list[i + k], error: x.reason.message }));
    }
    return send(res, 200, { quotes, errors });
  }
  if (p === '/api/search') {
    const q = (u.searchParams.get('q') || '').trim().slice(0, 40);
    if (!q) return send(res, 200, { results: [] });
    return send(res, 200, await search(q));
  }
  send(res, 404, { error: 'Not found' });
}

module.exports = { send, handleApi };
