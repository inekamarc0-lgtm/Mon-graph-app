'use strict';
/*
  Terminal graphique – POINT D'ENTRÉE du serveur (aucune dépendance, Node >= 18).
  Ce fichier ne fait qu'aiguiller les requêtes ; la logique est dans server/ :
    config.js (réglages) · cache.js · ratelimit.js · yahoo.js (données) · routes-api.js (/api/*) · static.js (fichiers du site)

  Lancer :   node server.js          puis ouvrir http://localhost:3000
  Héberger : Render / Railway / Fly.io / VPS → commande de démarrage « npm start » (ou « node server.js »).
  Variables optionnelles : PORT (3000), YAHOO_BASE (pour tests), RATE_LIMIT (requêtes/min/IP, 300).
*/
const http = require('http');
const { PORT } = require('./server/config');
const { send, handleApi } = require('./server/routes-api');
const { serveIndex, serveStatic } = require('./server/static');

http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x'), p = u.pathname;
    if (p === '/' || p === '/index.html') return serveIndex(res);
    if (!p.startsWith('/api/')) return serveStatic(p, res);
    await handleApi(req, res, u);
  } catch (e) {
    send(res, e.code >= 400 && e.code < 600 ? e.code : 500, { error: e.message || 'Erreur serveur' });
  }
}).listen(PORT, () => console.log('Terminal graphique : http://localhost:' + PORT));
