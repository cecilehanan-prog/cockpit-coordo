// Les commandes du MCP « cockpit », toutes en LECTURE SEULE : elles lisent la base, ne modifient jamais le cockpit.
import {
  JOURS, jourNom, jourNum, t2m, m2t, hFr, heuresFr, semainesDe, chevauche, dureeUnique,
  aujourdhui, jourDeDate, enVacances, ferie, quinzaineDe, semestreDe, dateFr, dateCourte,
} from './temps.js';
import { sansAccent, nomEleve, CHAMPS_EXCLUS } from './charger.js';
import { appliquer } from './changements.js';
import { enVigueur, parJour, demiJournee, dansDemiJournee, estMatin, categorie, listeMatieres } from './exceptions.js';

const AMPLITUDE = { debut: '08:00', fin: '17:50' };
const RECRE_MAX = 15; // une interruption de 15 min ou moins = récréation, pas un trou
const PRESENCE_MAX = 36;
const MATIERES_PRIO = [
  [/fran|ap fr|lettres/i, 1], [/math/i, 1], [/hist|g[ée]o|hg|emc/i, 2], [/angl|espa|allem|ital|lv1|lv2|langue/i, 3],
  [/phys|chim|pc\b/i, 4], [/svt|vie.*terre|sciences/i, 5], [/techno/i, 6], [/arts? pla/i, 7], [/musi|[ée]duc.*mus/i, 8], [/eps|sport|ed\.?phys/i, 9],
];
const prioMatiere = m => { for (const [re, p] of MATIERES_PRIO) if (re.test(m || '')) return p; return 10; };

/* ---------- recherche ---------- */
export function trouverEleve(M, q) {
  const n = sansAccent(q); if (!n) return { liste: [] };
  const tous = M.eleves.filter(e => e.actif);
  const cle = e => [sansAccent(`${e.nom} ${e.prenom}`), sansAccent(`${e.prenom} ${e.nom}`)];
  const exacts = tous.filter(e => cle(e).includes(n));
  if (exacts.length === 1) return { un: exacts[0] };
  const mots = n.split(' ');
  const proches = tous.filter(e => mots.every(m => cle(e)[0].split(' ').some(x => x.startsWith(m))));
  if (proches.length === 1) return { un: proches[0] };
  return { liste: proches.length ? proches : tous.filter(e => cle(e)[0].includes(n)) };
}
export function trouverAesh(M, q) {
  const n = sansAccent(q); if (!n) return { liste: [] };
  const exacts = M.aesh.filter(a => sansAccent(a.nom) === n || sansAccent(a.nom.split(' ').reverse().join(' ')) === n);
  if (exacts.length === 1) return { un: exacts[0] };
  const mots = n.split(' ');
  const proches = M.aesh.filter(a => mots.every(m => sansAccent(a.nom).split(' ').some(x => x.startsWith(m))));
  if (proches.length === 1) return { un: proches[0] };
  return { liste: proches };
}
const pasTrouve = (quoi, q, liste, nom) => liste.length
  ? `Plusieurs ${quoi} correspondent à « ${q} » : ${liste.map(nom).join(' ; ')}. Précise le nom complet.`
  : `Aucun ${quoi === 'AESH' ? 'AESH' : 'élève suivi'} ne correspond à « ${q} ».`;
export function exigerEleve(M, q) { const r = trouverEleve(M, q); if (r.un) return r.un; throw new Error(pasTrouve('élèves', q, r.liste, e => `${nomEleve(e)} (${e.classe})`)); }
export function exigerAesh(M, q) { const r = trouverAesh(M, q); if (r.un) return r.un; throw new Error(pasTrouve('AESH', q, r.liste, a => a.nom)); }

/* ---------- état des AESH ---------- */
export function absenteLe(M, a, iso) {
  if (a.dateSortie && iso >= a.dateSortie) return `sortie de l'équipe le ${dateCourte(a.dateSortie)}`;
  const abs = M.absences.find(x => x.aeshId === a.id && (!x.debut || x.debut <= iso) && ((x.ouvert && !x.fin) || (x.fin && x.fin >= iso)) && (x.ouvert || x.debut));
  if (abs) return `${abs.motif || 'absente'}${abs.debut ? ' depuis le ' + dateCourte(abs.debut) : ''}${abs.fin ? ' jusqu\'au ' + dateCourte(abs.fin) : ''}`;
  if (a.statut && a.statut !== 'Actif') {
    if (a.longueDuree) return `${a.statut} (longue durée)`;
    if ((!a.absenceDebut || a.absenceDebut <= iso) && (!a.absenceFin || a.absenceFin >= iso)) return a.statut;
  }
  return null;
}
const estSegpa = a => /segpa/i.test(a.dispositif + ' ' + a.remarques);
const estUlis = a => /ulis/i.test(a.dispositif + ' ' + a.remarques);

const creneauxAesh = (M, id) => M.creneaux.filter(c => c.aeshId === id);
// Créneaux de coordination de l'AESH (fiche AESH du cockpit) : du temps travaillé, sans élève. Ils comptent pour les journées
// (pause, trous, amplitude) et rendent l'AESH occupée, mais jamais dans les heures élèves.
export const coordoAesh = (M, id) => ((M.parId.aesh.get(id) || {}).coordoCreneaux || []).map((x, i) => ({ id: 'coordo:' + id + ':' + i, aeshId: id, eleveId: null, coordo: true, jour: x.jour, debut: x.debut, fin: x.fin, groupe: x.groupe || '', matiere: 'Coordination', salle: '' }));
const occupAesh = (M, id) => creneauxAesh(M, id).concat(coordoAesh(M, id));
const creneauxEleve = (M, id) => M.creneaux.filter(c => c.eleveId === id);
const dansSemaine = (c, w) => !w || semainesDe(c).includes(w);
export const libSem = c => c.groupe ? ` (${c.groupe})` : '';
const lib = (M, c) => { const e = M.parId.eleve.get(c.eleveId); return `${hFr(c.debut)}-${hFr(c.fin)}${libSem(c)} · ${e ? nomEleve(e) + ' (' + e.classe + ')' : 'élève inconnu'}${c.matiere ? ' · ' + c.matiere : ''}${c.salle ? ' · ' + c.salle : ''}`; };
const tri = (a, b) => a.jour - b.jour || t2m(a.debut) - t2m(b.debut) || (a.groupe || '').localeCompare(b.groupe || '');

