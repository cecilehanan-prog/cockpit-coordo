// Tests sur données factices : node test/test.js
import assert from 'node:assert/strict';
import initSqlJs from 'sql.js/dist/sql-wasm-inline.js';
import { modele, remplirBase } from '../src/charger.js';
import * as O from '../src/outils.js';
import { quinzaineDe, dureeUnique } from '../src/temps.js';
import { exportFactice } from './donnees-factices.js';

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
ok('vérif Alice : pause trop longue', () => { const t = O.verifierEdt(M, { aesh: 'Alice' }); assert.match(t, /pause déjeuner de 110 min/); assert.match(t, /1 h tous les 15 jours/); });
ok('vérif Bruno : trou + doublon', () => { const t = O.verifierEdt(M, { aesh: 'Bruno' }); assert.match(t, /mardi 9h05-10h15 : trou/); assert.match(t, /a déjà Alice TESTARD/); });
ok('vérif Dina : pas de pause', () => { const t = O.verifierEdt(M, { aesh: 'Dina' }); assert.match(t, /lundi : pas de pause déjeuner/); });
ok('vérif proposition : cours inexistant + Q1 Pronote', () => {
  const t = O.verifierEdt(M, { aesh: 'Alice', proposition: [{ eleve: 'DUPONT Léo', jour: 'mardi', debut: '14:00', fin: '15:00' }, { eleve: 'MARTIN Zoé', jour: 'jeudi', debut: '10:15', fin: '11:10' }], mode: 'remplacer' });
  assert.match(t, /n'a pas cours/); assert.match(t, /demi-case/);
});
ok('controles', () => { const t = O.controles(M); assert.match(t, /Chloé FICTIVE/); assert.match(t, /deux AESH au même moment/); assert.match(t, /PETIT Inès/); });
ok('remplacement lundi 14/12 (Q1)', () => {
  const t = O.remplacement(M, { aesh: 'Alice', date: '2026-12-14' });
  assert.match(t, /semaine Q2/); assert(!/Chloé FICTIVE/.test(t), 'une AESH en arrêt ne doit pas être proposée'); assert(!/SEGPATEST/.test(t), 'AESH SEGPA exclue'); assert.match(t, /Bruno EXEMPLE/); console.log(t);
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
console.log(`\n${n} tests réussis.`);
