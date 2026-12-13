// Un « changement » = ce que la coordinatrice demande pour une ou plusieurs AESH, sans refonte :
// on part de l'EDT actuel, on retire, on ajoute (ou on donne l'EDT complet avec mode « remplacer »).
import { jourNum, t2m } from './temps.js';
import { trouverEleve, trouverAesh } from './outils.js';
import { nomEleve } from './charger.js';

const heure = h => { const t = String(h || '').trim().replace(/h$/i, ':00').replace('h', ':'); const [a, b = '00'] = t.split(':'); return String(+a).padStart(2, '0') + ':' + String(b).padStart(2, '0'); };

function lireCreneau(M, p, aeshId, erreurs, quoi) {
  const r = trouverEleve(M, p.eleve);
  if (!r.un) { erreurs.push(`${quoi} : élève « ${p.eleve} » ${r.liste.length ? 'ambigu (' + r.liste.map(e => nomEleve(e) + ' ' + e.classe).join(', ') + ')' : 'introuvable'}`); return null; }
  const j = jourNum(p.jour); if (!j || j > 5) { erreurs.push(`${quoi} : jour « ${p.jour} » illisible`); return null; }
  const debut = heure(p.debut), fin = p.fin ? heure(p.fin) : null;
  if (!fin || t2m(fin) <= t2m(debut)) { erreurs.push(`${quoi} : horaires « ${p.debut} - ${p.fin} » illisibles`); return null; }
  return { id: 'nv-' + Math.random().toString(36).slice(2, 9), eleveId: r.un.id, aeshId, jour: j, debut, fin, groupe: p.groupe === 'Q1' || p.groupe === 'Q2' ? p.groupe : '', matiere: p.matiere || '', salle: p.salle || '', _nouveau: true };
}

// changements : [{ aesh, mode: 'modifier' | 'remplacer', ajouter: [...], retirer: [...], proposition: [...] }]
export function appliquer(M, changements) {
  const erreurs = [], faits = [];
  let creneaux = M.creneaux.slice();
  (changements || []).forEach((ch, k) => {
    const ra = trouverAesh(M, ch.aesh);
    if (!ra.un) { erreurs.push(`changement ${k + 1} : AESH « ${ch.aesh} » ${ra.liste.length ? 'ambiguë (' + ra.liste.map(a => a.nom).join(', ') + ')' : 'introuvable'}`); return; }
    const a = ra.un;
    const avant = creneaux.filter(c => c.aeshId === a.id);
    const mode = ch.mode || (ch.proposition && !ch.ajouter && !ch.retirer ? 'remplacer' : 'modifier');
    let apres;
    if (mode === 'remplacer') apres = (ch.proposition || ch.ajouter || []).map((p, i) => lireCreneau(M, p, a.id, erreurs, `${a.nom}, ligne ${i + 1}`)).filter(Boolean);
    else {
      apres = avant.slice();
      (ch.retirer || []).forEach((p, i) => {
        const re = trouverEleve(M, p.eleve); const j = jourNum(p.jour); const d = heure(p.debut);
        const cibles = apres.filter(c => (!re.un || c.eleveId === re.un.id) && c.jour === j && c.debut === d && (!p.groupe || c.groupe === p.groupe));
        if (!cibles.length || !re.un) erreurs.push(`${a.nom}, retrait ${i + 1} : aucun créneau ${p.eleve} ${p.jour} ${p.debut}${p.groupe ? ' ' + p.groupe : ''} dans son EDT`);
        apres = apres.filter(c => !cibles.includes(c));
      });
      (ch.ajouter || ch.proposition || []).forEach((p, i) => { const c = lireCreneau(M, p, a.id, erreurs, `${a.nom}, ajout ${i + 1}`); if (c) apres.push(c); });
    }
    creneaux = creneaux.filter(c => c.aeshId !== a.id).concat(apres);
    faits.push({ aesh: a, avant, apres, mode });
  });
  const M2 = { ...M, creneaux, _origine: M };
  return { M2, erreurs, faits };
}

// Élèves dont les créneaux avec cette AESH ont changé
export function elevesTouches(f) {
  const cle = c => [c.eleveId, c.jour, c.debut, c.fin, c.groupe || ''].join('|');
  const A = new Set(f.avant.map(cle)), B = new Set(f.apres.map(cle));
  const t = new Set();
  f.avant.forEach(c => { if (!B.has(cle(c))) t.add(c.eleveId); });
  f.apres.forEach(c => { if (!A.has(cle(c))) t.add(c.eleveId); });
  return t;
}