/* ---------- 1. état de la base ---------- */
export function etatBase(M, cheminBase) {
  const act = M.eleves.filter(e => e.actif);
  return [
    `Base faite à partir du fichier : ${M.fichier}`,
    `Fichier exporté le : ${M.fichierLe ? new Date(M.fichierLe).toLocaleString('fr-FR') : 'inconnu'}`,
    `Dernière modification enregistrée dans le cockpit avant l'export : ${M.exporteLe ? new Date(M.exporteLe).toLocaleString('fr-FR') : 'inconnue'} (ce n'est PAS la date de l'export)`,
    cheminBase ? `Fichier SQLite local : ${cheminBase}` : '',
    `Année : ${M.annee} · aujourd'hui semaine ${quinzaineDe(M.calendrier, aujourdhui()) || '— (vacances ou calendrier vide)'}`,
    `${M.aesh.length} AESH, ${act.length} élèves suivis (${act.filter(e => e.type === 'Individuel').length} individuels, ${act.filter(e => e.type === 'Mutualisé').length} mutualisés), ${M.creneaux.length} créneaux, ${M.affectations.length} affectations, ${act.filter(e => e.cours.length).length} élèves avec EDT de classe.`,
    `Laissé de côté exprès (vie privée) : ${CHAMPS_EXCLUS.join(', ')}.`,
    `Lecture seule : rien n'est jamais modifié dans le cockpit.`,
  ].filter(Boolean).join('\n');
}

/* ---------- 2. chercher ---------- */
export function chercher(M, texte) {
  const n = sansAccent(texte);
  const el = M.eleves.filter(e => sansAccent(`${e.nom} ${e.prenom} ${e.classe}`).includes(n));
  const ae = M.aesh.filter(a => sansAccent(a.nom).includes(n));
  const out = [];
  if (ae.length) out.push('AESH : ' + ae.map(a => `${a.nom} (${a.site}, ${heuresFr(a.quotite)}, ${a.statut})`).join(' ; '));
  if (el.length) out.push('Élèves : ' + el.map(e => `${nomEleve(e)} (${e.classe}, ${e.type}, ${e.statut}${e.actif ? '' : ', archivé'})`).join(' ; '));
  return out.join('\n') || `Rien trouvé pour « ${texte} ».`;
}

/* ---------- 3. qui suit qui ---------- */
export function quiSuitQui(M, { aesh, eleve, classe } = {}) {
  const hCr = (aid, eid) => dureeUnique(M.creneaux.filter(c => c.aeshId === aid && c.eleveId === eid));
  if (eleve) {
    const e = exigerEleve(M, eleve);
    const aff = M.affectations.filter(x => x.eleveId === e.id);
    const lignes = aff.map(x => { const a = M.parId.aesh.get(x.aeshId); return `- ${a ? a.nom : x.aeshId} : ${heuresFr(x.heures)} affectées, ${heuresFr(hCr(x.aeshId, e.id))} dans son EDT${x.aConfirmer ? ' (à confirmer)' : ''}`; });
    const tot = aff.reduce((s, x) => s + x.heures, 0);
    return `${nomEleve(e)} (${e.classe}) · ${e.type} · ${e.statut} · notifié ${heuresFr(e.heures)}\n${lignes.join('\n') || '- aucune AESH'}\nTotal affecté : ${heuresFr(tot)}${e.heures != null && e.type === 'Individuel' && tot !== e.heures ? ` ⚠ ≠ notification (${heuresFr(e.heures)})` : ''}`;
  }
  if (aesh) {
    const a = exigerAesh(M, aesh);
    const aff = M.affectations.filter(x => x.aeshId === a.id).map(x => ({ x, e: M.parId.eleve.get(x.eleveId) })).filter(o => o.e && o.e.actif);
    const parClasse = groupBy(aff, o => o.e.classe);
    const l = Object.entries(parClasse).sort().map(([cl, L]) => `${cl} : ${L.map(o => `${nomEleve(o.e)} (${o.e.type === 'Individuel' ? 'AESH-I' : 'AESH-M'}, ${heuresFr(o.x.heures)})`).join(', ')}`);
    return `${a.nom} · ${heuresFr(a.quotite)} · ${a.statut}\n${l.join('\n') || 'aucun élève'}`;
  }
  const n = classe ? sansAccent(classe) : null;
  const el = M.eleves.filter(e => e.actif && (!n || sansAccent(e.classe) === n)).sort((a, b) => a.classe.localeCompare(b.classe, 'fr', { numeric: true }) || a.nom.localeCompare(b.nom));
  const parClasse = groupBy(el, e => e.classe);
  return Object.entries(parClasse).map(([cl, L]) => `${cl}\n` + L.map(e => {
    const aff = M.affectations.filter(x => x.eleveId === e.id && x.heures > 0).map(x => `${M.parId.aesh.get(x.aeshId)?.nom || '?'} ${heuresFr(x.heures)}`);
    return `- ${nomEleve(e)} · ${e.type} · ${aff.join(' + ') || 'personne'}`;
  }).join('\n')).join('\n\n') || 'Aucun élève.';
}

/* ---------- 4. EDT d'une AESH ---------- */
export function edtAesh(M, { aesh, semaine } = {}) {
  const a = exigerAesh(M, aesh);
  const cr = occupAesh(M, a.id).filter(c => dansSemaine(c, semaine)).sort(tri);
  const parJour = groupBy(cr, c => c.jour);
  const lignes = [1, 2, 3, 4, 5].map(j => `${jourNom(j)} :\n` + ((parJour[j] || []).map(c => '  ' + (c.coordo ? `${hFr(c.debut)}-${hFr(c.fin)}${c.groupe ? ' (' + c.groupe + ')' : ''} · COORDINATION (temps de travail, sans élève)` : lib(M, c))).join('\n') || '  —'));
  const pres = dureeUnique(creneauxAesh(M, a.id));
  return `EDT de ${a.nom} · quotité ${heuresFr(a.quotite)}${a.heuresCoordo ? ` (dont ${heuresFr(a.heuresCoordo)} de coordination)` : ''}${semaine ? ' · semaine ' + semaine : ' · Q1 et Q2'}\nPrésence élèves dans l'EDT : ${heuresFr(pres)} par semaine en moyenne\n${lignes.join('\n')}`;
}

