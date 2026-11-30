'use strict';
/*
  server/config.js – RÉGLAGES du serveur (port, limites, intervalles Yahoo, version de déploiement).
  Si un réglage est faux (port, limite de requêtes, durée d'historique d'une unité de temps) : c'est ici.
  Utilisé par : cache.js (rien), ratelimit.js, yahoo.js, static.js, routes-api.js, ../server.js
*/
const path = require('path');
const ROOT = path.join(__dirname, '..');

module.exports = {
  PORT: +process.env.PORT || 3000,
  RATE: +process.env.RATE_LIMIT || 300,                              // requêtes / minute / IP
  INDEX: process.env.INDEX_FILE || path.join(ROOT, 'index.html'),
  PUBLIC: path.join(ROOT, 'public'),
  BUILD: process.env.RENDER_GIT_COMMIT || process.env.BUILD_VERSION || String(Date.now()), // change à chaque déploiement
  BASES: process.env.YAHOO_BASE ? [process.env.YAHOO_BASE.replace(/\/$/, '')]
    : ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'],
  UA: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  SYM: /^[A-Za-z0-9^=.\-_]{1,24}$/,                                  // symboles autorisés
  /* intervalle Yahoo (i), historique complet (r), historique pour la mise à jour temps réel (lr), agrégation en secondes (agg) */
  TFC: {
    '1 min': { i: '1m', r: '7d', lr: '1d' },
    '5 min': { i: '5m', r: '60d', lr: '1d' },
    '15 min': { i: '15m', r: '60d', lr: '5d' },
    '30 min': { i: '30m', r: '60d', lr: '5d' },
    '1 h': { i: '60m', r: '6mo', lr: '5d' },
    '4 h': { i: '60m', r: '1y', lr: '5d', agg: 14400 },
    '1 j': { i: '1d', r: '5y', lr: '5d' },
    '1 sem': { i: '1wk', r: '10y', lr: '1mo' }
  }
};
