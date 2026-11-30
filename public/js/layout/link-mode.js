'use strict';
/*
  layout/link-modes.js – RÈGLES de liaison entre les panneaux (calcul pur : aucun écran, aucun réseau).
  Expose la constante globale LinkModes. Un panneau = { sym, tf }. Une disposition = tableau de panneaux.

  Modes (valeurs identiques à celles de templates.js) :
    'temps' : même unité de temps partout, actifs libres
    'actif' : même actif partout, unités de temps libres
    'aucun' : tout est indépendant

  Fonctions (aucune ne modifie ses arguments, elles retournent de nouveaux tableaux) :
    apply(panneaux, index, changement, mode)  → nouveaux panneaux après un changement {sym?, tf?} dans le panneau « index »
    align(panneaux, mode, depuis)             → aligne tous les panneaux sur celui d'indice « depuis » (« aligner maintenant »)
    changed(avant, apres)                     → indices des panneaux à recharger
    dedupe(panneaux)                          → [{sym, tf, indices:[…]}] : une seule requête réseau par couple (actif, unité)
    sameAsset(panneaux, index)                → indices des AUTRES panneaux affichant le même actif (synchro des dessins)
*/
const LinkModes = (() => {
  const MODES = ['temps', 'actif', 'aucun'];
  const copy = p => p.map(x => ({ sym: x.sym, tf: x.tf }));
  const ok = m => MODES.includes(m) ? m : 'aucun';

  function apply(panneaux, index, ch, mode) {
    const out = copy(panneaux); mode = ok(mode);
    if (!out[index] || !ch) return out;
    if (ch.sym != null) { if (mode === 'actif') out.forEach(p => { p.sym = ch.sym; }); else out[index].sym = ch.sym; }
    if (ch.tf != null) { if (mode === 'temps') out.forEach(p => { p.tf = ch.tf; }); else out[index].tf = ch.tf; }
    return out;
  }

  function align(panneaux, mode, depuis) {
    const out = copy(panneaux), src = out[depuis]; mode = ok(mode);
    if (!src) return out;
    if (mode === 'temps') out.forEach(p => { p.tf = src.tf; });
    if (mode === 'actif') out.forEach(p => { p.sym = src.sym; });
    return out;
  }

  function changed(avant, apres) {
    const r = [];
    for (let i = 0; i < apres.length; i++) if (!avant[i] || avant[i].sym !== apres[i].sym || avant[i].tf !== apres[i].tf) r.push(i);
    return r;
  }

  function dedupe(panneaux) {
    const m = new Map();
    panneaux.forEach((p, i) => { const k = p.sym + '|' + p.tf; if (!m.has(k)) m.set(k, { sym: p.sym, tf: p.tf, indices: [] }); m.get(k).indices.push(i); });
    return [...m.values()];
  }

  function sameAsset(panneaux, index) {
    const s = panneaux[index] && panneaux[index].sym;
    return panneaux.map((p, i) => i).filter(i => i !== index && panneaux[i].sym === s);
  }

  return { MODES, apply, align, changed, dedupe, sameAsset };
})();
