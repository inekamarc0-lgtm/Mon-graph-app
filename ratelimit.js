'use strict';
/*
  server/ratelimit.js – LIMITEUR de requêtes par adresse IP (fenêtre d'une minute).
  Expose : limited(ip) → true si l'IP dépasse la limite. Limite réglable dans config.js (RATE).
  Utilisé par : routes-api.js
*/
const { RATE } = require('./config');
const hits = new Map();

function limited(ip) {
  const now = Date.now();
  let h = hits.get(ip);
  if (!h || now - h.t > 60000) { h = { t: now, n: 0 }; hits.set(ip, h); }
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v.t > 60000) hits.delete(k);
  return ++h.n > RATE;
}

module.exports = { limited };
