// Lecture de l'export « Données & exports › Exporter JSON » du cockpit et fabrication de la base SQLite locale.
// Rien ne sort de l'ordinateur : le fichier .sqlite est écrit à côté, sur le disque.
import fs from 'node:fs';
import path from 'node:path';
import { dureeUnique } from './temps.js';

// Champs volontairement laissés de côté (coordonnées des familles, santé, profils) : ils ne servent pas aux plannings
// et ne doivent pas partir dans une conversation.
export const CHAMPS_EXCLUS = ['adresse', 'tel', 'email (familles)', 'responsables', 'suivis médicaux', 'profil / fiches outils', 'À savoir', 'MOPPS / PPS', 'remarques des fiches élèves'];

const sansAccent = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export { sansAccent };

// Trouve le dernier export du cockpit dans un dossier (Téléchargements par défaut)
export function dernierExport(dossier) {
  if (!dossier || !fs.existsSync(dossier)) return null;
  const fichiers = fs.readdirSync(dossier)
    .filter(f => /^cockpit-pas_.*\.json$/i.test(f))
    .map(f => { const p = path.join(dossier, f); return { p, t: fs.statSync(p).mtimeMs }; })
    .sort((a, b) => b.t - a.t);
  return fichiers.length ? fichiers[0].p : null;
}

export function lireExport(fichier) {
  const brut = JSON.parse(fs.readFileSync(fichier, 'utf8'));
  if (!brut || !Array.isArray(brut.eleves) || !Array.isArray(brut.aesh)) {
    throw new Error(`Le fichier ${path.basename(fichier)} n'est pas un export complet du cockpit (il faut « Données & exports › Exporter JSON », pas un fichier de mise à jour).`);
  }
  const m = modele(brut, fichier);
  m.fichierLe = fs.statSync(fichier).mtime.toISOString();
  return m;
}

// Modèle propre, sans les champs sensibles
export function modele(S, fichier = '') {
  const aesh = S.aesh.map(a => ({
    id: a.id, nom: a.nom || '', site: a.site || '', quotite: a.quotite ?? null, statut: a.statut || 'Actif',
    heuresCoordo: a.heuresCoordo || 0, heuresAutres: a.heuresAutres || 0, longueDuree: !!a.longueDuree,
    dateSortie: a.dateSortie || null, absenceDebut: a.absenceDebut || null, absenceFin: a.absenceFin || null,
    dispositif: a.dispositif || '', email: a.email || '', remarques: a.remarques || '',
    hsAutorise: (a.hs && a.hs.autorise) || 0,
    coordoCreneaux: (a.coordoCreneaux || []).filter(x => x && x.debut && x.fin).map(x => ({ jour: +x.jour, debut: x.debut, fin: x.fin, groupe: x.groupe || '' })), // temps de coordination placé dans l'EDT (travaillé)
    souhaits: a.souhaits ? { joursOff: a.souhaits.joursOff || [], debut: a.souhaits.debut || '', fin: a.souhaits.fin || '', note: a.souhaits.note || '' } : null,
  }));
  const eleves = S.eleves.map(e => ({
    id: e.id, nom: e.nom || '', prenom: e.prenom || '', classe: e.classe || '', site: e.site || '', niveau: e.niveau || '',
    type: e.type || '', statut: e.statut || '', heures: e.heures ?? null, heuresPrev: e.heuresPrev ?? null,
    notifDebut: e.notifDebut || '', notifFin: e.notifFin || '', gevasco: e.gevasco || '', dispositif: e.dispositif || '',
    essDate: e.essDate || '', essHeure: e.essHeure || '', archive: !!e.archive,
    actif: !e.archive && e.statut !== 'Sorti / fin de notification',
    cours: Array.isArray(e.cours) ? e.cours.map(c => ({ jour: +c.j, debut: c.d, fin: c.f, groupe: c.q || '', per: c.per || '', matiere: c.m || '', prof: c.p || '', salle: c.s || '' })) : [],
  }));
  const creneaux = (S.creneaux || []).map(c => ({ id: c.id, eleveId: c.eleveId, aeshId: c.aeshId, jour: +c.jour, debut: c.debut, fin: c.fin, matiere: c.matiere || '', groupe: c.groupe || '', salle: c.salle || '' }));
  const affectations = (S.affectations || []).map(x => ({ eleveId: x.eleveId, aeshId: x.aeshId, heures: x.heures || 0, aConfirmer: !!x.aConfirmer }));
  const M = {
    fichier, exporteLe: S._savedAt || '', annee: S.annee || '', calendrier: S.calendrier || {},
    aesh, eleves, creneaux, affectations,
    classes: (S.classes || []).map(c => ({ id: c.id, nom: c.nom, site: c.site || '', niveau: c.niveau || '' })),
    absences: (S.absences || []).map(x => ({ id: x.id, aeshId: x.aeshId, debut: x.debut || '', fin: x.fin || '', motif: x.motif || '', ouvert: !!x.ouvert })),
    conseils: (S.conseils || []).map(c => ({ date: c.date, heure: c.heure || '', classe: c.classe || '', salle: c.salle || '', periode: c.periode || '' })),
    datesEtab: (S.datesEtab || []).map(d => ({ date: d.date, fin: d.fin || '', heure: d.heure || '', titre: d.titre || '', detail: d.detail || '' })),
    journal: (S.journal || []).slice(0, 300).map(j => ({ date: j.date, type: j.type || '', texte: j.texte || '' })),
  };
  M.parId = { aesh: new Map(aesh.map(a => [a.id, a])), eleve: new Map(eleves.map(e => [e.id, e])) };
  return M;
}

