'use strict';
/*
  layout/templates.js – STOCKAGE des templates de disposition (2, 3 ou 4 panneaux…). Aucune interface ici.
  Expose la constante globale LayoutTemplates. Clés localStorage : 'gtlayouts' (liste), 'gtlayout_default' (id).
  Template : { id, nom, n (1–4), ratios:[…] (somme = 1), liaison:'temps'|'actif'|'aucun',
               panneaux:[{sym, tf}] (n éléments), creeLe }
  Utilisé par : layout.js (appliquer / enregistrer) et l'écran « Disposition » de ui/topbar.js.
*/
const LayoutTemplates = (() => {
  const KEY = 'gtlayouts', KDEF = 'gtlayout_default';
  const TFS = ['1 min', '5 min', '15 min', '30 min', '1 h', '4 h', '1 j', '1 sem'];
  const LIAISONS = ['temps', 'actif', 'aucun'];
  const store = (typeof localStorage !== 'undefined') ? localStorage : null;
  let items = [];
  const uid = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

  function read() { try { const a = JSON.parse(store.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(isValid) : []; } catch (e) { return []; } }
  function persist() { try { store.setItem(KEY, JSON.stringify(items)); } catch (e) {} }

  /* valide la forme d'un template (sert aussi à l'import JSON) */
  function isValid(t) {
    if (!t || typeof t !== 'object') return false;
    if (!Number.isInteger(t.n) || t.n < 1 || t.n > 4) return false;
    if (!LIAISONS.includes(t.liaison)) return false;
    if (!Array.isArray(t.ratios) || t.ratios.length !== t.n || t.ratios.some(r => !(r > 0))) return false;
    if (!Array.isArray(t.panneaux) || t.panneaux.length !== t.n) return false;
    return t.panneaux.every(p => p && typeof p.sym === 'string' && /^[A-Za-z0-9^=.\-_]{1,24}$/.test(p.sym) && TFS.includes(p.tf));
  }
  const normRatios = r => { const s = r.reduce((a, b) => a + b, 0) || 1; return r.map(v => v / s); };

  items = read();

  return {
    isValid,
    list() { return items.slice(); },
    get(id) { return items.find(t => t.id === id) || null; },
    /* enregistre une disposition ; retourne le template créé (lève une Error si invalide) */
    save(nom, d) {
      nom = String(nom || '').trim().slice(0, 40);
      if (!nom) throw new Error('Nom obligatoire');
      const t = { id: uid(), nom, n: d.n, ratios: normRatios(d.ratios || Array(d.n).fill(1)), liaison: d.liaison, panneaux: d.panneaux, creeLe: Date.now() };
      if (!isValid(t)) throw new Error('Disposition invalide');
      items.push(t); persist(); return t;
    },
    rename(id, nom) { const t = this.get(id); nom = String(nom || '').trim().slice(0, 40); if (!t || !nom) return null; t.nom = nom; persist(); return t; },
    remove(id) { items = items.filter(t => t.id !== id); persist(); if (this.getDefaultId() === id) this.setDefault(null); },
    setDefault(id) { try { id ? store.setItem(KDEF, id) : store.removeItem(KDEF); } catch (e) {} },
    getDefaultId() { try { return store.getItem(KDEF) || null; } catch (e) { return null; } },
    getDefault() { return this.get(this.getDefaultId()); },
    /* sauvegarde / transfert vers un autre appareil */
    exportJSON() { return JSON.stringify({ version: 1, templates: items }, null, 2); },
    /* importe en ajoutant (jamais d'écrasement) ; retourne {ajoutes, ignores} */
    importJSON(txt) {
      let j; try { j = JSON.parse(txt); } catch (e) { throw new Error('Fichier JSON illisible'); }
      const src = Array.isArray(j) ? j : (j && j.templates);
      if (!Array.isArray(src)) throw new Error('Format inconnu');
      let ajoutes = 0, ignores = 0;
      src.forEach(t => { if (isValid(t) && t.nom) { items.push(Object.assign({}, t, { id: uid(), creeLe: Date.now() })); ajoutes++; } else ignores++; });
      if (ajoutes) persist(); return { ajoutes, ignores };
    },
    _reload() { items = read(); }
  };
})();
