'use strict';
/*
  alerts/alerts-store.js – STOCKAGE des alertes (aucun dessin, aucun réseau, aucune interface).
  Expose la constante globale AlertsStore. Clé localStorage : 'gtalerts'.
  Alerte : { id, sym, tf, type:'prix'|'dessin', prix, uid, sens:'haut'|'bas'|'les2', mode:'une'|'repete',
             nom, expire (ms|null), etat:'active'|'declenchee'|'vue'|'orpheline', creeLe, declencheeLe, prixDeclenchement }
  Utilisé par : alerts-engine.js (déclenchement) et alerts-ui.js (cloche, liste, menu).
*/
const AlertsStore = (() => {
  const KEY = 'gtalerts';
  const store = (typeof localStorage !== 'undefined') ? localStorage : null;
  let items = [];
  const subs = new Set();

  function read() { try { const a = JSON.parse(store.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function persist() { try { store.setItem(KEY, JSON.stringify(items)); } catch (e) {} subs.forEach(f => { try { f(); } catch (e) {} }); }
  const uid = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  items = read();

  return {
    /* abonnement aux changements (retourne la fonction de désabonnement) */
    onChange(f) { subs.add(f); return () => subs.delete(f); },
    all() { return items.slice(); },
    get(id) { return items.find(a => a.id === id) || null; },
    /* alertes à surveiller pour un actif (ou tous si sym omis) */
    active(sym) { return items.filter(a => a.etat === 'active' && (!sym || a.sym === sym)); },
    /* actifs ayant au moins une alerte active (pour l'interrogation des actifs non affichés) */
    activeSymbols() { return [...new Set(items.filter(a => a.etat === 'active').map(a => a.sym))]; },
    add(a) {
      if (!a || !a.sym || !(a.type === 'prix' || a.type === 'dessin')) throw new Error('Alerte invalide');
      if (a.type === 'prix' && !isFinite(a.prix)) throw new Error('Prix invalide');
      if (a.type === 'dessin' && !a.uid) throw new Error('Dessin manquant');
      const n = Object.assign({ id: uid(), tf: '1 h', sens: 'les2', mode: 'une', nom: '', expire: null,
        etat: 'active', creeLe: Date.now(), declencheeLe: null, prixDeclenchement: null }, a);
      items.push(n); persist(); return n;
    },
    update(id, patch) { const a = this.get(id); if (!a) return null; Object.assign(a, patch); persist(); return a; },
    remove(id) { const n = items.length; items = items.filter(a => a.id !== id); if (items.length !== n) persist(); },
    removeAllFor(sym) { items = items.filter(a => a.sym !== sym); persist(); },
    /* appelé par le moteur : marque déclenchée ; en mode « repete » l'alerte reste active */
    trigger(id, prix, t) {
      const a = this.get(id); if (!a) return null;
      a.declencheeLe = t || Date.now(); a.prixDeclenchement = prix;
      a.etat = a.mode === 'repete' ? 'active' : 'declenchee';
      a.nonVue = true; persist(); return a;
    },
    /* alertes déclenchées et pas encore consultées → nombre affiché dans la pastille rouge */
    unseenCount() { return items.filter(a => a.nonVue).length; },
    /* liste groupée par actif pour l'écran de la cloche : [{sym, alertes:[…]}] (plus récent d'abord) */
    triggeredBySymbol() {
      const m = new Map();
      items.filter(a => a.declencheeLe).sort((x, y) => y.declencheeLe - x.declencheeLe)
        .forEach(a => { if (!m.has(a.sym)) m.set(a.sym, []); m.get(a.sym).push(a); });
      return [...m].map(([sym, alertes]) => ({ sym, alertes, nonVues: alertes.filter(a => a.nonVue).length }));
    },
    markSeen(sym) { items.forEach(a => { if (a.sym === sym && a.nonVue) { a.nonVue = false; if (a.etat === 'declenchee') a.etat = 'vue'; } }); persist(); },
    markAllSeen() { items.forEach(a => { if (a.nonVue) { a.nonVue = false; if (a.etat === 'declenchee') a.etat = 'vue'; } }); persist(); },
    reactivate(id) { return this.update(id, { etat: 'active', nonVue: false, declencheeLe: null, prixDeclenchement: null }); },
    /* dessin supprimé → alertes liées « orphelines » (retourne celles qui viennent de l'être) */
    orphanDrawing(drawingUid) {
      const l = items.filter(a => a.type === 'dessin' && a.uid === drawingUid && a.etat === 'active');
      l.forEach(a => { a.etat = 'orpheline'; }); if (l.length) persist(); return l;
    },
    /* retire les alertes expirées (à appeler de temps en temps) ; retourne leur nombre */
    purgeExpired(now) {
      now = now || Date.now(); const n = items.length;
      items = items.filter(a => !(a.expire && a.expire < now && a.etat === 'active')); if (items.length !== n) persist(); return n - items.length;
    },
    /* test seulement : recharger depuis le stockage */
    _reload() { items = read(); }
  };
})();