export const nomEleve = e => e ? `${e.nom} ${e.prenom}`.trim() : '?';

/* ---------- base SQLite ---------- */
const SCHEMA = `
CREATE TABLE infos (cle TEXT PRIMARY KEY, valeur TEXT);
CREATE TABLE aesh (id TEXT PRIMARY KEY, nom TEXT, site TEXT, quotite REAL, statut TEXT, heures_coordo REAL, heures_autres REAL,
  longue_duree INTEGER, date_sortie TEXT, absence_debut TEXT, absence_fin TEXT, dispositif TEXT, email TEXT, remarques TEXT, hs_autorise REAL);
CREATE TABLE eleves (id TEXT PRIMARY KEY, nom TEXT, prenom TEXT, classe TEXT, site TEXT, niveau TEXT, type TEXT, statut TEXT,
  heures_notifiees REAL, heures_prev REAL, notif_debut TEXT, notif_fin TEXT, gevasco TEXT, dispositif TEXT, ess_date TEXT, ess_heure TEXT,
  archive INTEGER, actif INTEGER);
CREATE TABLE classes (id TEXT, nom TEXT, site TEXT, niveau TEXT);
CREATE TABLE affectations (eleve_id TEXT, aesh_id TEXT, heures REAL, a_confirmer INTEGER);
CREATE TABLE creneaux (id TEXT, eleve_id TEXT, aesh_id TEXT, jour INTEGER, debut TEXT, fin TEXT, groupe TEXT, matiere TEXT, salle TEXT, poids_h REAL);
CREATE TABLE cours_classe (eleve_id TEXT, jour INTEGER, debut TEXT, fin TEXT, groupe TEXT, semestre TEXT, matiere TEXT, prof TEXT, salle TEXT);
CREATE TABLE absences (id TEXT, aesh_id TEXT, debut TEXT, fin TEXT, motif TEXT, ouvert INTEGER);
CREATE TABLE conseils (date TEXT, heure TEXT, classe TEXT, salle TEXT, periode TEXT);
CREATE TABLE dates_etab (date TEXT, fin TEXT, heure TEXT, titre TEXT, detail TEXT);
CREATE TABLE vacances (nom TEXT, debut TEXT, fin TEXT);
CREATE TABLE feries (nom TEXT, date TEXT);
CREATE TABLE journal (date TEXT, type TEXT, texte TEXT);
CREATE TABLE exceptions (id TEXT, cible TEXT, nom TEXT, ref_id TEXT, type TEXT, valeur TEXT, debut TEXT, fin TEXT, note TEXT, donnee_le TEXT);
CREATE VIEW heures_par_aesh_eleve AS
  SELECT a.aesh_id, x.nom AS aesh, a.eleve_id, e.nom || ' ' || e.prenom AS eleve, e.classe, e.type, a.heures AS heures_affectees
  FROM affectations a JOIN aesh x ON x.id = a.aesh_id JOIN eleves e ON e.id = a.eleve_id WHERE e.actif = 1;
CREATE VIEW edt_lisible AS
  SELECT x.nom AS aesh, CASE c.jour WHEN 1 THEN 'lundi' WHEN 2 THEN 'mardi' WHEN 3 THEN 'mercredi' WHEN 4 THEN 'jeudi' WHEN 5 THEN 'vendredi' END AS jour,
    c.jour AS num_jour, c.debut, c.fin, COALESCE(NULLIF(c.groupe,''),'chaque semaine') AS semaine, e.nom || ' ' || e.prenom AS eleve, e.classe, c.matiere, c.salle
  FROM creneaux c JOIN aesh x ON x.id = c.aesh_id LEFT JOIN eleves e ON e.id = c.eleve_id;
`;

