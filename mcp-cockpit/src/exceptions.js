// Exceptions nominatives (règlement, partie « exceptions ») : un petit fichier local exceptions.json dans le dossier de la base.
// Chaque ligne : { cible: "eleve" | "aesh", nom, type, valeur, debut, fin, note, donneeLe }
import fs from 'node:fs';
import path from 'node:path';
import { sansAccent } from './charger.js';
import { jourNum, t2m } from './temps.js';

export const TYPES = {
  eleve: {
    jour_absent: 'ne vient pas ce jour-là (valeur : « vendredi » ou « vendredi après-midi »)',
    matin_seulement: 'ne vient que le matin',
    apres_midi_seulement: 'ne vient que l\'après-midi',
    matieres_seulement: 'AESH seulement dans ces matières (valeur : « maths, français »)',
    matieres_exclues: 'jamais d\'AESH dans ces matières (valeur : « EPS »)',
    heures_reelles: 'heures à couvrir réelles, à la place de la notification (valeur : nombre)',
    pas_d_heures: 'aucune heure tant que la notification n\'est pas valable',
    heures_avec: 'heures exactes avec une AESH (valeur : « Prénom NOM = 10 »)',
    note: 'information seulement',
  },
  aesh: {
    fin_max: 'heure de fin maximale par jour (valeur : « lundi = 16:55 ; mardi = 15:55 »)',
    demi_journee_libre: 'demi-journée non travaillée (valeur : « mardi après-midi »)',
    jour_libre: 'jour non travaillé (valeur : « mercredi »)',
    pause_min: 'pause déjeuner plus courte acceptée (valeur : « lundi = 30 », en minutes)',
    eleves_exclus: 'élèves à ne pas lui donner (valeur : « NOM1, NOM2 »)',
    note: 'information seulement',
  },
};

export const fichierExceptions = dossierBase => path.join(dossierBase, 'exceptions.json');

export function lireExceptions(dossierBase) {
  const f = fichierExceptions(dossierBase);
  if (!fs.existsSync(f)) return [];
  const brut = JSON.parse(fs.readFileSync(f, 'utf8'));
  const L = Array.isArray(brut) ? brut : (brut.exceptions || []);
  return L.filter(x => x && x.cible && x.nom && x.type).map((x, i) => ({ id: x.id || 'x' + (i + 1), ...x }));
}
export function ecrireExceptions(dossierBase, L) {
  fs.mkdirSync(dossierBase, { recursive: true });
  const f = fichierExceptions(dossierBase);
  if (fs.existsSync(f)) fs.copyFileSync(f, f.replace(/\.json$/, '.avant.json')); // copie de la version précédente
  fs.writeFileSync(f, JSON.stringify({ note: 'Exceptions nominatives du règlement AESH. Fichier local : ne jamais le mettre sur GitHub.', exceptions: L }, null, 2));
}

export const enVigueur = (x, iso) => (!x.debut || x.debut <= iso) && (!x.fin || x.fin >= iso);

// Rattache chaque exception à un élève ou une AESH du cockpit (par le nom)
export function rattacher(M, L) {
  return L.map(x => {
    const n = sansAccent(x.nom).split(' ').filter(Boolean);
    const ok = cand => n.every(m => cand.split(' ').includes(m));
    let id = null, libelle = x.nom;
    if (x.cible === 'eleve') { const c = M.eleves.filter(e => e.actif && ok(sansAccent(`${e.nom} ${e.prenom}`))); if (c.length === 1) { id = c[0].id; libelle = `${c[0].nom} ${c[0].prenom} (${c[0].classe})`; } }
    else { const c = M.aesh.filter(a => ok(sansAccent(a.nom))); if (c.length === 1) { id = c[0].id; libelle = c[0].nom; } }
    return { ...x, refId: id, libelle };
  });
}

/* ---------- lecture des valeurs ---------- */
export const parJour = valeur => { // « lundi = 16:55 ; mardi = 15:55 » → { 1: '16:55', 2: '15:55' }
  const o = {}; String(valeur || '').split(/[;,\n]/).forEach(p => { const [j, v] = p.split('='); const n = jourNum((j || '').trim()); if (n && v) o[n] = v.trim().replace('h', ':').padStart(5, '0'); }); return o;
};
export const demiJournee = valeur => { // « mardi après-midi » → { jour: 2, moment: 'am' | 'pm' | 'jour' }
  const t = sansAccent(valeur); const j = jourNum(t.split(' ')[0]); if (!j) return null;
  return { jour: j, moment: /apres|aprem|pm/.test(t) ? 'pm' : /matin|am\b/.test(t) ? 'am' : 'jour' };
};
export const estMatin = c => t2m(c.debut) < t2m('12:00');
export const estApresMidi = c => t2m(c.fin) > t2m('13:05');
export const dansDemiJournee = (c, d) => +c.jour === d.jour && (d.moment === 'jour' || (d.moment === 'am' ? estMatin(c) : estApresMidi(c)));

const CATEGORIES = [
  ['francais', /fran|lettres|\bfr\b/], ['maths', /math/], ['hg', /hist|geo|\bhg\b|emc/], ['anglais', /angl/], ['espagnol', /espa/],
  ['allemand', /allem/], ['italien', /ital/], ['pc', /phys|chim|\bpc\b/], ['svt', /svt|vie.*terre/], ['techno', /techno/],
  ['arts', /arts? pla|\bap\b(?! fr)/], ['musique', /musi/], ['eps', /eps|sport|ed physique|education physique/],
];
export const categorie = m => { const t = sansAccent(m); for (const [k, re] of CATEGORIES) if (re.test(t)) return k; return t; };
export const listeMatieres = valeur => String(valeur || '').split(/[,;]| et /).map(s => s.trim()).filter(Boolean).map(categorie);
