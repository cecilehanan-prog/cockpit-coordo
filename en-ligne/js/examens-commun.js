/* Examens (07/12/2026) : ce qui est commun à la page de la direction (examens.html) et à Cockpit (js/examens.js).
   Aucune donnée ici : seulement la liste des aménagements, les textes officiels sur le rôle des aides humaines,
   le chiffrement (code direction) et l'accès à l'appli en ligne (Firestore enligne/{e}/examens/{id}).
   Rangement en ligne, tout CHIFFRÉ avec le code direction (sans le code, on ne peut ni trouver ni lire) :
   - x… (écrit par la direction) : la liste des examens, puis un document par examen (épreuves, élèves, aménagements) ;
   - p… (écrit par Cockpit) : les élèves suivis à proposer, et les AESH validées par la coordinatrice pour chaque examen. */
(function () {
'use strict';
if (window.EXAMENS_COMMUN) return;

// Types d'examen. groupe = préférence des AESH (brevet / bac ; le CAP va avec le bac, choix de Hanan du 07/12) ; pro = voie professionnelle
const TYPES = [
  { id: 'dnb-blanc', nom: 'Brevet blanc', groupe: 'brevet' },
  { id: 'dnb', nom: 'Brevet', groupe: 'brevet' },
  { id: 'bac-blanc', nom: 'Bac blanc', groupe: 'bac' },
  { id: 'bac', nom: 'Bac', groupe: 'bac' },
  { id: 'bacpro-blanc', nom: 'Bac pro blanc', groupe: 'bac', pro: true },
  { id: 'bacpro', nom: 'Bac pro', groupe: 'bac', pro: true },
  { id: 'cap-blanc', nom: 'CAP blanc', groupe: 'bac', pro: true },
  { id: 'cap', nom: 'CAP', groupe: 'bac', pro: true },
  { id: 'autre', nom: 'Autre examen', groupe: '' }
];
const typeDe = id => TYPES.find(t => t.id === id) || TYPES[TYPES.length - 1];

// Aménagements, rangés en 3 familles (intitulés proches de ceux des décisions d'aménagement : circulaires 2020, 2022, 2025)
const AMEN = [
  { id: 'tiers', f: 'temps', l: 'Temps majoré (1/3)', c: 'Temps majoré' },
  { id: 'pauses', f: 'temps', l: 'Pauses', c: 'Pauses' },
  { id: 'lecteur', f: 'aide', l: 'Secrétaire lecteur', c: 'Secrétaire lecteur',
    fait: ['Lire le sujet et les consignes à voix haute, mot pour mot (et relire si l\'élève le demande).'],
    pas: ['Pas de commentaire, d\'explication ni de reformulation (sauf si « reformulation » est aussi accordée).'] },
  { id: 'scripteur', f: 'aide', l: 'Secrétaire scripteur', c: 'Secrétaire scripteur',
    fait: ['Écrire sous la dictée de l\'élève, exactement ce qu\'il dit.', 'Relire à l\'élève ce qui est écrit s\'il le demande.'],
    pas: ['Ne corriger ni l\'orthographe, ni la grammaire, ni le choix des mots.', 'Ne rien ajouter, ne rien enlever.'] },
  { id: 'lecture-ref', f: 'aide', l: 'Lecture à voix haute avec reformulation', c: 'Lecture + reformulation',
    fait: ['Lire le sujet à voix haute, puis le redire avec des mots plus simples si l\'élève ne comprend pas.'],
    pas: ['Ne pas donner la réponse ni la méthode : on reformule la question, pas la solution.'] },
  { id: 'reformuler', f: 'aide', l: 'Reformuler les consignes', c: 'Reformulation des consignes',
    fait: ['Redire une consigne avec d\'autres mots, sans en changer le sens.'],
    pas: ['Ne pas expliquer un mot de vocabulaire de la matière, appris en classe, qui fait partie de ce qui est évalué.'] },
  { id: 'decouper', f: 'aide', l: 'Découper les consignes', c: 'Consignes découpées',
    fait: ['Découper une consigne longue ou complexe en petites étapes, dans l\'ordre.'],
    pas: ['Ne pas dire comment répondre à chaque étape.'] },
  { id: 'sens-second', f: 'aide', l: 'Expliquer le sens second', c: 'Sens second expliqué',
    fait: ['Expliquer une expression imagée ou au sens second (ex. « tomber des nues »).'],
    pas: ['Ne pas expliquer le texte ni donner son interprétation.'] },
  { id: 'recentrer', f: 'aide', l: 'Recentrer l\'attention', c: 'Recentrer l\'attention',
    fait: ['Ramener doucement l\'élève à sa copie quand il décroche, l\'aider à gérer son temps (ex. annoncer le temps restant).'],
    pas: ['Ne pas guider sa réflexion.'] },
  { id: 'installation', f: 'aide', l: 'Aide à l\'installation', c: 'Aide à l\'installation',
    fait: ['Installer le matériel, ouvrir le sujet, tourner les pages, ranger : seulement les gestes que l\'élève ne peut pas faire.'],
    pas: ['Ne pas toucher à ce que l\'élève écrit.'] },
  { id: 'salle', f: 'materiel', l: 'Salle à part', c: 'Salle à part' },
  { id: 'ordi', f: 'materiel', l: 'Ordinateur', c: 'Ordinateur' },
  { id: 'correcteur', f: 'materiel', l: 'Correcteur orthographique', c: 'Correcteur orthographique' },
  { id: 'calculatrice', f: 'materiel', l: 'Calculatrice simple', c: 'Calculatrice' },
  { id: 'agrandi', f: 'materiel', l: 'Sujet agrandi', c: 'Sujet agrandi' },
  { id: 'numerique', f: 'materiel', l: 'Sujet numérique', c: 'Sujet numérique' }
];
const FAMILLES = [['temps', 'Temps'], ['aide', 'Aide humaine (AESH)'], ['materiel', 'Salle et matériel']];
const amen = id => AMEN.find(a => a.id === id);
// un élève a besoin d'une AESH dès qu'une aide humaine est cochée
const aideHumaine = el => (el.am || []).some(id => (amen(id) || {}).f === 'aide');
// ce qui est interdit à toute aide humaine (note de la mission de pilotage des examens, circulaire du 08/12/2020)
const INTERDIT = ['Dire à l\'élève si sa réponse est juste ou fausse.', 'Corriger ce qui semble faux ou mal dit, ou les fautes.', 'Guider l\'élève dans sa réflexion, donner une méthode ou une piste.', 'Expliquer un mot de vocabulaire de la matière appris en classe.', 'Prendre une initiative qui n\'est pas écrite dans la décision d\'aménagement.'];
const SOURCES = 'Circulaires du 8 décembre 2020 (BO n° 47), du 14 mars 2022 et du 17 juillet 2025 (BO n° 31) sur les aménagements d\'épreuves des candidats en situation de handicap.';

// matières proposées dans la saisie des épreuves (on peut taper autre chose)
const MATIERES = {
  brevet: ['Français', 'Mathématiques', 'Histoire-géographie EMC', 'Sciences', 'Oral'],
  bac: ['Français (écrit)', 'Français (oral)', 'Philosophie', 'Mathématiques (épreuve anticipée)', 'Spécialité 1', 'Spécialité 2', 'Grand oral'],
  pro: ['Français', 'Histoire-géographie EMC', 'Mathématiques', 'Sciences physiques', 'Prévention santé environnement', 'Économie-gestion / droit', 'Langue vivante', 'Arts appliqués', 'Épreuve professionnelle', 'EPS']
};
const matieresDe = typeId => { const t = typeDe(typeId); return t.pro ? MATIERES.pro : t.groupe === 'bac' ? MATIERES.bac : t.groupe === 'brevet' ? MATIERES.brevet : [...new Set([...MATIERES.brevet, ...MATIERES.bac, ...MATIERES.pro])]; };

// ---------- outils ----------
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const cleNom = (nom, prenom) => norm(nom) + '|' + norm(prenom);
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateLongue = iso => { if (!iso) return 'date à préciser'; const d = new Date(iso + 'T12:00:00'); return JOURS[d.getDay()] + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()] + ' ' + d.getFullYear(); };
const dateCourte = iso => { if (!iso) return '?'; const d = new Date(iso + 'T12:00:00'); return JOURS[d.getDay()].slice(0, 3) + '. ' + d.getDate() + ' ' + MOIS[d.getMonth()].slice(0, 4).replace(/\.$/, '') + (MOIS[d.getMonth()].length > 4 ? '.' : ''); };
const hh = t => t ? String(t).replace(':', 'h') : '';
const minutes = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const versHeure = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
// fin avec le temps majoré d'un tiers (arrondie à 5 min au-dessus)
const finTiers = (debut, fin) => { const a = minutes(debut), b = minutes(fin); if (a == null || b == null || b <= a) return ''; return versHeure(b + Math.ceil((b - a) / 3 / 5) * 5); };
const datesDe = ex => [...new Set((ex.epreuves || []).map(p => p.date).filter(Boolean))].sort();

// « 24/06 Français 9h-12h salle B12 » → épreuve (une ligne collée = une épreuve)
function lireEpreuve(ligne, annee) {
  let t = ' ' + String(ligne || '').replace(/\s+/g, ' ') + ' ', date = '', debut = '', fin = '', salle = '';
  const prochain = (j, m, a) => { let y = a ? (+a < 100 ? 2000 + +a : +a) : annee || new Date().getFullYear(); if (!a && !annee) { const auj = new Date(); auj.setHours(0, 0, 0, 0); if (new Date(y, m - 1, j) < auj) y++; } return y + '-' + String(m).padStart(2, '0') + '-' + String(j).padStart(2, '0'); };
  let m = /\s(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\s/.exec(t);
  if (m) { date = prochain(+m[1], +m[2], m[3]); t = t.replace(m[0], ' '); }
  else { const mm = new RegExp('\\s(\\d{1,2})(?:er)?\\s+(' + MOIS.map(x => norm(x)).join('|') + ')(?:\\s+(\\d{4}))?\\s', 'i').exec(' ' + norm(t) + ' ');
    if (mm) { date = prochain(+mm[1], MOIS.map(x => norm(x)).indexOf(mm[2].toLowerCase()) + 1, mm[3]); t = t.replace(new RegExp('\\s' + mm[1] + '(?:er)?\\s+\\S+(\\s+' + (mm[3] || 'xx') + ')?\\s', 'i'), ' '); } }
  m = /\s(\d{1,2})\s?[h:]\s?(\d{2})?\s*(?:-|–|à|a)\s*(\d{1,2})\s?[h:]\s?(\d{2})?\s/i.exec(t);
  if (m) { debut = String(m[1]).padStart(2, '0') + ':' + (m[2] || '00'); fin = String(m[3]).padStart(2, '0') + ':' + (m[4] || '00'); t = t.replace(m[0], ' '); }
  else { m = /\s(\d{1,2})\s?[h:]\s?(\d{2})?\s/i.exec(t); if (m) { debut = String(m[1]).padStart(2, '0') + ':' + (m[2] || '00'); t = t.replace(m[0], ' '); } }
  m = /\ssalles?\s*:?\s*(\S+)/i.exec(t); if (m) { salle = m[1]; t = t.replace(m[0], ' '); }
  t = t.replace(new RegExp('\\b(' + JOURS.join('|') + ')\\b', 'ig'), ' ').replace(/[;,|\t]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:–-]+|[\s:–-]+$/g, '');
  return { date, matiere: t, debut, fin, salle };
}
// « NOM Prénom 3e 3 » (ou colonnes d'un tableur) → élève
const MAJ = w => /[A-ZÀ-Ý]/.test(w) && w === w.toUpperCase() && !/\d/.test(w);
function lireEleve(ligne) {
  const l = String(ligne || '').trim(); if (!l) return null;
  const col = l.split(/\t|;/).map(x => x.trim()).filter(Boolean);
  if (col.length >= 3) return { nom: col[0], prenom: col[1], classe: col.slice(2).join(' ') };
  const w = col.join(' ').replace(/,/g, ' ').split(/\s+/).filter(Boolean);
  let i = 0; const nom = []; while (i < w.length && MAJ(w[i]) && w[i].length > 1) nom.push(w[i++]);
  if (!nom.length && w.length) nom.push(w[i++]);
  const prenom = []; while (i < w.length && !/\d/.test(w[i]) && !(MAJ(w[i]) && prenom.length)) prenom.push(w[i++]);
  if (!prenom.length && nom.length > 1) prenom.push(nom.pop()); // « DUPONT MARIE 3e 3 » : le dernier mot en capitales est le prénom
  return { nom: nom.join(' '), prenom: prenom.join(' '), classe: w.slice(i).join(' ') };
}

// ---------- chiffrement (code direction) ----------
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const codeNet = c => String(c || '').trim().toLowerCase().replace(/\s+/g, '');
const cles = {};
async function cle(code) {
  code = codeNet(code); if (cles[code]) return cles[code];
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
  return (cles[code] = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: new TextEncoder().encode('examens-cockpit-coordo'), iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']));
}
async function chiffrer(code, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), k = await cle(code);
  return b64(iv) + '.' + b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj)))));
}
async function dechiffrer(code, bloc) {
  const [iv, ct] = String(bloc).split('.').map(unb), k = await cle(code);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, k, ct)));
}
async function empreinte(texte) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte))); return Array.from(h.slice(0, 16), b => b.toString(16).padStart(2, '0')).join(''); }
const IDS = {
  index: code => empreinte('examens-index:' + codeNet(code)).then(h => 'x' + h),
  examen: (code, id) => empreinte('examens:' + codeNet(code) + ':' + id).then(h => 'x' + h),
  plan: (code, id) => empreinte('examens-plan:' + codeNet(code) + ':' + id).then(h => 'p' + h),
  suivis: code => empreinte('examens-suivis:' + codeNet(code)).then(h => 'p' + h)
};