export function remplirBase(SQL, M) {
  const db = new SQL.Database();
  db.run(SCHEMA);
  const ins = (table, cols, rows) => {
    if (!rows.length) return;
    const st = db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`);
    rows.forEach(r => st.run(r.map(v => v === undefined ? null : (typeof v === 'boolean' ? +v : v))));
    st.free();
  };
  db.run('BEGIN');
  ins('infos', ['cle', 'valeur'], [['fichier_source', path.basename(M.fichier)], ['fichier_exporte_le', M.fichierLe || ''], ['derniere_modif_cockpit', M.exporteLe], ['annee', M.annee],
    ['ref_lundi', M.calendrier.refLundi || ''], ['ref_q', M.calendrier.refQ || ''], ['base_faite_le', new Date().toISOString()]]);
  ins('aesh', ['id', 'nom', 'site', 'quotite', 'statut', 'heures_coordo', 'heures_autres', 'longue_duree', 'date_sortie', 'absence_debut', 'absence_fin', 'dispositif', 'email', 'remarques', 'hs_autorise'],
    M.aesh.map(a => [a.id, a.nom, a.site, a.quotite, a.statut, a.heuresCoordo, a.heuresAutres, a.longueDuree, a.dateSortie, a.absenceDebut, a.absenceFin, a.dispositif, a.email, a.remarques, a.hsAutorise]));
  ins('eleves', ['id', 'nom', 'prenom', 'classe', 'site', 'niveau', 'type', 'statut', 'heures_notifiees', 'heures_prev', 'notif_debut', 'notif_fin', 'gevasco', 'dispositif', 'ess_date', 'ess_heure', 'archive', 'actif'],
    M.eleves.map(e => [e.id, e.nom, e.prenom, e.classe, e.site, e.niveau, e.type, e.statut, e.heures, e.heuresPrev, e.notifDebut, e.notifFin, e.gevasco, e.dispositif, e.essDate, e.essHeure, e.archive, e.actif]));
  ins('classes', ['id', 'nom', 'site', 'niveau'], M.classes.map(c => [c.id, c.nom, c.site, c.niveau]));
  ins('affectations', ['eleve_id', 'aesh_id', 'heures', 'a_confirmer'], M.affectations.map(x => [x.eleveId, x.aeshId, x.heures, x.aConfirmer]));
  ins('creneaux', ['id', 'eleve_id', 'aesh_id', 'jour', 'debut', 'fin', 'groupe', 'matiere', 'salle', 'poids_h'],
    M.creneaux.map(c => [c.id, c.eleveId, c.aeshId, c.jour, c.debut, c.fin, c.groupe, c.matiere, c.salle, dureeUnique([c])]));
  ins('cours_classe', ['eleve_id', 'jour', 'debut', 'fin', 'groupe', 'semestre', 'matiere', 'prof', 'salle'],
    M.eleves.flatMap(e => e.cours.map(c => [e.id, c.jour, c.debut, c.fin, c.groupe, c.per, c.matiere, c.prof, c.salle])));
  ins('absences', ['id', 'aesh_id', 'debut', 'fin', 'motif', 'ouvert'], M.absences.map(x => [x.id, x.aeshId, x.debut, x.fin, x.motif, x.ouvert]));
  ins('conseils', ['date', 'heure', 'classe', 'salle', 'periode'], M.conseils.map(c => [c.date, c.heure, c.classe, c.salle, c.periode]));
  ins('dates_etab', ['date', 'fin', 'heure', 'titre', 'detail'], M.datesEtab.map(d => [d.date, d.fin, d.heure, d.titre, d.detail]));
  ins('vacances', ['nom', 'debut', 'fin'], (M.calendrier.vacances || []).map(v => [v.nom, v.debut, v.fin]));
  ins('feries', ['nom', 'date'], (M.calendrier.feries || []).map(f => [f.nom, f.date]));
  ins('journal', ['date', 'type', 'texte'], M.journal.map(j => [j.date, j.type, j.texte]));
  ins('exceptions', ['id', 'cible', 'nom', 'ref_id', 'type', 'valeur', 'debut', 'fin', 'note', 'donnee_le'], (M.exceptions || []).map(x => [x.id, x.cible, x.nom, x.refId, x.type, String(x.valeur ?? ''), x.debut || '', x.fin || '', x.note || '', x.donneeLe || '']));
  db.run('COMMIT');
  return db;
}