/* ---------- 5. EDT d'un élève ---------- */
export function edtEleve(M, { eleve, semaine, date } = {}) {
  const e = exigerEleve(M, eleve);
  const sem = semestreDe(date || aujourdhui());
  const cr = creneauxEleve(M, e.id).filter(c => dansSemaine(c, semaine)).sort(tri);
  const out = [`${nomEleve(e)} (${e.classe}) · ${e.type} · notifié ${heuresFr(e.heures)}${semaine ? ' · semaine ' + semaine : ''}`];
  if (e.cours.length) {
    const cours = e.cours.filter(c => (!semaine || !c.groupe || c.groupe === semaine) && (!c.per || c.per === sem)).sort(tri);
    [1, 2, 3, 4, 5].forEach(j => {
      const L = cours.filter(c => c.jour === j); if (!L.length) return;
      out.push(`${jourNom(j)} :`);
      L.forEach(c => {
        const avec = cr.filter(x => x.jour === j && t2m(x.debut) < t2m(c.fin) && t2m(c.debut) < t2m(x.fin) && (!c.groupe || !x.groupe || c.groupe === x.groupe));
        out.push(`  ${hFr(c.debut)}-${hFr(c.fin)}${libSem(c)} ${c.matiere}${c.prof ? ' · ' + c.prof : ''}${c.salle ? ' · ' + c.salle : ''} → ${avec.length ? avec.map(x => M.parId.aesh.get(x.aeshId)?.nom + libSem(x)).join(', ') : 'sans AESH'}`);
      });
    });
    const horsCours = cr.filter(x => !e.cours.some(c => c.jour === x.jour && t2m(c.debut) < t2m(x.fin) && t2m(x.debut) < t2m(c.fin)));
    if (horsCours.length) out.push(`Créneaux AESH hors EDT de classe : ${horsCours.map(x => `${jourNom(x.jour)} ${lib(M, x)} (${M.parId.aesh.get(x.aeshId)?.nom})`).join(' ; ')}`);
  } else {
    out.push('(pas d\'EDT de classe dans le cockpit pour cet élève)');
    [1, 2, 3, 4, 5].forEach(j => { const L = cr.filter(c => c.jour === j); if (L.length) out.push(`${jourNom(j)} : ` + L.map(c => `${hFr(c.debut)}-${hFr(c.fin)}${libSem(c)} ${c.matiere} (${M.parId.aesh.get(c.aeshId)?.nom})`).join(' ; ')); });
  }
  return out.join('\n');
}

/* ---------- 6. heures des AESH ---------- */
export function bilanAesh(M, a) {
  const aff = M.affectations.filter(x => x.aeshId === a.id && M.parId.eleve.get(x.eleveId)?.actif);
  const ind = aff.filter(x => M.parId.eleve.get(x.eleveId).type === 'Individuel').reduce((s, x) => s + x.heures, 0);
  const mut = aff.filter(x => M.parId.eleve.get(x.eleveId).type !== 'Individuel').reduce((s, x) => s + x.heures, 0);
  const pres = dureeUnique(creneauxAesh(M, a.id));
  return { ind, mut, pres, coordo: a.heuresCoordo, autres: a.heuresAutres, total: ind + mut + a.heuresAutres + a.heuresCoordo, quotite: a.quotite };
}
export function heuresAesh(M, { aesh } = {}) {
  const L = aesh ? [exigerAesh(M, aesh)] : M.aesh.filter(a => !a.dateSortie || a.dateSortie > aujourdhui());
  const rows = L.map(a => {
    const b = bilanAesh(M, a);
    const reste = b.quotite == null ? null : b.quotite - b.total;
    const alertes = [];
    if (reste != null && reste < -a.hsAutorise) alertes.push('dépasse sa quotité');
    if (b.pres > PRESENCE_MAX) alertes.push(`plus de ${PRESENCE_MAX} h de présence`);
    if (Math.abs(b.pres + b.autres - (b.ind + b.mut + b.autres)) >= 0.5 && b.pres > 0) alertes.push(`EDT ${heuresFr(b.pres)} ≠ heures affectées ${heuresFr(b.ind + b.mut)}`);
    return `- ${a.nom} (${a.statut}) : quotité ${heuresFr(b.quotite)} · individuels ${heuresFr(b.ind)} · mutualisés ${heuresFr(b.mut)}${b.autres ? ` · ULIS/SEGPA ${heuresFr(b.autres)}` : ''}${b.coordo ? ` · coordo ${heuresFr(b.coordo)}` : ''} · total ${heuresFr(b.total)} · reste ${heuresFr(reste)} · présence dans l'EDT ${heuresFr(b.pres)}${alertes.length ? ' ⚠ ' + alertes.join(', ') : ''}`;
  });
  return rows.join('\n');
}

/* ---------- 7. heures des élèves (dû / donné) ---------- */
export function heuresEleves(M, { seulement_ecarts = true, classe, type } = {}) {
  const n = classe ? sansAccent(classe) : null;
  const L = M.eleves.filter(e => e.actif && (!n || sansAccent(e.classe) === n) && (!type || sansAccent(e.type).startsWith(sansAccent(type))));
  const rows = [];
  L.sort((a, b) => a.classe.localeCompare(b.classe, 'fr', { numeric: true }) || a.nom.localeCompare(b.nom)).forEach(e => {
    const aff = M.affectations.filter(x => x.eleveId === e.id).reduce((s, x) => s + x.heures, 0);
    const parAesh = groupBy(creneauxEleve(M, e.id), c => c.aeshId);
    const edtTot = Object.values(parAesh).reduce((s, L2) => s + dureeUnique(L2), 0);
    const ecarts = [];
    if (e.type === 'Individuel' && e.heures != null && aff !== e.heures) ecarts.push(`affecté ${heuresFr(aff)} au lieu de ${heuresFr(e.heures)} (individuel : heures exactes)`);
    if (e.type !== 'Individuel' && !(aff > 0) && /^Notifi/.test(e.statut)) ecarts.push('mutualisé notifié sans aucune heure');
    if (Math.abs(edtTot - aff) >= 0.25) ecarts.push(`EDT ${heuresFr(edtTot)} ≠ affecté ${heuresFr(aff)}`);
    if (!seulement_ecarts || ecarts.length) rows.push(`- ${nomEleve(e)} (${e.classe}) · ${e.type} · ${e.statut} · notifié ${heuresFr(e.heures)} · affecté ${heuresFr(aff)} · EDT ${heuresFr(edtTot)}${ecarts.length ? ' ⚠ ' + ecarts.join(' ; ') : ''}`);
  });
  return rows.join('\n') || (seulement_ecarts ? 'Aucun écart : notifications, affectations et EDT concordent.' : 'Aucun élève.');
}