// ---------- Firestore (API REST) ----------
function url(espace, id) { const c = window.COCKPIT_FIREBASE || {}; return 'https://firestore.googleapis.com/v1/projects/' + c.projectId + '/databases/(default)/documents/enligne/' + encodeURIComponent(espace) + '/examens/' + id + '?key=' + c.apiKey; }
const delai = (p, ms) => new Promise((ok, ko) => { const t = setTimeout(() => ko(new Error('pas de réponse (vérifie internet)')), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); ko(e); }); });
// lit un bloc chiffré ; null s'il n'existe pas
async function lire(espace, id, code) {
  const r = await delai(fetch(url(espace, id), { cache: 'no-store' }), 20000);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('lecture refusée (' + r.status + ')');
  const f = ((await r.json()).fields || {}), bloc = (f.bloc || {}).stringValue;
  return bloc ? dechiffrer(code, bloc) : null;
}
// écrit un bloc chiffré (jeton = compte de la coordinatrice, seulement pour les blocs p…)
async function ecrire(espace, id, code, obj, jeton) {
  const opt = { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { bloc: { stringValue: await chiffrer(code, obj) }, maj: { stringValue: new Date().toISOString() } } }) };
  if (jeton) opt.headers.Authorization = 'Bearer ' + jeton;
  const r = await delai(fetch(url(espace, id), opt), 30000);
  if (!r.ok) { let m = ''; try { m = (await r.json()).error.message; } catch (e) {} if (r.status === 429) throw new Error('limite gratuite de Firebase atteinte pour aujourd\'hui, réessaie demain'); if (r.status === 403) throw new Error('Firebase refuse l\'enregistrement : les règles Firebase des examens ne sont peut-être pas encore installées'); throw new Error('enregistrement refusé (' + r.status + (m ? ' : ' + m : '') + ')'); }
  return true;
}

window.EXAMENS_COMMUN = { TYPES, typeDe, AMEN, FAMILLES, amen, aideHumaine, INTERDIT, SOURCES, matieresDe, norm, cleNom, dateLongue, dateCourte, hh, finTiers, minutes, datesDe, lireEpreuve, lireEleve, codeNet, chiffrer, dechiffrer, IDS, lire, ecrire };
})();
