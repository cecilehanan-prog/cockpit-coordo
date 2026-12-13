// Tests sur données factices : node test/test.js
import assert from 'node:assert/strict';
import initSqlJs from 'sql.js/dist/sql-wasm-inline.js';
import { modele, remplirBase } from '../src/charger.js';
import * as O from '../src/outils.js';
import { quinzaineDe, dureeUnique } from '../src/temps.js';
import { exportFactice } from './donnees-factices.js';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { rattacher } from '../src/exceptions.js';
import { fabriquerGrille } from '../src/grille.js';
import { fabriquerImport } from '../src/import.js';

const S = exportFactice();
const M = modele(S, '/tmp/cockpit-pas_factice.json');
const SQL = await initSqlJs();
const db = remplirBase(SQL, M);
let n = 0; const ok = (nom, f) => { f(); n++; console.log('✓', nom); };

ok('aucune donnée sensible dans la base', () => {
  const tout = JSON.stringify(db.exec('SELECT * FROM eleves'));
  assert(!tout.includes('NE DOIT PAS SORTIR')); assert(!tout.includes('00 00'));
});
ok('heures : Q1 seul = 0,5 h', () => assert.equal(dureeUnique([{ jour: 1, debut: '11:10', fin: '12:05', groupe: 'Q1' }]), 0.5));
ok('calendrier Q1/Q2 identique au cockpit', () => { assert.equal(quinzaineDe(S.calendrier, '2026-09-21'), 'Q2'); assert.equal(quinzaineDe(S.calendrier, '2026-09-28'), 'Q1'); assert.equal(quinzaineDe(S.calendrier, '2026-12-22'), null); });
ok('recherche accent / ordre libre', () => { assert.equal(O.trouverEleve(M, 'leo dupont').un.id, 'e1'); assert.equal(O.trouverAesh(M, 'testard').un.id, 'a1'); assert(!O.trouverEleve(M, 'ancien').un); });
ok('qui suit qui', () => { const t = O.quiSuitQui(M, { eleve: 'DUPONT Léo' }); assert.match(t, /Alice TESTARD/); assert.match(t, /≠ notification/); });
ok('vérif Alice : pause trop longue', () => { const t = O.verifierEdt(M, { aesh: 'Alice' }).texte; assert.match(t, /pause déjeuner de 110 min/); assert.match(t, /1 h tous les 15 jours/); });
ok('vérif Bruno : trou + doublon', () => { const t = O.verifierEdt(M, { aesh: 'Bruno' }).texte; assert.match(t, /mardi 9h05-10h15 : trou/); assert.match(t, /a déjà Alice TESTARD/); });
ok('vérif Dina : pas de pause', () => { const t = O.verifierEdt(M, { aesh: 'Dina' }).texte; assert.match(t, /lundi : pas de pause déjeuner/); });
ok('vérif proposition : cours inexistant + Q1 Pronote', () => {
  const t = O.verifierEdt(M, { aesh: 'Alice', proposition: [{ eleve: 'DUPONT Léo', jour: 'mardi', debut: '14:00', fin: '15:00' }, { eleve: 'MARTIN Zoé', jour: 'jeudi', debut: '10:15', fin: '11:10' }], mode: 'remplacer' }).texte;
  assert.match(t, /n'a pas cours/); assert.match(t, /demi-case/);
});
ok('controles', () => { const t = O.controles(M); assert.match(t, /Chloé FICTIVE/); assert.match(t, /deux AESH au même moment/); assert.match(t, /PETIT Inès/); });
ok('remplacement lundi 14/12 (Q1)', () => {
  const t = O.remplacement(M, { aesh: 'Alice', date: '2026-12-14' });
  assert.match(t, /semaine Q2/); assert(!/Chloé FICTIVE/.test(t), 'une AESH en arrêt ne doit pas être proposée'); assert(!/SEGPATEST/.test(t), 'AESH SEGPA exclue'); assert.match(t, /Bruno EXEMPLE/);
});
ok('remplacement pendant les vacances', () => assert.match(O.remplacement(M, { aesh: 'Alice', date: '2026-12-22' }), /vacances/));
ok('créneaux libres élève', () => { const t = O.creneauxLibres(M, { eleve: 'MARTIN Zoé' }); assert.match(t, /FRANCAIS/); });
ok('créneaux libres AESH', () => assert.match(O.creneauxLibres(M, { aesh: 'Bruno' }), /mardi/));
ok('edt élève', () => assert.match(O.edtEleve(M, { eleve: 'DUPONT Léo', date: '2026-12-14' }), /sans AESH/));
ok('heures', () => { assert.match(O.heuresAesh(M, {}), /Dina MODELE/); assert.match(O.heuresEleves(M, {}), /DUPONT Léo/); });
ok('SQL lecture seule', () => {
  assert.match(O.requeteSql(db, 'SELECT count(*) AS n FROM creneaux'), /19/);
  assert.throws(() => O.requeteSql(db, 'DELETE FROM eleves'));
  assert.throws(() => O.requeteSql(db, 'SELECT 1; DROP TABLE eleves'));
});
ok('dates à venir', () => assert.ok(O.datesAVenir(M, { jours: 400 }).length > 10));

// ---- étape 2 : exceptions, changements, grille, fichier d'import
M.exceptions = rattacher(M, [
  { id: 'x1', cible: 'eleve', nom: 'DUPONT Léo', type: 'matin_seulement' },
  { id: 'x2', cible: 'aesh', nom: 'Bruno EXEMPLE', type: 'fin_max', valeur: 'lundi = 12:05' },
  { id: 'x3', cible: 'eleve', nom: 'MARTIN Zoé', type: 'matieres_exclues', valeur: 'techno', fin: '2020-01-01' },
  { id: 'x4', cible: 'aesh', nom: 'Dina MODELE', type: 'demi_journee_libre', valeur: 'mardi après-midi' },
]);
ok('exceptions rattachées', () => { assert(M.exceptions.every(x => x.refId)); });
ok('exception élève : matin seulement', () => assert.match(O.verifierEdt(M, { aesh: 'Alice' }).texte, /lundi 13h55 DUPONT Léo : ne vient que le matin/));
ok('exception AESH : fin maximale', () => assert.match(O.verifierEdt(M, { aesh: 'Bruno' }).texte, /après sa fin maximale/));
ok('exception périmée ignorée', () => assert(!/jamais en techno/.test(O.verifierEdt(M, { aesh: 'Alice' }).texte)));
ok('changement : demi-journée libre (exception + EDT actuel)', () => {
  const t = O.verifierEdt(M, { changements: [{ aesh: 'Dina', ajouter: [{ eleve: 'PETIT Inès', jour: 'mardi', debut: '14:00', fin: '15:00' }] }] }).texte;
  assert.match(t, /Exception « mardi après-midi » libre/); assert.match(t, /mardi après-midi était libre/);
});
ok('changement : retirer un créneau (C7, on part de l\'actuel)', () => {
  const v = O.verifierEdt(M, { changements: [{ aesh: 'Bruno', retirer: [{ eleve: 'DUPONT Léo', jour: 'lundi', debut: '08:10' }] }] });
  assert(!/a déjà Alice TESTARD/.test(v.texte)); assert.equal(v.faits[0].apres.length, 4); assert.equal(v.erreurs.length, 0);
});
ok('changement : retrait inexistant signalé', () => assert.match(O.verifierEdt(M, { changements: [{ aesh: 'Bruno', retirer: [{ eleve: 'DUPONT Léo', jour: 'jeudi', debut: '08:10' }] }] }).texte, /aucun créneau/));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'grille-'));
const chemin = await fabriquerGrille(M, M.aesh[0], { version: 'proposition V1', dossier: tmp });
ok('grille PDF fabriquée', () => { const b = fs.readFileSync(chemin); assert(b.length > 2000); assert.equal(b.slice(0, 5).toString(), '%PDF-'); });
ok('fichier d\'import refusé s\'il reste des points', () => { const r = fabriquerImport(M, { changements: [{ aesh: 'Alice', ajouter: [{ eleve: 'MARTIN Zoé', jour: 'mardi', debut: '09:05', fin: '10:00' }] }], dossier: tmp }); assert.equal(r.ok, false); });
ok('fichier d\'import forcé : format edt-aesh, heures inchangées gardées', () => {
  const r = fabriquerImport(M, { changements: [{ aesh: 'Bruno', retirer: [{ eleve: 'DUPONT Léo', jour: 'lundi', debut: '08:10' }] }], source: 'test', forcer: true, dossier: tmp });
  assert(r.ok, r.texte); const f = JSON.parse(fs.readFileSync(r.chemin, 'utf8'));
  assert.equal(f.type, 'edt-aesh'); assert.equal(f.edt.length, 1); assert.equal(f.edt[0].aesh, 'Bruno EXEMPLE');
  assert.equal(f.edt[0].heures['PETIT Inès'], 2); assert(!('DUPONT Léo' in f.edt[0].heures)); assert.match(r.chemin, /LAISSER-COCHE/);
});
console.log(`\n${n} tests réussis. Grille d'essai : ${chemin}`);
