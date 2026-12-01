'use strict';
/*
  server/cache.js – CACHE MÉMOIRE avec partage des requêtes simultanées (deux demandes identiques = un seul appel au fournisseur).
  Expose : cached(clé, durée_ms, fonction_asynchrone). Si les données sont trop vieilles ou jamais rafraîchies : ici.
  Utilisé par : twelvedata.js
*/
const cache = new Map();

function cached(key, ttl, fn) {
  const now = Date.now(), c = cache.get(key);
  if (c && c.exp > now) return c.p;
  const p = fn();
  cache.set(key, { exp: now + ttl, p });
  p.catch(() => cache.delete(key));
  if (cache.size > 3000) for (const [k, v] of cache) if (v.exp < now) cache.delete(k);
  return p;
}

module.exports = { cached };