/* ---------- 8. contrôles généraux ---------- */
export function controles(M, { jours_notif = 60 } = {}) {
  const auj = aujourdhui(); const out = [];
  // AESH à deux endroits en même temps (classes différentes)
  const conflits = [];
  M.aesh.forEach(a => { const L = creneauxAesh(M, a.id); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const x = L[i], y = L[j]; if (!chevauche(x, y)) continue; const ex = M.parId.eleve.get(x.eleveId), ey = M.parId.eleve.get(y.eleveId);
    if (ex && ey && ex.classe !== ey.classe) conflits.push(`${a.nom} le ${jourNom(x.jour)} ${hFr(x.debut)} : ${nomEleve(ex)} (${ex.classe}) ET ${nomEleve(ey)} (${ey.classe})`); } });
  if (conflits.length) out.push(`AESH à deux endroits en même temps (${conflits.length}) :\n- ${conflits.join('\n- ')}`);
  // élève avec deux AESH au même moment
  const doublons = [];
  M.eleves.forEach(e => { const L = creneauxEleve(M, e.id); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const x = L[i], y = L[j]; if (x.aeshId !== y.aeshId && chevauche(x, y)) doublons.push(`${nomEleve(e)} (${e.classe}) le ${jourNom(x.jour)} ${hFr(x.debut)} : ${M.parId.aesh.get(x.aeshId)?.nom} et ${M.parId.aesh.get(y.aeshId)?.nom}`); } });
  if (doublons.length) out.push(`Élèves avec deux AESH au même moment (${doublons.length}) :\n- ${doublons.join('\n- ')}`);
  // créneaux d'AESH absentes aujourd'hui / sorties
  const absentes = M.aesh.filter(a => absenteLe(M, a, auj) && creneauxAesh(M, a.id).length);
  if (absentes.length) out.push(`AESH absentes ou sorties qui ont encore des créneaux : ${absentes.map(a => `${a.nom} (${absenteLe(M, a, auj)}, ${creneauxAesh(M, a.id).length} créneaux)`).join(' ; ')}`);
  // créneaux sans affectation
  const sansAff = M.creneaux.filter(c => !M.affectations.some(x => x.aeshId === c.aeshId && x.eleveId === c.eleveId));
  if (sansAff.length) out.push(`Créneaux sans affectation correspondante (${sansAff.length}) : ${[...new Set(sansAff.map(c => `${M.parId.aesh.get(c.aeshId)?.nom} avec ${nomEleve(M.parId.eleve.get(c.eleveId))}`))].join(' ; ')}`);
  // créneaux sur un élève archivé
  const arch = M.creneaux.filter(c => M.parId.eleve.get(c.eleveId) && !M.parId.eleve.get(c.eleveId).actif);
  if (arch.length) out.push(`Créneaux sur des élèves archivés ou sortis : ${[...new Set(arch.map(c => nomEleve(M.parId.eleve.get(c.eleveId))))].join(', ')}`);
  // notifications qui finissent bientôt
  const lim = new Date(); lim.setDate(lim.getDate() + jours_notif); const limIso = lim.toISOString().slice(0, 10);
  const fins = M.eleves.filter(e => e.actif && e.notifFin && e.notifFin >= auj && e.notifFin <= limIso);
  if (fins.length) out.push(`Notifications qui finissent dans les ${jours_notif} jours : ${fins.map(e => `${nomEleve(e)} (${e.classe}) le ${dateCourte(e.notifFin)}`).join(' ; ')}`);
  const passees = M.eleves.filter(e => e.actif && e.notifFin && e.notifFin < auj && /^Notifi/.test(e.statut));
  if (passees.length) out.push(`Notées « Notifié » mais notification terminée : ${passees.map(e => `${nomEleve(e)} (${e.classe}, fin ${dateCourte(e.notifFin)})`).join(' ; ')}`);
  const ecarts = heuresEleves(M, { seulement_ecarts: true });
  out.push(`Écarts d'heures des élèves :\n${ecarts}`);
  return out.join('\n\n');
}

/* ---------- 9. absences ---------- */
export function absencesDuJour(M, { date } = {}) {
  const d = date || aujourdhui();
  const L = M.aesh.map(a => ({ a, m: absenteLe(M, a, d) })).filter(o => o.m);
  return `${dateFr(d)} : ${L.length ? L.map(o => `${o.a.nom} (${o.m})`).join(' ; ') : 'aucune AESH absente dans le cockpit'}`;
}

/* ---------- analyse d'une journée de travail ---------- */
function fusion(L) {
  const s = L.map(c => [t2m(c.debut), t2m(c.fin)]).sort((a, b) => a[0] - b[0]); const out = [];
  s.forEach(([d, f]) => { const der = out[out.length - 1]; if (der && d <= der[1]) der[1] = Math.max(der[1], f); else out.push([d, f]); });
  return out;
}
export function analyseJour(blocs, pauseMin = 50) {
  const iv = fusion(blocs); if (!iv.length) return null;
  const deb = iv[0][0], fin = iv[iv.length - 1][1];
  const trous = []; let pause = null; const pauses = [];
  const seuil = Math.min(25, pauseMin);
  for (let i = 1; i < iv.length; i++) {
    const g = [iv[i - 1][1], iv[i][0]], len = g[1] - g[0]; if (len <= RECRE_MAX) continue;
    if (g[0] >= t2m('10:55') && g[0] <= t2m('13:15') && len >= seuil) pauses.push(g); else trous.push(g);
  }
  const besoinPause = fin > t2m('13:05') && deb < t2m('12:00');
  if (pauses.length) { pause = pauses.find(g => g[1] - g[0] >= pauseMin && g[1] - g[0] <= 70) || pauses[0]; pauses.filter(g => g !== pause).forEach(g => trous.push(g)); }
  const alertes = [];
  if (deb < t2m(AMPLITUDE.debut)) alertes.push(`commence à ${hFr(m2t(deb))} (avant 8h)`);
  if (fin > t2m(AMPLITUDE.fin)) alertes.push(`finit à ${hFr(m2t(fin))} (après 17h50)`);
  if (besoinPause && !pause) alertes.push('pas de pause déjeuner d\'1 h');
  if (pause && pause[1] - pause[0] > 70) alertes.push(`pause déjeuner de ${pause[1] - pause[0]} min (plus d'1 h)`);
  if (pause && pause[1] - pause[0] < pauseMin) alertes.push(`pause déjeuner courte (${pause[1] - pause[0]} min)`);
  trous.sort((a, b) => a[0] - b[0]);
  return { deb, fin, pause, trous, alertes, iv };
}
const txtG = g => `${hFr(m2t(g[0]))}-${hFr(m2t(g[1]))}`;

