'use strict';
/*
  server/static.js – FICHIERS du site : page d'accueil (index.html) et dossier public/ (PWA, JS, CSS, icônes).
  Gère les types MIME, interdit de sortir de public/, et fabrique le service worker à la volée :
    __BUILD__    → version du déploiement (le cache se renouvelle à chaque déploiement)
    __PRECACHE__ → liste AUTOMATIQUE de tous les fichiers de public/ (ajouter un fichier sur GitHub suffit)
  Si un fichier statique n'est pas trouvé ou a un mauvais type : ici. Dépend de : config.js
*/
const fs = require('fs'), path = require('path');
const { PUBLIC, INDEX, BUILD } = require('./config');

const MIME = { '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const PRECACHE_EXT = new Set(['.js', '.css', '.json', '.png', '.svg', '.ico', '.webmanifest']);

/* liste des URLs à précacher : « / » + tous les fichiers utiles de public/ (hors service-worker.js) */
function listPrecache() {
  const out = ['/'];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) walk(f);
      else if (PRECACHE_EXT.has(path.extname(f).toLowerCase()) && e.name !== 'service-worker.js')
        out.push('/' + path.relative(PUBLIC, f).split(path.sep).join('/'));
    }
  })(PUBLIC);
  return out.sort();
}
const PRECACHE = (() => { try { return listPrecache(); } catch (e) { return ['/']; } })();

function serveIndex(res) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
  fs.createReadStream(INDEX).on('error', () => { res.writeHead(500); res.end('index.html introuvable'); }).pipe(res);
}

function serveStatic(p, res) {
  let rel; try { rel = decodeURIComponent(p); } catch (e) { res.writeHead(400); return res.end('Bad request'); }
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(file).toLowerCase(), h = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
    if (rel === '/service-worker.js') {                       // jamais mis en cache par le navigateur
      h['Cache-Control'] = 'no-cache'; h['Service-Worker-Allowed'] = '/';
      buf = Buffer.from(buf.toString('utf8').replace(/__BUILD__/g, BUILD).replace(/__PRECACHE__/g, JSON.stringify(PRECACHE)));
    } else h['Cache-Control'] = ext === '.png' ? 'public, max-age=86400' : 'no-cache';
    res.writeHead(200, h); res.end(buf);
  });
}

module.exports = { serveIndex, serveStatic };