/* ---------- 10. vérifier un EDT (actuel, proposé, ou un changement sur plusieurs AESH) ---------- */
// Règlement : C1 (amplitude, trou, pause), C2 (36 h), C3 (demi-journées libres), C5 (Q1/Q2 Pronote), C6 (doublon),
// B1 (heures MDPH exactes), B3 (2 h par classe, pas 1 h tous les 15 jours), quotité, + exceptions nominatives datées.
export function verifierEdt(M, args = {}) {
  const changements = args.changements && args.changements.length ? args.changements
    : (args.proposition || args.ajouter || args.retirer) ? [{ aesh: args.aesh, mode: args.mode === 'ajouter' ? 'modifier' : args.mode, proposition: args.mode === 'ajouter' ? undefined : args.proposition, ajouter: args.ajouter || (args.mode === 'ajouter' ? args.proposition : undefined), retirer: args.retirer }]
    : null;
  let M2 = M, faits = [], erreurs = [];
  if (changements) ({ M2, faits, erreurs } = appliquer(M, changements));
  const cibles = faits.length ? faits.map(f => f.aesh) : [exigerAesh(M, args.aesh)];
  const res = cibles.map(a => verifierUne(M2, M, a, args.date || aujourdhui(), !!changements));
  const nbA = res.reduce((s, r) => s + r.nbAlertes, 0);
  return { texte: [
    changements ? `Vérification d'un CHANGEMENT (${faits.map(f => f.aesh.nom).join(', ') || '—'}) — rien n'est modifié dans le cockpit` : `Vérification de l'EDT actuel de ${cibles[0].nom}`,
    erreurs.length ? `LIGNES NON COMPRISES (à corriger avant tout) :\n- ${erreurs.join('\n- ')}` : '',
    ...res.map(r => r.texte),
    `RÉSULTAT : ${erreurs.length || nbA ? `${nbA + erreurs.length} point(s) à corriger` : 'conforme au règlement (C, B1, B3) et aux exceptions'}.`,
  ].filter(Boolean).join('\n\n'), nbAlertes: nbA + erreurs.length, M2, faits, erreurs };
}

function verifierUne(M, Morig, a, iso, estChangement) {
  const X = (M.exceptions || []).filter(x => enVigueur(x, iso));
  const Xa = X.filter(x => x.cible === 'aesh' && x.refId === a.id);
  const Xe = id => X.filter(x => x.cible === 'eleve' && x.refId === id);
  const cr = M.creneaux.filter(c => c.aeshId === a.id);
  const alertes = [], infos = [], ok = [];
  const sem = semestreDe(iso);
  const finMax = Object.assign({}, ...Xa.filter(x => x.type === 'fin_max').map(x => parJour(x.valeur)));
  const pauseMin = Object.assign({}, ...Xa.filter(x => x.type === 'pause_min').map(x => { const o = parJour(x.valeur); Object.keys(o).forEach(k => o[k] = parseInt(o[k], 10) || 50); return o; }));
  const parJourTxt = [];
  const crJ = cr.concat(coordoAesh(M, a.id)); // journées : la coordination est du temps travaillé
  [1, 2, 3, 4, 5].forEach(j => {
    const res = ['Q1', 'Q2'].map(w => analyseJour(crJ.filter(c => c.jour === j && dansSemaine(c, w)), pauseMin[j] || 50));
    if (!res[0] && !res[1]) { parJourTxt.push(`${jourNom(j)} : non travaillé`); return; }
    const egal = JSON.stringify(res[0] && res[0].iv) === JSON.stringify(res[1] && res[1].iv);
    const decrit = (r, w) => !r ? `${w} non travaillé` : `${w ? w + ' : ' : ''}${hFr(m2t(r.deb))} → ${hFr(m2t(r.fin))}${r.pause ? ', pause ' + txtG(r.pause) : ''}${r.trous.length ? ', TROU ' + r.trous.map(txtG).join(' et ') : ''}`;
    parJourTxt.push(`${jourNom(j)} : ` + (egal ? decrit(res[0], '') : decrit(res[0], 'Q1') + ' | ' + decrit(res[1], 'Q2')));
    const vus = new Set();
    res.forEach((r, k) => { if (!r) return; const w = k ? 'Q2' : 'Q1';
      r.alertes.forEach(x => { const m = `C1 · ${jourNom(j)} : ${x}`; if (!vus.has(m)) { vus.add(m); alertes.push(egal ? m : `${m} (${w})`); } });
      r.trous.forEach(g => { const autre = res[1 - k]; const ailleurs = autre && autre.trous.some(h => h[0] === g[0] && h[1] === g[1]);
        const m = `C1 · ${jourNom(j)} ${txtG(g)} : trou${ailleurs ? '' : ` en semaine ${w} seulement (demi-case vide en face, C5 : acceptable si c'est voulu)`}`;
        if (!vus.has(m)) { vus.add(m); (ailleurs ? alertes : infos).push(m); } });
    });
    const finJ = Math.max(...res.filter(Boolean).map(r => r.fin));
    if (finMax[j] && finJ > t2m(finMax[j])) alertes.push(`Exception · ${jourNom(j)} : finit à ${hFr(m2t(finJ))}, après sa fin maximale (${hFr(finMax[j])})`);
    if (a.souhaits) {
      const off = (a.souhaits.joursOff || []).map(x => jourNum(x));
      if (off.includes(j)) alertes.push(`C3 · ${jourNom(j)} : travaillé alors que c'est son jour non travaillé souhaité (cockpit)`);
      const finS = a.souhaits.fin;
      if (finS && /^\d\d:\d\d$/.test(finS) && finJ > t2m(finS)) infos.push(`${jourNom(j)} : finit à ${hFr(m2t(finJ))}, après sa fin souhaitée dans le cockpit (${hFr(finS)})`);
    }
  });
  // C3 : demi-journées libres (exceptions + demi-journées vides dans l'EDT actuel, quand on vérifie un changement)
  Xa.filter(x => x.type === 'demi_journee_libre' || x.type === 'jour_libre').forEach(x => {
    const d = demiJournee(x.valeur); if (!d) return; if (x.type === 'jour_libre') d.moment = 'jour';
    const L = cr.filter(c => dansDemiJournee(c, d));
    if (L.length) alertes.push(`C3 · Exception « ${x.valeur} » libre : ${L.length} créneau(x) dedans (${L.map(c => hFr(c.debut)).join(', ')})`);
  });
  if (estChangement && Morig !== M) {
    const avant = Morig.creneaux.filter(c => c.aeshId === a.id);
    if (avant.length) [1, 2, 3, 4, 5].forEach(j => ['am', 'pm'].forEach(mo => {
      if (j === 3 && mo === 'pm') return;
      const d = { jour: j, moment: mo };
      if (!avant.some(c => dansDemiJournee(c, d)) && cr.some(c => dansDemiJournee(c, d))) alertes.push(`C3 · ${jourNom(j)} ${mo === 'am' ? 'matin' : 'après-midi'} était libre dans son EDT actuel (donc voulu) : le changement y met des élèves`);
    }));
  }
  // C1 bis : deux classes en même temps
  for (let i = 0; i < cr.length; i++) for (let j = i + 1; j < cr.length; j++) {
    const x = cr[i], y = cr[j]; if (!chevauche(x, y)) continue; const ex = M.parId.eleve.get(x.eleveId), ey = M.parId.eleve.get(y.eleveId);
    if (ex.classe !== ey.classe) alertes.push(`${jourNom(x.jour)} ${hFr(x.debut)} : deux classes en même temps (${nomEleve(ex)} ${ex.classe} / ${nomEleve(ey)} ${ey.classe})`);
  }
  const exclus = Xa.filter(x => x.type === 'eleves_exclus').flatMap(x => String(x.valeur).split(/[,;]/).map(s => sansAccent(s)).filter(Boolean));
  cr.forEach(c => {
    const e = M.parId.eleve.get(c.eleveId);
    // C6 : doublon avec une autre AESH
    M.creneaux.filter(x => x.eleveId === c.eleveId && x.aeshId !== a.id && chevauche(x, c))
      .forEach(x => alertes.push(`C6 · ${jourNom(c.jour)} ${hFr(c.debut)}${libSem(c)} : ${nomEleve(e)} a déjà ${M.parId.aesh.get(x.aeshId)?.nom} à ce moment (doublon)`));
    // C5 : cours Pronote
    if (e.cours.length) {
      const cours = e.cours.filter(k => k.jour === c.jour && (!k.per || k.per === sem) && t2m(k.debut) < t2m(c.fin) && t2m(c.debut) < t2m(k.fin));
      const enFace = cours.filter(k => !k.groupe || !c.groupe || k.groupe === c.groupe);
      if (!enFace.length) alertes.push(`${jourNom(c.jour)} ${hFr(c.debut)}${libSem(c)} : ${nomEleve(e)} n'a pas cours à ce moment d'après l'EDT de classe`);
      else if (!c.groupe && enFace.every(k => k.groupe) && new Set(enFace.map(k => k.groupe)).size === 1) alertes.push(`C5 · ${jourNom(c.jour)} ${hFr(c.debut)} : le cours de ${nomEleve(e)} n'a lieu qu'en ${enFace[0].groupe} (Pronote) : demi-case ${enFace[0].groupe}, pas une case pleine`);
      c._matiereCours = enFace.map(k => k.matiere).join(' ');
    }
    // exceptions élève
    Xe(e.id).forEach(x => {
      const ici = `${jourNom(c.jour)} ${hFr(c.debut)}${libSem(c)} ${nomEleve(e)}`;
      const mat = categorie(c.matiere || c._matiereCours || '');
      if (x.type === 'jour_absent') { const d = demiJournee(x.valeur); if (d && dansDemiJournee(c, d)) alertes.push(`Exception · ${ici} : ne vient pas ${x.valeur}`); }
      if (x.type === 'matin_seulement' && !estMatin(c)) alertes.push(`Exception · ${ici} : ne vient que le matin`);
      if (x.type === 'apres_midi_seulement' && estMatin(c)) alertes.push(`Exception · ${ici} : ne vient que l'après-midi`);
      if (x.type === 'matieres_seulement' && (c.matiere || c._matiereCours) && !listeMatieres(x.valeur).includes(mat)) alertes.push(`Exception · ${ici} : ${c.matiere || c._matiereCours}, alors que seulement ${x.valeur}`);
      if (x.type === 'matieres_exclues' && listeMatieres(x.valeur).includes(mat)) alertes.push(`Exception · ${ici} : jamais en ${x.valeur}`);
      if (x.type === 'pas_d_heures') alertes.push(`Exception · ${ici} : pas d'heures tant que la notification n'est pas valable`);
    });
    if (exclus.some(n => sansAccent(nomEleve(e)).includes(n))) alertes.push(`Exception · ${nomEleve(e)} (${e.classe}) ne doit pas être donné à ${a.nom}`);
  });
  // heures
  const pres = dureeUnique(cr);
  const totalTravail = pres + a.heuresCoordo + a.heuresAutres;
  ok.push(`Présence élèves : ${heuresFr(pres)}${a.heuresCoordo ? ` + coordination ${heuresFr(a.heuresCoordo)}` : ''}${a.heuresAutres ? ` + ULIS/SEGPA ${heuresFr(a.heuresAutres)}` : ''} = ${heuresFr(totalTravail)} pour une quotité de ${heuresFr(a.quotite)}`);
  if (a.quotite != null && totalTravail > a.quotite + a.hsAutorise) alertes.push(`Quotité · dépassée de ${heuresFr(totalTravail - a.quotite)}`);
  if (a.quotite != null && totalTravail < a.quotite) infos.push(`Quotité · il reste ${heuresFr(a.quotite - totalTravail)} à placer`);
  if (pres > PRESENCE_MAX) alertes.push(`C2 · plus de ${PRESENCE_MAX} h de présence élèves`);
  const parEleve = groupBy(cr, c => c.eleveId);
  const parClasse = {};
  Object.entries(parEleve).forEach(([eid, L]) => {
    const e = M.parId.eleve.get(eid); const h = dureeUnique(L);
    const xs = Xe(eid);
    xs.filter(x => x.type === 'heures_avec').forEach(x => { const [qui, v] = String(x.valeur).split('='); if (sansAccent(a.nom).includes(sansAccent(qui).split(' ').pop()) && Math.abs(h - parseFloat(String(v).replace(',', '.'))) >= 0.25) alertes.push(`Exception · ${nomEleve(e)} (${e.classe}) doit avoir ${String(v).trim()} h avec ${a.nom}, ici ${heuresFr(h)}`); });
    if (e.type === 'Individuel') {
      const parA = groupBy(M.creneaux.filter(c => c.eleveId === eid && c.aeshId !== a.id), c => c.aeshId);
      const hAutres = Object.values(parA).reduce((s, L2) => s + dureeUnique(L2), 0);
      const tot = h + hAutres;
      const reel = xs.find(x => x.type === 'heures_reelles'); const cible = reel ? parseFloat(String(reel.valeur).replace(',', '.')) : e.heures;
      const binome = Object.entries(parA).map(([aid, L2]) => `${M.parId.aesh.get(aid)?.nom} ${heuresFr(dureeUnique(L2))}`).join(', ');
      const m = `${nomEleve(e)} (${e.classe}) · AESH-I · ${heuresFr(h)} avec ${a.nom}${binome ? ` (binôme ${binome})` : ''} · total ${heuresFr(tot)} pour ${heuresFr(cible)} ${reel ? 'réelles (exception)' : 'notifiées'}`;
      if (cible != null && Math.abs(tot - cible) >= 0.25) alertes.push('B1 · ' + m + ' ⚠ pas exactement les heures dues'); else ok.push(m);
    } else {
      (parClasse[e.classe] ||= []).push({ e, h });
      if (h === 0.5) alertes.push(`B3 · ${nomEleve(e)} (${e.classe}) n'est vu que 1 h tous les 15 jours par ${a.nom} : cette heure doit aller à son AESH principale`);
    }
  });
  Object.entries(parClasse).forEach(([cl, L]) => {
    const tot = dureeUnique(cr.filter(c => M.parId.eleve.get(c.eleveId).classe === cl && M.parId.eleve.get(c.eleveId).type !== 'Individuel'));
    const m = `${L.map(o => nomEleve(o.e)).join(', ')} (tous en ${cl}) · AESH-M · ${heuresFr(tot)} de présence dans la classe`;
    if (tot < 2) alertes.push('B3 · ' + m + ' · moins de 2 h par AESH dans la classe (B3, règle à confirmer par la coordinatrice)'); else ok.push(m);
  });
  Xa.filter(x => x.type === 'note').forEach(x => infos.push(`Note : ${x.valeur || x.note}`));
  return { nbAlertes: alertes.length, texte: [
    `■ ${a.nom}${Xa.length ? ` (${Xa.length} exception(s) appliquée(s))` : ''}`,
    `Journées :\n- ${parJourTxt.join('\n- ')}`,
    `À CORRIGER (${alertes.length}) :\n${alertes.length ? '- ' + alertes.join('\n- ') : '- rien'}`,
    infos.length ? `À regarder :\n- ${infos.join('\n- ')}` : '',
    `Bilan :\n- ${ok.join('\n- ')}`,
  ].filter(Boolean).join('\n') };
}
/* ---------- 11. remplacement ---------- */
export function remplacement(M, { aesh, date, jusqu_au } = {}) {
  const a = exigerAesh(M, aesh);
  const debut = date || aujourdhui(); const fin = jusqu_au || debut;
  const out = [`Remplacement de ${a.nom}`];
  for (let d = new Date(debut + 'T12:00:00'), n = 0; n < 15; d.setDate(d.getDate() + 1), n++) {
    const iso = d.toISOString().slice(0, 10); if (iso > fin) break;
    const j = jourDeDate(iso); if (j > 5) continue;
    const vac = enVacances(M.calendrier, iso), fer = ferie(M.calendrier, iso);
    if (vac || fer) { out.push(`\n${dateFr(iso)} : ${vac ? 'vacances (' + vac.nom + ')' : 'férié (' + fer.nom + ')'}`); continue; }
    const w = quinzaineDe(M.calendrier, iso);
    const mes = creneauxAesh(M, a.id).filter(c => c.jour === j && dansSemaine(c, w)).sort(tri);
    out.push(`\n${dateFr(iso)}${w ? ' · semaine ' + w : ' · semaine Q1/Q2 inconnue (calendrier du cockpit vide)'} : ${mes.length} créneau(x) de ${a.nom}`);
    const presentes = M.aesh.filter(x => x.id !== a.id && !absenteLe(M, x, iso));
    const dispositifs = x => (estSegpa(x) ? 'SEGPA' : estUlis(x) ? 'ULIS' : '');
    mes.forEach(c => {
      const e = M.parId.eleve.get(c.eleveId);
      const cand = presentes.map(x => {
        const leur = occupAesh(M, x.id).filter(k => k.jour === j && dansSemaine(k, w));
        if (leur.some(k => t2m(k.debut) < t2m(c.fin) && t2m(c.debut) < t2m(k.fin))) return null;
        if (dispositifs(x) && !new RegExp(dispositifs(x), 'i').test(e.dispositif + ' ' + e.classe)) return null; // AESH SEGPA / ULIS : seulement leur dispositif
        const avant = leur.some(k => t2m(k.fin) <= t2m(c.debut)), apres = leur.some(k => t2m(k.debut) >= t2m(c.fin));
        const r0 = analyseJour(leur), r1 = analyseJour(leur.concat([c]));
        const perdPause = r1.alertes.some(x => /pas de pause/.test(x)) && !(r0 && r0.alertes.some(x => /pas de pause/.test(x)));
        const bouche = r0 && r1.trous.length < r0.trous.length;
        const creeTrou = r1.trous.length > (r0 ? r0.trous.length : 0);
        const connait = M.affectations.some(y => y.aeshId === x.id && y.eleveId === e.id) || M.creneaux.some(y => y.aeshId === x.id && y.eleveId === e.id);
        const memeClasse = leur.some(k => M.parId.eleve.get(k.eleveId)?.classe === e.classe);
        let score = 0; const notes = [];
        if (avant && apres) { score += 4; notes.push('déjà sur place avant et après'); } else if (leur.length) { score += 2; notes.push('travaille ce jour-là'); } else notes.push('ne travaille pas ce jour-là');
        if (bouche) { score += 2; notes.push('ça bouche un de ses trous'); }
        if (connait) { score += 3; notes.push('connaît l\'élève'); }
        if (memeClasse) { score += 1; notes.push('suit déjà la classe'); }
        const sites = new Set([x.site, ...creneauxAesh(M, x.id).map(k => M.parId.eleve.get(k.eleveId)?.site)].filter(Boolean));
        if (e.site && sites.size && !sites.has(e.site)) { score -= 2; notes.push('autre site'); }
        if (perdPause) { score -= 5; notes.push('lui enlèverait sa pause déjeuner'); }
        else if (creeTrou && leur.length) { score -= 1; notes.push('lui crée un trou'); }
        return { x, score, notes };
      }).filter(Boolean).sort((p, q) => q.score - p.score);
      out.push(`- ${lib(M, c)} → ${cand.length ? cand.slice(0, 5).map(o => `${o.x.nom} (${o.notes.join(', ')})`).join(' ; ') : 'personne de libre'}`);
    });
  }
  out.push('\nRappel : dans l\'appli, c\'est la collègue qui se positionne elle-même sur le renfort. Ces noms sont des pistes, rien n\'est envoyé.');
  return out.join('\n');
}

/* ---------- 12. créneaux libres ---------- */
export function creneauxLibres(M, { aesh, eleve, semaine, date } = {}) {
  if (eleve) {
    const e = exigerEleve(M, eleve);
    if (!e.cours.length) return `${nomEleve(e)} (${e.classe}) n'a pas d'EDT de classe dans le cockpit : impossible de lister ses cours sans AESH.`;
    const sem = semestreDe(date || aujourdhui());
    const libres = [];
    ['Q1', 'Q2'].filter(w => !semaine || w === semaine).forEach(w => {
      e.cours.filter(k => (!k.groupe || k.groupe === w) && (!k.per || k.per === sem)).forEach(k => {
        const kk = { ...k, groupe: w };
        if (creneauxEleve(M, e.id).some(c => chevauche(c, kk))) return;
        const cle = `${k.jour}|${k.debut}|${k.matiere}`;
        const deja = libres.find(l => l.cle === cle); if (deja) { deja.sem.add(w); return; }
        libres.push({ cle, k, sem: new Set([w]) });
      });
    });
    const lignes = libres.sort((p, q) => prioMatiere(p.k.matiere) - prioMatiere(q.k.matiere) || p.k.jour - q.k.jour || t2m(p.k.debut) - t2m(q.k.debut)).map(l => {
      const w = l.sem.size === 2 ? '' : [...l.sem][0];
      const test = { jour: l.k.jour, debut: l.k.debut, fin: l.k.fin, groupe: w };
      const dispo = M.aesh.filter(x => !absenteLe(M, x, aujourdhui()) && !estSegpa(x) && !occupAesh(M, x.id).some(c => chevauche(c, test)) && creneauxAesh(M, x.id).some(c => c.jour === l.k.jour && dansSemaine(c, w || null)));
      return `- ${jourNom(l.k.jour)} ${hFr(l.k.debut)}-${hFr(l.k.fin)}${w ? ' (' + w + ')' : ''} · ${l.k.matiere}${l.k.prof ? ' · ' + l.k.prof : ''}${l.k.salle ? ' · ' + l.k.salle : ''} · AESH libres et sur place ce jour-là : ${dispo.map(x => x.nom).join(', ') || 'aucune'}`;
    });
    return `Cours de ${nomEleve(e)} (${e.classe}) SANS AESH, matières prioritaires d'abord (français, maths, HG, langues…) :\n${lignes.join('\n') || '- aucun : tous ses cours ont une AESH'}`;
  }
  const a = exigerAesh(M, aesh);
  const out = [`Créneaux libres de ${a.nom} (entre 8h10 et 16h55, mercredi jusqu'à 12h05)`];
  [1, 2, 3, 4, 5].forEach(j => {
    const parts = ['Q1', 'Q2'].filter(w => !semaine || w === semaine).map(w => {
      const iv = fusion(occupAesh(M, a.id).filter(c => c.jour === j && dansSemaine(c, w)));
      const borneFin = j === 3 ? t2m('12:05') : t2m('16:55'); let t = t2m('08:10'); const L = [];
      iv.forEach(([d, f]) => { if (d - t > RECRE_MAX) L.push([t, Math.min(d, borneFin)]); t = Math.max(t, f); });
      if (borneFin - t > RECRE_MAX) L.push([t, borneFin]);
      return { w, L: L.filter(g => g[1] > g[0]) };
    });
    const same = parts.length === 2 && JSON.stringify(parts[0].L) === JSON.stringify(parts[1].L);
    out.push(`${jourNom(j)} : ` + (same ? (parts[0].L.map(txtG).join(', ') || 'complet') : parts.map(p => `${p.w} ${p.L.map(txtG).join(', ') || 'complet'}`).join(' | ')));
  });
  out.push('(Une plage libre vers midi est sa pause déjeuner : ne pas la remplir.)');
  return out.join('\n');
}

/* ---------- 13. dates à venir ---------- */
export function datesAVenir(M, { jours = 14 } = {}) {
  const auj = aujourdhui(); const lim = new Date(); lim.setDate(lim.getDate() + jours); const f = lim.toISOString().slice(0, 10);
  const L = [];
  M.conseils.filter(c => c.date >= auj && c.date <= f).forEach(c => L.push([c.date, `${c.heure ? hFr(c.heure) + ' ' : ''}Conseil de classe ${c.classe}${c.salle ? ' · ' + c.salle : ''}`]));
  M.datesEtab.filter(d => d.date && (d.fin || d.date) >= auj && d.date <= f).forEach(d => L.push([d.date, `${d.heure ? hFr(d.heure) + ' ' : ''}${d.titre}${d.fin && d.fin !== d.date ? ' (jusqu\'au ' + dateCourte(d.fin) + ')' : ''}`]));
  M.eleves.filter(e => e.actif && e.essDate && e.essDate >= auj && e.essDate <= f).forEach(e => L.push([e.essDate, `${e.essHeure ? hFr(e.essHeure) + ' ' : ''}ESS de ${nomEleve(e)} (${e.classe})`]));
  M.eleves.filter(e => e.actif && e.notifFin && e.notifFin >= auj && e.notifFin <= f).forEach(e => L.push([e.notifFin, `Fin de notification de ${nomEleve(e)} (${e.classe})`]));
  M.absences.filter(x => x.fin && x.fin >= auj && x.fin <= f).forEach(x => L.push([x.fin, `Fin d'absence prévue de ${M.parId.aesh.get(x.aeshId)?.nom}`]));
  (M.calendrier.vacances || []).filter(v => v.debut >= auj && v.debut <= f).forEach(v => L.push([v.debut, `Début des vacances : ${v.nom}`]));
  L.sort((a, b) => a[0].localeCompare(b[0]));
  return `Dans les ${jours} prochains jours :\n` + (L.map(([d, t]) => `- ${dateCourte(d)} (${JOURS[jourDeDate(d) - 1]}) : ${t}`).join('\n') || '- rien');
}

/* ---------- 14. journal ---------- */
export function journal(M, { nombre = 20, contient } = {}) {
  const n = contient ? sansAccent(contient) : null;
  const L = M.journal.filter(j => !n || sansAccent(j.texte).includes(n)).slice(0, nombre);
  return L.map(j => `- ${new Date(j.date).toLocaleString('fr-FR')} : ${j.texte}`).join('\n') || 'Rien dans le journal.';
}

/* ---------- 15. SQL en lecture ---------- */
export function requeteSql(db, sql) {
  const s = String(sql || '').trim().replace(/;+\s*$/, '');
  if (!/^(select|with)\b/i.test(s) || /;/.test(s) || /\b(insert|update|delete|drop|alter|create|replace|attach|detach|pragma|vacuum)\b/i.test(s)) {
    throw new Error('Seules les requêtes de lecture (SELECT) sont permises.');
  }
  const res = db.exec(s);
  if (!res.length) return 'Aucune ligne.';
  const { columns, values } = res[0];
  const lim = values.slice(0, 300);
  return [columns.join(' | '), ...lim.map(r => r.map(v => v == null ? '' : String(v)).join(' | '))].join('\n') + (values.length > 300 ? `\n… ${values.length - 300} lignes de plus` : '');
}

export function groupBy(L, f) { return L.reduce((o, x) => { (o[f(x)] ||= []).push(x); return o; }, {}); }
